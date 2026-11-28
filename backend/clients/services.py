"""Client rules: compliance score, employee import, self-service links."""
from __future__ import annotations

import csv
import datetime as dt
import io
import secrets

from django.conf import settings
from django.core import signing
from django.db import transaction
from django.utils import timezone
from django.utils.translation import gettext as _

from audit.services import log as audit
from core.errors import APIError
from core.utils import today

from .models import AccessLink, Company, Employee, Individual

COMPANY_BASELINE = ["cr", "commercial-licence", "est", "tax-card", "chamber-cert"]
PERSON_BASELINE = ["qid", "passport", "health-card"]
FAMILY_BASELINE = ["qid", "passport"]
SALT = "proqatar.access-link"


# ------------------------------------------------------------------------------ compliance
def _issue(kind: str, doc_type, owner: str, days: int | None, owner_id: str, document_id=None, severity: int = 0) -> dict:
    return {"kind": kind, "document_type": doc_type.code, "document_name": {"en": doc_type.name_en, "ar": doc_type.name_ar}, "owner": owner,
            "owner_ref": owner_id, "days_left": days, "document_id": document_id, "severity": severity,
            "renewal_service": doc_type.renewal_service.slug if doc_type.renewal_service_id else None}


def compliance(company: Company | None = None, individual: Individual | None = None) -> dict:
    """Score 0-100 from missing, expired and expiring documents, plus the top three things to fix."""
    from catalogue.models import DocumentType
    from documents.models import Document

    types = {t.code: t for t in DocumentType.objects.all()}
    issues: list[dict] = []
    checked = 0

    def check(owner_docs, baseline, label, ref):
        nonlocal checked
        by_type = {}
        for d in owner_docs:
            by_type.setdefault(d.document_type.code, d)
        for code in baseline:
            checked += 1
            t = types.get(code)
            if t is None:
                continue
            d = by_type.get(code)
            if d is None:
                issues.append(_issue("missing", t, label, None, ref, severity=40))
            elif d.expiry_date is None or not d.expiry_confirmed:
                issues.append(_issue("unconfirmed", t, label, None, ref, d.id, severity=10))
            else:
                left = (d.expiry_date - today()).days
                if left < 0:
                    issues.append(_issue("expired", t, label, left, ref, d.id, severity=100 + min(-left, 60)))
                elif left <= 30:
                    issues.append(_issue("expiring", t, label, left, ref, d.id, severity=70 - left // 2))
                elif left <= 90:
                    issues.append(_issue("expiring_soon", t, label, left, ref, d.id, severity=20))

    if company is not None:
        docs = Document.objects.filter(company=company, employee__isnull=True, deleted_at__isnull=True).select_related("document_type")
        check(docs, COMPANY_BASELINE, company.name, f"company:{company.id}")
        for emp in company.employees.filter(deleted_at__isnull=True).exclude(status="exited"):
            check(emp.documents.filter(deleted_at__isnull=True).select_related("document_type"), PERSON_BASELINE, emp.name, f"employee:{emp.id}")
    if individual is not None:
        check(individual.documents.filter(family_member__isnull=True, deleted_at__isnull=True).select_related("document_type"), PERSON_BASELINE, individual.name, f"individual:{individual.id}")
        for fam in individual.family.filter(deleted_at__isnull=True):
            check(fam.documents.filter(deleted_at__isnull=True).select_related("document_type"), FAMILY_BASELINE, fam.name, f"family:{fam.id}")

    if checked == 0:
        score = 100
    else:
        penalty_per = 100 / checked
        penalty = sum(penalty_per * {"missing": 1.0, "expired": 1.0, "expiring": 0.5, "expiring_soon": 0.15, "unconfirmed": 0.2}[i["kind"]] for i in issues)
        score = max(0, round(100 - penalty))
    issues.sort(key=lambda i: -i["severity"])
    return {"score": score, "checked": checked, "issues_total": len(issues), "fix": issues[:3], "issues": issues,
            "counts": {k: sum(1 for i in issues if i["kind"] == k) for k in ("missing", "expired", "expiring", "expiring_soon", "unconfirmed")}}


def record_snapshot(result: dict, company: Company | None = None, individual: Individual | None = None, on: dt.date | None = None) -> None:
    """Upsert today's reading (the last value of the day wins), so the trend has at most one point per day."""
    from .models import ComplianceSnapshot

    on = on or today()
    owner = {"company": company} if company is not None else {"individual": individual}
    ComplianceSnapshot.objects.update_or_create(**owner, on=on, defaults={"score": result["score"], "counts": result.get("counts", {})})


def refresh_compliance(company: Company) -> int:
    result = compliance(company=company)
    Company.objects.filter(pk=company.pk).update(compliance_score=result["score"], compliance_updated_at=timezone.now())
    record_snapshot(result, company=company)
    return result["score"]


def snapshot_all(on: dt.date | None = None) -> dict:
    """Daily job: one reading for every active company and every individual (idempotent per day)."""
    n = 0
    for c in Company.objects.filter(is_active=True):
        result = compliance(company=c)
        Company.objects.filter(pk=c.pk).update(compliance_score=result["score"], compliance_updated_at=timezone.now())
        record_snapshot(result, company=c, on=on)
        n += 1
    for i in Individual.objects.all():
        record_snapshot(compliance(individual=i), individual=i, on=on)
        n += 1
    return {"snapshots": n}


def compliance_history(company: Company | None = None, individual: Individual | None = None, days: int = 90) -> dict:
    """Recorded readings for the last ``days`` days plus the live score. Nothing is invented for days without a reading."""
    from .models import ComplianceSnapshot

    days = max(7, min(int(days), 730))
    since = today() - dt.timedelta(days=days)
    owner = {"company": company} if company is not None else {"individual": individual}
    rows = list(ComplianceSnapshot.objects.filter(**owner, on__gte=since).order_by("on"))
    live = compliance(company=company, individual=individual)
    points = [{"date": r.on, "score": r.score, "counts": r.counts} for r in rows]
    if not points or points[-1]["date"] != today():
        points.append({"date": today(), "score": live["score"], "counts": live["counts"]})
    first = ComplianceSnapshot.objects.filter(**owner).order_by("on").values_list("on", flat=True).first()
    change = points[-1]["score"] - points[0]["score"] if len(points) > 1 else 0
    return {"days": days, "current": {"date": today(), "score": live["score"], "counts": live["counts"]}, "points": points, "change": change,
            "first_recorded": first, "source": "snapshots", "enough_history": len(points) >= 2}


# ------------------------------------------------------------------------------ access links (self-service, upload)
def _link_token(link: AccessLink) -> str:
    return signing.dumps({"l": link.id, "n": link.nonce}, salt=SALT)


def issue_link(purpose: str, by=None, *, employee: Employee | None = None, document_request=None, company=None, individual=None,
               days: int | None = None) -> tuple[AccessLink, str]:
    days = days or (settings.SELF_SERVICE_LINK_DAYS if purpose == AccessLink.EMPLOYEE else settings.UPLOAD_LINK_DAYS)
    link = AccessLink.objects.create(purpose=purpose, employee=employee, document_request=document_request, company=company or (employee.company if employee else None),
                                     individual=individual, nonce=secrets.token_hex(8), expires_at=timezone.now() + dt.timedelta(days=days), created_by=by)
    return link, _link_token(link)


def resolve_link(token: str, purpose: str) -> AccessLink:
    bad = APIError("invalid_link", _("This link is invalid or has expired."), 404)
    try:
        payload = signing.loads(token, salt=SALT, max_age=60 * 60 * 24 * 90)
    except signing.BadSignature:
        raise bad
    link = AccessLink.objects.filter(pk=payload.get("l"), nonce=payload.get("n"), purpose=purpose).select_related("employee", "company", "individual", "document_request").first()
    if link is None or not link.usable:
        raise bad
    AccessLink.objects.filter(pk=link.pk).update(last_used_at=timezone.now(), use_count=link.use_count + 1)
    return link


def revoke_links(employee: Employee, by=None) -> int:
    n = employee.access_links.filter(revoked_at__isnull=True).update(revoked_at=timezone.now())
    audit("employee.links_revoked", actor=by, obj=employee, company=employee.company, count=n)
    return n


# ------------------------------------------------------------------------------ CSV import
IMPORT_COLUMNS = ["name", "name_ar", "nationality", "job_title", "department", "qid_number", "passport_number", "phone", "email"]


@transaction.atomic
def import_employees(company: Company, content: str, by=None, dry_run: bool = False) -> dict:
    """Import employees from CSV text with a header row. Returns created count and per-row errors."""
    reader = csv.DictReader(io.StringIO(content.lstrip("﻿")))
    if not reader.fieldnames or "name" not in [f.strip().lower() for f in reader.fieldnames]:
        raise APIError("validation_error", _("Some fields are not valid."), 400, {"file": [_("The CSV needs a header row with a 'name' column.")]})
    created, errors, rows = 0, [], 0
    for line, raw in enumerate(reader, start=2):
        rows += 1
        row = {(k or "").strip().lower(): (v or "").strip() for k, v in raw.items()}
        if not row.get("name"):
            errors.append({"row": line, "error": _("Name is required.")})
            continue
        qid = row.get("qid_number", "")
        if qid and Employee.objects.filter(company=company, qid_number=qid, deleted_at__isnull=True).exists():
            errors.append({"row": line, "error": _("An employee with this QID already exists.")})
            continue
        if not dry_run:
            Employee.objects.create(company=company, status="new", **{k: row.get(k, "") for k in IMPORT_COLUMNS if k in row})
        created += 1
    if not dry_run:
        audit("employee.imported", actor=by, obj=company, company=company, created=created, errors=len(errors))
    return {"rows": rows, "created": created, "errors": errors, "dry_run": dry_run}
