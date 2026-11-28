from __future__ import annotations

import datetime as dt

from django.db import transaction
from django.db.models import Q
from django.utils import timezone
from django.utils.translation import gettext as _
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from audit.services import log as audit
from core.errors import APIError, not_found
from core.pagination import StandardPagination
from core.permissions import HasPermission
from core.tenancy import get_context

from . import services
from .models import (CONFIDENCE_RANK, Authority, Bundle, BundleItem, Category, DocumentType, Flow, FlowStage, GovFee, LifecycleStage,
                     PlatformModule, Service, ServiceRequirement, ServiceSource, ServiceVersion)
from .serializers import (authority_dict, bi, bundle_dict, category_dict, document_type_dict, flow_dict, requirement_dict, service_detail,
                          service_summary, source_dict)


def _is_staff(request) -> bool:
    ctx = get_context(request)
    return ctx.is_staff and ctx.has("staff.catalogue.view")


class Open(APIView):
    permission_classes = [AllowAny]
    authentication_classes: list = []
    throttle_scope = "public"


class OpenOptionalAuth(APIView):
    """Public read endpoints, but staff (with a token) see the unmasked data."""

    permission_classes = [AllowAny]
    throttle_scope = "public"


def paginate(request, items: list, serialize):
    paginator = StandardPagination()
    page = paginator.paginate_queryset(items, request)
    return paginator.get_paginated_response([serialize(i) for i in page])


# ------------------------------------------------------------------------------ public catalogue
class CategoryList(Open):
    def get(self, request):
        return Response([{**category_dict(c), "count": c.services.filter(active=True).count()} for c in Category.objects.all()])


class AuthorityList(Open):
    def get(self, request):
        return Response([authority_dict(a) for a in Authority.objects.all()])


class ServiceList(OpenOptionalAuth):
    """Search + filters: q, category, authority, audience=co|pe, popular, days_max, price_status, az=1, include_inactive (staff)."""

    def get(self, request):
        qp = request.query_params
        staff = _is_staff(request)
        qs = Service.objects.select_related("category", "authority", "flow", "merged_into")
        if not (staff and qp.get("include_inactive") in ("1", "true")):
            qs = qs.filter(active=True)
        if qp.get("q"):
            q = qp["q"].strip()
            qs = qs.filter(Q(name_en__icontains=q) | Q(name_ar__icontains=q) | Q(slug__icontains=q) | Q(authority__code__icontains=q)
                           | Q(description_en__icontains=q) | Q(official_name_en__icontains=q))
        if qp.get("category"):
            qs = qs.filter(category__slug=qp["category"])
        if qp.get("authority"):
            qs = qs.filter(authority__code=qp["authority"].upper())
        if qp.get("audience") == "co":
            qs = qs.filter(co=True)
        elif qp.get("audience") == "pe":
            qs = qs.filter(pe=True)
        if qp.get("popular") in ("1", "true"):
            qs = qs.filter(popular=True)
        if qp.get("days_max"):
            qs = qs.filter(days_max__lte=int(qp["days_max"]))
        if qp.get("price_status"):
            qs = qs.filter(price_status=qp["price_status"])
        qs = qs.order_by("name_en") if qp.get("az") in ("1", "true") else qs.order_by("-popular", "sort")
        return paginate(request, list(qs), lambda s: service_summary(s, staff))


class ServiceDetail(OpenOptionalAuth):
    def get(self, request, slug):
        staff = _is_staff(request)
        service = Service.objects.select_related("category", "authority", "flow", "merged_into").filter(slug=slug).first()
        if service is None or (not service.active and not staff):
            raise not_found()
        version = None
        if request.query_params.get("version"):
            version = service.versions.filter(number=int(request.query_params["version"])).first() or None
        elif request.query_params.get("on"):
            version = services.version_on(service, dt.date.fromisoformat(request.query_params["on"]))
        return Response(service_detail(service, version, staff))


class ServiceVersionList(OpenOptionalAuth):
    def get(self, request, slug):
        service = Service.objects.filter(slug=slug).first()
        if service is None:
            raise not_found()
        return Response([{"number": v.number, "effective_from": v.effective_from, "superseded": v.superseded, "fee_status": service.fee_status,
                          "days": {"min": v.days_min, "max": v.days_max}, "price_status": v.price_status,
                          "change_note": {"en": v.change_note_en, "ar": v.change_note_ar}, "source_update": v.source_update_id,
                          "documents": [r.document_type.code for r in v.requirements.select_related("document_type")]}
                         for v in service.versions.order_by("number")])


