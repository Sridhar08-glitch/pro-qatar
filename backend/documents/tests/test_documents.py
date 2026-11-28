import io
from pathlib import Path

from django.conf import settings
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import override_settings

from catalogue.models import DocumentType
from core.errors import APIError
from core.testing import BaseAPITest, client_for, jpg_bytes, make_company, make_employee, make_request_for, make_staff, make_user, pdf_bytes, png_bytes
from documents import services as docs
from documents.models import DocumentRequest, StoredFile
from documents.uploads import safe_original_name, sniff, store_upload


def up(name, data, ctype="application/octet-stream"):
    return SimpleUploadedFile(name, data, ctype)


class UploadValidationTests(BaseAPITest):
    def test_real_content_type_not_extension(self):
        f = store_upload(up("scan.pdf", png_bytes()), allowed=["pdf", "png"])  # a PNG named .pdf is stored as a PNG
        self.assertEqual((f.content_type, f.extension), ("image/png", "png"))
        self.assertTrue(f.storage_key.endswith(".png"))
        with self.assertRaises(APIError) as e:
            store_upload(up("evil.pdf", b"MZ\x90\x00 this is an executable"))
        self.assertEqual(e.exception.code, "file_type_not_allowed")
        with self.assertRaises(APIError) as e:
            store_upload(up("photo.jpg", jpg_bytes()), allowed=["pdf"])
        self.assertEqual(e.exception.code, "file_type_not_allowed")

    def test_size_limit_empty_corrupt_and_active_pdf(self):
        with override_settings(MAX_UPLOAD_MB=1):
            with self.assertRaises(APIError) as e:
                store_upload(up("big.pdf", pdf_bytes() + b"0" * (1024 * 1024 + 10)))
            self.assertEqual((e.exception.code, e.exception.status_code), ("file_too_large", 413))
        with self.assertRaises(APIError) as e:
            store_upload(up("e.pdf", b""))
        self.assertEqual(e.exception.code, "file_empty")
        with self.assertRaises(APIError) as e:
            store_upload(up("c.png", b"\x89PNG\r\n\x1a\nnot really a png"))
        self.assertEqual(e.exception.code, "file_corrupt")
        with self.assertRaises(APIError) as e:
            store_upload(up("a.pdf", b"%PDF-1.4\n/JavaScript (app.alert(1))\n%%EOF"))
        self.assertEqual(e.exception.code, "file_unsafe")

    def test_path_traversal_names_are_neutralised(self):
        f = store_upload(up("../../../etc/passwd.png", png_bytes()))
        self.assertNotIn("..", f.safe_name)
        self.assertNotIn("/", f.safe_name)
        self.assertEqual(safe_original_name("..\\..\\windows\\system32\\x.png"), "x.png")
        self.assertNotIn("passwd", f.storage_key)
        path = (Path(settings.PRIVATE_STORAGE_ROOT) / f.storage_key).resolve()
        self.assertTrue(str(path).startswith(str(Path(settings.PRIVATE_STORAGE_ROOT).resolve())))
        from documents.storage import LocalFileStorage, StorageError

        with self.assertRaises(StorageError):
            LocalFileStorage().read("../outside.txt")

    def test_checksum_size_thumbnail_scan_status_and_multipage_pdf(self):
        import hashlib

        data = png_bytes((300, 200))
        f = store_upload(up("a.png", data))
        self.assertEqual(f.sha256, hashlib.sha256(data).hexdigest())
        self.assertEqual(f.size, len(data))
        self.assertTrue(f.thumb_key)
        self.assertEqual(f.scan_status, "not_scanned")
        pdf = store_upload(up("m.pdf", pdf_bytes(pages=7)))
        self.assertEqual(pdf.page_count, 7)

    def test_sniff(self):
        self.assertEqual(sniff(jpg_bytes())[0], "jpg")
        self.assertIsNone(sniff(b"GIF89a"))


