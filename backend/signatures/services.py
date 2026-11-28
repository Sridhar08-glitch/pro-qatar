"""In-product e-signature: request, sign (drawn or typed), decline, cancel, verify. No third party.

Who may sign (enforced in :func:`check_may_sign`):
  * a company document: an active member of THAT company with the role owner or admin (and, when the request names a designated
    signer, only that person);
  * an individual document: the individual themselves;
  * staff never sign for a client (they request, remind, cancel and read the record).
"""
from __future__ import annotations

import base64
import binascii
import datetime as dt
import hashlib
import hmac
import io
import json
import re

from django.conf import settings
from django.core.files.uploadedfile import SimpleUploadedFile
from django.db import transaction
from django.utils import timezone
from django.utils.translation import gettext as _

from audit.services import log as audit
from core.errors import APIError, conflict
from core.models import BusinessProfile, Counter
from core.utils import client_ip
from documents.storage import get_storage
from documents.uploads import store_upload

from .models import SignatureRequest

SIGNER_ROLES = ("owner", "admin")
MAX_SIGNATURE_BYTES = 400 * 1024
MAX_SIGNATURE_PIXELS = (1600, 800)
DEFAULT_EXPIRY_DAYS = 14
ID_TYPES = ("qid", "passport")


# ------------------------------------------------------------------------------ document text
def _provider_name(lang: str) -> str:
    p = BusinessProfile.get()
    if lang == "ar":
        return p.legal_name_ar or p.trade_name_ar or "برو قطر"
    return p.legal_name_en or p.trade_name_en or "ProQatar"


def default_document(kind: str, owner, scope_en: str = "", scope_ar: str = "", valid_months: int | None = None) -> dict:
    """Built in bilingual texts. They are plain contract wording, NOT legal advice: have them reviewed before going live."""
    name_en = owner.name
    name_ar = getattr(owner, "name_ar", "") or owner.name
    cr = getattr(owner, "cr_no", "")
    en_party = f"{name_en}" + (f" (commercial registration no. {cr})" if cr else "")
    ar_party = f"{name_ar}" + (f" (سجل تجاري رقم {cr})" if cr else "")
    pen, par = _provider_name("en"), _provider_name("ar")
    months = valid_months or 12
    if kind == SignatureRequest.POA:
        return {
            "title_en": "Power of attorney for government transactions", "title_ar": "وكالة لإنجاز المعاملات الحكومية", "valid_months": months,
            "body_en": (f"I, the undersigned, on behalf of {en_party}, appoint {pen} as our representative (PRO) to submit, follow up and collect transactions with the "
                        f"government authorities of the State of Qatar for the services we request through the ProQatar platform"
                        f"{(': ' + scope_en) if scope_en else ''}.\n\n"
                        "1. The representative may submit applications and documents, pay government fees on our behalf at cost against a receipt, and receive the resulting documents.\n"
                        "2. The representative may not sell, transfer or encumber any asset of ours, and may not act outside the services we request in the platform.\n"
                        f"3. This authorisation is valid for {months} months from the date of signature unless we revoke it earlier in writing.\n"
                        "4. I confirm that I am authorised to sign for the party named above and that the details I give are correct."),
            "body_ar": (f"أنا الموقّع أدناه، نيابةً عن {ar_party}، أوكّل {par} ممثلاً (مندوب علاقات حكومية) لتقديم ومتابعة واستلام المعاملات لدى الجهات الحكومية في دولة قطر "
                        f"للخدمات التي نطلبها عبر منصة برو قطر{(': ' + scope_ar) if scope_ar else ''}.\n\n"
                        "1. يحق للوكيل تقديم الطلبات والمستندات ودفع الرسوم الحكومية نيابةً عنا بالتكلفة مقابل إيصال، واستلام المستندات الناتجة.\n"
                        "2. لا يحق للوكيل بيع أي من أصولنا أو نقلها أو رهنها، ولا التصرف خارج الخدمات التي نطلبها في المنصة.\n"
                        f"3. تسري هذه الوكالة لمدة {months} شهراً من تاريخ التوقيع ما لم نلغها كتابياً قبل ذلك.\n"
                        "4. أقرّ بأنني مخوّل بالتوقيع عن الجهة المذكورة أعلاه وأن البيانات التي أقدمها صحيحة."),
        }
    if kind == SignatureRequest.AUTHORISATION:
        return {
            "title_en": f"Authorisation to {pen}", "title_ar": f"تفويض إلى {par}", "valid_months": months,
            "body_en": (f"On behalf of {en_party}, I authorise {pen} to access the documents and information we upload to the ProQatar platform and to use them only to "
                        f"prepare and submit the transactions we request{(': ' + scope_en) if scope_en else ''}.\n\n"
                        f"This authorisation is valid for {months} months from the date of signature unless withdrawn in writing."),
            "body_ar": (f"نيابةً عن {ar_party}، أفوّض {par} بالاطلاع على المستندات والمعلومات التي نرفعها إلى منصة برو قطر واستخدامها فقط لإعداد وتقديم المعاملات "
                        f"التي نطلبها{(': ' + scope_ar) if scope_ar else ''}.\n\n"
                        f"يسري هذا التفويض لمدة {months} شهراً من تاريخ التوقيع ما لم يُسحب كتابياً."),
        }
    return {}


