import datetime as dt

from audit.models import AuditLog
from clients.models import Company, ComplianceSnapshot
from clients.services import compliance_history, record_snapshot, refresh_compliance, snapshot_all
from core.testing import BaseAPITest, client_for, make_company, make_individual, make_staff, make_user
from core.utils import today


class StaffCreateCompanyTests(BaseAPITest):
    def setUp(self):
        self.senior = client_for(make_staff("senior_officer"))

    def test_senior_officer_creates_a_company(self):
        officer = make_staff("officer")
        r = self.senior.post("/api/v1/staff/companies/", {"name": "New Co", "name_ar": "شركة جديدة", "cr_no": "CR-1001", "plan": "business-care", "assigned_officer": officer.id}, format="json")
        self.assertEqual(r.status_code, 201, r.data)
        c = Company.objects.get(pk=r.data["id"])
        self.assertEqual((c.name, c.name_ar, c.cr_no, c.plan, c.assigned_officer_id, c.is_demo), ("New Co", "شركة جديدة", "CR-1001", "business-care", officer.id, False))
        self.assertTrue(AuditLog.objects.filter(action="company.staff_created", company=c).exists())
        self.assertEqual(self.senior.get("/api/v1/staff/companies/?q=New").data["count"], 1)

    def test_validation(self):
        def post(**b):
            return self.senior.post("/api/v1/staff/companies/", b, format="json")

        self.assertEqual(post().status_code, 400)
        self.assertEqual(post(name="X", plan="gold").status_code, 400)
        self.assertEqual(post(name="X", assigned_officer=999999).status_code, 400)
        self.assertEqual(post(name="X", cr_no="bad cr!").status_code, 400)
        self.assertEqual(post(name="X", assigned_officer=make_user().id).status_code, 400)  # a client, not a staff member
        self.assertEqual(Company.objects.count(), 0)

    def test_duplicate_cr_number_is_a_conflict(self):
        self.senior.post("/api/v1/staff/companies/", {"name": "A", "cr_no": "CR-7"}, format="json")
        r = self.senior.post("/api/v1/staff/companies/", {"name": "B", "cr_no": "cr-7"}, format="json")
        self.assertEqual(r.status_code, 409)

    def test_officer_and_client_are_denied(self):
        self.assertEqual(client_for(make_staff("officer")).post("/api/v1/staff/companies/", {"name": "N"}, format="json").status_code, 403)
        company = make_company()
        owner = make_user(role_company=(company, "owner"))
        self.assertEqual(client_for(owner, company).post("/api/v1/staff/companies/", {"name": "N"}, format="json").status_code, 403)
        self.assertEqual(Company.objects.count(), 1)


class ComplianceHistoryTests(BaseAPITest):
    def setUp(self):
        self.company = make_company()
        self.owner = make_user(role_company=(self.company, "owner"))
        self.api = client_for(self.owner, self.company)

    def test_history_has_recorded_points_and_todays_live_score(self):
        ComplianceSnapshot.objects.create(company=self.company, on=today() - dt.timedelta(days=10), score=60, counts={"missing": 4})
        ComplianceSnapshot.objects.create(company=self.company, on=today() - dt.timedelta(days=3), score=70, counts={})
        r = self.api.get("/api/v1/compliance/history/?days=30")
        self.assertEqual(r.status_code, 200, r.data)
        self.assertEqual([p["score"] for p in r.data["points"][:2]], [60, 70])
        self.assertEqual(r.data["points"][-1]["score"], r.data["current"]["score"])
        self.assertEqual(r.data["source"], "snapshots")
        self.assertTrue(r.data["enough_history"])

    def test_refresh_records_one_snapshot_per_day(self):
        refresh_compliance(self.company)
        refresh_compliance(self.company)
        self.assertEqual(ComplianceSnapshot.objects.filter(company=self.company).count(), 1)
        self.assertGreaterEqual(snapshot_all()["snapshots"], 1)
        self.assertEqual(ComplianceSnapshot.objects.filter(company=self.company).count(), 1)

    def test_no_history_is_not_invented(self):
        r = self.api.get("/api/v1/compliance/history/")
        self.assertEqual(len(r.data["points"]), 1)
        self.assertFalse(r.data["enough_history"])
        self.assertIsNone(r.data["first_recorded"])

    def test_tenancy_and_individuals(self):
        other = make_company("Other")
        ComplianceSnapshot.objects.create(company=other, on=today() - dt.timedelta(days=2), score=10)
        self.assertEqual(len(self.api.get("/api/v1/compliance/history/").data["points"]), 1)
        person = make_individual()
        record_snapshot({"score": 55, "counts": {}}, individual=person, on=today() - dt.timedelta(days=1))
        self.assertEqual(client_for(person.user).get("/api/v1/compliance/history/").data["points"][0]["score"], 55)
        self.assertEqual(client_for(make_staff("officer")).get("/api/v1/compliance/history/").status_code, 403)

    def test_staff_can_read_a_company_history(self):
        officer = client_for(make_staff("officer"))
        self.assertEqual(officer.get(f"/api/v1/staff/companies/{self.company.id}/compliance-history/").status_code, 200)
        self.assertEqual(officer.get("/api/v1/staff/companies/99999/compliance-history/").status_code, 404)
        self.assertEqual(self.api.get(f"/api/v1/staff/companies/{self.company.id}/compliance-history/").status_code, 403)

    def test_days_must_be_a_number_and_are_clamped(self):
        self.assertEqual(self.api.get("/api/v1/compliance/history/?days=abc").status_code, 400)
        self.assertEqual(compliance_history(company=self.company, days=5)["days"], 7)
