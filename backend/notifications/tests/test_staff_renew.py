import datetime as dt

from django.core.files.uploadedfile import SimpleUploadedFile

from audit.models import AuditLog
from catalogue.models import DocumentType
from core.testing import BaseAPITest, client_for, make_company, make_employee, make_individual, make_staff, make_user, png_bytes, set_fee
from core.utils import today
from documents import services as docs
from requests_app.models import Request


def add_doc(code, days, **owner):
    d, _ = docs.vault_upload(SimpleUploadedFile("d.png", png_bytes(), "image/png"), DocumentType.objects.get(code=code), **owner)
    d.expiry_date, d.expiry_confirmed = today() + dt.timedelta(days=days), True
    d.save()
    return d


class StaffRenewTests(BaseAPITest):
    def setUp(self):
        set_fee("hc-renew")
        self.company = make_company("Renew Co")
        self.owner = make_user(role_company=(self.company, "owner"))
        self.emp = make_employee(self.company, "Rahim")
        self.doc = add_doc("health-card", 20, employee=self.emp, user=self.owner)
        self.officer = client_for(make_staff("officer"))

    def test_staff_renews_for_the_documents_company(self):
        r = self.officer.post(f"/api/v1/expiry/{self.doc.id}/renew/")
        self.assertEqual(r.status_code, 201, r.data)
        self.assertEqual((r.data["owner"]["type"], r.data["owner"]["id"], r.data["service"]["id"]), ("company", self.company.id, "hc-renew"))
        req = Request.objects.get(ref=r.data["ref"])
        self.assertEqual((req.renewal_of_id, [s.employee_id for s in req.subjects.all()]), (self.doc.id, [self.emp.id]))
        self.assertTrue(AuditLog.objects.filter(action="request.renewed_on_behalf", company=self.company).exists())
        self.assertIn("escalated", r.data)  # staff view of the request

    def test_staff_renews_an_individuals_document(self):
        person = make_individual()
        d = add_doc("health-card", 10, individual=person, user=person.user)
        r = self.officer.post(f"/api/v1/expiry/{d.id}/renew/")
        self.assertEqual((r.status_code, r.data["owner"]["type"], r.data["owner"]["id"]), (201, "individual", person.id))

    def test_errors_and_permissions(self):
        self.assertEqual(self.officer.post("/api/v1/expiry/99999/renew/").status_code, 404)
        noren = add_doc("insurance", 20, company=self.company, user=self.owner)
        self.assertEqual(self.officer.post(f"/api/v1/expiry/{noren.id}/renew/").data["error"]["code"], "no_renewal_service")
        self.assertEqual(client_for(make_staff("finance")).post(f"/api/v1/expiry/{self.doc.id}/renew/").status_code, 403)
        self.assertEqual(client_for(None).post(f"/api/v1/expiry/{self.doc.id}/renew/").status_code, 401)
        self.assertEqual(Request.objects.count(), 0)

    def test_clients_still_only_renew_their_own(self):
        other = make_company("Other")
        stranger = client_for(make_user(role_company=(other, "owner")), other)
        self.assertEqual(stranger.post(f"/api/v1/expiry/{self.doc.id}/renew/").status_code, 404)
        hr_less = client_for(make_user(role_company=(self.company, "manager")), self.company)
        self.assertEqual(hr_less.post(f"/api/v1/expiry/{self.doc.id}/renew/").status_code, 403)
        mine = client_for(self.owner, self.company).post(f"/api/v1/expiry/{self.doc.id}/renew/")
        self.assertEqual((mine.status_code, mine.data["owner"]["id"]), (201, self.company.id))
