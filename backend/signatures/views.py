from __future__ import annotations

import base64

from django.db.models import Q
from django.http import HttpResponse
from django.utils.html import escape
from django.utils.translation import gettext as _
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from audit.services import log as audit
from clients.models import Company, Individual
from core.errors import APIError, not_found
from core.models import BusinessProfile
from core.permissions import HasPermission
from core.tenancy import get_context, owner_kwargs, scope_queryset
from core.views import paginate
from documents.signed import signed_url
from documents.storage import get_storage

from . import services
from .models import SignatureRequest

VIEW = ("signatures.view", "staff.signatures.view")


def signature_dict(req: SignatureRequest, detail: bool = False, ctx=None) -> dict:
    owner = req.owner
    data = {
        "ref": req.ref, "kind": req.kind, "status": req.status, "owner": {"type": "company" if req.company_id else "individual", "id": owner.pk, "name": owner.name},
        "title": {"en": req.title_en, "ar": req.title_ar or req.title_en}, "requested_at": req.created_at, "expires_at": req.expires_at,
        "requested_by": {"id": req.requested_by_id, "name": req.requested_by.full_name if req.requested_by_id else None, "staff": req.requested_by_staff},
        "designated_signer": {"id": req.designated_signer_id, "name": req.designated_signer.full_name} if req.designated_signer_id else None,
        "content_sha256": req.content_sha256, "valid_months": req.valid_months,
        "signed_at": req.signed_at, "valid_until": req.valid_until,
        "signer": {"id": req.signer_id, "name": req.signer_name, "role": req.signer_role, "id_type": req.signer_id_type, "id_number": req.signer_id_number} if req.status == "signed" else None,
        "method": req.method or None, "record_sha256": req.record_sha256 or None, "decided_reason": req.decided_reason or None, "decided_at": req.decided_at,
    }
    if ctx is not None:
        try:
            data["can_sign"] = req.status == "pending" and bool(services.check_may_sign(req, ctx))
        except APIError:
            data["can_sign"] = False
    if detail:
        data["body"] = {"en": req.body_en, "ar": req.body_ar or req.body_en}
        if req.status == "signed":
            data["evidence"] = {"signer_ip": req.signer_ip, "signer_user_agent": req.signer_user_agent, "signature_text": req.signature_text or None, "seal": req.seal,
                                "verification": services.verify_record(req)}
    return data


def _qs(request):
    ctx = get_context(request)
    qs = SignatureRequest.objects.select_related("company", "individual", "requested_by", "designated_signer", "signer", "signature_file")
    return scope_queryset(qs, ctx, "company", "individual")


def _get(request, ref) -> SignatureRequest:
    req = _qs(request).filter(ref=ref).first()
    if req is None:
        raise not_found()
    return services._expire_if_due(req)


