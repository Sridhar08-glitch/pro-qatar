import base64
import io

from django.test import override_settings

from audit.models import AuditLog
from core.testing import BaseAPITest, client_for, make_company, make_individual, make_staff, make_user
from notifications.models import Notification
from signatures import services
from signatures.models import SignatureRequest


def drawn_png(blank: bool = False, size=(300, 120)) -> str:
    from PIL import Image, ImageDraw

    img = Image.new("RGBA", size, (255, 255, 255, 0))
    if not blank:
        d = ImageDraw.Draw(img)
        d.line([(10, 100), (80, 20), (150, 100), (220, 30), (290, 90)], fill=(10, 10, 80, 255), width=5)
    buf = io.BytesIO()
    img.save(buf, "PNG")
    return "data:image/png;base64," + base64.b64encode(buf.getvalue()).decode()


IDENT = {"signer_name": "Hamad Al-Kuwari", "id_type": "qid", "id_number": "28450000123", "accept": True}


class SignatureBase(BaseAPITest):
    def setUp(self):
        self.company = make_company("Sign Co", cr_no="CR-55")
        self.owner = make_user(role_company=(self.company, "owner"), full_name="Hamad Al-Kuwari")
        self.admin = make_user(role_company=(self.company, "admin"))
        self.hr = make_user(role_company=(self.company, "hr"))
        self.finance = make_user(role_company=(self.company, "finance"))
        self.api = client_for(self.owner, self.company)
        self.officer = client_for(make_staff("officer"))
        self.senior = client_for(make_staff("senior_officer"))

    def ask(self, **body):
        body = {"company": self.company.id, "kind": "poa", **body}
        r = self.senior.post("/api/v1/staff/signatures/", body, format="json")
        self.assertEqual(r.status_code, 201, r.data)
        return r.data

    def sign(self, ref, api=None, **extra):
        return (api or self.api).post(f"/api/v1/signatures/{ref}/sign/", {"method": "drawn", "signature": drawn_png(), **IDENT, **extra}, format="json",
                                      HTTP_USER_AGENT="TestBrowser/1.0", REMOTE_ADDR="203.0.113.7")


class RequestTests(SignatureBase):
    def test_staff_requests_a_poa_with_a_hash_and_notifies_the_signers(self):
        d = self.ask()
        self.assertEqual((d["status"], d["kind"], d["owner"]["name"]), ("pending", "poa", "Sign Co"))
        self.assertEqual(len(d["content_sha256"]), 64)
        self.assertIn("Sign Co", d["body"]["en"])
        self.assertIn("CR-55", d["body"]["en"])
        self.assertTrue(d["body"]["ar"])
        self.assertEqual(d["valid_months"], 12)
        self.assertTrue(AuditLog.objects.filter(action="signature.requested", company=self.company).exists())
        for u in (self.owner, self.admin):
            self.assertTrue(Notification.objects.filter(user=u, kind="document", dedupe_key__startswith="sig-request").exists())
        self.assertFalse(Notification.objects.filter(user=self.hr, dedupe_key__startswith="sig-request").exists())

    def test_staff_with_own_wording_and_for_an_individual(self):
        d = self.ask(kind="other", title_en="Site access", body_en="I agree to the access rules.")
        self.assertEqual(d["title"]["en"], "Site access")
        person = make_individual()
        r = self.senior.post("/api/v1/staff/signatures/", {"individual": person.id, "kind": "authorisation"}, format="json")
        self.assertEqual((r.status_code, r.data["owner"]["type"]), (201, "individual"))

    def test_validation(self):
        post = lambda **b: self.senior.post("/api/v1/staff/signatures/", b, format="json")  # noqa: E731
        self.assertEqual(post(kind="poa").status_code, 400)  # no owner
        self.assertEqual(post(kind="nope", company=self.company.id).status_code, 400)
        self.assertEqual(post(kind="other", company=self.company.id).status_code, 400)  # needs own text
        self.assertEqual(post(kind="poa", company=self.company.id, individual=make_individual().id).status_code, 400)
        self.assertEqual(post(kind="poa", company=self.company.id, expires_in_days=500).status_code, 400)
        self.assertEqual(post(kind="poa", company=self.company.id, designated_signer=self.hr.id).status_code, 400)  # hr may not sign
        self.assertEqual(post(kind="poa", company=self.company.id, designated_signer=self.admin.id).status_code, 201)

    def test_officer_can_read_but_not_create_and_clients_cannot_use_staff_paths(self):
        d = self.ask()
        self.assertEqual(self.officer.get("/api/v1/staff/signatures/").data["count"], 1)
        self.assertEqual(self.officer.get(f"/api/v1/staff/signatures/{d['ref']}/").status_code, 200)
        self.assertEqual(self.officer.post("/api/v1/staff/signatures/", {"company": self.company.id, "kind": "poa"}, format="json").status_code, 403)
        self.assertEqual(self.api.post(f"/api/v1/staff/signatures/{d['ref']}/cancel/", {}, format="json").status_code, 403)
        self.assertEqual(self.api.post(f"/api/v1/staff/signatures/{d['ref']}/remind/", {}, format="json").status_code, 403)

    def test_client_self_request_is_idempotent_and_limited_to_standard_texts(self):
        r = self.api.post("/api/v1/signatures/", {"kind": "poa"}, format="json")
        self.assertEqual(r.status_code, 201, r.data)
        again = self.api.post("/api/v1/signatures/", {"kind": "poa"}, format="json")
        self.assertEqual((again.status_code, again.data["ref"]), (200, r.data["ref"]))
        self.assertEqual(self.api.post("/api/v1/signatures/", {"kind": "other", "body_en": "x"}, format="json").status_code, 400)
        self.assertEqual(client_for(self.hr, self.company).post("/api/v1/signatures/", {"kind": "poa"}, format="json").status_code, 403)
        cust = self.api.post("/api/v1/signatures/", {"kind": "authorisation", "body_en": "EVIL TEXT"}, format="json")
        self.assertNotIn("EVIL", cust.data["body"]["en"])


