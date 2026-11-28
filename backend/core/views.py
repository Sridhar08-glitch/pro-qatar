"""Shared view helpers and the system / business-profile endpoints."""
from __future__ import annotations

import datetime as dt

from django.db import connection
from django.utils import timezone
from django.utils.translation import gettext as _
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from audit.services import log as audit
from core import demo
from core.errors import APIError, not_found
from core.models import BusinessProfile, PolicyDocument
from core.pagination import StandardPagination
from core.permissions import HasPermission
from core.tenancy import get_context


def paginate(request, items, serialize):
    paginator = StandardPagination()
    page = paginator.paginate_queryset(items, request)
    return paginator.get_paginated_response([serialize(i) for i in page])


def parse_date(value, field: str = "date") -> dt.date | None:
    if value in (None, ""):
        return None
    try:
        return dt.date.fromisoformat(str(value))
    except ValueError:
        raise APIError("validation_error", _("Some fields are not valid."), 400, {field: [_("Use the format YYYY-MM-DD.")]})


def require(data, *names: str) -> None:
    missing = {n: [_("This field is required.")] for n in names if data.get(n) in (None, "")}
    if missing:
        raise APIError("validation_error", _("Some fields are not valid."), 400, missing)


def apply_fields(obj, data, allowed: tuple[str, ...]) -> list[str]:
    changed = []
    for f in allowed:
        if f in data:
            setattr(obj, f, data[f])
            changed.append(f)
    return changed


# ------------------------------------------------------------------------------ system status
class SystemStatus(APIView):
    """Public: lets the apps show the 'Demo data loaded' banner and a not-configured state."""

    permission_classes = [AllowAny]
    authentication_classes: list = []
    throttle_scope = "public"

    def get(self, request):
        profile = BusinessProfile.get()
        st = demo.status()
        return Response({"status": "ok", "time": timezone.now(), **st, "business_configured": not profile.missing_fields(),
                         "business_missing_count": len(profile.missing_fields()), "currency": "QAR", "timezone": "Asia/Qatar"})


# ------------------------------------------------------------------------------ business profile
def profile_dict(p: BusinessProfile, private: bool = False) -> dict:
    from documents.signed import signed_url

    def val(name):
        return None if p.is_missing(name) else getattr(p, name)

    data = {
        "legal_name": {"en": val("legal_name_en"), "ar": val("legal_name_ar")}, "trade_name": {"en": val("trade_name_en"), "ar": val("trade_name_ar")},
        "logo_url": signed_url(p.logo)["url"] if p.logo_id else None, "cr_no": val("cr_no"), "licence_no": val("licence_no"), "tax_no": val("tax_no"),
        "tax_details": p.tax_details or None, "address": {"en": val("address_en"), "ar": val("address_ar")}, "map_url": val("map_url"), "phone": val("phone"),
        "whatsapp": val("whatsapp"), "email": val("email"), "support": {"email": val("support_email"), "phone": p.support_phone or None},
        "opening_hours": val("opening_hours"), "social_links": p.social_links or None, "brand_settings": p.brand_settings or {},
        "missing": p.missing_fields(), "configured": not p.missing_fields(),
    }
    if private:  # bank details are shown to signed-in users who must pay, and to staff
        data["bank"] = {"bank_name": val("bank_name"), "account_name": val("bank_account_name"), "iban": val("bank_iban"),
                        "reference_rules": {"en": val("bank_reference_rules_en"), "ar": val("bank_reference_rules_ar")}}
    return data


class PublicBusiness(APIView):
    permission_classes = [AllowAny]
    throttle_scope = "public"

    def get(self, request):
        p = BusinessProfile.get()
        return Response(profile_dict(p, private=bool(request.user and request.user.is_authenticated)))


def policy_dict(d: PolicyDocument) -> dict:
    return {"kind": d.kind, "version": d.version, "title": {"en": d.title_en, "ar": d.title_ar}, "body": {"en": d.body_en, "ar": d.body_ar},
            "effective_from": d.effective_from, "published_at": d.created_at}


class PublicPolicies(APIView):
    permission_classes = [AllowAny]
    authentication_classes: list = []
    throttle_scope = "public"

    def get(self, request, kind=None):
        out = {}
        for k in ("privacy", "terms", "refund"):
            if kind and k != kind:
                continue
            d = PolicyDocument.objects.filter(kind=k, effective_from__lte=timezone.localdate()).order_by("-version").first()
            out[k] = policy_dict(d) if d else None
        if kind:
            if out.get(kind) is None:
                return Response({"kind": kind, "configured": False}, status=200)
            return Response(out[kind])
        return Response(out)


class StaffBusiness(APIView):
    permission_classes = [IsAuthenticated, HasPermission]
    perm_map = {"get": "staff.access", "*": "staff.business.manage"}
    TEXT = ("legal_name_en", "legal_name_ar", "trade_name_en", "trade_name_ar", "cr_no", "licence_no", "tax_no", "tax_details", "address_en", "address_ar", "map_url",
            "phone", "whatsapp", "email", "support_email", "support_phone", "opening_hours", "social_links", "bank_name", "bank_account_name", "bank_iban",
            "bank_reference_rules_en", "bank_reference_rules_ar", "brand_settings")

    def get(self, request):
        return Response(profile_dict(BusinessProfile.get(), private=True))

    def put(self, request):
        return self.patch(request)

    def patch(self, request):
        p = BusinessProfile.get()
        before = {f: getattr(p, f) for f in self.TEXT if f in request.data}
        changed = apply_fields(p, request.data, self.TEXT)
        if "logo_file" in request.FILES:
            from documents.uploads import store_upload

            p.logo = store_upload(request.FILES["logo_file"], uploader=request.user, purpose="document", allowed=["png", "jpg"], max_mb=2)
            changed.append("logo")
        p.updated_by = request.user
        p.save()
        audit("business.updated", request=request, obj=p, entity_type="BusinessProfile", fields=changed, before=str(before)[:500])
        return Response(profile_dict(p, private=True))


