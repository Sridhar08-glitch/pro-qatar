from clients.models import Company
from core.testing import BaseAPITest, client_for, make_company, make_individual, make_staff, make_user
from updates import services as upd
from updates.models import UpdateNotice
from updates.tests.test_updates import mk_update


class DismissTests(BaseAPITest):
    def setUp(self):
        self.company = make_company("Feed Co")
        self.owner = make_user(role_company=(self.company, "owner"))
        self.hr = make_user(role_company=(self.company, "hr"))
        self.u = mk_update(public=True)
        upd.publish(self.u, make_staff("manager"))
        self.notice = UpdateNotice.objects.create(update=self.u, company=self.company, reasons=["renewal"])
        self.api = client_for(self.owner, self.company)

    def test_dismiss_hides_for_this_user_only_and_can_be_undone(self):
        self.assertEqual(self.api.get("/api/v1/updates/").data["count"], 1)
        r = self.api.post(f"/api/v1/updates/{self.u.id}/dismiss/")
        self.assertEqual((r.status_code, r.data["dismissed"]), (200, True))
        self.assertEqual(self.api.get("/api/v1/updates/").data["count"], 0)
        shown = self.api.get("/api/v1/updates/?include_dismissed=1").data["results"]
        self.assertEqual((len(shown), shown[0]["dismissed"]), (1, True))
        self.assertEqual(self.api.get("/api/v1/updates/?dismissed=1").data["count"], 1)
        hr = client_for(self.hr, self.company)
        self.assertEqual(hr.get("/api/v1/updates/").data["count"], 1)  # a colleague still sees it
        self.assertEqual(self.api.post(f"/api/v1/updates/{self.u.id}/dismiss/").status_code, 200)  # idempotent
        undo = self.api.delete(f"/api/v1/updates/{self.u.id}/dismiss/")
        self.assertEqual(undo.data["dismissed"], False)
        self.assertEqual(self.api.get("/api/v1/updates/").data["count"], 1)

    def test_other_tenant_staff_and_roles(self):
        other = make_company("Other")
        stranger = client_for(make_user(role_company=(other, "owner")), other)
        self.assertEqual(stranger.post(f"/api/v1/updates/{self.u.id}/dismiss/").status_code, 404)
        self.assertEqual(stranger.delete(f"/api/v1/updates/{self.u.id}/dismiss/").status_code, 404)
        self.assertEqual(client_for(make_staff("officer")).post(f"/api/v1/updates/{self.u.id}/dismiss/").status_code, 403)
        self.assertEqual(client_for(None).post(f"/api/v1/updates/{self.u.id}/dismiss/").status_code, 401)

    def test_individual_can_dismiss_too(self):
        person = make_individual()
        UpdateNotice.objects.create(update=self.u, individual=person, reasons=["past_user"])
        api = client_for(person.user)
        self.assertEqual(api.post(f"/api/v1/updates/{self.u.id}/dismiss/").status_code, 200)
        self.assertEqual(api.get("/api/v1/updates/").data["count"], 0)


class PublicWhatChangesTests(BaseAPITest):
    def test_public_list_and_detail_have_the_per_document_changes(self):
        u = mk_update(service="hc-renew", doc="photo", public=True)
        upd.publish(u, make_staff("manager"))
        api = client_for(None)
        row = api.get("/api/v1/public/updates/").data["results"][0]
        self.assertEqual(row["documents_added"], ["photo"])
        self.assertEqual(row["documents_removed"], [])
        ch = row["changes"][0]
        self.assertEqual(ch["service"], "hc-renew")
        self.assertEqual(ch["documents"][0]["document_type"], "photo")
        self.assertEqual(ch["documents"][0]["action"], "add")
        self.assertTrue(ch["documents"][0]["name"]["ar"])
        self.assertEqual(ch["documents"][0]["instructions"]["en"], "White background")
        self.assertNotIn("fee_minor", ch)  # our own fees are never public
        self.assertNotIn("version", ch)
        d = api.get(f"/api/v1/public/updates/{u.id}/")
        self.assertEqual((d.status_code, d.data["changes"][0]["service"]), (200, "hc-renew"))

    def test_private_or_draft_updates_are_not_public(self):
        private = mk_update(public=False)
        upd.publish(private, make_staff("manager"))
        draft = mk_update(public=True)
        api = client_for(None)
        self.assertEqual(api.get(f"/api/v1/public/updates/{private.id}/").status_code, 404)
        self.assertEqual(api.get(f"/api/v1/public/updates/{draft.id}/").status_code, 404)
        self.assertEqual(api.get("/api/v1/public/updates/99999/").status_code, 404)

    def test_staff_editor_payload_has_document_names(self):
        u = mk_update()
        r = client_for(make_staff("manager")).get(f"/api/v1/staff/updates/{u.id}/")
        self.assertEqual(r.status_code, 200)
        self.assertEqual(r.data["changes"][0]["documents"][0]["name"]["en"], cat_name("photo"))


def cat_name(code):
    from catalogue.models import DocumentType

    return DocumentType.objects.get(code=code).name_en