class SigningTests(SignatureBase):
    def test_owner_signs_drawn_and_everything_is_captured(self):
        d = self.ask()
        r = self.sign(d["ref"])
        self.assertEqual(r.status_code, 200, r.data)
        self.assertEqual(r.data["status"], "signed")
        self.assertEqual((r.data["signer"]["name"], r.data["signer"]["role"], r.data["signer"]["id_number"]), ("Hamad Al-Kuwari", "owner", "28450000123"))
        self.assertEqual((r.data["evidence"]["signer_ip"], r.data["evidence"]["signer_user_agent"]), ("203.0.113.7", "TestBrowser/1.0"))
        self.assertTrue(r.data["evidence"]["verification"]["valid"])
        self.assertIsNotNone(r.data["valid_until"])
        req = SignatureRequest.objects.get(ref=d["ref"])
        self.assertEqual(req.signature_file.content_type, "image/png")
        self.assertEqual(len(req.record_sha256), 64)
        log = AuditLog.objects.get(action="signature.signed")
        self.assertEqual((log.metadata["record_sha256"], log.ip), (req.record_sha256, "203.0.113.7"))
        self.assertTrue(Notification.objects.filter(dedupe_key=f"sig-signed-{req.pk}-{self.admin.pk}").exists())
        # cannot be signed twice
        again = self.sign(d["ref"])
        self.assertEqual((again.status_code, again.data["error"]["code"]), (409, "already_signed"))

    def test_typed_signature_is_rendered_to_an_image(self):
        d = self.ask()
        r = self.api.post(f"/api/v1/signatures/{d['ref']}/sign/", {"method": "typed", "typed_name": "Hamad Al-Kuwari", **IDENT}, format="json")
        self.assertEqual(r.status_code, 200, r.data)
        req = SignatureRequest.objects.get(ref=d["ref"])
        self.assertEqual((req.method, req.signature_text, req.signature_file.extension), ("typed", "Hamad Al-Kuwari", "png"))
        self.assertTrue(r.data["evidence"]["verification"]["valid"])

    def test_who_may_sign(self):
        d = self.ask()
        for user in (self.hr, self.finance):
            self.assertEqual(self.sign(d["ref"], client_for(user, self.company)).status_code, 403)
        self.assertEqual(self.sign(d["ref"], self.senior).status_code, 403)  # staff never sign for a client
        other = make_company("Other")
        stranger = client_for(make_user(role_company=(other, "owner")), other)
        self.assertEqual(self.sign(d["ref"], stranger).status_code, 404)  # another tenant cannot even see it
        self.assertEqual(SignatureRequest.objects.get(ref=d["ref"]).status, "pending")
        self.assertEqual(self.sign(d["ref"], client_for(self.admin, self.company)).status_code, 200)  # an admin may

    def test_designated_signer_only(self):
        d = self.ask(designated_signer=self.admin.id)
        self.assertEqual(self.sign(d["ref"]).status_code, 403)  # the owner is not the named signer
        self.assertEqual(self.sign(d["ref"], client_for(self.admin, self.company)).status_code, 200)

    def test_individual_signs_own_document_only(self):
        person = make_individual()
        r = self.senior.post("/api/v1/staff/signatures/", {"individual": person.id, "kind": "poa"}, format="json")
        ref = r.data["ref"]
        self.assertEqual(self.sign(ref, client_for(make_individual().user)).status_code, 404)
        ok = self.sign(ref, client_for(person.user), signer_name="Aisha Test")
        self.assertEqual((ok.status_code, ok.data["signer"]["role"]), (200, "individual"))

    def test_validation_of_identity_and_signature(self):
        d = self.ask()
        ref = d["ref"]
        self.assertEqual(self.sign(ref, accept=False).status_code, 400)
        self.assertEqual(self.sign(ref, id_number="123").status_code, 400)
        self.assertEqual(self.sign(ref, signer_name="A").status_code, 400)
        self.assertEqual(self.sign(ref, id_type="passport", id_number="!!").status_code, 400)
        self.assertEqual(self.sign(ref, signature=drawn_png(blank=True)).status_code, 400)  # empty drawing
        self.assertEqual(self.sign(ref, signature="data:image/jpeg;base64,AAAA").status_code, 415)
        self.assertEqual(self.sign(ref, signature="data:image/png;base64," + base64.b64encode(b"not a png").decode()).status_code, 415)
        self.assertEqual(self.sign(ref, method="scribble").status_code, 400)
        big = "data:image/png;base64," + base64.b64encode(b"\x89PNG\r\n\x1a\n" + b"0" * (services.MAX_SIGNATURE_BYTES + 10)).decode()
        self.assertEqual(self.sign(ref, signature=big).status_code, 413)
        self.assertEqual(self.api.post(f"/api/v1/signatures/{ref}/sign/", {"method": "typed", "typed_name": "x", **IDENT}, format="json").status_code, 400)
        self.assertEqual(SignatureRequest.objects.get(ref=ref).status, "pending")

    def test_document_hash_must_match_what_was_read(self):
        d = self.ask()
        bad = self.sign(d["ref"], document_hash="0" * 64)
        self.assertEqual((bad.status_code, bad.data["error"]["code"]), (409, "document_changed"))
        self.assertEqual(self.sign(d["ref"], document_hash=d["content_sha256"]).status_code, 200)

    def test_decline_cancel_and_expiry_close_the_request(self):
        a, b, c = self.ask()["ref"], self.ask()["ref"], self.ask()["ref"]
        r = self.api.post(f"/api/v1/signatures/{a}/decline/", {"reason": "wrong company"}, format="json")
        self.assertEqual((r.data["status"], r.data["decided_reason"]), ("declined", "wrong company"))
        self.assertEqual(self.sign(a).status_code, 409)
        self.assertEqual(self.senior.post(f"/api/v1/staff/signatures/{b}/cancel/", {"reason": "mistake"}, format="json").data["status"], "cancelled")
        self.assertEqual(self.sign(b).status_code, 409)
        SignatureRequest.objects.filter(ref=c).update(expires_at="2020-01-01T00:00:00Z")
        self.assertEqual((self.sign(c).status_code, self.api.get(f"/api/v1/signatures/{c}/").data["status"]), (409, "expired"))
        self.assertEqual(self.api.post(f"/api/v1/signatures/{a}/decline/", {}, format="json").status_code, 409)
        for action in ("signature.declined", "signature.cancelled"):
            self.assertTrue(AuditLog.objects.filter(action=action).exists())

    def test_staff_can_remind_only_while_open(self):
        d = self.ask()
        r = self.senior.post(f"/api/v1/staff/signatures/{d['ref']}/remind/", {}, format="json")
        self.assertEqual((r.status_code, r.data["sent"]), (200, 2))
        self.sign(d["ref"])
        self.assertEqual(self.senior.post(f"/api/v1/staff/signatures/{d['ref']}/remind/", {}, format="json").status_code, 409)


