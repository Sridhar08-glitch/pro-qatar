"""Demo data bookkeeping: everything ``seed_demo`` creates is registered, so ``purge_demo`` is exact."""
from __future__ import annotations

import contextlib
import uuid
from typing import Iterator

from django.apps import apps
from django.conf import settings
from django.db import models, transaction
from django.db.models.signals import post_save
from django.utils.translation import gettext as _

from core.errors import APIError

from .models import Counter, DemoRecord, DemoSnapshot

SKIP_LABELS = {"core.demorecord", "core.demosnapshot", "core.businessprofile", "core.counter", "contenttypes.contenttype", "auth.permission", "sessions.session"}


def demo_allowed() -> bool:
    return bool(getattr(settings, "ALLOW_DEMO_DATA", False))


def require_demo_allowed() -> None:
    if not demo_allowed():
        raise APIError("demo_disabled", _("Demo data is disabled on this installation (ALLOW_DEMO_DATA is off)."), 403)


@contextlib.contextmanager
def capture(batch: str | None = None) -> Iterator[str]:
    """Register every row created inside the block as demo data."""
    batch = batch or uuid.uuid4().hex[:12]

    def receiver(sender, instance, created, **kwargs):
        label = sender._meta.label_lower
        if created and label not in SKIP_LABELS and not label.startswith("token_blacklist"):
            DemoRecord.objects.get_or_create(model_label=label, object_pk=str(instance.pk), defaults={"batch": batch})

    post_save.connect(receiver, dispatch_uid=f"demo-capture-{batch}", weak=False)
    try:
        yield batch
    finally:
        post_save.disconnect(dispatch_uid=f"demo-capture-{batch}")


def demo_exists() -> bool:
    """True while ANY demo row, demo fee or demo business detail remains."""
    return DemoRecord.objects.exists() or DemoSnapshot.objects.exists()


def counts() -> dict[str, int]:
    out: dict[str, int] = {}
    for label, n in DemoRecord.objects.values_list("model_label").annotate(n=models.Count("id")):
        out[label] = n
    return out


def _owned_by_demo(obj, depth: int = 0) -> bool:
    """True when ``obj`` belongs to a demo company or individual: directly (company / individual fields) or through a parent row (invoice, wallet, request ...)."""
    for name in ("company", "individual"):
        owner = getattr(obj, name, None) if hasattr(obj, f"{name}_id") else None
        if owner is not None:
            return bool(getattr(owner, "is_demo", False))
    if depth >= 3:
        return False
    for field in obj._meta.concrete_fields:
        if field.is_relation and field.many_to_one and field.name not in ("created_by", "uploader", "requested_by", "by", "actor"):
            parent = getattr(obj, field.name, None)
            if parent is not None and parent._meta.label_lower not in ("accounts.user", "catalogue.service") and _owned_by_demo(parent, depth + 1):
                return True
    return False


def _delete_blockers(blockers, depth: int = 0) -> bool:
    """Delete rows that PROTECT a demo row but were created after the seed (so they are not registered), only when THEY belong to a demo account.
    Rows of real accounts are never touched: the purge then reports them as remaining."""
    ok = True
    for blocker in list(blockers):
        if not _owned_by_demo(blocker):
            ok = False
            continue
        try:
            with transaction.atomic():
                blocker.delete()
        except models.ProtectedError as exc:
            if depth >= 4 or not _delete_blockers(exc.protected_objects, depth + 1):
                ok = False
                continue
            try:
                with transaction.atomic():
                    blocker.delete()
            except models.ProtectedError:
                ok = False
    return ok


def purge(dry_run: bool = False) -> dict:
    """Delete exactly the registered demo rows (files included), newest first so FK protection is respected."""
    from documents.storage import get_storage

    plan = counts()
    snap = DemoSnapshot.objects.filter(key="business_profile").first()
    business_fields = sorted(snap.data) if snap else []
    if dry_run:
        return {"dry_run": True, "would_delete": plan, "total": sum(plan.values()), "business_fields_to_restore": business_fields}
    storage = get_storage()
    deleted = 0
    with transaction.atomic():
        for _pass in range(5):  # a few passes resolve cascade/protect orderings
            remaining = 0
            for rec in DemoRecord.objects.order_by("-id"):
                model = apps.get_model(rec.model_label)
                obj = model._base_manager.filter(pk=rec.object_pk).first()
                if obj is None:
                    rec.delete()
                    continue
                try:
                    if rec.model_label == "documents.storedfile":
                        for key in (obj.storage_key, obj.thumb_key):
                            if key:
                                storage.delete(key)
                    try:
                        with transaction.atomic():
                            obj.delete()
                    except models.ProtectedError as exc:
                        if not _delete_blockers(exc.protected_objects):
                            raise
                        with transaction.atomic():
                            obj.delete()
                    deleted += 1
                    rec.delete()
                except models.ProtectedError:
                    remaining += 1
            if remaining == 0:
                break
        left = DemoRecord.objects.count()
    from catalogue.services import sync_all_versions
    from .demo_business import restore_business

    restored = restore_business()
    sync_all_versions()  # services fall back to their real versions: own fees go back to 'not set'
    return {"dry_run": False, "deleted": deleted, "remaining": left, "would_delete": plan, "business": restored}


def status() -> dict:
    from accounts.models import User
    from clients.models import Company, Individual

    exists = demo_exists()
    return {"demo_mode": exists, "demo_allowed": demo_allowed(),
            "counts": {"users": User.objects.filter(is_demo=True).count(), "companies": Company.objects.filter(is_demo=True).count(),
                       "individuals": Individual.objects.filter(is_demo=True).count(), "records": DemoRecord.objects.count()}}
