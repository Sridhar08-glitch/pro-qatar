# ProQatar backend

Django 5 + Django REST Framework API for the ProQatar PRO-services platform (public website, company dashboard, individual app, staff console).
Everything runs on this computer: SQLite by default, local private file storage, no cloud service required.
The full endpoint list is in `../API_CONTRACT.md`; OpenAPI is served at `/api/schema/` and `/api/docs/`.

## Setup (Windows, PowerShell or Git Bash)

```bash
cd C:\hope\ProQatar\backend
python -m venv .venv
.venv\Scripts\python -m pip install -r requirements.txt
copy .env.example .env            # edit DJANGO_SECRET_KEY for anything but local use
.venv\Scripts\python manage.py migrate
.venv\Scripts\python manage.py seed_catalogue      # the real catalogue (see below)
.venv\Scripts\python manage.py create_staff --email you@yourcompany.example --name "Your Name" --role admin
.venv\Scripts\python manage.py runserver 8300
```

Use `DATABASE_URL=postgres://user:pass@host:5432/db` for PostgreSQL in production (never point it at an existing database you care about).
Redis and Celery are optional and not required: scheduled work is plain management commands (below).

### What a fresh install contains (REAL data only)
* **The researched catalogue**: 102 services, 10 categories, 7 bundles from the design catalogue, overlaid with the 2026 research (`catalogue/data/research/*.json`):
  government fee components, required documents, durations, validity, steps, conditions, late-renewal penalties, **sources and a confidence level per fact**,
  plus 14 services the research found that the catalogue lacked (home-business licence, cloud-kitchen licence, Moawen, Hayya, special work permits, Dhareeba contract reporting, ...).
  `noc` and `exit-permit` are kept as inactive/discontinued, "Ejari" is renamed to "Tenancy contract registration" (Ministry of Municipality), the establishment-card services are flagged as normally issued with the licence.
  Final count: **116 services (112 active)**.
* **No invented numbers.** A fee that research could not establish is `null` and shown as "to be confirmed". Researched but unconfirmed fees are `indicative`; only a staff member's verification (`/staff/catalogue/verification/`) makes a fee `verified`. Fees go stale after `FACT_STALE_DAYS` (90).
* **Our own service fee is not set** (`fee_status = unset`). A service without a fee answers "request a quote" and cannot be ordered online until staff enter the fee (`PUT /staff/catalogue/services/{slug}/our-fee/`).
* 14 DRAFT government updates describing real 2025/2026 rule changes found by the research (never published automatically; staff verify, then publish).
* The business profile is **empty** ("not configured") until you fill it with `setup_business` or the staff dashboard.
* No users, companies, requests, invoices or demo passwords.

### First-run business setup
```bash
.venv\Scripts\python manage.py setup_business                  # interactive; Enter skips a field
.venv\Scripts\python manage.py setup_business --file business.json
```
Fields: legal/trade name (en/ar), CR/licence/tax numbers, address (en/ar), map link, phone, WhatsApp, e-mail, support contact, opening hours, social links, bank transfer details (bank, account name, IBAN, reference rules), brand settings.
The logo and the privacy/terms/refund texts are uploaded in the staff dashboard (`PUT /staff/business/` with `logo_file`, `POST /staff/policies/`). `GET /staff/setup-checklist/` lists what is still missing.

## Showcase with demo data (optional, local only)
```bash
.venv\Scripts\python manage.py seed_demo --yes      # needs ALLOW_DEMO_DATA (on by default only when DJANGO_DEBUG=1)
.venv\Scripts\python manage.py purge_demo --dry-run # see exactly what would be removed
.venv\Scripts\python manage.py purge_demo --yes     # remove ALL demo data
```
`seed_demo` loads a demo company (12 employees with documents and expiries), an individual with family, requests in every stage and status, requested documents, government updates, invoices and wallet movements, notifications, staff and officers,
dummy business details (obviously fake IBAN, "DEMO ONLY: do not transfer money", "Demo text" policies) and demo own-service fees for every service. Demo password for all demo accounts: `Demo-Pass-2026!`
(for example `admin.demo@example.com`, `fatima.demo@example.com` senior officer, `hamad.demo@example.com` company owner, `aisha.demo@example.com` individual).
Everything it creates is registered, so `purge_demo` removes exactly those rows and files, restores the business profile to "not configured" and the own fees to "not set". Demo recipients never receive real e-mail, WhatsApp or SMS, and demo invoices stay out of staff reports unless `?include_demo=1`.
While demo data exists `GET /system/status/` returns `demo_mode: true` (the apps show a "Demo data loaded" banner). Staff admins can also load/purge from the dashboard when `ALLOW_DEMO_DATA` is on; both are audited.

**Before going live:** `purge_demo --yes`, set `PRODUCTION_MODE=1` and `DJANGO_DEBUG=0` (the server then refuses to start while demo data exists), and run `python manage.py go_live_check` (fails while demo data/fees/business details remain, DEBUG is on, or the dev secret key is used).

## Scheduled jobs (no Celery needed)
| Command | Purpose | Suggested schedule |
|---|---|---|
| `send_expiry_alerts` | Expiry Radar (90/60/30/7 days and expired, once per threshold), document deadline reminders and overdue escalation, staff digest ("who to call today"), honours per-document/per-person reminder settings, records the daily compliance snapshots (score trend), expires overdue signature requests, moves services to requirement versions that became effective | daily 07:00 |
| `reconcile_payments` | asks card providers about pending payments so a successful charge is never lost | every 10 minutes |
| `purge_retention` | hard-deletes documents soft-deleted longer ago than `DELETED_FILE_RETENTION_DAYS` | daily |

