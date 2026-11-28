import datetime as dt

from audit.models import AuditLog
from clients.models import Employee
from core.testing import BaseAPITest, client_for, make_company, make_employee, make_individual, make_request_for, make_staff, make_user, set_fee
from core.utils import today
from notifications.models import Notification
from staffops.models import LifecycleCampaign, StaffTask


class TaskTests(BaseAPITest):
    def setUp(self):
        self.me_user = make_staff("officer")
        self.me = client_for(self.me_user)
        self.colleague_user = make_staff("officer")
        self.colleague = client_for(self.colleague_user)
        self.manager = client_for(make_staff("manager"))
        self.company = make_company("Task Co")

    def test_create_list_complete_and_undo(self):
        r = self.me.post("/api/v1/staff/tasks/", {"title": "Call the client", "due_date": str(today() + dt.timedelta(days=2)), "company": self.company.id}, format="json")
        self.assertEqual(r.status_code, 201, r.data)
        self.assertEqual((r.data["assignee"]["id"], r.data["company"]["name"], r.data["done"], r.data["overdue"]), (self.me_user.id, "Task Co", False, False))
        tid = r.data["id"]
        self.assertEqual(self.me.get("/api/v1/staff/tasks/").data["count"], 1)
        done = self.me.post(f"/api/v1/staff/tasks/{tid}/complete/", {}, format="json")
        self.assertEqual(done.data["done"], True)
        self.assertEqual(self.me.get("/api/v1/staff/tasks/").data["count"], 0)
        self.assertEqual(self.me.get("/api/v1/staff/tasks/?status=done").data["count"], 1)
        self.assertEqual(self.me.get("/api/v1/staff/tasks/?status=all").data["count"], 1)
        self.assertEqual(self.me.post(f"/api/v1/staff/tasks/{tid}/complete/", {"undo": True}, format="json").data["done"], False)
        self.assertTrue(AuditLog.objects.filter(action="task.completed").exists())

    def test_link_to_request_follows_its_client_and_due_filters(self):
        set_fee("hc-renew")
        req = make_request_for(self.company, slug="hc-renew")
        r = self.me.post("/api/v1/staff/tasks/", {"title": "Chase documents", "request": req.ref, "due_date": str(today() - dt.timedelta(days=1))}, format="json")
        self.assertEqual((r.data["request"], r.data["company"]["id"], r.data["overdue"]), (req.ref, self.company.id, True))
        self.assertEqual(self.me.get("/api/v1/staff/tasks/?due=overdue").data["count"], 1)
        self.assertEqual(self.me.get("/api/v1/staff/tasks/?due=today").data["count"], 0)
        self.assertEqual(self.me.get(f"/api/v1/staff/tasks/?request={req.ref}").data["count"], 1)

    def test_assign_to_a_colleague_notifies_them_and_scopes_visibility(self):
        r = self.me.post("/api/v1/staff/tasks/", {"title": "Please review", "assignee": self.colleague_user.id}, format="json")
        self.assertEqual(r.status_code, 201)
        self.assertTrue(Notification.objects.filter(user=self.colleague_user, dedupe_key__startswith="task-assigned").exists())
        self.assertEqual(self.colleague.get("/api/v1/staff/tasks/").data["count"], 1)  # assignee sees it
        self.assertEqual(self.me.get("/api/v1/staff/tasks/").data["count"], 1)  # creator sees it
        outsider = client_for(make_staff("officer"))
        self.assertEqual(outsider.get("/api/v1/staff/tasks/").data["count"], 0)
        self.assertEqual(outsider.get(f"/api/v1/staff/tasks/{r.data['id']}/").status_code, 404)
        self.assertEqual(outsider.post(f"/api/v1/staff/tasks/{r.data['id']}/complete/", {}, format="json").status_code, 404)
        self.assertEqual(outsider.patch(f"/api/v1/staff/tasks/{r.data['id']}/", {"title": "x"}, format="json").status_code, 404)
        self.assertEqual(outsider.delete(f"/api/v1/staff/tasks/{r.data['id']}/").status_code, 404)
        # reassign
        moved = self.me.patch(f"/api/v1/staff/tasks/{r.data['id']}/", {"assignee": self.me_user.id}, format="json")
        self.assertEqual(moved.data["assignee"]["id"], self.me_user.id)

    def test_manager_sees_everything_with_scope_all(self):
        self.colleague.post("/api/v1/staff/tasks/", {"title": "Theirs"}, format="json")
        self.me.post("/api/v1/staff/tasks/", {"title": "Mine"}, format="json")
        self.assertEqual(self.manager.get("/api/v1/staff/tasks/").data["count"], 0)
        self.assertEqual(self.manager.get("/api/v1/staff/tasks/?scope=all").data["count"], 2)
        self.assertEqual(self.me.get("/api/v1/staff/tasks/?scope=all").data["count"], 1)  # an officer cannot widen the scope

    def test_validation_delete_and_denied(self):
        post = lambda **b: self.me.post("/api/v1/staff/tasks/", b, format="json")  # noqa: E731
        self.assertEqual(post().status_code, 400)
        self.assertEqual(post(title="x", due_date="soon").status_code, 400)
        self.assertEqual(post(title="x", assignee=999999).status_code, 400)
        self.assertEqual(post(title="x", assignee=make_user().id).status_code, 400)  # a client user cannot be assigned
        self.assertEqual(post(title="x", request="PQ-0").status_code, 400)
        self.assertEqual(post(title="x", company=999999).status_code, 400)
        t = post(title="Del").data["id"]
        self.assertEqual(self.me.delete(f"/api/v1/staff/tasks/{t}/").status_code, 204)
        self.assertEqual(StaffTask.objects.count(), 0)
        owner = make_user(role_company=(self.company, "owner"))
        self.assertEqual(client_for(owner, self.company).get("/api/v1/staff/tasks/").status_code, 403)
        self.assertEqual(client_for(None).get("/api/v1/staff/tasks/").status_code, 401)
        self.assertEqual(client_for(make_staff("finance")).get("/api/v1/staff/tasks/").status_code, 200)

    def test_only_creator_or_manager_deletes_assigned_task(self):
        t = self.me.post("/api/v1/staff/tasks/", {"title": "Mine", "assignee": self.colleague_user.id}, format="json").data["id"]
        self.assertEqual(self.colleague.delete(f"/api/v1/staff/tasks/{t}/").status_code, 403)
        self.assertEqual(self.manager.delete(f"/api/v1/staff/tasks/{t}/").status_code, 204)


