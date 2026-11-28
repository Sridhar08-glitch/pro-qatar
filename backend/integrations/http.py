"""HTTP client for provider calls: timeouts, retries with backoff, error mapping, and an injectable transport for tests."""
from __future__ import annotations

import json
import time
import urllib.error
import urllib.parse
import urllib.request
from dataclasses import dataclass, field
from typing import Callable

from django.utils.translation import gettext_lazy as _


class IntegrationError(Exception):
    """Provider failure with a stable code and a friendly bilingual message (via gettext)."""

    def __init__(self, code: str, message, status: int | None = None, detail: str = "", retryable: bool = False):
        super().__init__(str(message))
        self.code, self.message, self.status, self.detail, self.retryable = code, message, status, detail, retryable


@dataclass
class HttpResult:
    status: int
    text: str
    headers: dict = field(default_factory=dict)

    def json(self) -> dict:
        try:
            return json.loads(self.text) if self.text else {}
        except ValueError:
            raise IntegrationError("provider_bad_response", _("The provider returned an unreadable response."), self.status, self.text[:200])


Transport = Callable[[str, str, dict, bytes | None, float], HttpResult]


def _urllib_transport(method: str, url: str, headers: dict, body: bytes | None, timeout: float) -> HttpResult:
    req = urllib.request.Request(url, data=body, headers=headers, method=method)
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            return HttpResult(resp.status, resp.read().decode("utf-8", "replace"), dict(resp.headers))
    except urllib.error.HTTPError as exc:
        return HttpResult(exc.code, exc.read().decode("utf-8", "replace"), dict(exc.headers or {}))


_transport: Transport = _urllib_transport


def set_transport(fn: Transport | None) -> None:
    """Tests install a fake transport (recorded responses); None restores the real one."""
    global _transport
    _transport = fn or _urllib_transport


def request(method: str, url: str, *, headers: dict | None = None, json_body: dict | None = None, form: dict | None = None,
            timeout: float = 10.0, retries: int = 2, backoff: float = 0.4, sleep: Callable[[float], None] = time.sleep) -> HttpResult:
    """Send a request. 5xx, 429, timeouts and connection errors are retried with exponential backoff; 4xx are not."""
    headers = dict(headers or {})
    body = None
    if json_body is not None:
        body = json.dumps(json_body).encode()
        headers.setdefault("Content-Type", "application/json")
    elif form is not None:
        body = urllib.parse.urlencode(form).encode()
        headers.setdefault("Content-Type", "application/x-www-form-urlencoded")
    last: IntegrationError | None = None
    for attempt in range(retries + 1):
        try:
            result = _transport(method, url, headers, body, timeout)
        except (TimeoutError, urllib.error.URLError, ConnectionError, OSError) as exc:
            last = IntegrationError("provider_unreachable", _("The provider could not be reached. Please try again or use another method."), detail=str(exc)[:200], retryable=True)
        else:
            if result.status == 429 or result.status >= 500:
                last = IntegrationError("provider_error", _("The provider is having problems. Please try again or use another method."), result.status, result.text[:200], True)
            elif result.status in (401, 403):
                raise IntegrationError("provider_auth", _("The provider rejected the credentials."), result.status, result.text[:200])
            elif result.status >= 400:
                raise IntegrationError("provider_rejected", _("The provider rejected the request."), result.status, result.text[:300])
            else:
                return result
        if attempt < retries:
            sleep(backoff * (2 ** attempt))
    assert last is not None
    raise last
