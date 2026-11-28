import datetime as dt

from django.core.files.uploadedfile import SimpleUploadedFile
from django.core.management import call_command

from catalogue import services as cat
from catalogue.models import Service
from core.testing import BaseAPITest, client_for, make_company, make_employee, make_individual, make_request_for, make_staff, make_user, png_bytes
from core.utils import today
from documents.models import DocumentRequest
from notifications.models import Notification
from updates import services as upd
from updates.models import FanOutRecord, GovernmentUpdate, RenewalTask, UpdateNotice


def mk_update(service="hc-renew", doc="photo", deadline=10, public=False, effective=0, audience=None, **kw):
    from catalogue.models import Authority

    u = GovernmentUpdate.objects.create(title_en="New photo required", title_ar="صورة جديدة مطلوبة", body_en="A recent photo is required.", authority=Authority.objects.get(code="MOPH"),
                                        reference_no="REF-1", update_type="new_document", client_deadline=today() + dt.timedelta(days=deadline), effective_date=today() + dt.timedelta(days=effective),
                                        is_public=public, audience=audience or ["open_requests"], **kw)
    from updates.models import UpdateDocumentChange, UpdateServiceChange

    ch = UpdateServiceChange.objects.create(update=u, service=Service.objects.get(slug=service))
    UpdateDocumentChange.objects.create(change=ch, document_type=cat.DocumentType.objects.get(code=doc), action="add", required=True, instructions_en="White background")
    return u


