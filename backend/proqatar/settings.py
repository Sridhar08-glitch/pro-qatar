"""Django settings for the ProQatar backend.

Everything is configured through environment variables (see ``.env.example``).
SQLite is the default database so the project runs with zero setup.
"""
from __future__ import annotations

import os
import sys
from datetime import timedelta
from pathlib import Path

import dj_database_url
from django.utils.translation import gettext_lazy as _

BASE_DIR = Path(__file__).resolve().parent.parent


def _load_env_file(path: Path) -> None:
    """Tiny .env loader (KEY=VALUE per line); real environment variables win."""
    if not path.exists():
        return
    for line in path.read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, value = line.split("=", 1)
        os.environ.setdefault(key.strip(), value.strip().strip('"').strip("'"))


_load_env_file(BASE_DIR / ".env")


def env(name: str, default: str = "") -> str:
    return os.environ.get(name, default)


def env_bool(name: str, default: bool = False) -> bool:
    return env(name, "1" if default else "0").lower() in {"1", "true", "yes", "on"}


def env_list(name: str, default: str = "") -> list[str]:
    return [v.strip() for v in env(name, default).split(",") if v.strip()]


TESTING = "test" in sys.argv

DEBUG = env_bool("DJANGO_DEBUG", True)
SECRET_KEY = env("DJANGO_SECRET_KEY") or "dev-only-insecure-key-do-not-use-in-production"
if not DEBUG and SECRET_KEY.startswith("dev-only"):
    raise RuntimeError("Set DJANGO_SECRET_KEY when DJANGO_DEBUG is off.")
ALLOWED_HOSTS = env_list("DJANGO_ALLOWED_HOSTS", "localhost,127.0.0.1,testserver")

INSTALLED_APPS = [
    "django.contrib.contenttypes",
    "django.contrib.auth",
    "django.contrib.sessions",
    "django.contrib.messages",
    "corsheaders",
    "rest_framework",
    "rest_framework_simplejwt.token_blacklist",
    "django_filters",
    "drf_spectacular",
    "core",
    "accounts",
    "audit",
    "catalogue",
    "clients",
    "documents",
    "requests_app",
    "billing",
    "notifications",
    "integrations",
    "partners",
    "updates",
    "reports",
    "signatures",
    "staffops",
]

MIDDLEWARE = [
    "django.middleware.security.SecurityMiddleware",
    "corsheaders.middleware.CorsMiddleware",
    "django.contrib.sessions.middleware.SessionMiddleware",
    "django.middleware.locale.LocaleMiddleware",
    "django.middleware.common.CommonMiddleware",
    "django.middleware.csrf.CsrfViewMiddleware",
    "django.contrib.auth.middleware.AuthenticationMiddleware",
    "django.contrib.messages.middleware.MessageMiddleware",
    "django.middleware.clickjacking.XFrameOptionsMiddleware",
]

ROOT_URLCONF = "proqatar.urls"
WSGI_APPLICATION = "proqatar.wsgi.application"
AUTH_USER_MODEL = "accounts.User"

TEMPLATES = [
    {
        "BACKEND": "django.template.backends.django.DjangoTemplates",
        "DIRS": [],
        "APP_DIRS": True,
        "OPTIONS": {
            "context_processors": [
                "django.template.context_processors.request",
                "django.contrib.auth.context_processors.auth",
                "django.contrib.messages.context_processors.messages",
            ]
        },
    }
]

_db_url = env("DATABASE_URL")
if _db_url:
    DATABASES = {"default": dj_database_url.parse(_db_url, conn_max_age=60)}
else:
    DATABASES = {"default": {"ENGINE": "django.db.backends.sqlite3", "NAME": BASE_DIR / "db.sqlite3"}}

PASSWORD_HASHERS = [
    "django.contrib.auth.hashers.Argon2PasswordHasher",
    "django.contrib.auth.hashers.PBKDF2PasswordHasher",
]
if TESTING:
    PASSWORD_HASHERS = ["django.contrib.auth.hashers.MD5PasswordHasher"]