Windows Task Scheduler (daily example):
```
schtasks /Create /SC DAILY /ST 07:00 /TN "ProQatar expiry alerts" /TR "C:\hope\ProQatar\backend\.venv\Scripts\python.exe C:\hope\ProQatar\backend\manage.py send_expiry_alerts"
schtasks /Create /SC MINUTE /MO 10 /TN "ProQatar reconcile payments" /TR "C:\hope\ProQatar\backend\.venv\Scripts\python.exe C:\hope\ProQatar\backend\manage.py reconcile_payments"
```
cron: `0 7 * * * /path/.venv/bin/python /path/manage.py send_expiry_alerts` and `*/10 * * * * ... reconcile_payments`.

## Tests
```bash
.venv\Scripts\python manage.py test            # 140+ tests, about one minute
.venv\Scripts\python manage.py test billing    # one app
```
The test runner seeds the real catalogue once; every test builds its own companies/users with factories (`core/testing.py`), never shared demo data.
Translations: `python scripts/build_locale.py` regenerates `locale/ar/LC_MESSAGES/django.mo` from `locale/ar_dict.py` (no GNU gettext needed) and fails when a message used in the code has no Arabic text.
Catalogue re-import: `python scripts/convert_catalog.py` (design `catalog.js` -> `catalogue/data/catalogue.json`, structure only: no sample fees, durations or discounts are carried over).

## Integrations: what the owner enters later (staff dashboard, "Integrations")
Nothing is stored in `.env`. Secrets are encrypted in the database (key derived from `DJANGO_SECRET_KEY`: keep it stable and secret) and are never returned by the API. Each integration has **Test connection**, **Sandbox test**, a **go-live checklist** (credentials, connection test, sandbox test, webhook registered, webhook received, refund checked) and **live mode is refused until the checklist is green**.
For every provider: paste the "webhook URL" and "return URL" shown by the dashboard into the provider's portal.

| Provider | The owner must get from the provider | Paste into |
|---|---|---|
| **MyFatoorah** (payments, QAR) | API token key (test token for the sandbox, live token for Qatar) and the webhook secret key; enable webhooks V2 in the portal | secrets `api_token`, `webhook_secret` |
| **SkipCash** (payments) | merchant/key id, key secret, webhook key (developer portal) | public `key_id`, secrets `key_secret`, `webhook_key` |
| **PayTabs** (payments) | profile id, server key, region (Qatar merchants normally use GLOBAL) | public `profile_id`, `region`, secret `server_key` |
| Bank gateway (QPAY / Mastercard Gateway) | documented extension point only: not implemented, cannot be enabled | - |
| **Bank transfer / Fawran / wallet** | nothing to enable: set the bank details in the business profile; staff confirm proofs/references | - |
| **WhatsApp (Meta Cloud API)** | phone number id, permanent access token, app secret, a webhook verify token (you choose it), approved message templates in English and Arabic (name them in `PUT /staff/message-templates/{key}/ wa_template`) | public `phone_number_id`; secrets `access_token`, `app_secret`, `verify_token` |
| **Twilio** (SMS or WhatsApp) | account SID, auth token, sender (number, alphanumeric sender id or messaging service SID) | public `account_sid`, `from_number`; secret `auth_token` |
| **E-mail (SMTP)** | host, port, user, password, from address; publish SPF, DKIM and DMARC records for your sending domain with your mail provider | public `host`, `port`, `username`, `from_email`; secret `password` |
| **S3-compatible storage** | endpoint (blank for AWS), bucket, region, access key and secret (needs `pip install boto3`) | public `bucket`...; secrets `access_key`, `secret_key` |
| OCR | optional Tesseract on the server; otherwise the stub (manual entry) | - |

Onboarding paperwork: these providers normally need business documents (typically the commercial registration, licence, signatory ID and a bank account/IBAN for settlement). **That was not verified against the providers' own pages** (their onboarding pages were not readable from the build machine): ask each provider for its current checklist.

**Honesty about verification:** none of the adapters has been run against a live or sandbox account (no merchant accounts exist yet). They are written from the documentation that could be read and exercised with contract tests that use recorded/fake responses.
See the docstring of `integrations/adapters.py` for exactly which parts (request fields, signature schemes) are unverified. The Integrations hub's sandbox test is the real check: run it as soon as the owner has sandbox credentials.

## Security notes
Argon2 password hashing, account lockout, rate limits (login, OTP, sign-up, uploads, tracking, contact), JWT with refresh rotation + blacklist and per-device sessions, optional TOTP (recommended for staff),
one tenant-scoping function with isolation tests, an audit log for sensitive actions (who, what, when, IP), uploads validated by magic bytes and stored outside any web root under random names with SHA-256 checksums,
signed 5-minute download URLs, CORS/CSRF settings from the environment, no secrets in the repository (`.env.example` only). TOTP secrets are stored in the database as-is (not encrypted); integration secrets are encrypted.

## Layout
`proqatar/` project settings and URL routing · `core/` errors, tenancy, demo bookkeeping, business profile, system endpoints · `accounts/` users, roles, sessions · `catalogue/` services, versions, research overlay, verification · `clients/` companies, employees, individuals, family ·
`requests_app/` requests, workflow rules, messages, approvals · `documents/` uploads, review, OCR hook · `billing/` invoices, wallet, payments, fee ledger · `integrations/` provider hub and adapters · `notifications/` in-app/e-mail/WhatsApp/SMS, Expiry Radar ·
`updates/` government updates · `partners/` referrals, enquiries, public tracking · `reports/` · `audit/`.