# ------------------------------------------------------------------------------ hashing
def _canonical(obj) -> bytes:
    return json.dumps(obj, sort_keys=True, ensure_ascii=False, separators=(",", ":"), default=str).encode("utf-8")


def content_hash(req: SignatureRequest) -> str:
    owner = req.owner
    return hashlib.sha256(_canonical({
        "ref": req.ref, "kind": req.kind, "owner_type": "company" if req.company_id else "individual", "owner_id": owner.pk, "owner_name": owner.name,
        "title_en": req.title_en, "title_ar": req.title_ar, "body_en": req.body_en, "body_ar": req.body_ar, "valid_months": req.valid_months,
    })).hexdigest()


def _signature_sha(req: SignatureRequest) -> str:
    return req.signature_file.sha256 if req.signature_file_id else ""


def record_hash(req: SignatureRequest) -> str:
    return hashlib.sha256(_canonical({
        "ref": req.ref, "content_sha256": req.content_sha256, "signer_id": req.signer_id, "signer_role": req.signer_role, "signer_name": req.signer_name,
        "id_type": req.signer_id_type, "id_number": req.signer_id_number, "method": req.method, "signature_text": req.signature_text,
        "signature_sha256": _signature_sha(req), "signed_at": req.signed_at.astimezone(dt.timezone.utc).isoformat() if req.signed_at else "",
        "ip": req.signer_ip or "", "user_agent": req.signer_user_agent, "valid_until": req.valid_until,
    })).hexdigest()


def _seal(digest: str) -> str:
    key = hashlib.sha256(("proqatar.esign|" + settings.SECRET_KEY).encode()).digest()
    return hmac.new(key, digest.encode(), hashlib.sha256).hexdigest()


def verify_record(req: SignatureRequest) -> dict:
    """Recompute every hash from the stored fields and the stored signature image. ``valid`` is False if anything was altered."""
    if req.status != SignatureRequest.SIGNED:
        return {"valid": None, "checks": {}, "reason": "not_signed"}
    image_ok = True
    if req.signature_file_id:
        try:
            image_ok = hashlib.sha256(get_storage().read(req.signature_file.storage_key)).hexdigest() == req.signature_file.sha256
        except Exception:
            image_ok = False
    checks = {"content": content_hash(req) == req.content_sha256, "record": record_hash(req) == req.record_sha256,
              "seal": hmac.compare_digest(_seal(req.record_sha256), req.seal or ""), "signature_image": image_ok}
    return {"valid": all(checks.values()), "checks": checks}


# ------------------------------------------------------------------------------ requests
def _expire_if_due(req: SignatureRequest) -> SignatureRequest:
    if req.status == SignatureRequest.PENDING and req.expires_at <= timezone.now():
        req.status = SignatureRequest.EXPIRED
        req.save(update_fields=["status", "updated_at"])
    return req


def expire_overdue() -> int:
    return SignatureRequest.objects.filter(status=SignatureRequest.PENDING, expires_at__lte=timezone.now()).update(status=SignatureRequest.EXPIRED)


def eligible_signers(req: SignatureRequest) -> list:
    from accounts.models import User

    if req.individual_id:
        return [req.individual.user]
    if req.designated_signer_id:
        return [req.designated_signer] if req.designated_signer.is_active else []
    return list(User.objects.filter(memberships__company=req.company, memberships__is_active=True, memberships__role__in=SIGNER_ROLES, is_active=True).distinct())


