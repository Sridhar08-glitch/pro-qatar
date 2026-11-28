import datetime as dt

from django.core.files.uploadedfile import SimpleUploadedFile
from django.utils import timezone

from billing import services as billing
from catalogue import services as cat
from catalogue.models import Bundle, Service
from core.errors import APIError
from core.testing import (BaseAPITest, client_for, make_company, make_employee, make_individual, make_request_for, make_staff, make_user, png_bytes, set_fee, verified_gov_fee)
from documents import services as docs
from requests_app import services as rs
from requests_app.models import Request


def png():
    return SimpleUploadedFile("d.png", png_bytes(), "image/png")


def approve_all(req, officer):
    for slot in req.document_requests.filter(status__in=["requested", "rejected"]):
        docs.submit_files(slot, [png()], user=req.created_by)
        docs.review(slot, officer, "approved")


def pay(req):
    wallet = billing.ensure_wallet(company=req.company) if req.company_id else billing.ensure_wallet(individual=req.individual)
    for inv in req.invoices.filter(status="unpaid"):
        billing.wallet_credit(wallet, inv.total_minor, "t", f"t-{inv.pk}")
        billing.pay_invoice(inv, "wallet", req.created_by, f"p-{inv.pk}")


class CreationTests(BaseAPITest):
    def setUp(self):
        self.company = make_company()
        self.owner = make_user(role_company=(self.company, "owner"))
        self.api = client_for(self.owner, self.company)

    def test_service_without_our_fee_cannot_be_ordered_online(self):
        r = self.api.post("/api/v1/requests/", {"service": "cr-llc"}, format="json")
        self.assertEqual(r.status_code, 409)
        self.assertEqual(r.data["error"]["code"], "quote_required")
        self.assertEqual(Request.objects.count(), 0)

    def test_reference_numbers_sequential_and_unique(self):
        set_fee("hc-renew")
        refs = [self.api.post("/api/v1/requests/", {"service": "hc-renew"}, format="json").data["ref"] for _ in range(3)]
        nums = [int(r.split("-")[1]) for r in refs]
        self.assertEqual(nums, list(range(nums[0], nums[0] + 3)))
        self.assertTrue(refs[0].startswith("PQ-"))

    def test_request_records_requirement_version_and_new_versions_apply_to_new_requests(self):
        set_fee("hc-renew")
        first = make_request_for(self.company, user=self.owner, slug="hc-renew")
        v1 = first.service_version
        cat.create_version(Service.objects.get(slug="hc-renew"), add_documents=[{"document_type": "photo"}])
        second = make_request_for(self.company, user=self.owner, slug="hc-renew")
        self.assertEqual(first.service_version_id, v1.id)
        self.assertGreater(second.service_version.number, v1.number)
        self.assertIn("photo", [d.document_type.code for d in second.document_requests.all()])
        self.assertNotIn("photo", [d.document_type.code for d in first.document_requests.all()])

    def test_audience_rules_and_inactive_services(self):
        set_fee("family-visa", "hc-renew", "noc")
        r = self.api.post("/api/v1/requests/", {"service": "family-visa"}, format="json")  # individuals only
        self.assertEqual((r.status_code, r.data["error"]["code"]), (409, "service_not_for_audience"))
        r = self.api.post("/api/v1/requests/", {"service": "noc"}, format="json")  # discontinued
        self.assertEqual(r.data["error"]["code"], "service_unavailable")

    def test_bulk_renewal_one_request_one_invoice(self):
        set_fee("rp-renew", qar=250)
        emps = [make_employee(self.company, f"E{i}") for i in range(3)]
        r = self.api.post("/api/v1/requests/", {"service": "rp-renew", "employee_ids": [e.id for e in emps]}, format="json")
        self.assertEqual(r.status_code, 201, r.data)
        req = Request.objects.get(ref=r.data["ref"])
        self.assertEqual(req.subjects.count(), 3)
        self.assertEqual(req.invoices.count(), 1)
        self.assertEqual(req.fee_minor, 3 * 25000)
        self.assertEqual(req.discount_minor, 7500)
        self.assertEqual(req.document_requests.filter(document_type__code="passport").count(), 3)  # one per person

    def test_bundle_creates_one_request_with_items_one_invoice(self):
        for item in Bundle.objects.get(slug="renew-emp").items.all():
            set_fee(item.service.slug, qar=100)
        Bundle.objects.filter(slug="renew-emp").update(discount_pct=10)
        emp = make_employee(self.company)
        r = self.api.post("/api/v1/requests/", {"bundle": "renew-emp", "employee_ids": [emp.id]}, format="json")
        self.assertEqual(r.status_code, 201, r.data)
        req = Request.objects.get(ref=r.data["ref"])
        self.assertEqual(req.items.count(), 3)
        self.assertEqual(req.invoices.count(), 1)
        self.assertEqual(req.discount_minor, 3000)
        self.assertEqual(r.data["progress"], round(100 / 6))

    def test_approval_above_threshold_by_manager(self):
        set_fee("cl-renew", qar=5000)
        hr = make_user(role_company=(self.company, "hr"))
        mgr = make_user(role_company=(self.company, "manager"))
        r = client_for(hr, self.company).post("/api/v1/requests/", {"service": "cl-renew"}, format="json")
        self.assertEqual(r.status_code, 201, r.data)
        self.assertEqual(r.data["approval"]["status"], "pending")
        self.assertEqual(r.data["status"], "on-hold")
        officer = make_staff("officer")
        req = Request.objects.get(ref=r.data["ref"])
        with self.assertRaises(APIError) as e:
            rs.transition(req, by=officer, to_stage=2)
        self.assertEqual(e.exception.code, "approval_pending")
        self.assertEqual(client_for(hr, self.company).post(f"/api/v1/requests/{req.ref}/approve/").status_code, 403)  # HR cannot approve
        ok = client_for(mgr, self.company).post(f"/api/v1/requests/{req.ref}/approve/", {"note": "go"}, format="json")
        self.assertEqual(ok.status_code, 200, ok.data)
        req.refresh_from_db()
        self.assertEqual((req.approval_status, req.status != "on-hold"), ("approved", True))
        rs.transition(req, by=officer, to_stage=2)

    def test_individual_request_and_audience(self):
        person = make_individual()
        set_fee("hc-renew")
        r = client_for(person.user).post("/api/v1/requests/", {"service": "hc-renew"}, format="json")
        self.assertEqual(r.status_code, 201)
        self.assertEqual(r.data["owner"]["type"], "individual")


