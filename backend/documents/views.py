from __future__ import annotations

from django.core import signing
from django.http import FileResponse, Http404
from django.utils.translation import gettext as _
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from audit.services import log as audit
from catalogue.models import DocumentType
from catalogue.serializers import document_type_dict
from clients import services as client_services
from clients.models import Employee, FamilyMember
from core.errors import APIError, not_found
from core.permissions import HasPermission
from core.tenancy import get_context, scope_queryset
from core.utils import days_left
from core.views import paginate, parse_date, require

from . import services, signed
from .models import Document, DocumentFile, DocumentRequest, ExtractionResult, RejectionReason, StoredFile
from .storage import get_storage


def file_dict(df: DocumentFile, user=None) -> dict:
    f = df.file
    return {"id": df.id, "version": df.version, "is_current": df.is_current, "name": f.original_name, "content_type": f.content_type, "size": f.size, "sha256": f.sha256,
            "pages": df.page_count, "uploaded_at": df.created_at, "uploaded_by": (f.uploader.full_name if f.uploader_id else f.uploader_label) or None,
            "scan_status": f.scan_status, "review_status": df.review_status, "has_thumbnail": bool(f.thumb_key)}


def document_dict(d: Document, detail: bool = False) -> dict:
    t = d.document_type
    data = {"id": d.id, "document_type": t.code, "name": {"en": d.title or t.name_en, "ar": d.title or t.name_ar}, "owner": d.owner_label,
            "employee_id": d.employee_id, "family_member_id": d.family_member_id, "number": d.number, "expiry_date": d.expiry_date, "expiry_confirmed": d.expiry_confirmed,
            "days_left": days_left(d.expiry_date) if d.expiry_confirmed and d.expiry_date else None, "has_expiry": t.has_expiry, "review_status": d.review_status,
            "updated_at": d.updated_at}
    cur = d.current_file
    data["current_file"] = file_dict(cur) if cur else None
    if detail:
        data["files"] = [file_dict(f) for f in d.files.select_related("file", "file__uploader")]
    return data


def request_slot_dict(dr: DocumentRequest) -> dict:
    t = dr.document_type
    cur = dr.document.current_file if dr.document_id else None
    return {"id": dr.id, "request": dr.request.ref if dr.request_id else None, "update_id": dr.update_id, "document_type": t.code,
            "name": {"en": t.name_en, "ar": t.name_ar}, "required": dr.required, "source": dr.source, "status": dr.status, "due_date": dr.due_date, "overdue": dr.overdue,
            "note": dr.note, "instructions": {"en": dr.instructions_en, "ar": dr.instructions_ar},
            "subject": {"employee_id": dr.subject_employee_id, "family_member_id": dr.subject_family_id,
                        "name": dr.subject_employee.name if dr.subject_employee_id else (dr.subject_family.name if dr.subject_family_id else None)},
            "accepted_types": t.accepted_list, "max_size_mb": t.max_size_mb, "has_expiry": t.has_expiry,
            "template_url": signed.signed_url(dr.template_file)["url"] if dr.template_file_id else None,
            "document_id": dr.document_id, "current_file": file_dict(cur) if cur else None,
            "rejection": {"reason": {"en": dr.rejection_reason.name_en, "ar": dr.rejection_reason.name_ar} if dr.rejection_reason_id else None, "text": dr.rejection_text} if dr.status == "rejected" else None,
            "waived_reason": dr.waived_reason or None, "reviewed_at": dr.reviewed_at, "uploaded_at": dr.uploaded_at}


def _docs_qs(request):
    ctx = get_context(request)
    return scope_queryset(Document.objects.filter(deleted_at__isnull=True).select_related("document_type", "employee", "family_member", "company", "individual"), ctx,
                          "company", "individual", "employee")


def _slots_qs(request):
    ctx = get_context(request)
    qs = DocumentRequest.objects.select_related("document_type", "request", "subject_employee", "subject_family", "document", "rejection_reason", "template_file")
    return scope_queryset(qs, ctx, "company", "individual", "subject_employee")


