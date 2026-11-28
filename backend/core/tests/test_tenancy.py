"""Tenant isolation: company A can never read company B's employees, requests, documents, invoices, messages or files."""
from django.core.files.uploadedfile import SimpleUploadedFile

from catalogue.models import DocumentType
from core.testing import BaseAPITest, client_for, make_company, make_employee, make_individual, make_request_for, make_user, png_bytes
from documents import services as docs
from requests_app import services as rs


class TenantIsolationTests(BaseAPITest):
    @classmethod
    def setUpTestData(cls):
        cls.a, cls.b = make_company("Company A"), make_company("Company B")
        cls.user_a, cls.user_b = make_user(role_company=(cls.a, "owner")), make_user(role_company=(cls.b, "owner"))
        cls.emp_a, cls.emp_b = make_employee(cls.a, "Alice A"), make_employee(cls.b, "Bob B")
        cls.req_a = make_request_for(cls.a, user=cls.user_a, employee=cls.emp_a)
        cls.req_b = make_request_for(cls.b, user=cls.user_b, employee=cls.emp_b)
        cls.doc_b, cls.df_b = docs.vault_upload(SimpleUploadedFile("id.png", png_bytes(), "image/png"), DocumentType.objects.get(code="qid"), user=cls.user_b, employee=cls.emp_b)
        cls.msg_b = rs.post_message(cls.req_b, cls.user_b, "secret message of B")
        cls.inv_b = cls.req_b.invoices.first()

    def api_a(self):
        return client_for(self.user_a, self.a)

    def test_lists_only_show_own_rows(self):
        api = self.api_a()
        names = [e["name"]["en"] for e in api.get("/api/v1/employees/").data["results"]]
        self.assertEqual(names, ["Alice A"])
        self.assertEqual([r["ref"] for r in api.get("/api/v1/requests/").data["results"]], [self.req_a.ref])
        self.assertEqual(api.get("/api/v1/documents/").data["count"], 0)
        self.assertTrue(all(i["number"] != self.inv_b.number for i in api.get("/api/v1/invoices/").data["results"]))
        refs = {d["request"] for d in api.get("/api/v1/document-requests/").data["results"]}
        self.assertEqual(refs, {self.req_a.ref})

    def test_direct_access_to_other_tenant_objects_is_404(self):
        api = self.api_a()
        for url in (f"/api/v1/employees/{self.emp_b.id}/", f"/api/v1/requests/{self.req_b.ref}/", f"/api/v1/requests/{self.req_b.ref}/messages/", f"/api/v1/requests/{self.req_b.ref}/documents/",
                    f"/api/v1/documents/{self.doc_b.id}/", f"/api/v1/documents/{self.doc_b.id}/download-url/", f"/api/v1/invoices/{self.inv_b.number}/", f"/api/v1/invoices/{self.inv_b.number}/html/"):
            self.assertEqual(api.get(url).status_code, 404, url)
        self.assertEqual(api.patch(f"/api/v1/employees/{self.emp_b.id}/", {"name": "x"}, format="json").status_code, 404)
        self.assertEqual(api.post(f"/api/v1/requests/{self.req_b.ref}/messages/", {"body": "hi"}, format="json").status_code, 404)
        self.assertEqual(api.post(f"/api/v1/invoices/{self.inv_b.number}/pay/", {"method": "wallet", "idempotency_key": "k"}, format="json").status_code, 404)
        self.assertEqual(api.post("/api/v1/me/deletion-request/", {"document_ids": [self.doc_b.id]}, format="json").data["deleted"], 0)

    def test_cannot_act_as_a_company_you_do_not_belong_to(self):
        api = client_for(self.user_a, self.b)  # header names company B
        r = api.get("/api/v1/employees/")
        self.assertEqual(r.status_code, 403)
        self.assertEqual(r.data["error"]["code"], "company_forbidden")

    def test_cannot_order_for_another_companys_employee(self):
        r = self.api_a().post("/api/v1/requests/", {"service": "rp-renew", "employee_ids": [self.emp_b.id]}, format="json")
        self.assertEqual(r.status_code, 400)

    def test_signed_url_issued_only_for_own_documents_and_expires(self):
        from django.test import override_settings

        api_b = client_for(self.user_b, self.b)
        url = api_b.get(f"/api/v1/documents/{self.doc_b.id}/download-url/").data["url"]
        token = url.rstrip("/").split("/")[-1]
        ok = client_for(None).get(f"/api/v1/files/download/{token}/")
        self.assertEqual(ok.status_code, 200)
        self.assertEqual(ok["X-Content-Type-Options"], "nosniff")
        with override_settings(SIGNED_URL_TTL_SECONDS=-1):
            self.assertEqual(client_for(None).get(f"/api/v1/files/download/{token}/").status_code, 410)
        self.assertEqual(client_for(None).get("/api/v1/files/download/garbage/").status_code, 404)

    def test_individual_and_company_contexts_do_not_mix(self):
        person = make_individual()
        req_p = make_request_for(individual=person, slug="hc-renew")
        owner_api = self.api_a()
        self.assertNotIn(req_p.ref, [r["ref"] for r in owner_api.get("/api/v1/requests/").data["results"]])
        self.assertEqual(owner_api.get(f"/api/v1/requests/{req_p.ref}/").status_code, 404)
        person_api = client_for(person.user)
        self.assertEqual([r["ref"] for r in person_api.get("/api/v1/requests/").data["results"]], [req_p.ref])
        self.assertEqual(person_api.get(f"/api/v1/requests/{self.req_a.ref}/").status_code, 404)

    def test_internal_notes_are_never_visible_to_clients(self):
        from core.testing import make_staff

        staff = make_staff("officer")
        rs.post_message(self.req_a, staff, "internal only", internal=True)
        rs.post_message(self.req_a, staff, "visible reply")
        bodies = [m["body"] for m in self.api_a().get(f"/api/v1/requests/{self.req_a.ref}/messages/").data]
        self.assertIn("visible reply", bodies)
        self.assertNotIn("internal only", bodies)
        self.assertNotIn("secret message of B", bodies)

    def test_employee_role_sees_only_their_own_record(self):
        from accounts.models import Membership

        emp_user = make_user()
        Membership.objects.create(user=emp_user, company=self.a, role="employee", employee=self.emp_a)
        other = make_employee(self.a, "Colleague")
        api = client_for(emp_user, self.a)
        self.assertEqual([e["name"]["en"] for e in api.get("/api/v1/employees/").data["results"]], ["Alice A"])
        self.assertEqual(api.get(f"/api/v1/employees/{other.id}/").status_code, 404)
        self.assertEqual(api.get("/api/v1/team/members/").status_code, 403)