AUTH_PASSWORD_VALIDATORS = [
    {"NAME": "django.contrib.auth.password_validation.UserAttributeSimilarityValidator"},
    {"NAME": "django.contrib.auth.password_validation.MinimumLengthValidator", "OPTIONS": {"min_length": 8}},
    {"NAME": "django.contrib.auth.password_validation.CommonPasswordValidator"},
    {"NAME": "django.contrib.auth.password_validation.NumericPasswordValidator"},
]

LANGUAGE_CODE = "en"
LANGUAGES = [("en", _("English")), ("ar", _("Arabic"))]
LOCALE_PATHS = [BASE_DIR / "locale"]
TIME_ZONE = "Asia/Qatar"
USE_I18N = True
USE_TZ = True

STATIC_URL = "static/"
DEFAULT_AUTO_FIELD = "django.db.models.BigAutoField"

CACHES = {"default": {"BACKEND": "django.core.cache.backends.locmem.LocMemCache", "LOCATION": "proqatar"}}
if env("REDIS_URL"):
    CACHES = {"default": {"BACKEND": "django.core.cache.backends.redis.RedisCache", "LOCATION": env("REDIS_URL")}}

# ---------------------------------------------------------------- REST framework
_RATES = {"login": "20/min", "otp": "6/min", "upload": "60/min", "public": "120/min",
          "track": "12/min", "contact": "10/min", "signup": "10/min"}
if TESTING:
    _RATES = {k: "100000/min" for k in _RATES}

REST_FRAMEWORK = {
    "DEFAULT_AUTHENTICATION_CLASSES": ["accounts.authentication.SessionAwareJWTAuthentication"],
    "DEFAULT_PERMISSION_CLASSES": ["rest_framework.permissions.IsAuthenticated"],
    "DEFAULT_PAGINATION_CLASS": "core.pagination.StandardPagination",
    "PAGE_SIZE": 25,
    "DEFAULT_FILTER_BACKENDS": [
        "django_filters.rest_framework.DjangoFilterBackend",
        "rest_framework.filters.SearchFilter",
        "rest_framework.filters.OrderingFilter",
    ],
    "DEFAULT_RENDERER_CLASSES": ["rest_framework.renderers.JSONRenderer"],
    "DEFAULT_PARSER_CLASSES": [
        "rest_framework.parsers.JSONParser",
        "rest_framework.parsers.MultiPartParser",
        "rest_framework.parsers.FormParser",
    ],
    "EXCEPTION_HANDLER": "core.errors.exception_handler",
    "DEFAULT_SCHEMA_CLASS": "drf_spectacular.openapi.AutoSchema",
    "DEFAULT_THROTTLE_CLASSES": ["rest_framework.throttling.ScopedRateThrottle"],
    "DEFAULT_THROTTLE_RATES": _RATES,
    "URL_FORMAT_OVERRIDE": None,  # ?format=csv is used by report exports
}

SIMPLE_JWT = {
    "ACCESS_TOKEN_LIFETIME": timedelta(minutes=30),
    "REFRESH_TOKEN_LIFETIME": timedelta(days=14),
    "ROTATE_REFRESH_TOKENS": True,
    "BLACKLIST_AFTER_ROTATION": True,
    "UPDATE_LAST_LOGIN": False,
    "AUTH_HEADER_TYPES": ("Bearer",),
}

SPECTACULAR_SETTINGS = {
    "TITLE": "ProQatar API",
    "DESCRIPTION": "PRO services platform: catalogue, requests, documents, billing, updates.",
    "VERSION": "1.0.0",
    "SERVE_INCLUDE_SCHEMA": False,
    "COMPONENT_SPLIT_REQUEST": True,
}

# ---------------------------------------------------------------- security
CORS_ALLOWED_ORIGINS = env_list("CORS_ALLOWED_ORIGINS", "http://localhost:8080,http://127.0.0.1:8080")
CORS_ALLOW_HEADERS = [
    "accept", "authorization", "content-type", "origin", "x-csrftoken", "x-requested-with",
    "accept-language", "x-company-id",
]
CSRF_TRUSTED_ORIGINS = env_list("CSRF_TRUSTED_ORIGINS", "http://localhost:8300")
SESSION_COOKIE_HTTPONLY = True
SESSION_COOKIE_SAMESITE = "Lax"
CSRF_COOKIE_SAMESITE = "Lax"
SECURE_CONTENT_TYPE_NOSNIFF = True
X_FRAME_OPTIONS = "DENY"
if not DEBUG:
    SECURE_SSL_REDIRECT = env_bool("SECURE_SSL_REDIRECT", True)
    SESSION_COOKIE_SECURE = True
    CSRF_COOKIE_SECURE = True
    SECURE_HSTS_SECONDS = 31536000