class RecordTests(SignatureBase):
    def setUp(self):
        super().setUp()
        self.ref = self.ask()["ref"]

    def test_unsigned_has_no_record(self):
        for path in ("certificate", "record", "download-url"):
            self.assertEqual(self.api.get(f"/api/v1/signatures/{self.ref}/{path}/").status_code, 409, path)

    def test_signed_record_is_downloadable_and_verifiable(self):
        self.sign(self.ref)
        cert = self.api.get(f"/api/v1/signatures/{self.ref}/certificate/")
        self.assertEqual(cert.status_code, 200)
        self.assertEqual(cert.data["evidence"]["verification"], {"valid": True, "checks": {"content": True, "record": True, "seal": True, "signature_image": True}})
        html = self.api.get(f"/api/v1/signatures/{self.ref}/record/")
        self.assertEqual(html.status_code, 200)
        text = html.content.decode()
        self.assertIn("data:image/png;base64,", text)
        self.assertIn(cert.data["record_sha256"], text)
        self.assertIn("203.0.113.7", text)
        url = self.api.get(f"/api/v1/signatures/{self.ref}/download-url/")
        self.assertEqual(url.status_code, 200)
        self.assertIn("/api/v1/files/download/", url.data["url"])
        img = self.api.get("/api/v1" + url.data["url"].split("/api/v1")[1])
        self.assertEqual((img.status_code, img.headers["Content-Type"]), (200, "image/png"))
        # staff can read it too
        self.assertEqual(self.officer.get(f"/api/v1/staff/signatures/{self.ref}/certificate/").status_code, 200)
        self.assertTrue(AuditLog.objects.filter(action="signature.record_read").exists())

    def test_tampering_with_any_stored_field_is_detected(self):
        self.sign(self.ref)
        req = SignatureRequest.objects.get(ref=self.ref)
        self.assertTrue(services.verify_record(req)["valid"])
        for field, value in (("signer_name", "Someone Else"), ("signer_ip", "198.51.100.9"), ("body_en", "I give away everything."), ("signer_id_number", "11111111111")):
            fresh = SignatureRequest.objects.get(ref=self.ref)
            setattr(fresh, field, value)
            result = services.verify_record(fresh)
            self.assertFalse(result["valid"], field)
        # a forger who also recomputes the hash still fails the keyed seal
        forged = SignatureRequest.objects.get(ref=self.ref)
        forged.signer_name = "Forger"
        forged.record_sha256 = services.record_hash(forged)
        result = services.verify_record(forged)
        self.assertFalse(result["valid"])
        self.assertFalse(result["checks"]["seal"])

    def test_tampered_signature_image_is_detected(self):
        self.sign(self.ref)
        req = SignatureRequest.objects.get(ref=self.ref)
        from documents.storage import get_storage

        get_storage().save(req.signature_file.storage_key, b"\x89PNG\r\n\x1a\nforged")
        self.assertFalse(services.verify_record(req)["checks"]["signature_image"])
        self.assertIn("does not match", self.api.get(f"/api/v1/signatures/{self.ref}/record/").content.decode())

    def test_tenancy_and_roles_on_read(self):
        self.sign(self.ref)
        other = make_company("Other")
        stranger = client_for(make_user(role_company=(other, "owner")), other)
        for path in ("", "certificate/", "record/", "download-url/"):
            self.assertEqual(stranger.get(f"/api/v1/signatures/{self.ref}/{path}").status_code, 404, path)
        self.assertEqual(stranger.get("/api/v1/signatures/").data["count"], 0)
        self.assertEqual(client_for(self.hr, self.company).get(f"/api/v1/signatures/{self.ref}/").status_code, 200)  # hr can view
        self.assertEqual(client_for(self.hr, self.company).get(f"/api/v1/signatures/{self.ref}/").data["can_sign"], False)
        employee = client_for(make_user(role_company=(self.company, "employee")), self.company)
        self.assertEqual(employee.get("/api/v1/signatures/").status_code, 403)
        self.assertEqual(client_for(None).get("/api/v1/signatures/").status_code, 401)
        self.assertEqual(self.api.get("/api/v1/signatures/?status=signed").data["count"], 1)
        self.assertEqual(self.api.get("/api/v1/signatures/?status=pending").data["count"], 0)
        self.assertEqual(self.senior.get(f"/api/v1/staff/signatures/?company={self.company.id}&q=Sign").data["count"], 1)

    def test_a_different_server_key_does_not_validate_the_seal(self):
        self.sign(self.ref)
        req = SignatureRequest.objects.get(ref=self.ref)
        self.assertTrue(services.verify_record(req)["valid"])
        with override_settings(SECRET_KEY="a-different-secret-key-for-this-test-only"):
            self.assertFalse(services.verify_record(req)["checks"]["seal"])
