import datetime as dt

from django.core.files.uploadedfile import SimpleUploadedFile

from audit.models import AuditLog
from billing import services as billing
from catalogue.models import DocumentType
from core.testing import (BaseAPITest, client_for, make_company, make_employee, make_individual, make_request_for, make_staff, make_user, png_bytes, set_fee, verified_gov_fee)
from core.utils import today
from documents import services as docs
from partners.models import Commission, ContactInquiry, Partner
from requests_app import services as rs


class PublicEndpointTests(BaseAPITest):
    def setUp(self):
        self.company = make_company("Track Co", contact_phone="+97455551234", contact_email="boss@trackco.example")
        self.owner = make_user(role_company=(self.company, "owner"))
        set_fee("hc-renew")
        self.req = make_request_for(self.company, user=self.owner, slug="hc-renew")

    def test_track_by_reference_and_last_digits_or_email_reveals_no_personal_data(self):
        api = client_for(None)
        r = api.post("/api/v1/public/track/", {"reference": self.req.ref.lower(), "contact": "1234"}, format="json")
        self.assertEqual(r.status_code, 200, r.data)
        self.assertEqual(r.data["stage"], 1)
        self.assertEqual(len(r.data["stages"]), 6)
        self.assertNotIn("Track Co", str(r.data))
        self.assertEqual(api.post("/api/v1/public/track/", {"reference": self.req.ref, "contact": "boss@trackco.example"}, format="json").status_code, 200)
        for bad in ({"reference": self.req.ref, "contact": "9999"}, {"reference": "PQ-1", "contact": "1234"}, {"reference": self.req.ref, "contact": "other@x.com"}):
            r = api.post("/api/v1/public/track/", bad, format="json")
            self.assertEqual((r.status_code, r.data["error"]["code"]), (404, "not_found"))  # same answer: no enumeration
        self.assertEqual(api.post("/api/v1/public/track/", {"reference": self.req.ref}, format="json").status_code, 400)

    def test_contact_form_validates_and_stores(self):
        api = client_for(None)
        r = api.post("/api/v1/public/contact/", {"name": "", "message": ""}, format="json")
        self.assertEqual(r.status_code, 400)
        self.assertEqual(set(r.data["error"]["fields"]), {"name", "message", "email"})
        ok = api.post("/api/v1/public/contact/", {"name": "Sara", "phone": "55550000", "message": "I need a quote"}, format="json")
        self.assertEqual(ok.status_code, 201)
        self.assertEqual(ContactInquiry.objects.get().phone, "+97455550000")

    def test_partner_referral_signup_and_commission_on_our_fee_only(self):
        Partner.objects.create(name="Dana Accounting", code="dana", status="invited", commission_pct=10)
        self.assertEqual(client_for(None).get("/api/v1/public/partners/dana/").data["name"]["en"], "Dana Accounting")
        self.assertEqual(client_for(None).get("/api/v1/public/partners/nope/").status_code, 404)
        r = client_for(None).post("/api/v1/auth/register/company/", {"full_name": "Referred Owner", "email": "ref@example.com", "password": "Str0ng-Pass!word", "company_name": "Referred Co",
                                                                      "partner_code": "dana"}, format="json")
        self.assertEqual(r.status_code, 201)
        from clients.models import Company

        co = Company.objects.get(name="Referred Co")
        self.assertEqual(co.referred_by.code, "dana")
        owner = co.memberships.get().user
        verified_gov_fee("hc-renew", 100)
        req = make_request_for(co, user=owner, slug="hc-renew")
        inv = req.invoices.get()
        billing.wallet_credit(billing.ensure_wallet(company=co), 100000, "x", "k1")
        billing.pay_invoice(inv, "wallet", owner, "pay-1")
        c = Commission.objects.get()
        self.assertEqual(c.amount_minor, 1000)  # 10% of the 100.00 QAR service fee, not of the government fee
        staff = client_for(make_staff("manager"))
        self.assertEqual(staff.get("/api/v1/staff/partners/").data["results"][0]["earned_minor"], 1000)
        staff.post(f"/api/v1/staff/commissions/{c.id}/pay/")
        c.refresh_from_db()
        self.assertEqual(c.status, "paid")


