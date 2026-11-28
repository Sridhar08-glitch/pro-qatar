"""Secure upload pipeline: size, real content type (magic bytes), safe names, checksum, scan, thumbnail, private storage."""
from __future__ import annotations

import hashlib
import io
import re
import uuid

from django.conf import settings
from django.utils import timezone
from django.utils.translation import gettext as _

from core.errors import APIError

from . import scanning
from .models import StoredFile
from .storage import get_storage

SIGNATURES = [(b"%PDF-", "pdf", "application/pdf"), (b"\xff\xd8\xff", "jpg", "image/jpeg"), (b"\x89PNG\r\n\x1a\n", "png", "image/png")]
DANGEROUS_PDF = (b"/JavaScript", b"/JS ", b"/Launch", b"/EmbeddedFile")
MAX_IMAGE_PIXELS = 50_000_000


def sniff(data: bytes) -> tuple[str, str] | None:
    head = data[:16]
    for magic, ext, ctype in SIGNATURES:
        if head.startswith(magic):
            return ext, ctype
    return None


def safe_original_name(name: str) -> str:
    base = re.split(r"[\\/]", name or "file")[-1]
    base = re.sub(r"[\x00-\x1f\x7f]", "", base).strip().strip(".")
    return (base or "file")[:255]


def safe_slug(name: str, ext: str) -> str:
    stem = re.sub(r"[^A-Za-z0-9_-]+", "_", safe_original_name(name).rsplit(".", 1)[0]).strip("_")[:60] or "file"
    return f"{stem}.{ext}"


def pdf_pages(data: bytes) -> int:
    return max(1, len(re.findall(rb"/Type\s*/Page(?![s\w])", data)))


def store_upload(
    upload,
    *,
    uploader=None,
    uploader_label: str = "",
    purpose: str = "document",
    allowed: list[str] | None = None,
    max_mb: int | None = None,
    company=None,
    individual=None,
) -> StoredFile:
    """Validate an uploaded file and write it to private storage. Raises APIError with a stable code on rejection."""
    limit_mb = min(max_mb or settings.MAX_UPLOAD_MB, settings.MAX_UPLOAD_MB)
    limit = limit_mb * 1024 * 1024
    if getattr(upload, "size", 0) > limit:
        raise APIError("file_too_large", _("The file is larger than %(mb)s MB.") % {"mb": limit_mb}, 413)
    data = upload.read(limit + 1)
    if len(data) > limit:
        raise APIError("file_too_large", _("The file is larger than %(mb)s MB.") % {"mb": limit_mb}, 413)
    if not data:
        raise APIError("file_empty", _("The file is empty."), 400)
    detected = sniff(data)
    if detected is None:
        raise APIError("file_type_not_allowed", _("Only PDF, JPG and PNG files are accepted."), 415)
    ext, ctype = detected
    accepted = [t for t in (allowed or settings.ALLOWED_UPLOAD_TYPES) if t in settings.ALLOWED_UPLOAD_TYPES]
    if ext not in accepted and not (ext == "jpg" and "jpeg" in accepted):
        raise APIError("file_type_not_allowed", _("This file type is not accepted for this document."), 415)

    pages = None
    thumb: bytes | None = None
    if ext == "pdf":
        if not data.rstrip().endswith(b"%%EOF") and b"%%EOF" not in data[-1024:]:
            raise APIError("file_corrupt", _("The PDF file looks damaged."), 400)
        if any(token in data for token in DANGEROUS_PDF):
            raise APIError("file_unsafe", _("The file contains active content and was rejected."), 400)
        pages = pdf_pages(data)
    else:
        try:
            from PIL import Image

            Image.MAX_IMAGE_PIXELS = MAX_IMAGE_PIXELS
            with Image.open(io.BytesIO(data)) as img:
                img.verify()
            with Image.open(io.BytesIO(data)) as img:
                img = img.convert("RGB")
                img.thumbnail((320, 320))
                buf = io.BytesIO()
                img.save(buf, "JPEG", quality=80)
                thumb = buf.getvalue()
        except Exception:
            raise APIError("file_corrupt", _("The image could not be read."), 400)

    scan_status = scanning.scan(data)
    if scan_status == "infected":
        raise APIError("file_infected", _("The file was rejected by the virus scan."), 400)

    now = timezone.now()
    key = f"{now:%Y/%m}/{uuid.uuid4().hex}.{ext}"
    storage = get_storage()
    storage.save(key, data)
    thumb_key = ""
    if thumb:
        thumb_key = f"{now:%Y/%m}/{uuid.uuid4().hex}.thumb.jpg"
        storage.save(thumb_key, thumb)
    stored = StoredFile.objects.create(
        storage_key=key, original_name=safe_original_name(getattr(upload, "name", "")), safe_name=safe_slug(getattr(upload, "name", ""), ext),
        content_type=ctype, extension=ext, size=len(data), sha256=hashlib.sha256(data).hexdigest(), uploader=uploader, uploader_label=uploader_label,
        purpose=purpose, scan_status=scan_status, thumb_key=thumb_key, company=company, individual=individual,
    )
    stored.page_count = pages  # transient, used by callers
    return stored