class SignatureList(APIView):
    """``GET /signatures/`` (client: own account) and ``GET /staff/signatures/`` (staff: everything). ``?status=pending,signed`` ``?kind=`` ``?q=`` ``?company=`` ``?individual=`` (staff).
    ``POST``: staff ask a client to sign ``{company|individual, kind, title?, body?, scope?, designated_signer?, expires_in_days?}``;
    a client asks to sign the standard text for their own account ``{kind: poa|authorisation}``."""

    permission_classes = [IsAuthenticated, HasPermission]
    perm_map = {"get": VIEW, "post": ("signatures.sign", "staff.signatures.manage")}
    parser_classes = [JSONParser, FormParser, MultiPartParser]

    def get(self, request):
        services.expire_overdue()
        ctx = get_context(request)
        qs = _qs(request)
        qp = request.query_params
        if qp.get("status"):
            qs = qs.filter(status__in=qp["status"].split(","))
        if qp.get("kind"):
            qs = qs.filter(kind=qp["kind"])
        if ctx.is_staff:
            if qp.get("company"):
                qs = qs.filter(company_id=qp["company"])
            if qp.get("individual"):
                qs = qs.filter(individual_id=qp["individual"])
            if qp.get("q"):
                qs = qs.filter(Q(ref__icontains=qp["q"]) | Q(company__name__icontains=qp["q"]) | Q(individual__name__icontains=qp["q"]) | Q(title_en__icontains=qp["q"]))
        return paginate(request, list(qs), lambda r: signature_dict(r, ctx=ctx))

    def post(self, request):
        ctx = get_context(request)
        d = request.data
        scope_en, scope_ar = str(d.get("scope") or d.get("scope_en") or "")[:300], str(d.get("scope_ar") or "")[:300]
        valid_months = d.get("valid_months")
        if valid_months not in (None, ""):
            try:
                valid_months = int(valid_months)
                assert 1 <= valid_months <= 60
            except (ValueError, TypeError, AssertionError):
                raise APIError("validation_error", _("Some fields are not valid."), 400, {"valid_months": [_("Use 1 to 60 months.")]})
        else:
            valid_months = None
        if ctx.is_staff:
            if not ctx.has("staff.signatures.manage"):
                raise APIError("permission_denied", _("You do not have permission to do this."), 403)
            cid, iid = d.get("company"), d.get("individual")
            if bool(cid) == bool(iid):
                raise APIError("validation_error", _("Some fields are not valid."), 400, {"company": [_("Choose a company or an individual.")]})
            if cid:
                owner_obj = Company.objects.filter(pk=cid, is_active=True).first() if str(cid).isdigit() else None
                owner = {"company": owner_obj}
            else:
                owner_obj = Individual.objects.filter(pk=iid).first() if str(iid).isdigit() else None
                owner = {"individual": owner_obj}
            if owner_obj is None:
                raise APIError("validation_error", _("Some fields are not valid."), 400, {("company" if cid else "individual"): [_("Unknown account.")]})
            designated = None
            if d.get("designated_signer"):
                from accounts.models import User

                designated = User.objects.filter(pk=d["designated_signer"], kind="client", is_active=True).first() if str(d["designated_signer"]).isdigit() else None
                if designated is None:
                    raise APIError("validation_error", _("Some fields are not valid."), 400, {"designated_signer": [_("Unknown person.")]})
            req = services.create_request(kind=str(d.get("kind") or ""), owner=owner, by=request.user, by_staff=True, title_en=str(d.get("title_en") or d.get("title") or ""),
                                          title_ar=str(d.get("title_ar") or ""), body_en=str(d.get("body_en") or d.get("body") or ""), body_ar=str(d.get("body_ar") or ""),
                                          scope_en=scope_en, scope_ar=scope_ar, valid_months=valid_months, designated_signer=designated,
                                          expires_in_days=d.get("expires_in_days"), request=request)
        else:
            if not ctx.has("signatures.sign"):
                raise APIError("permission_denied", _("You do not have permission to do this."), 403)
            kind = str(d.get("kind") or "")
            if kind not in (SignatureRequest.POA, SignatureRequest.AUTHORISATION):
                raise APIError("validation_error", _("Some fields are not valid."), 400, {"kind": [_("Use poa or authorisation.")]})
            existing = _qs(request).filter(kind=kind, status="pending").first()
            if existing is not None:  # idempotent: one open request per kind and account
                return Response(signature_dict(existing, True, ctx), status=200)
            req = services.create_request(kind=kind, owner=owner_kwargs(ctx), by=request.user, by_staff=False, scope_en=scope_en, scope_ar=scope_ar, valid_months=valid_months,
                                          request=request)
        return Response(signature_dict(req, True, ctx), status=201)


class SignatureDetail(APIView):
    permission_classes = [IsAuthenticated, HasPermission]
    perm_map = {"get": VIEW}

    def get(self, request, ref):
        return Response(signature_dict(_get(request, ref), True, get_context(request)))


class SignatureSign(APIView):
    """``POST /signatures/{ref}/sign/`` (client owner/admin of the company, or the individual).
    Body ``{method: "drawn"|"typed", signature: <PNG data URL or base64> (drawn) | typed_name (typed), signer_name, id_type: "qid"|"passport", id_number, accept: true, document_hash?}``.
    The IP address, user agent and time are taken from the request, never from the body."""

    permission_classes = [IsAuthenticated, HasPermission]
    perm_map = {"post": ("signatures.sign",)}
    parser_classes = [JSONParser, FormParser, MultiPartParser]
    throttle_scope = "upload"

    def post(self, request, ref):
        ctx = get_context(request)
        req = _get(request, ref)
        data = request.data
        if hasattr(data, "dict"):
            data = data.dict()
            data["accept"] = str(data.get("accept", "")).lower() in ("1", "true", "yes", "on")
        if "signature_image" in request.FILES and not data.get("signature"):  # multipart upload of the drawn PNG
            data["signature"] = base64.b64encode(request.FILES["signature_image"].read(services.MAX_SIGNATURE_BYTES + 1)).decode()
        return Response(signature_dict(services.sign(req, ctx, data, request), True, ctx))


class SignatureDecline(APIView):
    permission_classes = [IsAuthenticated, HasPermission]
    perm_map = {"post": ("signatures.sign",)}

    def post(self, request, ref):
        ctx = get_context(request)
        return Response(signature_dict(services.decline(_get(request, ref), ctx, request.data.get("reason", ""), request), True, ctx))


class StaffSignatureCancel(APIView):
    permission_classes = [IsAuthenticated, HasPermission]
    required_perm = "staff.signatures.manage"

    def post(self, request, ref):
        req = _get(request, ref)
        return Response(signature_dict(services.cancel(req, request.user, request.data.get("reason", ""), request), True, get_context(request)))