@transaction.atomic
def create_request(*, kind: str, owner: dict, by, by_staff: bool, title_en: str = "", title_ar: str = "", body_en: str = "", body_ar: str = "", scope_en: str = "",
                   scope_ar: str = "", valid_months: int | None = None, designated_signer=None, expires_in_days: int | None = None, request=None) -> SignatureRequest:
    company, individual = owner.get("company"), owner.get("individual")
    if kind not in dict(SignatureRequest.KINDS):
        raise APIError("validation_error", _("Some fields are not valid."), 400, {"kind": [_("Unknown document kind.")]})
    target = company or individual
    base = default_document(kind, target, scope_en, scope_ar, valid_months)
    if kind == SignatureRequest.OTHER and not (body_en.strip() and (title_en.strip())):
        raise APIError("validation_error", _("Some fields are not valid."), 400, {"body_en": [_("Provide the title and the text to be signed.")]})
    if by_staff and body_en.strip():  # staff may supply their own wording; clients always get the built in text
        base = {**base, "title_en": title_en or base.get("title_en", ""), "title_ar": title_ar or base.get("title_ar", ""), "body_en": body_en, "body_ar": body_ar or base.get("body_ar", ""),
                "valid_months": valid_months if valid_months is not None else base.get("valid_months")}
    if not base.get("body_en"):
        raise APIError("validation_error", _("Some fields are not valid."), 400, {"kind": [_("Unknown document kind.")]})
    if designated_signer is not None:
        ok = company is not None and designated_signer.memberships.filter(company=company, is_active=True, role__in=SIGNER_ROLES).exists() \
            or individual is not None and individual.user_id == designated_signer.pk
        if not ok:
            raise APIError("validation_error", _("Some fields are not valid."), 400, {"designated_signer": [_("This person may not sign for this account (owner or admin of the company only).")]})
    days = int(expires_in_days or DEFAULT_EXPIRY_DAYS)
    if not 1 <= days <= 90:
        raise APIError("validation_error", _("Some fields are not valid."), 400, {"expires_in_days": [_("Use 1 to 90 days.")]})
    req = SignatureRequest(ref=f"SIG-{Counter.next('signature'):05d}", kind=kind, company=company, individual=individual, title_en=base["title_en"][:200], title_ar=base.get("title_ar", "")[:200],
                           body_en=base["body_en"], body_ar=base.get("body_ar", ""), valid_months=base.get("valid_months"), requested_by=by, requested_by_staff=by_staff,
                           designated_signer=designated_signer, expires_at=timezone.now() + dt.timedelta(days=days))
    req.content_sha256 = content_hash(req)
    req.save()
    audit("signature.requested", actor=by, obj=req, request=request, company=company, ref=req.ref, kind=kind, by_staff=by_staff, content_sha256=req.content_sha256,
          designated_signer=getattr(designated_signer, "pk", None))
    _notify_signers(req)
    return req


def _notify_signers(req: SignatureRequest) -> None:
    from notifications.services import notify

    for user in eligible_signers(req):
        if req.requested_by_id == user.pk:
            continue
        notify(user, "document", tone="warn", title_en=f"Signature needed: {req.title_en}", title_ar=f"مطلوب توقيعك: {req.title_ar or req.title_en}",
               link=f"{settings.FRONTEND_BASE_URL}/signatures/{req.ref}", company=req.company, dedupe_key=f"sig-request-{req.pk}-{user.pk}")


# ------------------------------------------------------------------------------ signing
def check_may_sign(req: SignatureRequest, ctx) -> str:
    """Return the signer's role label or raise 403. ``ctx`` is the tenancy AccessContext."""
    deny = APIError("signer_not_allowed", _("You are not allowed to sign this document."), 403)
    if ctx.is_staff or not ctx.authenticated:
        raise APIError("signer_not_allowed", _("Staff cannot sign on behalf of a client."), 403)
    if req.company_id:
        if ctx.company is None or ctx.company.pk != req.company_id or ctx.membership is None or ctx.membership.role not in SIGNER_ROLES:
            raise APIError("signer_not_allowed", _("Only an owner or admin of the company may sign this document."), 403)
        if req.designated_signer_id and req.designated_signer_id != ctx.user.pk:
            raise APIError("signer_not_allowed", _("This document must be signed by the person it was addressed to."), 403)
        return ctx.membership.role
    if ctx.individual is None or ctx.individual.pk != req.individual_id:
        raise deny
    return "individual"