class BundleList(Open):
    def get(self, request):
        return Response([bundle_dict(b) for b in Bundle.objects.filter(active=True)])


class BundleDetail(Open):
    def get(self, request, slug):
        b = Bundle.objects.filter(slug=slug, active=True).first()
        if b is None:
            raise not_found()
        data = bundle_dict(b)
        data["services"] = [service_summary(i.service) for i in b.items.select_related("service__category", "service__authority", "service__flow")]
        return Response(data)


class LifecycleList(Open):
    def get(self, request):
        out: dict = {}
        for st in LifecycleStage.objects.prefetch_related("items__service"):
            out.setdefault(st.kind, []).append({"id": st.slug, "name": bi(st, "name"), "services": [i.service.slug for i in st.items.all() if i.service.active]})
        return Response(out)


class ModuleList(Open):
    def get(self, request):
        return Response([{"id": m.slug, "icon": m.icon, "name": bi(m, "name"), "text": bi(m, "text")} for m in PlatformModule.objects.all()])


class DocumentTypeList(Open):
    def get(self, request):
        return Response([document_type_dict(t) for t in DocumentType.objects.filter(active=True)])


class FlowList(Open):
    def get(self, request):
        return Response([flow_dict(f) for f in Flow.objects.prefetch_related("stages")])


class EstimateView(Open):
    """Price estimator: services + bundles + number of employees -> indicative totals."""

    def post(self, request):
        items = request.data.get("items") or []
        if not isinstance(items, list) or not items:
            raise APIError("validation_error", _("Some fields are not valid."), 400, {"items": [_("Choose at least one service or bundle.")]})
        try:
            employees = max(1, int(request.data.get("employees") or 1))
        except (TypeError, ValueError):
            raise APIError("validation_error", _("Some fields are not valid."), 400, {"employees": [_("Enter a whole number.")]})
        return Response(services.estimate(items, employees))


# ------------------------------------------------------------------------------ staff catalogue admin
class StaffView(APIView):
    permission_classes = [IsAuthenticated, HasPermission]
    perm_map: dict = {"get": "staff.catalogue.view", "*": "staff.catalogue.edit"}


class StaffServiceUpdate(StaffView):
    EDITABLE = ("co", "pe", "popular", "active", "sort", "name_en", "name_ar", "description_en", "description_ar", "official_name_en", "official_name_ar", "lifecycle_status", "status_note")

    @transaction.atomic
    def patch(self, request, slug):
        service = Service.objects.filter(slug=slug).first()
        if service is None:
            raise not_found()
        changed = {}
        for key in self.EDITABLE:
            if key in request.data:
                setattr(service, key, request.data[key])
                changed[key] = request.data[key]
        for key, model, lookup in (("category", Category, "slug"), ("authority", Authority, "code"), ("flow", Flow, "key")):
            if key in request.data:
                obj = model.objects.filter(**{lookup: request.data[key]}).first()
                if obj is None:
                    raise APIError("validation_error", _("Some fields are not valid."), 400, {key: [_("Unknown value.")]})
                setattr(service, key, obj)
                changed[key] = request.data[key]
        service.save()
        audit("catalogue.service_edited", request=request, obj=service, summary_en=f"Edited service {slug}", summary_ar=f"تعديل الخدمة {slug}", **changed)
        return Response(service_detail(service, staff=True))


class StaffServiceVersionCreate(StaffView):
    """Create a NEW requirement version (fees, durations, documents). Old versions stay readable."""

    @transaction.atomic
    def post(self, request, slug):
        service = Service.objects.filter(slug=slug).first()
        if service is None:
            raise not_found()
        d = request.data
        effective = dt.date.fromisoformat(d["effective_from"]) if d.get("effective_from") else None
        version = services.create_version(
            service, effective_from=effective, fee_minor=d.get("fee_minor"), gov_fee_estimate_minor=d.get("gov_fee_estimate_minor"),
            days_min=d.get("days_min"), days_max=d.get("days_max"), extra_step=d.get("extra_step"),
            add_documents=d.get("add_documents") or [], remove_documents=d.get("remove_documents") or [],
            set_documents=d.get("documents"), change_note_en=d.get("change_note_en", ""), change_note_ar=d.get("change_note_ar", ""), user=request.user)
        if d.get("fee_minor") is not None:
            services.sync_current_version(service)
        audit("catalogue.version_created", request=request, obj=service, version=version.number, effective_from=str(version.effective_from))
        return Response(service_detail(service, version, staff=True), status=201)


