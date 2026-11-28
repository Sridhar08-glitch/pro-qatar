"""Documents: required slots per request, uploads (any number of files), staff review, extra requests, waivers, OCR, deletion."""
from __future__ import annotations

import datetime as dt

from django.db import transaction
from django.db.models import Max
from django.utils import timezone
from django.utils.translation import gettext as _

from audit.services import log as audit
from catalogue.models import DocumentType
from catalogue.services import requirements_of
from core.errors import APIError, conflict
from core.utils import today

from .models import (Document, DocumentFile, DocumentRequest, DocumentReview, ExtractionResult, RejectionReason, StoredFile)
from .ocr import get_extractor
from .storage import get_storage
from .uploads import store_upload


def owner_of(dr: DocumentRequest) -> dict:
    return {"company": dr.company, "individual": dr.individual}


# ------------------------------------------------------------------------------ slots
def generate_for_request(req, version=None, item=None, source: str = "service", update=None, due_date=None) -> list[DocumentRequest]:
    """Create DocumentRequests for a request from a service version's requirements (one per subject for personal documents)."""
    created: list[DocumentRequest] = []
    version = version or req.service_version
    subjects = list(req.subjects.select_related("employee", "family_member")) or [None]
    for r in requirements_of(version):
        t = r.document_type
        targets = [None] if t.scope == "company" or not any(subjects) else subjects
        for subj in targets:
            emp = subj.employee if subj else None
            fam = subj.family_member if subj else None
            if DocumentRequest.objects.filter(request=req, item=item, document_type=t, subject_employee=emp, subject_family=fam, update=update).exists():
                continue
            created.append(DocumentRequest.objects.create(
                request=req, item=item, company=req.company, individual=req.individual, subject_employee=emp, subject_family=fam, document_type=t,
                required=r.required, source=source, update=update, instructions_en=r.instructions_en, instructions_ar=r.instructions_ar,
                template_file=r.template_file, due_date=due_date))
    return created


def open_required(req) -> bool:
    return req.document_requests.filter(required=True, status__in=["requested", "uploaded", "under_review", "rejected"]).exists()


def awaiting_client(req) -> bool:
    return req.document_requests.filter(required=True, status__in=["requested", "rejected"]).exists()


def sync_request_status(req) -> None:
    """needs-docs while the client still owes required documents; back to in-progress once they are all in."""
    from requests_app import services as rs

    rs.refresh_docs_status(req)


# ------------------------------------------------------------------------------ vault
def _owner_kwargs(company=None, individual=None, employee=None, family=None) -> dict:
    return {"company": company or (employee.company if employee else None), "individual": individual or (family.individual if family else None),
            "employee": employee, "family_member": family}


@transaction.atomic
def add_file_to_document(document: Document, stored: StoredFile, by=None) -> DocumentFile:
    last = document.files.aggregate(m=Max("version"))["m"] or 0
    document.files.filter(is_current=True).update(is_current=False)
    df = DocumentFile.objects.create(document=document, file=stored, version=last + 1, is_current=True, page_count=getattr(stored, "page_count", None), review_status="pending")
    document.review_status = "pending"
    document.save(update_fields=["review_status", "updated_at"])
    return df


def vault_upload(upload, doc_type: DocumentType, *, user=None, company=None, individual=None, employee=None, family=None, number: str = "",
                 expiry_date: dt.date | None = None, uploader_label: str = "") -> tuple[Document, DocumentFile]:
    """Upload to the vault with no request attached (company documents, employee documents, family documents)."""
    owner = _owner_kwargs(company, individual, employee, family)
    stored = store_upload(upload, uploader=user, uploader_label=uploader_label, allowed=doc_type.accepted_list, max_mb=doc_type.max_size_mb,
                          company=owner["company"], individual=owner["individual"])
    document = Document.objects.filter(document_type=doc_type, deleted_at__isnull=True, **{k: v for k, v in owner.items()}).first()
    if document is None:
        document = Document.objects.create(document_type=doc_type, number=number, expiry_date=expiry_date, **owner)
    else:
        if number:
            document.number = number
        if expiry_date:
            document.expiry_date, document.expiry_confirmed = expiry_date, False
        document.save()
    df = add_file_to_document(document, stored, user)
    audit("document.uploaded", actor=user, obj=document, company=owner["company"], doc_type=doc_type.code, version=df.version)
    return document, df