class ReportsTests(BaseAPITest):
    def setUp(self):
        self.company = make_company()
        self.owner = make_user(role_company=(self.company, "owner"))
        self.emp = make_employee(self.company, "Maria")
        set_fee("hc-renew", qar=100)
        verified_gov_fee("hc-renew", 100)
        self.req = make_request_for(self.company, user=self.owner, slug="hc-renew", employee=self.emp)
        self.api = client_for(self.owner, self.company)

    def test_client_reports_and_csv(self):
        r = self.api.get("/api/v1/reports/compliance/")
        self.assertEqual(r.status_code, 200)
        self.assertIn("score", r.data)
        csv = self.api.get("/api/v1/reports/cost-per-employee/?format=csv")
        self.assertEqual(csv.status_code, 200)
        self.assertIn("text/csv", csv["Content-Type"])
        self.assertIn("Maria", csv.content.decode("utf-8-sig"))
        data = self.api.get("/api/v1/reports/cost-per-employee/").data
        self.assertEqual(data["employees"][0]["total_minor"], 20000)
        self.assertEqual(self.api.get("/api/v1/reports/requests-per-month/").data["months"][0]["requests"], 1)
        self.assertEqual(self.api.get("/api/v1/reports/compliance/?month=2026-13").status_code, 400)

    def test_reports_follow_roles_and_tenancy(self):
        emp_user = make_user(role_company=(self.company, "employee"))
        self.assertEqual(client_for(emp_user, self.company).get("/api/v1/reports/cost-per-employee/").status_code, 403)
        other = make_company("Other")
        o = client_for(make_user(role_company=(other, "owner")), other)
        self.assertEqual(o.get("/api/v1/reports/cost-per-employee/").data["employees"], [])

    def test_staff_reports_revenue_sla_satisfaction_funnel(self):
        billing.wallet_credit(billing.ensure_wallet(company=self.company), 100000, "x", "k")
        billing.pay_invoice(self.req.invoices.get(), "wallet", self.owner, "p")
        fin = client_for(make_staff("finance"))
        rev = fin.get("/api/v1/staff/reports/revenue/").data
        self.assertEqual(rev["months"][0]["fee_minor"], 10000)
        self.assertEqual(rev["months"][0]["gov_fee_minor"], 10000)
        mgr = client_for(make_staff("manager"))
        self.assertIn("officers", mgr.get("/api/v1/staff/reports/sla/").data)
        self.assertEqual(mgr.get("/api/v1/staff/reports/satisfaction/").data["count"], 0)
        self.assertEqual(mgr.get("/api/v1/staff/reports/funnel/").data["companies_paid"], 1)
        self.assertEqual(client_for(make_staff("officer")).get("/api/v1/staff/reports/revenue/").status_code, 403)
        self.assertEqual(self.api.get("/api/v1/staff/reports/revenue/").status_code, 403)