class StaffPolicies(APIView):
    permission_classes = [IsAuthenticated, HasPermission]
    perm_map = {"get": "staff.access", "*": "staff.business.manage"}

    def get(self, request):
        return Response([{**policy_dict(d), "id": d.id} for d in PolicyDocument.objects.all()])

    def post(self, request):
        d = request.data
        require(d, "kind", "title", "effective_from")
        if d["kind"] not in ("privacy", "terms", "refund"):
            raise APIError("validation_error", _("Some fields are not valid."), 400, {"kind": [_("Unknown value.")]})
        last = PolicyDocument.objects.filter(kind=d["kind"]).order_by("-version").first()
        doc = PolicyDocument.objects.create(kind=d["kind"], version=(last.version + 1) if last else 1, title_en=d["title"].get("en", ""), title_ar=d["title"].get("ar", ""),
                                            body_en=(d.get("body") or {}).get("en", ""), body_ar=(d.get("body") or {}).get("ar", ""),
                                            effective_from=parse_date(d["effective_from"], "effective_from"), published_by=request.user)
        audit("policy.published", request=request, obj=doc, kind=doc.kind, version=doc.version)
        return Response(policy_dict(doc), status=201)


class SetupChecklist(APIView):
    """What is still missing before go-live: business profile, fees, policies, payment provider, messaging, verification."""

    permission_classes = [IsAuthenticated, HasPermission]
    required_perm = "staff.access"

    def get(self, request):
        from accounts.models import User
        from catalogue.models import Service
        from integrations.models import IntegrationConfig

        profile = BusinessProfile.get()
        missing_fee = Service.objects.filter(active=True, fee_status="unset").count()
        demo_fee = Service.objects.filter(fee_status="demo").count()
        policies = {k: PolicyDocument.objects.filter(kind=k).exists() for k in ("privacy", "terms", "refund")}
        enabled = lambda kind: IntegrationConfig.objects.filter(kind=kind, enabled=True).exists()  # noqa: E731
        items = [
            {"key": "business_profile", "done": not profile.missing_fields(), "missing": profile.missing_fields(), "label": {"en": "Business profile", "ar": "بيانات المنشأة"}},
            {"key": "service_fees", "done": missing_fee == 0 and demo_fee == 0, "missing": missing_fee, "demo": demo_fee, "label": {"en": "Our service fees set for every active service", "ar": "تحديد أتعاب كل الخدمات"}},
            {"key": "policies", "done": all(policies.values()), "missing": [k for k, v in policies.items() if not v], "label": {"en": "Privacy, terms and refund policies", "ar": "سياسة الخصوصية والشروط والاسترجاع"}},
            {"key": "card_provider", "done": IntegrationConfig.objects.filter(kind="payment", enabled=True).exclude(provider__in=("bank_gateway",)).exists(),
             "label": {"en": "No card payment provider configured" if not IntegrationConfig.objects.filter(kind="payment", enabled=True).exists() else "Card payment provider", "ar": "مزود دفع بالبطاقات"}},
            {"key": "whatsapp", "done": enabled("whatsapp"), "label": {"en": "WhatsApp provider", "ar": "مزود واتساب"}},
            {"key": "sms", "done": enabled("sms"), "label": {"en": "SMS provider", "ar": "مزود الرسائل القصيرة"}},
            {"key": "email", "done": enabled("email"), "label": {"en": "E-mail (SMTP)", "ar": "البريد الإلكتروني"}},
            {"key": "staff", "done": User.objects.filter(kind="staff", is_active=True, is_demo=False).exists(), "label": {"en": "Staff accounts", "ar": "حسابات الموظفين"}},
            {"key": "demo_removed", "done": not demo.demo_exists(), "label": {"en": "Demo data removed", "ar": "إزالة البيانات التجريبية"}},
        ]
        return Response({"items": items, "ready": all(i["done"] for i in items), "done": sum(i["done"] for i in items), "total": len(items)})


class DemoControl(APIView):
    """Staff admin: load or purge the showcase data. Guarded by ALLOW_DEMO_DATA and audited."""

    permission_classes = [IsAuthenticated, HasPermission]
    perm_map = {"get": "staff.access", "*": "staff.demo.manage"}

    def get(self, request):
        return Response({**demo.status(), "records_by_model": demo.counts()})

    def post(self, request, action):
        from django.core.management import call_command

        demo.require_demo_allowed()
        if action == "load":
            if demo.demo_exists():
                raise APIError("demo_exists", _("Demo data is already loaded."), 409)
            call_command("seed_demo", "--yes", verbosity=0)
            audit("demo.loaded", request=request)
            return Response(demo.status(), status=201)
        if action == "purge":
            dry = bool(request.data.get("dry_run"))
            result = demo.purge(dry_run=dry)
            if not dry:
                audit("demo.purged", request=request, deleted=result.get("deleted"))
            return Response(result)
        raise not_found()