# ------------------------------------------------------------------------------ vault
class DocumentList(APIView):
    permission_classes = [IsAuthenticated, HasPermission]
    perm_map = {"get": "documents.view", "post": "documents.upload"}
    parser_classes = [MultiPartParser, FormParser, JSONParser]
    throttle_scope = "upload"

    def get(self, request):
        qs = _docs_qs(request)
        qp = request.query_params
        if qp.get("document_type"):
            qs = qs.filter(document_type__code=qp["document_type"])
        if qp.get("employee"):
            qs = qs.filter(employee_id=qp["employee"])
        if qp.get("kind") == "company":
            qs = qs.filter(employee__isnull=True, family_member__isnull=True)
        if qp.get("expiring_within"):
            import datetime as dt

            from core.utils import today

            qs = qs.filter(expiry_confirmed=True, expiry_date__lte=today() + dt.timedelta(days=int(qp["expiring_within"])))
        return paginate(request, list(qs.order_by("expiry_date", "id")), document_dict)

    def post(self, request):
        ctx = get_context(request)
        require(request.data, "document_type")
        t = DocumentType.objects.filter(code=request.data["document_type"], active=True).first()
        if t is None:
            raise APIError("validation_error", _("Some fields are not valid."), 400, {"document_type": [_("Unknown document type.")]})
        files = request.FILES.getlist("files") or request.FILES.getlist("file")
        if not files:
            raise APIError("validation_error", _("Some fields are not valid."), 400, {"files": [_("Choose at least one file.")]})
        emp = fam = None
        if request.data.get("employee_id") and ctx.company:
            emp = Employee.objects.filter(company=ctx.company, pk=request.data["employee_id"], deleted_at__isnull=True).first()
            if emp is None:
                raise not_found()
        if ctx.membership and ctx.membership.role == "employee" and (emp is None or emp.id != ctx.membership.employee_id):
            raise APIError("permission_denied", _("You do not have permission to do this."), 403)
        if request.data.get("family_member_id") and ctx.individual:
            fam = FamilyMember.objects.filter(individual=ctx.individual, pk=request.data["family_member_id"], deleted_at__isnull=True).first()
            if fam is None:
                raise not_found()
        expiry = parse_date(request.data.get("expiry_date"), "expiry_date")
        doc = df = None
        for f in files:
            doc, df = services.vault_upload(f, t, user=request.user, company=ctx.company, individual=ctx.individual, employee=emp, family=fam, number=request.data.get("number", ""),
                                            expiry_date=expiry)
        return Response(document_dict(doc, True), status=201)


class DocumentDetail(APIView):
    permission_classes = [IsAuthenticated, HasPermission]
    perm_map = {"get": "documents.view", "patch": "documents.upload", "delete": "documents.delete"}

    def obj(self, request, pk) -> Document:
        d = _docs_qs(request).filter(pk=pk).first()
        if d is None:
            raise not_found()
        return d

    def get(self, request, pk):
        return Response(document_dict(self.obj(request, pk), True))

    def patch(self, request, pk):
        d = self.obj(request, pk)
        if "number" in request.data:
            d.number = request.data["number"]
        if "expiry_date" in request.data:
            d.expiry_date = parse_date(request.data["expiry_date"], "expiry_date")
            d.expiry_confirmed = bool(d.expiry_date)
            audit("document.expiry_set", request=request, obj=d, company=d.company, expiry=str(d.expiry_date))
        d.save()
        if d.company_id:
            client_services.refresh_compliance(d.company)
        return Response(document_dict(d, True))

    def delete(self, request, pk):
        services.delete_document(self.obj(request, pk), request.user, request)
        return Response(status=204)


class DocumentDownloadUrl(APIView):
    """Issues a short-lived signed URL after checking the caller may read this document."""

    permission_classes = [IsAuthenticated, HasPermission]
    required_perm = "documents.view"

    def get(self, request, pk):
        ctx = get_context(request)
        d = _docs_qs(request).filter(pk=pk).first() if not ctx.is_staff else Document.objects.filter(pk=pk).first()
        if d is None:
            raise not_found()
        version = request.query_params.get("version")
        df = d.files.filter(version=int(version)).first() if version else d.current_file
        if df is None:
            raise not_found()
        audit("document.download_url", request=request, obj=d, company=d.company, version=df.version)
        return Response(signed.signed_url(df.file, request.user, thumb=request.query_params.get("thumb") in ("1", "true")))