# ------------------------------------------------------------------------------ uploads against a request slot
@transaction.atomic
def submit_files(dr: DocumentRequest, uploads: list, *, user=None, uploader_label: str = "", number: str = "", expiry_date: dt.date | None = None) -> DocumentRequest:
    """Attach one or more files (pages) to a requested slot. Re-uploading after a rejection re-opens review."""
    if dr.status in (DocumentRequest.APPROVED, DocumentRequest.WAIVED):
        raise conflict("document_closed", _("This document is already approved."))
    if not uploads:
        raise APIError("validation_error", _("Some fields are not valid."), 400, {"files": [_("Choose at least one file.")]})
    t = dr.document_type
    owner = _owner_kwargs(dr.company, dr.individual, dr.subject_employee, dr.subject_family)
    document = dr.document
    if document is None:
        document = Document.objects.filter(document_type=t, deleted_at__isnull=True, **owner).first() or Document.objects.create(document_type=t, **owner)
    first = None
    for up in uploads:
        stored = store_upload(up, uploader=user, uploader_label=uploader_label, allowed=t.accepted_list, max_mb=t.max_size_mb, company=owner["company"], individual=owner["individual"])
        df = add_file_to_document(document, stored, user)
        first = first or df
    if number:
        document.number = number
    if expiry_date:
        document.expiry_date, document.expiry_confirmed = expiry_date, False
    document.review_status = "pending"
    document.save()
    dr.document, dr.status, dr.uploaded_at = document, DocumentRequest.UPLOADED, timezone.now()
    dr.rejection_reason, dr.rejection_text = None, ""
    dr.save()
    audit("document.submitted", actor=user, obj=dr, company=dr.company, doc_type=t.code, files=len(uploads), by_label=uploader_label)
    sync_request_status(dr.request) if dr.request_id else None
    _notify_officer(dr)
    return dr


def _notify_officer(dr: DocumentRequest) -> None:
    if dr.request_id and dr.request.officer_id:
        from notifications.services import notify

        owner = dr.company or dr.individual
        notify(dr.request.officer, "document", tone="info", title_en=f"Document uploaded for {dr.request.ref}", title_ar=f"تم رفع مستند للطلب {dr.request.ref}",
               body_en=f"{owner.name}: {dr.document_type.name_en}", body_ar=f"{owner.name}: {dr.document_type.name_ar}", link=f"/requests/{dr.request.ref}",
               dedupe_key=f"upload-{dr.pk}-{dr.uploaded_at:%Y%m%d%H%M%S}", channels=("in_app",), company=dr.company)


