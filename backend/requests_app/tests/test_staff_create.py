from audit.models import AuditLog
from clients.models import FamilyMember
from core.testing import BaseAPITest, client_for, make_company, make_employee, make_individual, make_staff, make_user, set_fee
from requests_app.models import Request


class StaffCreatesRequestTests(BaseAPITest):
    def setUp(self):
        set_fee("hc-renew", "rp-renew")
        self.company = make_company("Client Co")
        self.other = make_company("Other Co")
        self.owner = make_user(role_company=(self.company, "owner"))
        self.emp = make_employee(self.company, "Rahim")
        self.other_emp = make_employee(self.other, "Stranger")
        self.officer = client_for(make_staff("officer"))

    def test_staff_opens_request_for_company_with_its_employees(self):
        r = self.officer.post("/api/v1/requests/", {"company": self.company.id, "service": "hc-renew", "employee_ids": [self.emp.id]}, format="json")
        self.assertEqual(r.status_code, 201, r.data)
        self.assertEqual(r.data["owner"], {"type": "company", "id": self.company.id, "name": "Client Co"})
        req = Request.objects.get(ref=r.data["ref"])
        self.assertEqual(req.company_id, self.company.id)
        self.assertEqual([s.employee_id for s in req.subjects.all()], [self.emp.id])
        self.assertTrue(req.invoices.exists())
        log = AuditLog.objects.get(action="request.created_on_behalf")
        self.assertEqual((log.company_id, log.metadata["ref"], log.actor_kind), (self.company.id, req.ref, "staff"))
        mine = client_for(self.owner, self.company).get("/api/v1/requests/")
        self.assertEqual([x["ref"] for x in mine.data["results"]], [req.ref])

    def test_employee_of_another_company_is_rejected(self):
        r = self.officer.post("/api/v1/requests/", {"company": self.company.id, "service": "hc-renew", "employee_ids": [self.other_emp.id]}, format="json")
        self.assertEqual(r.status_code, 400)
        self.assertIn("employee_ids", r.data["error"]["fields"])
        self.assertEqual(Request.objects.count(), 0)

    def test_staff_opens_request_for_individual_with_family(self):
        person = make_individual()
        fam = FamilyMember.objects.create(individual=person, name="Child", relation="child")
        r = self.officer.post("/api/v1/requests/", {"individual": person.id, "service": "hc-renew", "family_ids": [fam.id]}, format="json")
        self.assertEqual(r.status_code, 201, r.data)
        self.assertEqual(r.data["owner"]["type"], "individual")
        other = make_individual()
        bad = self.officer.post("/api/v1/requests/", {"individual": other.id, "service": "hc-renew", "family_ids": [fam.id]}, format="json")
        self.assertEqual(bad.status_code, 400)

    def test_owner_is_required_and_exclusive(self):
        self.assertEqual(self.officer.post("/api/v1/requests/", {"service": "hc-renew"}, format="json").status_code, 400)
        both = self.officer.post("/api/v1/requests/", {"service": "hc-renew", "company": self.company.id, "individual": make_individual().id}, format="json")
        self.assertEqual(both.status_code, 400)
        self.assertEqual(self.officer.post("/api/v1/requests/", {"service": "hc-renew", "company": 99999}, format="json").status_code, 400)

    def test_finance_staff_without_the_permission_is_denied(self):
        fin = client_for(make_staff("finance"))
        r = fin.post("/api/v1/requests/", {"company": self.company.id, "service": "hc-renew"}, format="json")
        self.assertEqual(r.status_code, 403)
        self.assertEqual(Request.objects.count(), 0)

    def test_client_cannot_use_company_field_to_reach_another_tenant(self):
        api = client_for(self.owner, self.company)
        r = api.post("/api/v1/requests/", {"company": self.other.id, "service": "hc-renew"}, format="json")
        self.assertEqual(r.status_code, 201)
        self.assertEqual(r.data["owner"]["id"], self.company.id)  # the company field in the body is ignored for clients
        manager = client_for(make_user(role_company=(self.company, "manager")), self.company)
        self.assertEqual(manager.post("/api/v1/requests/", {"service": "hc-renew"}, format="json").status_code, 403)

    def test_service_without_fee_still_needs_a_quote_for_staff(self):
        r = self.officer.post("/api/v1/requests/", {"company": self.company.id, "service": "cr-llc"}, format="json")
        self.assertEqual(r.status_code, 409)
        self.assertEqual(r.data["error"]["code"], "quote_required")