class LifecycleTests(BaseAPITest):
    def setUp(self):
        from catalogue.models import LifecycleStage

        self.stage = LifecycleStage.objects.filter(kind="employee").first()
        self.stage_services = [i.service for i in self.stage.items.all() if i.service.active]
        self.company = make_company("Life Co")
        self.owner = make_user(role_company=(self.company, "owner"))
        self.hr = make_user(role_company=(self.company, "hr"))
        self.fin = make_user(role_company=(self.company, "finance"))
        for i in range(3):
            make_employee(self.company, f"E{i}", lifecycle_phase=self.stage.slug)
        make_employee(self.company, "Gone", lifecycle_phase=self.stage.slug, status="exited")
        self.officer = client_for(make_staff("officer"))
        self.senior = client_for(make_staff("senior_officer"))

    def stage_row(self, api, **qs):
        rows = api.get("/api/v1/staff/lifecycle/").data["stages"]
        return next(r for r in rows if r["id"] == self.stage.slug and r["kind"] == "employee")

    def test_counts_and_potential_revenue(self):
        from catalogue.services import version_on

        before = self.stage_row(self.officer)
        self.assertEqual((before["clients"], before["companies"]), (3, 1))
        self.assertEqual(before["potential_revenue_minor"], 3 * before["our_fee_per_client_minor"])
        if self.stage_services:
            set_fee(self.stage_services[0].slug, qar=200)
            fee = sum(v for v in (version_on(s).fee_minor for s in self.stage_services) if v is not None)
            after = self.stage_row(self.officer)
            self.assertEqual((after["our_fee_per_client_minor"], after["potential_revenue_minor"]), (fee, 3 * fee))
        self.assertIn("basis", before)

    def test_demo_companies_are_excluded_unless_asked(self):
        self.company.is_demo = True
        self.company.save()
        self.assertEqual(self.stage_row(self.officer)["clients"], 0)
        self.assertEqual(next(r for r in self.officer.get("/api/v1/staff/lifecycle/?include_demo=1").data["stages"] if r["id"] == self.stage.slug and r["kind"] == "employee")["clients"], 3)

    def test_company_stage_counts_companies_that_never_ordered(self):
        from catalogue.models import LifecycleStage

        cs = LifecycleStage.objects.filter(kind="company").first()
        rows = self.officer.get("/api/v1/staff/lifecycle/").data["stages"]
        row = next(r for r in rows if r["kind"] == "company" and r["id"] == cs.slug)
        self.assertEqual(row["prospects"], 1)  # this company has not ordered anything from the stage yet
        self.assertEqual(row["clients"], 0)

    def test_lifecycle_requires_staff(self):
        self.assertEqual(client_for(self.owner, self.company).get("/api/v1/staff/lifecycle/").status_code, 403)
        self.assertEqual(client_for(None).get("/api/v1/staff/lifecycle/").status_code, 401)

    def test_campaign_create_dry_run_send_once(self):
        body = {"kind": "employee", "stage": self.stage.slug, "title_en": "Renew early", "body_en": "Avoid penalties: renew now."}
        r = self.senior.post("/api/v1/staff/lifecycle/campaigns/", body, format="json")
        self.assertEqual(r.status_code, 201, r.data)
        cid = r.data["id"]
        self.assertEqual(self.officer.get("/api/v1/staff/lifecycle/campaigns/").data["count"], 1)
        dry = self.senior.post(f"/api/v1/staff/lifecycle/campaigns/{cid}/send/", {"dry_run": True}, format="json")
        self.assertEqual((dry.data["dry_run"], dry.data["recipients"], dry.data["companies"]), (True, 2, 1))  # owner and hr, not finance
        self.assertEqual(Notification.objects.count(), 0)
        sent = self.senior.post(f"/api/v1/staff/lifecycle/campaigns/{cid}/send/", {}, format="json")
        self.assertEqual(sent.data["recipients"], 2)
        self.assertEqual(Notification.objects.filter(user__in=[self.owner, self.hr], title_en="Renew early").count(), 2)
        self.assertFalse(Notification.objects.filter(user=self.fin).exists())
        self.assertEqual(LifecycleCampaign.objects.get(pk=cid).status, "sent")
        again = self.senior.post(f"/api/v1/staff/lifecycle/campaigns/{cid}/send/", {}, format="json")
        self.assertEqual((again.status_code, again.data["error"]["code"]), (409, "campaign_sent"))
        self.assertTrue(AuditLog.objects.filter(action="lifecycle.campaign_sent").exists())

    def test_campaign_validation_and_permissions(self):
        post = lambda api, **b: api.post("/api/v1/staff/lifecycle/campaigns/", b, format="json")  # noqa: E731
        good = {"kind": "employee", "stage": self.stage.slug, "title_en": "T", "body_en": "B"}
        self.assertEqual(post(self.senior, **{**good, "stage": "nope"}).status_code, 400)
        self.assertEqual(post(self.senior, **{**good, "body_en": ""}).status_code, 400)
        self.assertEqual(post(self.senior, **{**good, "service": "nope"}).status_code, 400)
        self.assertEqual(post(self.officer, **good).status_code, 403)  # officers read, seniors send
        cid = post(self.senior, **good).data["id"]
        self.assertEqual(self.officer.post(f"/api/v1/staff/lifecycle/campaigns/{cid}/send/", {}, format="json").status_code, 403)
        self.assertEqual(self.senior.post("/api/v1/staff/lifecycle/campaigns/99999/send/", {}, format="json").status_code, 404)
        owner = client_for(self.owner, self.company)
        self.assertEqual(owner.get("/api/v1/staff/lifecycle/campaigns/").status_code, 403)
        self.assertEqual(post(owner, **good).status_code, 403)


