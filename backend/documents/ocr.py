"""OCR / field extraction hook. The stub returns nothing (honest); Tesseract is used only when installed."""
from __future__ import annotations

import datetime as dt
import re
import shutil
import subprocess
import tempfile
from pathlib import Path

from django.conf import settings
from django.utils.module_loading import import_string


class StubExtractor:
    engine = "stub"

    def extract(self, data: bytes, content_type: str, template: str = "") -> dict:
        return {"fields": {}, "confidence": 0.0, "engine": self.engine, "note": "No OCR engine configured; enter the fields manually."}


class TesseractExtractor:
    """Runs the ``tesseract`` CLI on images. Parses a QID number (11 digits) and dates; always needs human confirmation."""

    engine = "tesseract"

    def _binary(self) -> str | None:
        return settings.TESSERACT_CMD or shutil.which("tesseract")

    def available(self) -> bool:
        return bool(self._binary())

    def extract(self, data: bytes, content_type: str, template: str = "") -> dict:
        binary = self._binary()
        if not binary or content_type == "application/pdf":
            return StubExtractor().extract(data, content_type, template)
        with tempfile.TemporaryDirectory() as tmp:
            img = Path(tmp) / "scan.png"
            img.write_bytes(data)
            try:
                text = subprocess.run([binary, str(img), "stdout"], capture_output=True, text=True, timeout=30).stdout
            except (OSError, subprocess.SubprocessError):
                return StubExtractor().extract(data, content_type, template)
        fields: dict = {}
        qid = re.search(r"\b(\d{11})\b", text)
        if qid and template in ("qid", ""):
            fields["qid_number"] = qid.group(1)
        dates = []
        for d, m, y in re.findall(r"\b(\d{1,2})[/\-.](\d{1,2})[/\-.](\d{4})\b", text):
            try:
                dates.append(dt.date(int(y), int(m), int(d)))
            except ValueError:
                continue
        if dates:
            fields["expiry_date"] = max(dates).isoformat()
        return {"fields": fields, "confidence": 0.5 if fields else 0.0, "engine": self.engine, "raw_text_length": len(text)}


def get_extractor():
    return import_string(settings.OCR_BACKEND)()