class StaffOurFee(StaffView):
    """The company's own service fee: a separate decision, never derived from research."""

    @transaction.atomic
    def put(self, request, slug):
        service = Service.objects.filter(slug=slug).first()
        if service is None:
            raise not_found()
        try:
            fee = int(request.data["fee_minor"])
            if fee < 0:
                raise ValueError
        except (KeyError, TypeError, ValueError):
            raise APIError("validation_error", _("Some fields are not valid."), 400, {"fee_minor": [_("Enter a non-negative whole number of dirhams.")]})
        before = service.fee_minor
        version = services.create_version(service, fee_minor=fee, change_note_en="Service fee set by the company", change_note_ar="تحديد أتعاب الخدمة من الشركة", user=request.user)
        audit("catalogue.our_fee_set", request=request, obj=service, before=before, after=fee, version=version.number)
        return Response(service_summary(Service.objects.get(pk=service.pk), True))


class StaffBundles(StaffView):
    def get(self, request):
        return Response([bundle_dict(b) for b in Bundle.objects.all()])

    @transaction.atomic
    def post(self, request):
        d = request.data
        if Bundle.objects.filter(slug=d.get("slug")).exists():
            raise APIError("duplicate", _("This identifier already exists."), 409)
        bundle = Bundle.objects.create(slug=d["slug"], name_en=d["name"]["en"], name_ar=d["name"].get("ar", ""), discount_pct=int(d.get("discount_pct", 0)),
                                       days_min=int(d.get("days_min", 0)), days_max=int(d.get("days_max", 0)), icon=d.get("icon", ""))
        for i, sid in enumerate(d.get("items", [])):
            BundleItem.objects.create(bundle=bundle, service=Service.objects.get(slug=sid), sort=i)
        audit("catalogue.bundle_created", request=request, obj=bundle)
        return Response(bundle_dict(bundle), status=201)


class StaffBundleDetail(StaffView):
    @transaction.atomic
    def patch(self, request, slug):
        bundle = Bundle.objects.filter(slug=slug).first()
        if bundle is None:
            raise not_found()
        d = request.data
        for key in ("discount_pct", "days_min", "days_max", "active", "icon"):
            if key in d:
                setattr(bundle, key, d[key])
        if isinstance(d.get("name"), dict):
            bundle.name_en, bundle.name_ar = d["name"].get("en", bundle.name_en), d["name"].get("ar", bundle.name_ar)
        bundle.save()
        if "items" in d:
            bundle.items.all().delete()
            for i, sid in enumerate(d["items"]):
                BundleItem.objects.create(bundle=bundle, service=Service.objects.get(slug=sid), sort=i)
        audit("catalogue.bundle_edited", request=request, obj=bundle)
        return Response(bundle_dict(bundle))


class StaffFlowDetail(StaffView):
    @transaction.atomic
    def patch(self, request, key):
        flow = Flow.objects.filter(key=key).first()
        if flow is None:
            raise not_found()
        if "rules" in request.data:
            flow.rules = request.data["rules"]
            flow.save(update_fields=["rules"])
        for st in request.data.get("stages", []):
            FlowStage.objects.filter(flow=flow, number=st["n"]).update(label_en=st["label"]["en"], label_ar=st["label"]["ar"])
        audit("catalogue.flow_edited", request=request, obj=flow)
        return Response(flow_dict(flow))


class StaffDocumentTypes(StaffView):
    def post(self, request):
        d = request.data
        t = DocumentType.objects.create(code=d["code"], name_en=d["name"]["en"], name_ar=d["name"]["ar"], scope=d.get("scope", "any"),
                                        has_expiry=bool(d.get("has_expiry")), accepted_types=",".join(d.get("accepted_types", ["pdf", "jpg", "png"])),
                                        max_size_mb=int(d.get("max_size_mb", 10)))
        audit("catalogue.document_type_created", request=request, obj=t)
        return Response(document_type_dict(t), status=201)


class StaffDocumentTypeDetail(StaffView):
    def patch(self, request, code):
        t = DocumentType.objects.filter(code=code).first()
        if t is None:
            raise not_found()
        for key in ("scope", "has_expiry", "max_size_mb", "active", "ocr_template"):
            if key in request.data:
                setattr(t, key, request.data[key])
        if "accepted_types" in request.data:
            t.accepted_types = ",".join(request.data["accepted_types"])
        if isinstance(request.data.get("name"), dict):
            t.name_en, t.name_ar = request.data["name"].get("en", t.name_en), request.data["name"].get("ar", t.name_ar)
        if "renewal_service" in request.data:
            t.renewal_service = Service.objects.filter(slug=request.data["renewal_service"]).first()
        t.save()
        audit("catalogue.document_type_edited", request=request, obj=t)
        return Response(document_type_dict(t))