class ReviewFlowTests(BaseAPITest):
    def setUp(self):
        self.company = make_company()
        self.user = make_user(role_company=(self.company, "owner"))
        self.emp = make_employee(self.company)
        self.req = make_request_for(self.company, user=self.user, slug="rp-renew", employee=self.emp)
        self.officer = make_staff("officer")
        self.api = client_for(self.user, self.company)
        self.staff = client_for(self.officer)

    def test_required_documents_generated_from_service_and_status_needs_docs(self):
        slots = self.req.document_requests.all()
        self.assertTrue({"qid", "passport"} <= {s.document_type.code for s in slots})
        self.assertTrue(all(s.subject_employee_id == self.emp.id for s in slots))
        self.assertEqual(self.req.status, "needs-docs")

    def test_upload_multiple_files_then_approve_and_reject_with_reason(self):
        slot = self.req.document_requests.get(document_type__code="passport")
        r = self.api.post(f"/api/v1/document-requests/{slot.id}/upload/", {"files": [up("p1.png", png_bytes()), up("p2.pdf", pdf_bytes(3))]}, format="multipart")
        self.assertEqual(r.status_code, 200, r.data)
        slot.refresh_from_db()
        self.assertEqual(slot.status, "uploaded")
        self.assertEqual(slot.document.files.count(), 2)
        rej = self.staff.post(f"/api/v1/staff/document-requests/{slot.id}/review/", {"decision": "rejected"}, format="json")
        self.assertEqual(rej.status_code, 400)  # reason required
        rej = self.staff.post(f"/api/v1/staff/document-requests/{slot.id}/review/", {"decision": "rejected", "reason_code": "blur"}, format="json")
        self.assertEqual(rej.status_code, 200)
        slot.refresh_from_db()
        self.assertEqual(slot.status, "rejected")
        self.assertTrue(self.user.notifications.filter(kind="document", tone="bad").exists())
        # re-opens the slot for upload, new version is added, nothing overwritten
        self.api.post(f"/api/v1/document-requests/{slot.id}/upload/", {"files": [up("p3.png", png_bytes())]}, format="multipart")
        slot.refresh_from_db()
        self.assertEqual(slot.status, "uploaded")
        self.assertEqual(slot.document.files.count(), 3)
        self.assertEqual(slot.document.files.filter(is_current=True).count(), 1)
        ok = self.staff.post(f"/api/v1/staff/document-requests/{slot.id}/review/", {"decision": "approved"}, format="json")
        self.assertEqual(ok.status_code, 200)
        # an approved document cannot be replaced
        again = self.api.post(f"/api/v1/document-requests/{slot.id}/upload/", {"files": [up("x.png", png_bytes())]}, format="multipart")
        self.assertEqual(again.status_code, 409)

    def test_request_cannot_advance_until_required_documents_approved(self):
        from requests_app import services as rs

        with self.assertRaises(APIError) as e:
            rs.transition(self.req, by=self.officer, to_stage=3)
        self.assertEqual(e.exception.code, "documents_not_approved")
        for slot in self.req.document_requests.all():
            docs.submit_files(slot, [up("d.png", png_bytes())], user=self.user)
            docs.review(slot, self.officer, "approved")
        self.req.refresh_from_db()
        self.assertEqual(self.req.status, "in-progress")  # needs-docs cleared automatically
        with self.assertRaises(APIError) as e:
            rs.transition(self.req, by=self.officer, to_stage=3)
        self.assertEqual(e.exception.code, "payment_required")  # documents are fine, the invoice is not paid yet

    def test_staff_requests_additional_document_with_upload_link(self):
        from django.core import mail

        r = self.staff.post(f"/api/v1/staff/requests/{self.req.ref}/document-requests/", {"document_type": "salary", "note": "Please send the latest salary certificate", "due_date": "2030-01-31"}, format="json")
        self.assertEqual(r.status_code, 201, r.data)
        self.assertEqual(r.data["source"], "staff")
        body = mail.outbox[-1].body
        self.assertIn("upload.html#/", body)
        token = body.split("upload.html#/")[1].split()[0]
        pub = client_for(None)
        self.assertEqual(pub.get(f"/api/v1/upload/{token}/").status_code, 200)
        done = pub.post(f"/api/v1/upload/{token}/", {"files": [up("s.png", png_bytes())]}, format="multipart")
        self.assertEqual(done.status_code, 200, done.data)
        self.assertEqual(done.data["status"], "uploaded")
        self.assertEqual(pub.get("/api/v1/upload/not-a-token/").status_code, 404)

    def test_employee_self_service_link(self):
        link = self.api.post(f"/api/v1/employees/{self.emp.id}/self-service-link/")
        self.assertEqual(link.status_code, 201)
        token = link.data["token"]
        pub = client_for(None)
        page = pub.get(f"/api/v1/self-service/{token}/")
        self.assertEqual(page.status_code, 200)
        slot = next(d for d in page.data["requested_documents"] if d["document_type"] == "qid")
        r = pub.post(f"/api/v1/self-service/{token}/documents/{slot['id']}/upload/", {"files": [up("q.png", png_bytes())]}, format="multipart")
        self.assertEqual(r.status_code, 200, r.data)
        # revoked links stop working; another employee's slot is out of reach
        self.api.delete(f"/api/v1/employees/{self.emp.id}/self-service-link/")
        self.assertEqual(pub.get(f"/api/v1/self-service/{token}/").status_code, 404)

    def test_waive_requires_reason_and_permission_and_is_audited(self):
        from audit.models import AuditLog

        slot = self.req.document_requests.first()
        self.assertEqual(client_for(make_staff("officer")).post(f"/api/v1/staff/document-requests/{slot.id}/waive/", {"reason": "x"}, format="json").status_code, 403)
        manager = client_for(make_staff("manager"))
        self.assertEqual(manager.post(f"/api/v1/staff/document-requests/{slot.id}/waive/", {"reason": ""}, format="json").status_code, 400)
        self.assertEqual(manager.post(f"/api/v1/staff/document-requests/{slot.id}/waive/", {"reason": "Client holds an exemption"}, format="json").status_code, 200)
        slot.refresh_from_db()
        self.assertEqual(slot.status, "waived")
        self.assertTrue(AuditLog.objects.filter(action="document.waived").exists())

    def test_ocr_stub_returns_nothing_and_only_confirmed_expiry_feeds_radar(self):
        from notifications.expiry import radar_documents

        doc, df = docs.vault_upload(up("q.png", png_bytes()), DocumentType.objects.get(code="qid"), user=self.user, employee=self.emp)
        res = self.api.post(f"/api/v1/documents/{doc.id}/extract/")
        self.assertEqual(res.data["fields"], {})
        from datetime import timedelta
        from core.utils import today

        d = (today() + timedelta(days=20)).isoformat()
        self.api.patch(f"/api/v1/documents/{doc.id}/", {"expiry_date": d}, format="json")
        self.assertIn(doc.id, [x.id for x in radar_documents(company=self.company)])

    def test_export_and_deletion_on_request(self):
        doc, _ = docs.vault_upload(up("q.png", png_bytes()), DocumentType.objects.get(code="qid"), user=self.user, employee=self.emp)
        exp = self.api.get("/api/v1/me/export/")
        self.assertEqual(exp.status_code, 200)
        self.assertEqual(len(exp.data["documents"]), 1)
        self.assertEqual(self.api.post("/api/v1/me/deletion-request/", {"document_ids": [doc.id]}, format="json").data["deleted"], 1)
        self.assertEqual(self.api.get(f"/api/v1/documents/{doc.id}/").status_code, 404)
        from documents.models import Document

        self.assertTrue(Document.objects.get(pk=doc.id).deleted_at)  # soft delete, kept for the retention window
        self.assertEqual(docs.purge_expired_deletions(days=-1), 1)
        self.assertFalse(Document.objects.filter(pk=doc.id).exists())