class WorkflowRuleTests(BaseAPITest):
    def setUp(self):
        self.company = make_company()
        self.owner = make_user(role_company=(self.company, "owner"))
        self.officer = make_staff("officer")
        set_fee("hc-renew")
        verified_gov_fee("hc-renew", 100)
        self.req = make_request_for(self.company, user=self.owner, slug="hc-renew", employee=make_employee(self.company))

    def test_full_lifecycle_with_rules(self):
        with self.assertRaises(APIError) as e:
            rs.transition(self.req, by=self.officer, to_stage=3)
        self.assertEqual(e.exception.code, "documents_not_approved")
        approve_all(self.req, self.officer)
        with self.assertRaises(APIError) as e:
            rs.transition(self.req, by=self.officer, to_stage=3)
        self.assertEqual(e.exception.code, "payment_required")
        pay(self.req)
        for stage, status in ((3, "in-progress"), (4, "waiting"), (5, "ready")):
            rs.transition(self.req, by=self.officer, to_stage=stage)
            self.req.refresh_from_db()
            self.assertEqual(self.req.status, status)
        # the invoice has a government fee line? close needs receipts only when there is one
        from billing.models import InvoiceLine

        gov = InvoiceLine.objects.filter(invoice__request=self.req, kind="gov_fee", amount_minor__gt=0)
        self.assertTrue(gov.exists())
        if True:
            with self.assertRaises(APIError) as e:
                rs.transition(self.req, by=self.officer, to_stage=6)
            self.assertEqual(e.exception.code, "receipt_required")
            from documents.uploads import store_upload

            for line in gov:
                billing.attach_receipt(line, store_upload(png(), purpose="receipt"), line.amount_minor, self.officer)
        rs.transition(self.req, by=self.officer, to_stage=6)
        self.req.refresh_from_db()
        self.assertEqual(self.req.status, "done")
        self.assertIsNotNone(self.req.closed_at)
        self.assertEqual(self.req.history.filter(kind="stage").count(), 4)
        with self.assertRaises(APIError):
            rs.transition(self.req, by=self.officer, to_stage=5)  # closed requests are final

    def test_client_cannot_use_staff_endpoints_and_stage_validation(self):
        self.assertEqual(client_for(self.owner, self.company).post(f"/api/v1/staff/requests/{self.req.ref}/transition/", {"stage": 2}, format="json").status_code, 403)
        staff = client_for(self.officer)
        self.assertEqual(staff.post(f"/api/v1/staff/requests/{self.req.ref}/transition/", {"stage": 9}, format="json").status_code, 400)
        self.assertEqual(staff.post(f"/api/v1/staff/requests/{self.req.ref}/transition/", {"stage": 2}, format="json").status_code, 200)

    def test_credit_plan_pays_before_closing_not_before_submission(self):
        self.company.plan = "business-care"
        self.company.save()
        approve_all(self.req, self.officer)
        rs.transition(self.req, by=self.officer, to_stage=3)  # allowed unpaid
        rs.transition(self.req, by=self.officer, to_stage=5)
        with self.assertRaises(APIError) as e:
            rs.transition(self.req, by=self.officer, to_stage=6)
        self.assertEqual(e.exception.code, "payment_required")

    def test_bulk_status_assign_escalate_priority_and_notes(self):
        other = make_request_for(self.company, user=self.owner, slug="hc-renew")
        senior = client_for(make_staff("senior_officer"))
        r = senior.post("/api/v1/staff/requests/bulk/status/", {"refs": [self.req.ref, other.ref], "stage": 2}, format="json")
        self.assertEqual(sorted(r.data["updated"]), sorted([self.req.ref, other.ref]))
        # an officer cannot bulk update or reassign
        self.assertEqual(client_for(self.officer).post("/api/v1/staff/requests/bulk/status/", {"refs": [self.req.ref], "stage": 2}, format="json").status_code, 403)
        new = make_staff("officer")
        self.assertEqual(senior.post("/api/v1/staff/requests/bulk/assign/", {"refs": [self.req.ref], "officer": new.id}, format="json").data["assigned"], 1)
        self.assertEqual(senior.post(f"/api/v1/staff/requests/{self.req.ref}/escalate/", {"note": "stuck at authority"}, format="json").data["priority"], "urgent")
        self.assertEqual(client_for(new).post(f"/api/v1/staff/requests/{self.req.ref}/notes/", {"body": "called the ministry", "internal": True, "minutes": 15}, format="json").status_code, 201)
        self.req.refresh_from_db()
        self.assertEqual(self.req.time_spent_minutes, 15)

    def test_stuck_detection_and_sla_breach_flag(self):
        Request.objects.filter(pk=self.req.pk).update(stage_entered_at=timezone.now() - dt.timedelta(days=5), status="in-progress", stage=2)
        self.assertIn(self.req.pk, list(rs.stuck_requests().values_list("pk", flat=True)))
        Request.objects.filter(pk=self.req.pk).update(sla_due_date=dt.date.today() - dt.timedelta(days=1))
        self.req.refresh_from_db()
        self.assertTrue(self.req.sla_breached)
        q = client_for(self.officer).get("/api/v1/staff/requests/?breached=1")
        self.assertEqual([r["ref"] for r in q.data["results"]], [self.req.ref])
        self.assertEqual(client_for(self.officer).get("/api/v1/staff/requests/stuck/").data["count"], 1)
        board = client_for(self.officer).get("/api/v1/staff/requests/?group=stage").data
        self.assertEqual(board["counts"]["2"] if "2" in board["counts"] else board["counts"][2], 1)

    def test_messages_thread_with_attachment_and_rating_and_delivery(self):
        api = client_for(self.owner, self.company)
        r = api.post(f"/api/v1/requests/{self.req.ref}/messages/", {"body": "hello", "files": [png()]}, format="multipart")
        self.assertEqual(r.status_code, 201, r.data)
        self.assertEqual(len(r.data["attachments"]), 1)
        self.assertEqual(api.post(f"/api/v1/requests/{self.req.ref}/rate/", {"stars": 5}, format="json").status_code, 409)  # not completed yet
        Request.objects.filter(pk=self.req.pk).update(status="done", stage=6)
        self.assertEqual(api.post(f"/api/v1/requests/{self.req.ref}/rate/", {"stars": 5, "comment": "great"}, format="json").status_code, 200)
        self.assertEqual(api.post(f"/api/v1/requests/{self.req.ref}/rate/", {"stars": 4}, format="json").status_code, 409)
        staff = client_for(self.officer)
        d = staff.put(f"/api/v1/staff/requests/{self.req.ref}/delivery/", {"status": "out", "courier_name": "Courier", "courier_phone": "+97455550000"}, format="json")
        self.assertEqual(d.status_code, 200)
        self.assertEqual(api.get(f"/api/v1/requests/{self.req.ref}/").data["delivery"]["status"], "out")

    def test_reopen_open_request_under_new_version(self):
        v2 = cat.create_version(Service.objects.get(slug="hc-renew"), add_documents=[{"document_type": "photo"}])
        senior = client_for(make_staff("senior_officer"))
        r = senior.post(f"/api/v1/staff/requests/{self.req.ref}/reopen-under-version/", {"version": v2.number}, format="json")
        self.assertEqual(r.status_code, 200, r.data)
        self.assertEqual(r.data["version"], v2.number)
        self.assertTrue(self.req.document_requests.filter(document_type__code="photo").exists())