class StaffOpsTests(BaseAPITest):
    def setUp(self):
        self.company = make_company("Big Co", plan="payg")
        for i in range(10):
            make_employee(self.company, f"E{i}")
        self.owner = make_user(role_company=(self.company, "owner"))
        self.senior = client_for(make_staff("senior_officer"))

    def test_company_list_360_and_bulk_assign(self):
        r = self.senior.get("/api/v1/staff/companies/?q=big")
        self.assertEqual(r.data["results"][0]["employees"], 10)
        r360 = self.senior.get(f"/api/v1/staff/companies/{self.company.id}/")
        self.assertEqual(len(r360.data["employees"]), 10)
        self.assertIn("compliance", r360.data)
        officer = make_staff("officer")
        self.assertEqual(self.senior.post("/api/v1/staff/companies/bulk-assign/", {"officer": officer.id, "companies": [self.company.id]}, format="json").data["assigned"], 1)
        self.assertEqual(self.senior.patch(f"/api/v1/staff/companies/{self.company.id}/", {"plan": "business-care"}, format="json").status_code, 200)
        self.assertEqual(client_for(self.owner, self.company).get("/api/v1/staff/companies/").status_code, 403)

    def test_upsell_workload_and_audit_search(self):
        up = self.senior.get("/api/v1/staff/upsell/").data
        self.assertIn("plan_upgrade", [i["type"] for i in up["items"]])
        make_request_for(self.company, user=self.owner, slug="hc-renew")
        wl = self.senior.get("/api/v1/staff/workload/").data
        self.assertTrue(all("capacity" in w for w in wl))
        admin = client_for(make_staff("admin"))
        res = admin.get("/api/v1/staff/audit/?action=request.created")
        self.assertEqual(res.data["count"], 1)
        self.assertEqual(res.data["results"][0]["entity_type"], "Request")
        self.assertEqual(client_for(make_staff("officer")).get("/api/v1/staff/audit/").status_code, 403)
        self.assertIn("text/csv", admin.get("/api/v1/staff/audit/?format=csv")["Content-Type"])

    def test_saved_views_canned_replies_and_staff_user_admin(self):
        officer = client_for(make_staff("officer"))
        self.assertEqual(officer.post("/api/v1/staff/saved-views/", {"name": "My late ones", "filters": {"breached": 1}}, format="json").status_code, 201)
        self.assertEqual(officer.get("/api/v1/staff/saved-views/").data[0]["name"], "My late ones")
        canned = officer.get("/api/v1/staff/canned-replies/").data
        self.assertEqual(len(canned), 7)
        self.assertTrue(canned[0]["body"]["ar"])
        admin = client_for(make_staff("admin"))
        self.assertEqual(admin.post("/api/v1/staff/users/", {"email": "new.officer@proqatar.example", "password": "Str0ng-Pass!word", "full_name": "New", "role": "officer"}, format="json").status_code, 201)
        self.assertEqual(admin.post("/api/v1/staff/users/", {"email": "x@proqatar.example", "password": "123", "full_name": "X", "role": "officer"}, format="json").status_code, 400)
        self.assertEqual(officer.post("/api/v1/staff/users/", {}, format="json").status_code, 403)

    def test_employee_csv_import_and_lifecycle(self):
        api = client_for(self.owner, self.company)
        csv = "name,nationality,job_title,qid_number\nNew Hire,India,Driver,28400000001\n,India,x,y\nE1,India,Dup,\n"
        r = api.post("/api/v1/employees/import/", {"csv": csv}, format="json")
        self.assertEqual((r.data["created"], len(r.data["errors"])), (2, 1))
        dry = api.post("/api/v1/employees/import/", {"csv": "name\nZed", "dry_run": True}, format="json")
        self.assertEqual(dry.data["created"], 1)
        from clients.models import Employee

        self.assertFalse(Employee.objects.filter(name="Zed").exists())
        emp = Employee.objects.get(name="New Hire")
        d = api.get(f"/api/v1/employees/{emp.id}/").data
        self.assertIn("lifecycle", d)
        self.assertTrue(d["lifecycle"]["next_services"])

    def test_family_members_for_individuals(self):
        person = make_individual()
        api = client_for(person.user)
        r = api.post("/api/v1/individual/family/", {"name": "Spouse", "relation": "spouse", "date_of_birth": "1990-01-02"}, format="json")
        self.assertEqual(r.status_code, 201)
        self.assertEqual(api.get("/api/v1/individual/family/").data[0]["name"]["en"], "Spouse")
        self.assertEqual(api.post("/api/v1/individual/family/", {"name": "x"}, format="json").status_code, 400)
        other = client_for(make_individual().user)
        self.assertEqual(other.get(f"/api/v1/individual/family/{r.data['id']}/").status_code, 404)