# ------------------------------------------------------------------------------ review
@transaction.atomic
def review(dr: DocumentRequest, reviewer, decision: str, reason_code: str = "", reason_text: str = "", request=None) -> DocumentRequest:
    if decision not in ("approved", "rejected"):
        raise APIError("validation_error", _("Some fields are not valid."), 400, {"decision": [_("Use approved or rejected.")]})
    if dr.status not in (DocumentRequest.UPLOADED, DocumentRequest.UNDER_REVIEW, DocumentRequest.APPROVED, DocumentRequest.REJECTED) or dr.document_id is None:
        raise conflict("nothing_to_review", _("There is no uploaded file to review."))
    reason = None
    if decision == "rejected":
        reason = RejectionReason.objects.filter(code=reason_code).first() if reason_code else None
        if reason is None and not reason_text.strip():
            raise APIError("validation_error", _("Some fields are not valid."), 400, {"reason": [_("A reason is required to reject a document.")]})
    current = dr.document.current_file
    DocumentReview.objects.create(document_request=dr, document_file=current, reviewer=reviewer, decision=decision, reason=reason, reason_text=reason_text[:400])
    dr.status = DocumentRequest.APPROVED if decision == "approved" else DocumentRequest.REJECTED
    dr.reviewed_by, dr.reviewed_at = reviewer, timezone.now()
    dr.rejection_reason, dr.rejection_text = reason, reason_text[:400] if decision == "rejected" else ""
    dr.save()
    if current:
        current.review_status = decision
        current.save(update_fields=["review_status"])
    dr.document.review_status = decision
    dr.document.save(update_fields=["review_status", "updated_at"])
    audit(f"document.{decision}", actor=reviewer, obj=dr, request=request, company=dr.company, doc_type=dr.document_type.code, reason=reason_code or reason_text)
    if dr.request_id:
        sync_request_status(dr.request)
    _notify_client_review(dr, decision, reason, reason_text)
    return dr


def upload_link_for(dr: DocumentRequest, by=None) -> str:
    from django.conf import settings

    from clients.services import issue_link

    _link, token = issue_link("upload", by, document_request=dr, company=dr.company, individual=dr.individual)
    return f"{settings.FRONTEND_BASE_URL}/upload.html#/{token}"


def _notify_client_review(dr: DocumentRequest, decision: str, reason, reason_text: str) -> None:
    from notifications.services import notify_owner

    ref = dr.request.ref if dr.request_id else ""
    doc = dr.document_type
    if decision == "rejected":
        why_en = (reason.name_en if reason else "") or reason_text
        why_ar = (reason.name_ar if reason else "") or reason_text
        link = upload_link_for(dr)
        notify_owner(company=dr.company, individual=dr.individual, roles=("owner", "admin", "hr"), kind="document", tone="bad",
                     title_en=f"Document rejected: {doc.name_en}", title_ar=f"تم رفض المستند: {doc.name_ar}", body_en=why_en, body_ar=why_ar, link=link,
                     dedupe_key=f"reject-{dr.pk}-{dr.reviewed_at:%Y%m%d%H%M%S}", template_key="document_rejected",
                     template_ctx={"doc": doc.name_en, "ref": ref, "reason": why_en, "link": link})
    else:
        notify_owner(company=dr.company, individual=dr.individual, roles=("owner", "admin", "hr"), kind="document", tone="ok",
                     title_en=f"Document approved: {doc.name_en}", title_ar=f"تم اعتماد المستند: {doc.name_ar}", link=f"/requests/{ref}", dedupe_key=f"approve-{dr.pk}-{dr.reviewed_at:%Y%m%d%H%M%S}",
                     channels=("in_app",))


# ------------------------------------------------------------------------------ extra requests, waivers
@transaction.atomic
def request_additional(req, doc_type: DocumentType, note: str, due_date: dt.date | None, by, employee=None, family=None, required: bool = True, request=None) -> DocumentRequest:
    dr = DocumentRequest.objects.create(request=req, company=req.company, individual=req.individual, subject_employee=employee, subject_family=family,
                                        document_type=doc_type, required=required, source="staff", note=note[:1000], due_date=due_date, requested_by=by)
    audit("document.requested", actor=by, obj=dr, request=request, company=req.company, doc_type=doc_type.code, ref=req.ref)
    sync_request_status(req)
    notify_requested(dr)
    return dr


