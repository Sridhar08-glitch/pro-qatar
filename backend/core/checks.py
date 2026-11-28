"""System checks. With PRODUCTION_MODE on and DEBUG off, the server refuses to start while demo data exists."""
from __future__ import annotations

from django.conf import settings
from django.core.checks import Error, register
from django.db import OperationalError, ProgrammingError


def go_live_problems() -> tuple[list[str], list[str]]:
    from catalogue.models import Service
    from core import demo
    from core.models import BusinessProfile
    from integrations.models import IntegrationConfig

    blocking, warnings = [], []
    if demo.demo_exists():
        blocking.append("Demo data (records, demo fees or demo business details) still exists. Run: python manage.py purge_demo")
    if Service.objects.filter(fee_status="demo").exists():
        blocking.append("Demo own-service fees are still set.")
    if settings.DEBUG:
        blocking.append("DJANGO_DEBUG is on.")
    if settings.SECRET_KEY.startswith("dev-only"):
        blocking.append("DJANGO_SECRET_KEY is the development key.")
    missing = BusinessProfile.get().missing_fields()
    if missing:
        warnings.append(f"Business profile fields not set: {', '.join(missing)}")
    unset = Service.objects.filter(active=True, fee_status="unset").count()
    if unset:
        warnings.append(f"{unset} active services have no own fee set (they show 'request a quote').")
    if not IntegrationConfig.objects.filter(kind="payment", enabled=True).exists():
        warnings.append("No card payment provider configured (bank transfer and wallet only).")
    if not IntegrationConfig.objects.filter(kind="email", enabled=True).exists():
        warnings.append("No SMTP e-mail integration enabled.")
    return blocking, warnings


@register()
def demo_guard(app_configs, **kwargs):
    if not (settings.PRODUCTION_MODE and not settings.DEBUG):
        return []
    try:
        from core import demo

        if demo.demo_exists():
            return [Error("Demo data exists but PRODUCTION_MODE is on and DEBUG is off.", hint="Run: python manage.py purge_demo", id="proqatar.E001")]
    except (OperationalError, ProgrammingError):
        pass
    return []