# ------------------------------------------------------------------------------ verification workflow
class VerifyView(APIView):
    permission_classes = [IsAuthenticated, HasPermission]
    perm_map = {"get": "staff.catalogue.view", "*": "staff.catalogue.verify"}


def _current_versions(qs_services):
    return [services.version_on(s) for s in qs_services]


def _queue_item(kind: str, obj, service: Service, version: ServiceVersion) -> dict:
    if kind == "fee":
        label, amount, verified = f"{obj.label_en} ({obj.kind})", obj.amount_minor, obj.last_verified_at
        confidence, source = obj.confidence, obj.source
    elif kind == "document":
        label, amount, verified = obj.name_en or obj.document_type.name_en, None, obj.last_verified_at
        confidence, source = obj.confidence, obj.source
    else:
        label, amount, verified = "Service facts (duration, validity, steps)", None, version.last_verified_at
        confidence, source = version.confidence, None
    return {"type": kind, "id": obj.id, "service": service.slug, "service_name": bi(service, "name"), "category": service.category.slug,
            "authority": service.authority.code, "popular": service.popular, "version": version.number, "label": label, "amount_minor": amount,
            "confidence": confidence, "needs_verification": version.needs_verification if kind == "service" else [],
            "confidence_reason": version.confidence_reason if kind == "service" else "", "source": source_dict(source),
            "sources": [source_dict(x) for x in service.sources.all()[:6]] if kind == "service" else [],
            "last_verified_at": verified, "stale": services.is_stale(verified), "verified": verified is not None}


class VerificationQueue(VerifyView):
    """Items needing verification: unverified first, ordered by confidence (lowest first), then stale ones."""

    def get(self, request):
        qp = request.query_params
        svc_qs = Service.objects.select_related("category", "authority", "flow").filter(active=True)
        if qp.get("category"):
            svc_qs = svc_qs.filter(category__slug=qp["category"])
        if qp.get("authority"):
            svc_qs = svc_qs.filter(authority__code=qp["authority"].upper())
        if qp.get("service"):
            svc_qs = svc_qs.filter(slug=qp["service"])
        only = qp.get("type")
        rows = []
        for service in svc_qs:
            version = services.version_on(service)
            if only in (None, "", "fee"):
                rows += [_queue_item("fee", f, service, version) for f in version.fees.select_related("source")]
            if only in (None, "", "document"):
                rows += [_queue_item("document", r, service, version) for r in version.requirements.select_related("document_type", "source")]
            if only in (None, "", "service"):
                rows.append(_queue_item("service", version, service, version))
        if qp.get("stale") in ("1", "true"):
            rows = [r for r in rows if r["stale"]]
        elif qp.get("include_verified") not in ("1", "true"):
            rows = [r for r in rows if not r["verified"] or r["stale"]]
        if qp.get("confidence"):
            rows = [r for r in rows if r["confidence"] == qp["confidence"]]
        rows.sort(key=lambda r: (CONFIDENCE_RANK[r["confidence"]], not r["popular"], r["service"], r["type"]))
        return paginate(request, rows, lambda r: r)


class VerificationStats(VerifyView):
    def get(self, request):
        out = {"fees": {"total": 0, "verified": 0, "stale": 0}, "documents": {"total": 0, "verified": 0, "stale": 0}, "services": {"total": 0, "verified": 0, "stale": 0},
               "by_confidence": {k: 0 for k in CONFIDENCE_RANK}, "price_status": {}, "stale_after_days": services.stale_days()}
        for service in Service.objects.filter(active=True):
            v = services.version_on(service)
            out["price_status"][v.price_status] = out["price_status"].get(v.price_status, 0) + 1
            out["by_confidence"][v.confidence] += 1
            for key, rows in (("fees", v.fees.all()), ("documents", v.requirements.all())):
                for r in rows:
                    out[key]["total"] += 1
                    out[key]["verified"] += int(r.last_verified_at is not None)
                    out[key]["stale"] += int(services.is_stale(r.last_verified_at))
            out["services"]["total"] += 1
            out["services"]["verified"] += int(v.last_verified_at is not None)
            out["services"]["stale"] += int(services.is_stale(v.last_verified_at))
        return Response(out)