class UpsellDismissTests(BaseAPITest):
    def setUp(self):
        self.company = make_company("Big Co", plan="payg")
        for i in range(10):
            Employee.objects.create(company=self.company, name=f"E{i}")
        self.me = client_for(make_staff("senior_officer"))
        self.other = client_for(make_staff("senior_officer"))

    def keys(self, api, **qs):
        return [i["key"] for i in api.get("/api/v1/staff/upsell/", qs).data["items"]]

    def test_dismiss_is_per_staff_user_and_undoable(self):
        key = f"plan_upgrade:{self.company.id}"
        self.assertIn(key, self.keys(self.me))
        r = self.me.post("/api/v1/staff/upsell/dismiss/", {"key": key, "days": 7}, format="json")
        self.assertEqual((r.data["dismissed"], str(r.data["until"])), (True, str(today() + dt.timedelta(days=7))))
        self.assertNotIn(key, self.keys(self.me))
        self.assertIn(key, self.keys(self.other))  # a colleague still sees it
        shown = self.me.get("/api/v1/staff/upsell/?show_dismissed=1").data["items"]
        self.assertTrue(next(i for i in shown if i["key"] == key)["dismissed"])
        self.me.delete("/api/v1/staff/upsell/dismiss/", {"key": key}, format="json")
        self.assertIn(key, self.keys(self.me))

    def test_snooze_expires_and_validation(self):
        from staffops.models import UpsellDismissal

        key = f"plan_upgrade:{self.company.id}"
        self.me.post("/api/v1/staff/upsell/dismiss/", {"key": key, "days": 1}, format="json")
        UpsellDismissal.objects.update(until=today() - dt.timedelta(days=1))
        self.assertIn(key, self.keys(self.me))
        self.assertEqual(self.me.post("/api/v1/staff/upsell/dismiss/", {}, format="json").status_code, 400)
        self.assertEqual(self.me.post("/api/v1/staff/upsell/dismiss/", {"key": key, "days": 0}, format="json").status_code, 400)
        self.assertEqual(client_for(make_staff("officer")).post("/api/v1/staff/upsell/dismiss/", {"key": key}, format="json").status_code, 403)
        owner = make_user(role_company=(self.company, "owner"))
        self.assertEqual(client_for(owner, self.company).post("/api/v1/staff/upsell/dismiss/", {"key": key}, format="json").status_code, 403)
