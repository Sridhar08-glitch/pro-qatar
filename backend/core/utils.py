"""Small shared helpers: dates in Asia/Qatar, money, client IP, CSV."""
from __future__ import annotations

import csv
import datetime as dt
import re
from typing import Iterable

from django.http import HttpResponse
from django.utils import timezone


def now() -> dt.datetime:
    return timezone.now()


def today() -> dt.date:
    """Today's date in the project time zone (Asia/Qatar)."""
    return timezone.localdate()


def days_left(date: dt.date | None, on: dt.date | None = None) -> int | None:
    if date is None:
        return None
    return (date - (on or today())).days


def client_ip(request) -> str | None:
    if request is None:
        return None
    forwarded = request.META.get("HTTP_X_FORWARDED_FOR")
    if forwarded:
        return forwarded.split(",")[0].strip()
    return request.META.get("REMOTE_ADDR")


def normalise_phone(value: str | None) -> str | None:
    """Keep digits and a leading plus; bare Qatar numbers get +974."""
    if not value:
        return None
    raw = re.sub(r"[^\d+]", "", value.strip())
    if raw.startswith("00"):
        raw = "+" + raw[2:]
    if not raw.startswith("+"):
        digits = raw.lstrip("0")
        raw = "+974" + digits if len(digits) == 8 else "+" + digits
    return raw


def money(amount_minor: int) -> str:
    return f"QAR {amount_minor / 100:,.2f}"


def csv_response(filename: str, header: list[str], rows: Iterable[Iterable]) -> HttpResponse:
    response = HttpResponse(content_type="text/csv; charset=utf-8")
    response["Content-Disposition"] = f'attachment; filename="{filename}"'
    response.write("﻿")  # BOM so spreadsheet tools read Arabic correctly
    writer = csv.writer(response)
    writer.writerow(header)
    for row in rows:
        writer.writerow(row)
    return response


def last_digits(value: str | None, n: int = 4) -> str:
    return re.sub(r"\D", "", value or "")[-n:]
