"""Test helpers: factories and API clients (used by every app's tests)."""
from __future__ import annotations

import io
import itertools

from django.core.management import call_command
from rest_framework.test import APIClient, APITestCase

from accounts.models import Membership, User
from accounts.services import start_session
from billing.services import ensure_wallet
from clients.models import Company, Employee, Individual

PASSWORD = "Str0ng-Pass!word"
_seq = itertools.count(1)


def set_fee(*slugs: str, qar: int = 100):
    """Our own service fee is 'not set' on a real install; tests that order a service set it explicitly."""
    from catalogue.models import Service
    from catalogue.services import create_version

    for slug in slugs:
        create_version(Service.objects.get(slug=slug), fee_minor=qar * 100, change_note_en="test fee")


def verified_gov_fee(slug: str, qar: int = 50):
    """Give a service a staff-verified government fee so the price is firm."""
    from catalogue.models import GovFee, Service
    from catalogue.services import recompute_version, version_on
    from django.utils import timezone

    v = version_on(Service.objects.get(slug=slug))
    v.fees.filter(kind="gov").delete()
    GovFee.objects.create(version=v, kind="gov", label_en="Test fee", amount_minor=qar * 100, included_in_estimate=True, last_verified_at=timezone.now(), confidence="high")
    v.confidence = "high"
    v.save(update_fields=["confidence"])
    recompute_version(v)


def make_company(name: str = "Acme Trading", **kw) -> Company:
    company = Company.objects.create(name=name, name_ar=kw.pop("name_ar", name), **kw)
    ensure_wallet(company=company)
    return company


def make_user(email: str | None = None, role_company: tuple | None = None, **kw) -> User:
    n = next(_seq)
    email = email or f"user{n}@example.com"
    kw.setdefault("full_name", f"User {n}")
    user = User.objects.create_user(email=email, password=PASSWORD, **kw)
    if role_company:
        company, role = role_company
        Membership.objects.create(user=user, company=company, role=role)
    return user


def make_staff(role: str = "officer", **kw) -> User:
    n = next(_seq)
    return User.objects.create_staff(email=kw.pop("email", f"staff{n}@proqatar.example"), password=PASSWORD, staff_role=role,
                                     full_name=kw.pop("full_name", f"Staff {n}"), **kw)


def make_individual(**kw) -> Individual:
    n = next(_seq)
    user = make_user(email=kw.pop("email", f"person{n}@example.com"), full_name=kw.pop("name", f"Person {n}"))
    ind = Individual.objects.create(user=user, name=user.full_name, **kw)
    ensure_wallet(individual=ind)
    return ind


def make_employee(company: Company, name: str = "Rahim Uddin", **kw) -> Employee:
    return Employee.objects.create(company=company, name=name, **kw)


def client_for(user: User | None, company: Company | None = None) -> APIClient:
    api = APIClient()
    if user is not None:
        tokens = start_session(user)
        api.credentials(HTTP_AUTHORIZATION=f"Bearer {tokens['access']}")
    if company is not None:
        api.defaults["HTTP_X_COMPANY_ID"] = str(company.id)
    return api


class BaseAPITest(APITestCase):
    """Seeds the catalogue once per test class and offers helper clients."""

    """The catalogue is seeded once by the test runner; each test builds its own data."""

    def as_company(self, company: Company, role: str = "owner") -> APIClient:
        user = make_user(role_company=(company, role))
        return client_for(user, company)

    def as_staff(self, role: str = "admin") -> APIClient:
        return client_for(make_staff(role))

    def as_individual(self, individual: Individual) -> APIClient:
        return client_for(individual.user)


def png_bytes(size=(40, 30), color=(200, 30, 30)) -> bytes:
    from PIL import Image

    buf = io.BytesIO()
    Image.new("RGB", size, color).save(buf, "PNG")
    return buf.getvalue()


def jpg_bytes(size=(40, 30)) -> bytes:
    from PIL import Image

    buf = io.BytesIO()
    Image.new("RGB", size, (20, 90, 160)).save(buf, "JPEG")
    return buf.getvalue()


def pdf_bytes(pages: int = 1) -> bytes:
    body = b"%PDF-1.4\n"
    for i in range(pages):
        body += b"%d 0 obj\n<< /Type /Page >>\nendobj\n" % (i + 1)
    return body + b"%%EOF\n"


def make_request_for(company=None, individual=None, user=None, slug: str = "rp-renew", employee=None, **kw):
    """Open a real request through the service layer (our fee is set so the service can be ordered)."""
    from catalogue.models import Service
    from catalogue.services import version_on
    from requests_app import services as rs

    service = Service.objects.get(slug=slug)
    if version_on(service).fee_minor is None:
        set_fee(slug)
    subjects = [{"employee": employee}] if employee else []
    owner = {"company": company} if company else {"individual": individual}
    user = user or (make_user(role_company=(company, "owner")) if company else individual.user)
    return rs.create_request(owner=owner, created_by=user, service=service, subjects=subjects, role="owner", **kw)


def make_staff_officer_for(req, role: str = "officer"):
    officer = make_staff(role)
    req.officer = officer
    req.save()
    return officer
