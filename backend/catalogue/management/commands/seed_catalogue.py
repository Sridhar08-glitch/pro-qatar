"""Seed the whole catalogue from catalogue/data/catalogue.json (converted from catalog.js). Idempotent."""
from __future__ import annotations

import datetime as dt
import json
from pathlib import Path

from django.core.management.base import BaseCommand
from django.db import transaction

from catalogue import research, services
from catalogue.models import (Authority, Bundle, BundleItem, Category, DocumentType, Flow, FlowStage, LifecycleStage,
                              LifecycleStageService, PlatformModule, Service, ServiceRequirement, ServiceVersion)
from documents.models import RejectionReason
from notifications.models import MessageTemplate
from requests_app.models import CannedReply

DATA = Path(__file__).resolve().parents[2] / "data"
FIRST_EFFECTIVE = dt.date(2020, 1, 1)
EXPECTED = {"services": 102, "categories": 10, "bundles": 7}


class Command(BaseCommand):
    help = "Load or refresh the service catalogue (102 services, 10 categories, 7 bundles). Safe to run repeatedly."

    @transaction.atomic
    def handle(self, *args, **options):
        data = json.loads((DATA / "catalogue.json").read_text(encoding="utf-8"))
        extras = json.loads((DATA / "extras.json").read_text(encoding="utf-8"))

        for i, (code, names) in enumerate(data["authorities"].items()):
            Authority.objects.update_or_create(code=code, defaults={"name_en": names["en"], "name_ar": names["ar"], "sort": i})

        for i, cat in enumerate(data["categories"]):
            Category.objects.update_or_create(slug=cat["id"], defaults={"icon": cat.get("icon", ""), "name_en": cat["en"], "name_ar": cat["ar"], "sort": i})

        meta = extras["document_type_meta"]
        for key, names in data["docs"].items():
            m = meta.get(key, {})
            DocumentType.objects.update_or_create(code=key, defaults={
                "name_en": names["en"], "name_ar": names["ar"], "scope": m.get("scope", "any"), "has_expiry": m.get("has_expiry", False),
                "ocr_template": m.get("ocr", ""), "accepted_types": m.get("accepted", "pdf,jpg,png"),
            })
        for extra in extras["document_types"]:
            DocumentType.objects.update_or_create(code=extra["code"], defaults={
                "name_en": extra["en"], "name_ar": extra["ar"], "scope": extra["scope"], "has_expiry": extra.get("has_expiry", False),
            })

        rules = extras["flow_rules"]["default"]
        for key, stages in data["flows"].items():
            flow, _ = Flow.objects.get_or_create(key=key, defaults={"name_en": key.title(), "name_ar": key, "rules": rules})
            for st in stages:
                FlowStage.objects.update_or_create(flow=flow, number=st["id"], defaults={"label_en": st["en"], "label_ar": st["ar"]})

        for i, s in enumerate(data["services"]):
            service, _ = Service.objects.update_or_create(slug=s["id"], defaults={
                "category": Category.objects.get(slug=s["cat"]), "authority": Authority.objects.get(code=s["auth"]),
                "flow": Flow.objects.get(key=s["flow"]), "co": bool(s["co"]), "pe": bool(s["pe"]), "popular": bool(s["popular"]),
                "name_en": s["en"], "name_ar": s["ar"], "sort": i,
            })
            if not service.versions.exists():
                version = ServiceVersion.objects.create(
                    service=service, number=1, effective_from=FIRST_EFFECTIVE, fee_minor=None,
                    gov_fee_estimate_minor=None, days_min=None, days_max=None, duration_status="to_confirm",
                    change_note_en="Initial requirements", change_note_ar="المتطلبات الأولية",
                )
                for order, doc in enumerate(s["docs"]):
                    ServiceRequirement.objects.create(version=version, document_type=DocumentType.objects.get(code=doc), required=True, sort=order)
            services.sync_current_version(service)

        for i, b in enumerate(data["bundles"]):
            bundle, _ = Bundle.objects.update_or_create(slug=b["id"], defaults={
                "icon": b.get("icon", ""), "name_en": b["en"], "name_ar": b["ar"], "sort": i,
            })
            for order, sid in enumerate(b["items"]):
                BundleItem.objects.update_or_create(bundle=bundle, service=Service.objects.get(slug=sid), defaults={"sort": order})

        for kind, stages in data["lifecycles"].items():
            for i, st in enumerate(stages):
                stage, _ = LifecycleStage.objects.update_or_create(kind=kind, slug=st["id"], defaults={"name_en": st["en"], "name_ar": st["ar"], "sort": i})
                for order, sid in enumerate(st["items"]):
                    LifecycleStageService.objects.update_or_create(stage=stage, service=Service.objects.get(slug=sid), defaults={"sort": order})

        for i, m in enumerate(data["modules"]):
            PlatformModule.objects.update_or_create(slug=m["id"], defaults={
                "icon": m.get("icon", ""), "name_en": m["en"], "name_ar": m["ar"], "text_en": m["text"]["en"], "text_ar": m["text"]["ar"], "sort": i})

        for code, service_slug in extras["renewal_services"].items():
            DocumentType.objects.filter(code=code).update(renewal_service=Service.objects.filter(slug=service_slug).first())

        for i, r in enumerate(extras["rejection_reasons"]):
            RejectionReason.objects.update_or_create(code=r["code"], defaults={"name_en": r["en"], "name_ar": r["ar"], "sort": i})
        for i, c in enumerate(extras["canned_replies"]):
            CannedReply.objects.update_or_create(key=c["key"], defaults={"title_en": c["en"], "title_ar": c["ar"], "body_en": c["body_en"], "body_ar": c["body_ar"], "sort": i})
            MessageTemplate.objects.update_or_create(key=f"canned_{c['key']}", channel="any", defaults={
                "subject_en": c["en"], "subject_ar": c["ar"], "body_en": c["body_en"], "body_ar": c["body_ar"]})

        base_services = Service.objects.filter(sort__lt=1000).count()
        stats = research.apply_research()
        from updates.research_drafts import create_research_drafts

        drafts = create_research_drafts()

        counts = {"services": Service.objects.count(), "categories": Category.objects.count(), "bundles": Bundle.objects.count()}
        counts["services"] = base_services  # the original catalogue; research additions are reported separately
        problems = [f"{k}: expected {v}, found {counts[k]}" for k, v in EXPECTED.items() if counts[k] != v]
        if problems:
            raise SystemExit("Catalogue verification failed: " + "; ".join(problems))
        if options.get("verbosity", 1) > 0:
            self.stdout.write(self.style.SUCCESS(
                f"Research overlay: {stats}. Draft government updates from research: {drafts}. Total services now {Service.objects.count()} ({Service.objects.filter(active=True).count()} active).\n"
                f"Catalogue ready: {counts['services']} base services, {counts['categories']} categories, {counts['bundles']} bundles, "
                f"{DocumentType.objects.count()} document types, {Authority.objects.count()} authorities."))