def _resolve(kind: str, pk):
    model = {"fee": GovFee, "document": ServiceRequirement, "service": ServiceVersion}.get(kind)
    if model is None:
        raise APIError("validation_error", _("Some fields are not valid."), 400, {"type": [_("Use fee, document or service.")]})
    obj = model.objects.filter(pk=pk).first()
    if obj is None:
        raise not_found()
    version = obj if kind == "service" else obj.version
    return obj, version


def _attach_source(request, service: Service, obj, kind: str):
    url = (request.data.get("source_url") or "").strip()
    if not url:
        return None
    source, _created = ServiceSource.objects.update_or_create(
        service=service, url=url[:600], defaults={"source_type": request.data.get("source_type") if request.data.get("source_type") in ("official", "secondary") else "official",
                                                   "title": (request.data.get("source_title") or "")[:400], "retrieved_on": timezone.localdate(), "added_by": request.user})
    if kind in ("fee", "document"):
        obj.source = source
    return source


class VerificationConfirm(VerifyView):
    """Confirm an item is correct as stored: sets last_verified_at / verified_by, with an optional source link and note."""

    @transaction.atomic
    def post(self, request):
        kind, obj, version = request.data.get("type"), None, None
        obj, version = _resolve(kind, request.data.get("id"))
        _attach_source(request, version.service, obj, kind)
        obj.last_verified_at, obj.verified_by = timezone.now(), request.user
        if kind != "service":
            obj.verification_note = (request.data.get("note") or "")[:500]
            obj.confidence = "high"
        else:
            obj.confidence = "high"
            obj.needs_verification = []
        obj.save()
        services.recompute_version(version)
        audit("catalogue.fact_verified", request=request, obj=version.service, kind=kind, item=obj.pk, note=request.data.get("note", ""),
              source=request.data.get("source_url", ""), summary_en=f"Verified {kind} for {version.service.slug}", summary_ar=f"تم التحقق من {kind} للخدمة {version.service.slug}")
        return Response({"verified": True, "price_status": ServiceVersion.objects.get(pk=version.pk).price_status})


class VerificationCorrect(VerifyView):
    """Correct a fee, a document or the service facts, citing a source and a note (both audited)."""

    FEE_FIELDS = ("label_en", "label_ar", "unit", "conditions", "notes", "included_in_estimate")
    DOC_FIELDS = ("required", "name_en", "name_ar", "instructions_en", "instructions_ar")
    SERVICE_FIELDS = ("validity", "processing_official", "channel", "applicant", "steps", "conditions", "late_penalty", "days_min", "days_max")

    @transaction.atomic
    def post(self, request):
        d = request.data
        kind = d.get("type")
        obj, version = _resolve(kind, d.get("id"))
        if not (d.get("source_url") or d.get("note")):
            raise APIError("validation_error", _("Some fields are not valid."), 400, {"note": [_("Give a source link or a note explaining the correction.")]})
        before = {}
        if kind == "fee":
            if "amount_qar" in d or "amount_minor" in d:
                before["amount_minor"] = obj.amount_minor
                raw = d.get("amount_minor") if "amount_minor" in d else (None if d["amount_qar"] is None else round(float(d["amount_qar"]) * 100))
                if raw is not None and int(raw) < 0:
                    raise APIError("validation_error", _("Some fields are not valid."), 400, {"amount_qar": [_("Amount cannot be negative.")]})
                obj.amount_minor = None if raw is None else int(raw)
            fields = self.FEE_FIELDS
        elif kind == "document":
            fields = self.DOC_FIELDS
        else:
            fields = self.SERVICE_FIELDS
        for f in fields:
            if f in d:
                before[f] = getattr(obj, f)
                setattr(obj, f, d[f])
        if kind == "service" and ("days_min" in d or "days_max" in d):
            obj.duration_status = "research" if obj.days_min is not None else "to_confirm"
        _attach_source(request, version.service, obj, kind)
        obj.last_verified_at, obj.verified_by, obj.confidence = timezone.now(), request.user, "high"
        if kind != "service":
            obj.verification_note = (d.get("note") or "")[:500]
        obj.save()
        services.recompute_version(version)
        audit("catalogue.fact_corrected", request=request, obj=version.service, kind=kind, item=obj.pk, before=str(before), note=d.get("note", ""),
              source=d.get("source_url", ""), summary_en=f"Corrected {kind} for {version.service.slug}", summary_ar=f"تصحيح {kind} للخدمة {version.service.slug}")
        return Response({"corrected": True, "price_status": ServiceVersion.objects.get(pk=version.pk).price_status})