class StaffSignatureRemind(APIView):
    permission_classes = [IsAuthenticated, HasPermission]
    required_perm = "staff.signatures.manage"

    def post(self, request, ref):
        return Response({"sent": services.remind_signers(_get(request, ref), request.user, request)})


def _need_signed(req: SignatureRequest) -> None:
    if req.status != SignatureRequest.SIGNED:
        raise APIError("not_signed", _("This document has not been signed."), 409)


class SignatureCertificate(APIView):
    """Machine readable signed record with a fresh tamper check."""

    permission_classes = [IsAuthenticated, HasPermission]
    perm_map = {"get": VIEW}

    def get(self, request, ref):
        req = _get(request, ref)
        _need_signed(req)
        audit("signature.record_read", request=request, obj=req, company=req.company, ref=req.ref, format="json")
        return Response(signature_dict(req, True, get_context(request)))


class SignatureDownloadUrl(APIView):
    """Signed 5 minute URL for the stored signature image (PNG)."""

    permission_classes = [IsAuthenticated, HasPermission]
    perm_map = {"get": VIEW}

    def get(self, request, ref):
        req = _get(request, ref)
        _need_signed(req)
        audit("signature.image_url", request=request, obj=req, company=req.company, ref=req.ref)
        return Response(signed_url(req.signature_file, request.user))


class SignatureRecordHtml(APIView):
    """Printable signed record (HTML, use the browser's print to save a PDF): text, signer, signature image, time, IP, hashes and the verification result."""

    permission_classes = [IsAuthenticated, HasPermission]
    perm_map = {"get": VIEW}

    def get(self, request, ref):
        req = _get(request, ref)
        _need_signed(req)
        ar = request.query_params.get("lang") == "ar" or request.META.get("HTTP_ACCEPT_LANGUAGE", "").startswith("ar")
        p = BusinessProfile.get()
        biz = (p.legal_name_ar if ar else p.legal_name_en) or _("Business details not configured")
        check = services.verify_record(req)
        img = ""
        try:
            img = "data:image/png;base64," + base64.b64encode(get_storage().read(req.signature_file.storage_key)).decode()
        except Exception:
            pass
        body = escape(req.body_ar if ar and req.body_ar else req.body_en).replace("\n", "<br>")
        title = escape(req.title_ar if ar and req.title_ar else req.title_en)
        when = req.signed_at.isoformat()
        rows = [(_("Reference"), req.ref), (_("Signed by"), f"{req.signer_name} ({req.signer_role})"), (_("Identity"), f"{req.signer_id_type.upper()} {req.signer_id_number}"),
                (_("Signed at"), when), (_("Valid until"), str(req.valid_until or "-")), (_("Method"), req.method), (_("IP address"), req.signer_ip or "-"),
                (_("Device"), req.signer_user_agent or "-"), (_("Document SHA-256"), req.content_sha256), (_("Record SHA-256"), req.record_sha256)]
        table = "".join(f"<tr><th>{escape(k)}</th><td>{escape(str(v))}</td></tr>" for k, v in rows)
        status = _("Verified: the record is unchanged.") if check["valid"] else _("WARNING: the record does not match its seal.")
        html = (f'<!doctype html><html lang="{"ar" if ar else "en"}" dir="{"rtl" if ar else "ltr"}"><head><meta charset="utf-8"><title>{escape(req.ref)}</title>'
                "<style>body{font-family:Arial,sans-serif;margin:32px;color:#222;max-width:800px}table{width:100%;border-collapse:collapse;margin-top:16px}th,td{padding:6px 8px;border-bottom:1px solid #ddd;"
                "text-align:start;vertical-align:top;word-break:break-all}th{width:30%;color:#555}.sig{border:1px solid #ccc;padding:8px;display:inline-block;margin-top:12px}"
                ".ok{color:#0a6b2d}.bad{color:#b00020;font-weight:bold}.n{color:#666;font-size:.85em;margin-top:24px}</style></head><body>"
                f"<h1>{escape(biz)}</h1><h2>{title}</h2><p>{escape(req.owner.name)}</p><p>{body}</p>"
                + (f'<div class="sig"><img alt="signature" src="{img}" style="max-width:320px"></div>' if img else "")
                + f"<table>{table}</table><p class=\"{'ok' if check['valid'] else 'bad'}\">{escape(str(status))}</p>"
                f'<p class="n">{escape(str(_("Electronic signature recorded in the ProQatar platform. The receiving authority decides whether it accepts an electronic signature.")))}</p></body></html>')
        audit("signature.record_read", request=request, obj=req, company=req.company, ref=req.ref, format="html")
        return HttpResponse(html, content_type="text/html; charset=utf-8")