DATA_UPLOAD_MAX_MEMORY_SIZE = 12 * 1024 * 1024

# ---------------------------------------------------------------- e-mail
# Real SMTP is configured in the Integrations hub; until then the Django backend is only the console (development fallback).
EMAIL_BACKEND = "django.core.mail.backends.console.EmailBackend"
DEFAULT_FROM_EMAIL = env("DEFAULT_FROM_EMAIL", "ProQatar <no-reply@proqatar.example>")

# ---------------------------------------------------------------- application
PUBLIC_BASE_URL = env("PUBLIC_BASE_URL", "http://localhost:8300")
FRONTEND_BASE_URL = env("FRONTEND_BASE_URL", "http://localhost:8080")
CURRENCY = "QAR"

PRIVATE_STORAGE_BACKEND = env("PRIVATE_STORAGE_BACKEND", "documents.storage.LocalFileStorage")
PRIVATE_STORAGE_ROOT = Path(env("PRIVATE_STORAGE_ROOT", str(BASE_DIR / "private_media")))
if not PRIVATE_STORAGE_ROOT.is_absolute():
    PRIVATE_STORAGE_ROOT = (BASE_DIR / PRIVATE_STORAGE_ROOT).resolve()
if TESTING:
    import tempfile

    PRIVATE_STORAGE_ROOT = Path(tempfile.mkdtemp(prefix="proqatar-test-"))
MAX_UPLOAD_MB = int(env("MAX_UPLOAD_MB", "10"))
ALLOWED_UPLOAD_TYPES = env_list("ALLOWED_UPLOAD_TYPES", "pdf,jpg,png")
SIGNED_URL_TTL_SECONDS = int(env("SIGNED_URL_TTL_SECONDS", "300"))
DELETED_FILE_RETENTION_DAYS = int(env("DELETED_FILE_RETENTION_DAYS", "30"))
VIRUS_SCANNER = env("VIRUS_SCANNER", "documents.scanning.NullScanner")
CLAMAV_SOCKET = env("CLAMAV_SOCKET")
OCR_BACKEND = env("OCR_BACKEND", "documents.ocr.StubExtractor")
TESSERACT_CMD = env("TESSERACT_CMD")

# Demo showcase data (seed_demo / purge_demo). Off by default in production, on for local development.
ALLOW_DEMO_DATA = env_bool("ALLOW_DEMO_DATA", DEBUG)
PRODUCTION_MODE = env_bool("PRODUCTION_MODE", False)  # enables the go-live guard (demo data must not exist)
FACT_STALE_DAYS = int(env("FACT_STALE_DAYS", "90"))
DEFAULT_SLA_DAYS = int(env("DEFAULT_SLA_DAYS", "10"))
APPROVAL_THRESHOLD_MINOR = int(env("APPROVAL_THRESHOLD_MINOR", "200000"))
EXPIRY_THRESHOLDS = [90, 60, 30, 7]
DOCUMENT_REMINDER_DAYS = [7, 3, 1]  # days before a client deadline
SELF_SERVICE_LINK_DAYS = 14
UPLOAD_LINK_DAYS = 30
LOGIN_OTP_TTL_SECONDS = 600
OTP_MAX_ATTEMPTS = 5
STUCK_REQUEST_DAYS = 3
LOW_WALLET_DEFAULT_MINOR = 100000

# Payment, WhatsApp, SMS, e-mail, storage and OCR providers are configured in the staff dashboard (Integrations hub),
# with secrets encrypted in the database. No provider keys live in the environment or the repository.

LOGGING = {
    "version": 1,
    "disable_existing_loggers": False,
    "handlers": {"console": {"class": "logging.StreamHandler"}},
    "loggers": {"proqatar": {"handlers": ["console"], "level": "WARNING" if TESTING else "INFO"}},
}
TEST_RUNNER = "proqatar.testrunner.SeededRunner"