def _signature_png(method: str, data: dict, signer_name: str) -> tuple[bytes, str]:
    """Return (png bytes, typed text). Drawn input is a PNG (data URL or base64); typed input is rendered here. Output is always a flattened RGB PNG."""
    from PIL import Image, ImageDraw, ImageFont

    if method == "drawn":
        raw = str(data.get("signature") or "")
        if not raw:
            raise APIError("validation_error", _("Some fields are not valid."), 400, {"signature": [_("Draw your signature.")]})
        if raw.startswith("data:"):
            head, _sep, raw = raw.partition(",")
            if "image/png" not in head:
                raise APIError("file_type_not_allowed", _("The drawn signature must be a PNG image."), 415)
        try:
            blob = base64.b64decode(raw, validate=False)
        except (binascii.Error, ValueError):
            raise APIError("file_corrupt", _("The signature image could not be read."), 400)
        if len(blob) > MAX_SIGNATURE_BYTES:
            raise APIError("file_too_large", _("The signature image is too large."), 413)
        if not blob.startswith(b"\x89PNG\r\n\x1a\n"):
            raise APIError("file_type_not_allowed", _("The drawn signature must be a PNG image."), 415)
        try:
            with Image.open(io.BytesIO(blob)) as img:
                img.load()
                if img.width > MAX_SIGNATURE_PIXELS[0] or img.height > MAX_SIGNATURE_PIXELS[1] or img.width < 40 or img.height < 20:
                    raise ValueError("size")
                rgba = img.convert("RGBA")
        except Exception:
            raise APIError("file_corrupt", _("The signature image could not be read."), 400)
        flat = Image.new("RGB", rgba.size, (255, 255, 255))
        flat.paste(rgba, mask=rgba.split()[3])
        ink = sum(1 for px in flat.convert("L").getdata() if px < 200)
        if ink < 30:
            raise APIError("validation_error", _("Some fields are not valid."), 400, {"signature": [_("The signature is empty. Draw it again.")]})
        out = io.BytesIO()
        flat.save(out, "PNG")
        return out.getvalue(), ""
    typed = re.sub(r"\s+", " ", str(data.get("typed_name") or "")).strip()
    if not 2 <= len(typed) <= 80:
        raise APIError("validation_error", _("Some fields are not valid."), 400, {"typed_name": [_("Type your full name (2 to 80 characters).")]})
    try:
        font = ImageFont.load_default(size=72)
    except TypeError:  # very old Pillow
        font = ImageFont.load_default()
    probe = ImageDraw.Draw(Image.new("RGB", (10, 10)))
    box = probe.textbbox((0, 0), typed, font=font)
    w, h = max(240, box[2] - box[0] + 60), max(120, box[3] - box[1] + 60)
    img = Image.new("RGB", (min(w, MAX_SIGNATURE_PIXELS[0]), min(h, MAX_SIGNATURE_PIXELS[1])), (255, 255, 255))
    ImageDraw.Draw(img).text((30 - box[0], 30 - box[1]), typed, fill=(20, 30, 90), font=font)
    out = io.BytesIO()
    img.save(out, "PNG")
    return out.getvalue(), typed


def _clean_identity(data: dict) -> tuple[str, str, str]:
    errors: dict[str, list] = {}
    name = re.sub(r"\s+", " ", str(data.get("signer_name") or "")).strip()
    if not 3 <= len(name) <= 160:
        errors["signer_name"] = [_("Enter your full legal name.")]
    id_type = str(data.get("id_type") or "qid").lower()
    id_number = re.sub(r"[\s-]", "", str(data.get("id_number") or ""))
    if id_type not in ID_TYPES:
        errors["id_type"] = [_("Use qid or passport.")]
    elif id_type == "qid" and not re.fullmatch(r"\d{11}", id_number):
        errors["id_number"] = [_("A Qatar ID number has 11 digits.")]
    elif id_type == "passport" and not re.fullmatch(r"[A-Za-z0-9]{5,20}", id_number):
        errors["id_number"] = [_("Enter a valid passport number.")]
    if data.get("accept") is not True:
        errors["accept"] = [_("You must confirm that you have read and accept this document.")]
    if errors:
        raise APIError("validation_error", _("Some fields are not valid."), 400, errors)
    return name, id_type, id_number.upper()