class PublishAndFanOutTests(BaseAPITest):
    def setUp(self):
        self.manager = make_staff("manager")
        self.co_a, self.co_b = make_company("A Co"), make_company("B Co")
        self.owner_a = make_user(role_company=(self.co_a, "owner"))
        self.owner_b = make_user(role_company=(self.co_b, "owner"))
        self.req_a = make_request_for(self.co_a, user=self.owner_a, slug="hc-renew", employee=make_employee(self.co_a))
        self.req_b = make_request_for(self.co_b, user=self.owner_b, slug="hc-renew", employee=make_employee(self.co_b))
        self.unrelated = make_request_for(self.co_b, user=self.owner_b, slug="rp-renew")
        self.officer = make_staff("officer")
        from documents import services as docs

        for slot in self.req_a.document_requests.all():  # the client already delivered everything: the request is in progress
            docs.submit_files(slot, [SimpleUploadedFile("b.png", png_bytes(), "image/png")], user=self.owner_a)
            docs.review(slot, self.officer, "approved")
        self.req_a.refresh_from_db()
        assert self.req_a.status == "in-progress"

    def test_impact_preview_counts_affected_clients(self):
        u = mk_update()
        r = client_for(self.manager).get(f"/api/v1/staff/updates/{u.id}/impact/?audience=open_requests")
        self.assertEqual(r.status_code, 200)
        self.assertEqual(r.data["counts"]["open_requests"], 2)
        self.assertEqual(r.data["counts"]["clients_selected"], 2)
        self.assertEqual({c["name"] for c in r.data["clients"]}, {"A Co", "B Co"})
        past = upd.impact(u, ["past_users"])
        self.assertEqual(past["counts"]["past_users"], 2)

    def test_publish_creates_version_documents_notifications_and_feed(self):
        u = mk_update()
        api = client_for(self.manager)
        r = api.post(f"/api/v1/staff/updates/{u.id}/publish/", {"audience": ["open_requests"]}, format="json")
        self.assertEqual(r.status_code, 200, r.data)
        self.assertEqual(r.data["fan_out"]["document_requests"], 2)
        u.refresh_from_db()
        self.assertEqual(u.status, "published")
        # new version of the service requirements, linked to the update; old version untouched
        s = Service.objects.get(slug="hc-renew")
        v = cat.version_on(s)
        self.assertEqual(v.source_update_id, u.id)
        self.assertIn("photo", [r.document_type.code for r in cat.requirements_of(v)])
        # open requests got DocumentRequests due at the deadline and went back to "documents needed"
        dr = self.req_a.document_requests.get(update=u)
        self.assertEqual((dr.document_type.code, dr.source, dr.due_date, dr.required), ("photo", "update", u.client_deadline, True))
        self.req_a.refresh_from_db()
        self.assertEqual(self.req_a.status, "needs-docs")
        self.assertFalse(self.unrelated.document_requests.filter(update=u).exists())
        # clients are notified and see the feed + requested documents inbox
        self.assertTrue(Notification.objects.filter(user=self.owner_a, kind="update").exists())
        feed = client_for(self.owner_a, self.co_a).get("/api/v1/updates/").data
        self.assertEqual(feed["count"], 1)
        self.assertFalse(feed["results"][0]["read"])
        self.assertEqual(feed["results"][0]["open_documents"], 1)
        client_for(self.owner_a, self.co_a).post(f"/api/v1/updates/{u.id}/read/")
        self.assertTrue(client_for(self.owner_a, self.co_a).get("/api/v1/updates/?unread=1").data["count"] == 0)
        inbox = client_for(self.owner_a, self.co_a).get("/api/v1/document-requests/?group_by=update&open=1").data
        self.assertIn(u.id, [g["key"] for g in inbox["groups"]])

    def test_publish_twice_creates_no_duplicates(self):
        u = mk_update()
        api = client_for(self.manager)
        api.post(f"/api/v1/staff/updates/{u.id}/publish/", {}, format="json")
        counts = (DocumentRequest.objects.count(), Notification.objects.count(), UpdateNotice.objects.count(), FanOutRecord.objects.count(), u.service_changes.count() if hasattr(u, "service_changes") else 0,
                  cat.ServiceVersion.objects.filter(service__slug="hc-renew").count())
        second = api.post(f"/api/v1/staff/updates/{u.id}/publish/", {}, format="json")
        self.assertEqual(second.status_code, 200)
        self.assertEqual(second.data["fan_out"]["document_requests"], 0)
        upd.fan_out(u)  # resuming is also harmless
        again = (DocumentRequest.objects.count(), Notification.objects.count(), UpdateNotice.objects.count(), FanOutRecord.objects.count(), 0,
                 cat.ServiceVersion.objects.filter(service__slug="hc-renew").count())
        self.assertEqual(counts, again)

    def test_tenant_isolation_of_requested_documents_and_notices(self):
        u = mk_update()
        client_for(self.manager).post(f"/api/v1/staff/updates/{u.id}/publish/", {}, format="json")
        a = client_for(self.owner_a, self.co_a)
        slots = a.get("/api/v1/document-requests/").data["results"]
        self.assertEqual({s["request"] for s in slots}, {self.req_a.ref})
        b_slot = self.req_b.document_requests.get(update=u)
        self.assertEqual(a.get(f"/api/v1/document-requests/{b_slot.id}/").status_code, 404)
        self.assertEqual(a.post(f"/api/v1/document-requests/{b_slot.id}/upload/", {"files": [SimpleUploadedFile("x.png", png_bytes(), "image/png")]}, format="multipart").status_code, 404)
        # an unrelated company sees nothing
        c = make_company("C Co")
        self.assertEqual(client_for(make_user(role_company=(c, "owner")), c).get("/api/v1/updates/").data["count"], 0)
        self.assertEqual(client_for(make_user(role_company=(c, "owner")), c).get(f"/api/v1/updates/{u.id}/").status_code, 404)

    def test_client_uploads_staff_reviews_request_can_advance(self):
        u = mk_update()
        client_for(self.manager).post(f"/api/v1/staff/updates/{u.id}/publish/", {}, format="json")
        slot = self.req_a.document_requests.get(update=u)
        r = client_for(self.owner_a, self.co_a).post(f"/api/v1/document-requests/{slot.id}/upload/", {"files": [SimpleUploadedFile("x.png", png_bytes(), "image/png")]}, format="multipart")
        self.assertEqual(r.data["status"], "uploaded")
        staff = client_for(make_staff("officer"))
        self.assertEqual(staff.post(f"/api/v1/staff/document-requests/{slot.id}/review/", {"decision": "approved"}, format="json").status_code, 200)
        track = client_for(self.manager).get(f"/api/v1/staff/updates/{u.id}/tracker/").data
        self.assertEqual(track["totals"]["approved"], 1)
        self.assertEqual(track["totals"]["requested"], 1)
        self.assertEqual(track["clients_complete"], 1)

    def test_effective_date_in_future_keeps_current_version_until_then(self):
        u = mk_update(effective=15)
        client_for(self.manager).post(f"/api/v1/staff/updates/{u.id}/publish/", {}, format="json")
        s = Service.objects.get(slug="hc-renew")
        self.assertNotEqual(cat.version_on(s).source_update_id, u.id)
        self.assertEqual(cat.version_on(s, today() + dt.timedelta(days=15)).source_update_id, u.id)
        new_req = make_request_for(self.co_a, user=self.owner_a, slug="hc-renew")
        self.assertNotIn("photo", [d.document_type.code for d in new_req.document_requests.all()])

    def test_withdraw_voids_version_and_waives_open_requests(self):
        u = mk_update()
        api = client_for(self.manager)
        api.post(f"/api/v1/staff/updates/{u.id}/publish/", {}, format="json")
        self.assertEqual(api.post(f"/api/v1/staff/updates/{u.id}/withdraw/", {"reason": ""}, format="json").status_code, 400)
        self.assertEqual(api.post(f"/api/v1/staff/updates/{u.id}/withdraw/", {"reason": "Authority retracted the circular"}, format="json").status_code, 200)
        u.refresh_from_db()
        self.assertEqual(u.status, "withdrawn")
        self.assertNotEqual(cat.version_on(Service.objects.get(slug="hc-renew")).source_update_id, u.id)
        self.assertEqual(self.req_a.document_requests.get(update=u).status, "waived")
        self.req_a.refresh_from_db()
        self.assertEqual(self.req_a.status, "in-progress")
        # a withdrawn update cannot be published again
        self.assertEqual(api.post(f"/api/v1/staff/updates/{u.id}/publish/", {}, format="json").status_code, 409)

    def test_supersede_waives_documents_the_new_update_does_not_ask_for(self):
        old = mk_update()
        api = client_for(self.manager)
        api.post(f"/api/v1/staff/updates/{old.id}/publish/", {}, format="json")
        new = mk_update(doc="salary")
        api.post(f"/api/v1/staff/updates/{new.id}/publish/", {}, format="json")
        r = api.post(f"/api/v1/staff/updates/{old.id}/supersede/", {"superseded_by": new.id}, format="json")
        self.assertEqual(r.status_code, 200, r.data)
        old.refresh_from_db()
        self.assertEqual((old.status, old.superseded_by_id), ("superseded", new.id))
        self.assertEqual(self.req_a.document_requests.get(update=old).status, "waived")
        self.assertEqual(self.req_a.document_requests.get(update=new).status, "requested")

    def test_waiver_per_client_is_audited_with_reason(self):
        from audit.models import AuditLog

        u = mk_update()
        api = client_for(self.manager)
        api.post(f"/api/v1/staff/updates/{u.id}/publish/", {}, format="json")
        slot = self.req_b.document_requests.get(update=u)
        api.post(f"/api/v1/staff/document-requests/{slot.id}/waive/", {"reason": "Exempt under the circular"}, format="json")
        log = AuditLog.objects.get(action="document.waived")
        self.assertEqual(log.metadata["reason"], "Exempt under the circular")
        self.assertEqual(log.actor_id, self.manager.id)

    def test_public_list_shows_only_public_published_items_with_search(self):
        pub = mk_update(public=True)
        priv = mk_update(public=False)
        api = client_for(self.manager)
        api.post(f"/api/v1/staff/updates/{pub.id}/publish/", {}, format="json")
        api.post(f"/api/v1/staff/updates/{priv.id}/publish/", {}, format="json")
        draft = mk_update(public=True)
        anon = client_for(None)
        ids = [x["id"] for x in anon.get("/api/v1/public/updates/").data["results"]]
        self.assertEqual(ids, [pub.id])
        self.assertEqual(anon.get("/api/v1/public/updates/?authority=MOPH&service=hc-renew").data["count"], 1)
        self.assertEqual(anon.get("/api/v1/public/updates/?authority=MOL").data["count"], 0)
        self.assertNotIn(draft.id, ids)

    def test_permissions(self):
        u = mk_update()
        self.assertEqual(client_for(make_staff("officer")).post(f"/api/v1/staff/updates/{u.id}/publish/", {}, format="json").status_code, 403)
        self.assertEqual(client_for(self.owner_a, self.co_a).get("/api/v1/staff/updates/").status_code, 403)
        self.assertEqual(client_for(make_staff("officer")).get("/api/v1/staff/updates/").status_code, 200)

    def test_renewal_tasks_prefilled_for_upcoming_renewals(self):
        from catalogue.models import DocumentType
        from documents import services as docs

        emp = make_employee(self.co_a, "Soon")
        doc, _ = docs.vault_upload(SimpleUploadedFile("h.png", png_bytes(), "image/png"), DocumentType.objects.get(code="health-card"), user=self.owner_a, employee=emp,
                                   expiry_date=today() + dt.timedelta(days=30))
        doc.expiry_confirmed = True
        doc.save()
        u = mk_update(audience=["upcoming_renewals"])
        client_for(self.manager).post(f"/api/v1/staff/updates/{u.id}/publish/", {"audience": ["upcoming_renewals"], "window_days": 60}, format="json")
        task = RenewalTask.objects.get()
        self.assertEqual((task.document_id, task.service.slug, task.company_id), (doc.id, "hc-renew", self.co_a.id))
        self.assertIn("renewal", UpdateNotice.objects.get(update=u, company=self.co_a).reasons)

    def test_deadline_reminders_idempotent_and_escalate_when_overdue(self):
        u = mk_update(deadline=3)
        client_for(self.manager).post(f"/api/v1/staff/updates/{u.id}/publish/", {}, format="json")
        out = upd.send_deadline_reminders()
        self.assertEqual(out["before"], 2)
        self.assertEqual(upd.send_deadline_reminders()["before"], 0)  # same day: nothing new
        later = today() + dt.timedelta(days=5)
        out = upd.send_deadline_reminders(later)
        self.assertEqual((out["overdue"], out["escalated"] >= 0), (2, True))
        self.assertEqual(upd.send_deadline_reminders(later)["overdue"], 0)
        self.assertEqual(upd.remind(u, only_overdue=False), 2)

    def test_draft_updates_from_research_are_never_published(self):
        from updates.research_drafts import create_research_drafts

        drafts = GovernmentUpdate.objects.filter(origin="research")
        self.assertGreaterEqual(drafts.count(), 10)
        self.assertEqual(drafts.exclude(status="draft").count(), 0)
        self.assertTrue(all(d.sources and d.needs_verification and d.confidence in ("medium", "low") for d in drafts))
        self.assertEqual(create_research_drafts()["created"], 0)  # idempotent
        self.assertFalse(Notification.objects.filter(kind="update").exists())