class FileDownload(APIView):
    """Streams a private file for a valid, unexpired signed token. The token itself is the credential."""

    permission_classes = [AllowAny]
    authentication_classes: list = []
    throttle_scope = "public"

    def get(self, request, token):
        try:
            payload = signed.read_token(token)
        except signing.SignatureExpired:
            raise APIError("link_expired", _("This download link has expired."), 410)
        except signing.BadSignature:
            raise Http404()
        f = StoredFile.objects.filter(pk=payload["f"], deleted_at__isnull=True).first()
        if f is None:
            raise Http404()
        key = f.thumb_key if payload.get("t") and f.thumb_key else f.storage_key
        storage = get_storage()
        if not storage.exists(key):
            raise Http404()
        resp = FileResponse(storage.open(key), content_type="image/jpeg" if key == f.thumb_key and payload.get("t") else f.content_type)
        resp["Content-Disposition"] = f'attachment; filename="{f.safe_name}"'
        resp["X-Content-Type-Options"] = "nosniff"
        resp["Cache-Control"] = "private, no-store"
        return resp


class ExtractionView(APIView):
    permission_classes = [IsAuthenticated, HasPermission]
    perm_map = {"get": "documents.view", "post": "documents.upload"}

    def post(self, request, pk, action="extract"):
        d = _docs_qs(request).filter(pk=pk).first() if not get_context(request).is_staff else Document.objects.filter(pk=pk).first()
        if d is None or d.current_file is None:
            raise not_found()
        if action == "extract":
            r = services.run_extraction(d.current_file)
            return Response({"id": r.id, "engine": r.engine, "fields": r.fields, "confidence": r.confidence, "status": r.status}, status=201)
        r = ExtractionResult.objects.filter(pk=request.data.get("result_id"), document_file__document=d).first() or d.current_file.extractions.order_by("-id").first()
        if r is None:
            r = services.run_extraction(d.current_file)
        doc = services.confirm_extraction(r, request.user, {k: v for k, v in request.data.items() if k in ("expiry_date", "number", "qid_number", "name")}, request)
        return Response(document_dict(doc, True))


# ------------------------------------------------------------------------------ requested documents (inbox)
class SlotList(APIView):
    """Requested documents inbox: everything we asked for, optionally grouped by request or by government update."""

    permission_classes = [IsAuthenticated, HasPermission]
    required_perm = "documents.view"

    def get(self, request):
        qs = _slots_qs(request)
        qp = request.query_params
        if qp.get("status"):
            qs = qs.filter(status__in=qp["status"].split(","))
        if qp.get("request"):
            qs = qs.filter(request__ref=qp["request"])
        if qp.get("update"):
            qs = qs.filter(update_id=qp["update"])
        if qp.get("source"):
            qs = qs.filter(source=qp["source"])
        if qp.get("open") in ("1", "true"):
            qs = qs.filter(status__in=["requested", "rejected"])
        group = qp.get("group_by")
        if group in ("request", "update"):
            groups: dict = {}
            for dr in qs.order_by("due_date", "id"):
                key = (dr.request.ref if dr.request_id else "-") if group == "request" else (dr.update_id or 0)
                g = groups.setdefault(key, {"key": key, "title": None, "items": []})
                if group == "update" and dr.update_id:
                    g["title"] = {"en": dr.update.title_en, "ar": dr.update.title_ar or dr.update.title_en}
                g["items"].append(request_slot_dict(dr))
            return Response({"groups": list(groups.values()), "open": qs.filter(status__in=["requested", "rejected"]).count()})
        return paginate(request, list(qs.order_by("due_date", "id")), request_slot_dict)