@transaction.atomic
def sign(req: SignatureRequest, ctx, data: dict, request=None) -> SignatureRequest:
    req = SignatureRequest.objects.select_for_update().select_related("company", "individual", "designated_signer").get(pk=req.pk)
    _expire_if_due(req)
    if req.status == SignatureRequest.SIGNED:
        raise conflict("already_signed", _("This document is already signed."))
    if req.status != SignatureRequest.PENDING:
        raise conflict("signature_closed", _("This signature request is no longer open."))
    role = check_may_sign(req, ctx)
    name, id_type, id_number = _clean_identity(data)
    seen = str(data.get("document_hash") or "")
    if seen and seen != req.content_sha256:
        raise conflict("document_changed", _("The document changed after you opened it. Reload and read it again."))
    method = str(data.get("method") or "")
    if method not in ("drawn", "typed"):
        raise APIError("validation_error", _("Some fields are not valid."), 400, {"method": [_("Use drawn or typed.")]})
    png, typed = _signature_png(method, data, name)
    stored = store_upload(SimpleUploadedFile(f"signature-{req.ref}.png", png, "image/png"), uploader=ctx.user, purpose="other", allowed=["png"], max_mb=1,
                          company=req.company, individual=req.individual)
    now = timezone.now()
    req.status, req.signed_at, req.signer, req.signer_role = SignatureRequest.SIGNED, now, ctx.user, role
    req.signer_name, req.signer_id_type, req.signer_id_number = name, id_type, id_number
    req.method, req.signature_text, req.signature_file = method, typed, stored
    req.signer_ip, req.signer_user_agent = _normal_ip(client_ip(request)), (request.META.get("HTTP_USER_AGENT", "")[:300] if request is not None else "")
    if req.valid_months:
        local = timezone.localtime(now).date()
        month_index = local.month - 1 + req.valid_months
        year, month = local.year + month_index // 12, month_index % 12 + 1
        last = (dt.date(year + (month == 12), month % 12 + 1, 1) - dt.timedelta(days=1)).day
        req.valid_until = dt.date(year, month, min(local.day, last))
    req.record_sha256 = record_hash(req)
    req.seal = _seal(req.record_sha256)
    req.save()
    audit("signature.signed", actor=ctx.user, obj=req, request=request, company=req.company, ref=req.ref, method=method, signer_name=name, id_type=id_type,
          record_sha256=req.record_sha256, signature_sha256=stored.sha256)
    _notify_after_sign(req)
    return req


def _notify_after_sign(req: SignatureRequest) -> None:
    from notifications.services import notify, owner_recipients

    seen = set()
    for user in ([req.requested_by] if req.requested_by_id and req.requested_by_staff else []) + owner_recipients(req.company, req.individual, roles=("owner", "admin")):
        if user is None or user.pk in seen:
            continue
        seen.add(user.pk)
        notify(user, "document", tone="ok", title_en=f"{req.title_en} was signed by {req.signer_name}", title_ar=f"تم توقيع {req.title_ar or req.title_en} من {req.signer_name}",
               link=f"{settings.FRONTEND_BASE_URL}/signatures/{req.ref}", company=req.company, dedupe_key=f"sig-signed-{req.pk}-{user.pk}")


@transaction.atomic
def decline(req: SignatureRequest, ctx, reason: str, request=None) -> SignatureRequest:
    req = SignatureRequest.objects.select_for_update().get(pk=req.pk)
    _expire_if_due(req)
    if req.status != SignatureRequest.PENDING:
        raise conflict("signature_closed", _("This signature request is no longer open."))
    check_may_sign(req, ctx)
    req.status, req.decided_reason, req.decided_by, req.decided_at = SignatureRequest.DECLINED, str(reason or "")[:300], ctx.user, timezone.now()
    req.save()
    audit("signature.declined", actor=ctx.user, obj=req, request=request, company=req.company, ref=req.ref, reason=req.decided_reason)
    return req


@transaction.atomic
def cancel(req: SignatureRequest, staff, reason: str = "", request=None) -> SignatureRequest:
    req = SignatureRequest.objects.select_for_update().get(pk=req.pk)
    _expire_if_due(req)
    if req.status != SignatureRequest.PENDING:
        raise conflict("signature_closed", _("Only an open request can be cancelled."))
    req.status, req.decided_reason, req.decided_by, req.decided_at = SignatureRequest.CANCELLED, str(reason or "")[:300], staff, timezone.now()
    req.save()
    audit("signature.cancelled", actor=staff, obj=req, request=request, company=req.company, ref=req.ref, reason=req.decided_reason)
    return req


def remind_signers(req: SignatureRequest, by, request=None) -> int:
    from notifications.services import notify

    _expire_if_due(req)
    if req.status != SignatureRequest.PENDING:
        raise conflict("signature_closed", _("Only an open request can be reminded."))
    stamp = timezone.now().strftime("%Y%m%d%H")
    n = 0
    for user in eligible_signers(req):
        if notify(user, "document", tone="warn", title_en=f"Reminder: signature needed: {req.title_en}", title_ar=f"تذكير: مطلوب توقيعك: {req.title_ar or req.title_en}",
                  link=f"{settings.FRONTEND_BASE_URL}/signatures/{req.ref}", company=req.company, dedupe_key=f"sig-remind-{req.pk}-{user.pk}-{stamp}"):
            n += 1
    audit("signature.reminded", actor=by, obj=req, request=request, company=req.company, ref=req.ref, sent=n)
    return n


def _normal_ip(value):
    import ipaddress

    try:
        return ipaddress.ip_address((value or "").strip()).compressed
    except ValueError:
        return None