def notify_requested(dr: DocumentRequest) -> None:
    from notifications.services import notify_owner

    link = upload_link_for(dr, dr.requested_by)
    ref = dr.request.ref if dr.request_id else ""
    due = f" by {dr.due_date.isoformat()}" if dr.due_date else ""
    due_ar = f" قبل {dr.due_date.isoformat()}" if dr.due_date else ""
    notify_owner(company=dr.company, individual=dr.individual, roles=("owner", "admin", "hr"), kind="document", tone="warn",
                 title_en=f"Document needed: {dr.document_type.name_en}", title_ar=f"مطلوب مستند: {dr.document_type.name_ar}",
                 body_en=(dr.note or dr.instructions_en or "Please upload it from your dashboard.")[:400], body_ar=(dr.note or dr.instructions_ar or "يرجى رفعه من لوحة التحكم.")[:400], link=link,
                 dedupe_key=f"docreq-{dr.pk}", template_key="document_requested",
                 template_ctx={"doc": dr.document_type.name_en, "ref": ref, "due": due, "link": link})


@transaction.atomic
def waive(dr: DocumentRequest, staff, reason: str, request=None) -> DocumentRequest:
    if not reason.strip():
        raise APIError("validation_error", _("Some fields are not valid."), 400, {"reason": [_("A reason is required to waive a document.")]})
    if dr.status == DocumentRequest.WAIVED:
        return dr
    dr.status, dr.waived_by, dr.waived_reason, dr.waived_at = DocumentRequest.WAIVED, staff, reason[:400], timezone.now()
    dr.save()
    audit("document.waived", actor=staff, obj=dr, request=request, company=dr.company, doc_type=dr.document_type.code, reason=reason)
    if dr.request_id:
        sync_request_status(dr.request)
    return dr


# ------------------------------------------------------------------------------ OCR
def run_extraction(df: DocumentFile) -> ExtractionResult:
    extractor = get_extractor()
    data = get_storage().read(df.file.storage_key)
    out = extractor.extract(data, df.file.content_type, df.document.document_type.ocr_template)
    return ExtractionResult.objects.create(document_file=df, engine=out.get("engine", "stub"), fields=out.get("fields", {}), confidence=out.get("confidence", 0.0))


@transaction.atomic
def confirm_extraction(result: ExtractionResult, user, fields: dict, request=None) -> Document:
    """A human confirms (or corrects) the fields: only then does the expiry date feed the Expiry Radar."""
    doc = result.document_file.document
    if fields.get("expiry_date"):
        try:
            doc.expiry_date = dt.date.fromisoformat(fields["expiry_date"])
        except ValueError:
            raise APIError("validation_error", _("Some fields are not valid."), 400, {"expiry_date": [_("Use the format YYYY-MM-DD.")]})
        doc.expiry_confirmed = True
    if fields.get("number") or fields.get("qid_number"):
        doc.number = fields.get("number") or fields.get("qid_number")
    doc.save()
    result.status, result.fields, result.confirmed_by, result.confirmed_at = "confirmed", {**result.fields, **fields}, user, timezone.now()
    result.save()
    audit("document.expiry_confirmed", actor=user, obj=doc, request=request, company=doc.company, expiry=str(doc.expiry_date))
    if doc.company_id:
        from clients.services import refresh_compliance

        refresh_compliance(doc.company)
    return doc


# ------------------------------------------------------------------------------ deletion / export
def delete_document(doc: Document, user, request=None) -> None:
    doc.soft_delete(user)
    audit("document.deleted", actor=user, obj=doc, request=request, company=doc.company, doc_type=doc.document_type.code)


def purge_expired_deletions(days: int | None = None) -> int:
    """Retention job: hard-delete soft-deleted documents (and their files) older than the retention window."""
    from django.conf import settings

    cutoff = timezone.now() - dt.timedelta(days=days if days is not None else settings.DELETED_FILE_RETENTION_DAYS)
    storage = get_storage()
    n = 0
    for doc in Document.objects.filter(deleted_at__lt=cutoff):
        for df in doc.files.select_related("file"):
            f = df.file
            storage.delete(f.storage_key)
            if f.thumb_key:
                storage.delete(f.thumb_key)
        file_ids = list(doc.files.values_list("file_id", flat=True))
        doc.delete()
        StoredFile.objects.filter(pk__in=file_ids).delete()
        n += 1
    return n