class SlotDetail(APIView):
    permission_classes = [IsAuthenticated, HasPermission]
    required_perm = "documents.view"

    def get(self, request, pk):
        dr = _slots_qs(request).filter(pk=pk).first()
        if dr is None:
            raise not_found()
        return Response(request_slot_dict(dr))


class SlotUpload(APIView):
    permission_classes = [IsAuthenticated, HasPermission]
    required_perm = "documents.upload"
    parser_classes = [MultiPartParser, FormParser]
    throttle_scope = "upload"

    def post(self, request, pk):
        dr = _slots_qs(request).filter(pk=pk).first()
        if dr is None:
            raise not_found()
        services.submit_files(dr, request.FILES.getlist("files") or request.FILES.getlist("file"), user=request.user, number=request.data.get("number", ""),
                              expiry_date=parse_date(request.data.get("expiry_date"), "expiry_date"))
        return Response(request_slot_dict(dr))


class RejectionReasons(APIView):
    def get(self, request):
        return Response([{"code": r.code, "name": {"en": r.name_en, "ar": r.name_ar}} for r in RejectionReason.objects.all()])


# ------------------------------------------------------------------------------ upload links (no login)
class UploadLinkView(APIView):
    permission_classes = [AllowAny]
    authentication_classes: list = []
    throttle_scope = "upload"
    parser_classes = [MultiPartParser, FormParser, JSONParser]

    def get(self, request, token):
        link = client_services.resolve_link(token, "upload")
        dr = link.document_request
        return Response({"request": request_slot_dict(dr), "owner": (dr.company or dr.individual).name, "expires_at": link.expires_at})

    def post(self, request, token):
        link = client_services.resolve_link(token, "upload")
        dr = link.document_request
        services.submit_files(dr, request.FILES.getlist("files") or request.FILES.getlist("file"), uploader_label="Secure upload link",
                              expiry_date=parse_date(request.data.get("expiry_date"), "expiry_date"))
        return Response(request_slot_dict(dr))


# ------------------------------------------------------------------------------ staff
class StaffSlotList(APIView):
    permission_classes = [IsAuthenticated, HasPermission]
    required_perm = "staff.documents.review"

    def get(self, request):
        qp = request.query_params
        qs = DocumentRequest.objects.select_related("document_type", "request", "company", "individual", "subject_employee", "subject_family", "document", "rejection_reason", "template_file")
        qs = qs.filter(status__in=qp.get("status", "uploaded,under_review").split(","))
        if qp.get("company"):
            qs = qs.filter(company_id=qp["company"])
        if qp.get("update"):
            qs = qs.filter(update_id=qp["update"])
        return paginate(request, list(qs.order_by("uploaded_at", "id")), lambda dr: {**request_slot_dict(dr), "client": (dr.company or dr.individual).name})


class StaffReview(APIView):
    permission_classes = [IsAuthenticated, HasPermission]
    required_perm = "staff.documents.review"

    def post(self, request, pk):
        dr = DocumentRequest.objects.filter(pk=pk).first()
        if dr is None:
            raise not_found()
        d = request.data
        services.review(dr, request.user, d.get("decision", ""), d.get("reason_code", ""), d.get("reason_text", ""), request)
        return Response(request_slot_dict(dr))


class StaffWaive(APIView):
    permission_classes = [IsAuthenticated, HasPermission]
    required_perm = "staff.waive"

    def post(self, request, pk):
        dr = DocumentRequest.objects.filter(pk=pk).first()
        if dr is None:
            raise not_found()
        services.waive(dr, request.user, request.data.get("reason", ""), request)
        return Response(request_slot_dict(dr))


class StaffDocumentFileUrl(APIView):
    permission_classes = [IsAuthenticated, HasPermission]
    required_perm = "staff.documents.review"

    def get(self, request, pk):
        df = DocumentFile.objects.filter(pk=pk).select_related("file", "document").first()
        if df is None:
            raise not_found()
        audit("document.staff_download_url", request=request, obj=df.document, company=df.document.company)
        return Response(signed.signed_url(df.file, request.user, thumb=request.query_params.get("thumb") in ("1", "true")))
