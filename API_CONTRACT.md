# ProQatar API contract (v1)

Base URL (local): `http://localhost:8300/api/v1/`. JSON in, JSON out. OpenAPI schema: `/api/schema/`, browsable docs: `/api/docs/`
(the schema lists every path; request/response bodies are documented here because most views are hand-written APIViews).
The last section is generated from the code (`python scripts/gen_routes.py`) and is the exhaustive list of routes with their permission.

## 1. Conventions

| Topic | Rule |
|---|---|
| Auth | `Authorization: Bearer <access>`; access lives 30 min, refresh 14 days and rotates (the old refresh token is blacklisted). Every login creates a **session/device**; revoking it kills its tokens. |
| Acting account | Client users send **`X-Company-Id: <id>`** to act as that company (they must be a member, else `403 company_forbidden`). **No header** = act as the user's **individual** profile (or their first company when they have no individual profile). Staff never send it; they see everything their role allows. |
| Language | `Accept-Language: ar` or `en`. Every error message is translated. Catalogue content is returned bilingual as `{ "en": "...", "ar": "..." }`. |
| Money | Integers in **minor units** (`amount_minor`, QAR x 100). Currency is always `QAR`. |
| Dates | ISO 8601. Dates are `YYYY-MM-DD`, timestamps carry the offset. Server time zone is `Asia/Qatar`. |
| Pagination | List endpoints return `{ "count", "next", "previous", "results": [...] }`. `?page=` and `?page_size=` (max 200). |
| Search/filter | Per endpoint (`?q=`, `?status=`, ...). CSV where noted: `?format=csv`. |
| Idempotency | Payments, top-ups and wallet movements need an `idempotency_key` (body) or `Idempotency-Key` header. Replaying a key returns the original result and never charges twice. |
| Uploads | `multipart/form-data`, field `files` (repeat for several files/pages) or `file`. PDF/JPG/PNG, max 10 MB each, validated by real content (magic bytes). |
| Downloads | Never a public path. `GET .../download-url/` returns `{ "url", "expires_in" }` (a signed URL valid for 5 minutes). |
| Rate limits | Login, OTP, sign-up, uploads, public tracking and contact are throttled: `429 throttled` with `Retry-After`. |

### Error format (always)
```json
{ "error": { "code": "validation_error", "message": "Some fields are not valid.", "fields": { "email": ["This field is required."] } } }
```
Common codes: `validation_error` 400, `not_authenticated` 401, `invalid_credentials` 401, `permission_denied` 403, `company_forbidden` 403, `not_found` 404, `conflict`-style domain codes 409, `throttled` 429, `payment_provider_error` 502.
Domain codes the apps should handle: `quote_required`, `service_unavailable`, `service_not_for_audience`, `approval_pending`, `documents_not_approved`, `payment_required`, `receipt_required`,
`request_closed`, `insufficient_balance` (402), `method_not_available` (`fields.alternatives` lists what works), `provider_disabled`, `proof_required`, `reference_required`, `idempotency_conflict`,
`invoice_not_payable`, `file_too_large` (413), `file_type_not_allowed` (415), `file_corrupt`, `file_unsafe`, `file_infected`, `link_expired` (410), `invalid_link`, `account_locked` (423), `weak_password`,
`account_exists`, `last_owner`, `invalid_code`, `no_renewal_service`, `update_closed`, `go_live_checklist_incomplete`, `credentials_missing`, `demo_disabled`.

## 2. Roles and permissions
`GET /auth/roles/` returns the full matrix. Summary:

| Side | Role | Can |
|---|---|---|
| Client | owner / admin | everything for the company (admin cannot delete company data) |
| Client | hr | employees (manage), create requests, upload documents, reports |
| Client | manager | approve requests above the company threshold, view requests/reports/billing |
| Client | finance | pay invoices, wallet top-ups, billing and reports |
| Client | employee | only their own employee record, own requests and uploads |
| Client | individual | own profile, family, requests, documents, payments |
| Staff | officer | work queue, review documents, messages, expiry radar |
| Staff | senior_officer | + assign, bulk updates, escalate, remind, **verify catalogue facts**, upsell/workload |
| Staff | manager | + edit catalogue, publish government updates, waive documents, partners, audit, reports |
| Staff | finance | invoices/payments/ledger/reports, **integrations** |
| Staff | admin | everything, plus staff users, business profile, demo load/purge, integrations |

## 3. Auth (`/auth/...`)
* `POST /auth/register/company/` `{ full_name, email|phone, password, company_name, company_name_ar?, cr_no?, city?, language?, partner_code? }` -> `201 { user, company, access, refresh, session_id }`
* `POST /auth/register/individual/` `{ full_name, email|phone, password, qid_number?, nationality?, city?, language?, partner_code? }`
* `POST /auth/login/` `{ identifier (e-mail or phone), password }` -> `{ mfa_required: false, user, access, refresh }` or `{ mfa_required: true, challenge, methods: ["totp"|"otp"] }`
* `POST /auth/login/verify/` `{ challenge, code, method: "otp"|"totp" }` -> tokens
* `POST /auth/login/otp/request/` `{ identifier, channel: "email"|"sms"|"whatsapp" }` -> `{ challenge }` (passwordless sign-in for client accounts; same answer for unknown accounts)
* `POST /auth/token/refresh/`, `POST /auth/logout/ { refresh }`
* `GET|PATCH /auth/me/` -> user, `memberships[]`, `individual`, `is_demo`, and `context { company_id, role, permissions[] }` for the acting account
* `GET /auth/sessions/`, `DELETE /auth/sessions/{id}/`
* `POST /auth/password/forgot/ { identifier }` -> `{ challenge }`; `POST /auth/password/reset/ { challenge, code, new_password }`; `POST /auth/password/change/`
* `POST /auth/verify/{email|phone}/request/` and `/confirm/ { challenge, code }`
* TOTP (recommended for staff): `POST /auth/2fa/setup/` -> `{ secret, otpauth_uri }`, `POST /auth/2fa/enable/ { code }`, `POST /auth/2fa/disable/ { password }`
* Team: `GET /team/members/`, `PATCH|DELETE /team/members/{id}/`, `GET|POST /team/invitations/ { email, role }`, `DELETE /team/invitations/{id}/`,
  `GET /auth/invitations/lookup/?token=`, `POST /auth/invitations/accept/ { token, password, full_name? }`

## 4. Catalogue (public, no login)
`GET /catalogue/categories|authorities|services|services/{slug}|services/{slug}/versions|bundles|bundles/{slug}|lifecycles|modules|document-types|flows/`

Service list filters: `q`, `category`, `authority`, `audience=co|pe`, `popular=1`, `days_max`, `price_status`, `az=1`, `page_size`.
```json
{ "id": "hc-renew", "category": "health", "authority": {"code":"MOPH","en":"...","ar":"..."}, "co": true, "pe": true, "popular": true, "active": true, "flow": "health",
  "name": {"en":"Health card renewal","ar":"..."}, "official_name": {"en":"...","ar":"..."}, "lifecycle_status": "active", "merged_into": null,
  "our_fee":  { "amount_minor": null, "status": "unset", "quote_required": true },
  "gov_fee":  { "estimate_minor": 10000, "status": "indicative", "policy": "at_cost", "to_be_confirmed": false },
  "days": { "min": 1, "max": 2, "status": "research" }, "version": 1 }
```
**Price honesty (important for every screen):**
* `our_fee.status`: `unset` (amount `null`: show "Request a quote", the service cannot be ordered online: `POST /requests/` answers `409 quote_required`), `set` (real fee), `demo` (showcase only).
* `gov_fee.status`: `verified` (staff confirmed against the authority), `indicative` (researched, not yet confirmed: show "indicative"), `to_confirm` (**no number is ever returned**: `estimate_minor` and every component amount are `null`; show "to be confirmed").
* `days.status`: `research` or `to_confirm` (`min/max` null: show "to be confirmed").
* Government fees are always "at cost, with receipt".

`GET /catalogue/services/{slug}/` adds: `description`, `stages[{n,label}]` (service specific six stages), `documents[{document_type,name,required,instructions,source}]`, `government_fees[]` and `third_party_fees[]`
(`label, amount_minor|null, unit, conditions, notes, to_be_confirmed, source{url,type,title,retrieved_on}`), `validity`, `processing{official,typical_days,status}`, `channel`, `applicant`, `steps[]`, `conditions[]`,
`late_renewal_penalty`, `sources[]`, `version_detail{number,effective_from,change_note,source_update,extra_steps}`, `per_subject`, `price_note`. `?version=N` or `?on=YYYY-MM-DD` reads an older/future version.
Staff (with a token) also get `verification{confidence,needs_verification,last_verified_at,verified_by,stale}` and unmasked amounts.

`POST /public/estimate/` (also `POST /catalogue/estimate/`) `{ items: [{service|bundle, quantity?}], employees }` ->
`{ fee_minor, gov_fee_minor, discount_minor, total_minor, fee_to_confirm, gov_fee_to_confirm, indicative: true, lines[] }`. A 10% volume discount applies to per-person services from 3 people; bundle discounts are set by the company (0 until set).

Lifecycles: `{ company: [{id,name,services[]}], employee: [...] }`. Bundles: `{ id, name, discount_pct, items[], estimate{...} }`.

### Staff catalogue admin (`/staff/catalogue/...`, manager+; audited)
`PATCH services/{slug}/` (names, flags, active, popular, category, authority, flow, descriptions) · `POST services/{slug}/versions/` (new requirement version: `effective_from`, `fee_minor`, `days_min/max`, `add_documents[]`, `remove_documents[]`, `documents[]` = replace all, notes) ·
`PUT services/{slug}/our-fee/ { fee_minor }` (our own fee, separate decision) · `POST|PATCH bundles/` · `PATCH flows/{key}/` (stage labels, rules) · `POST|PATCH document-types/`.

### Verification workflow (`/staff/catalogue/verification/...`, senior officer+)
* `GET queue/?type=fee|document|service&confidence=&category=&authority=&service=&stale=1&include_verified=1` - ordered **lowest confidence first**; items carry `needs_verification`, `sources`, `stale`.
* `GET stats/` -> totals/verified/stale per kind, `by_confidence`, `price_status`, `stale_after_days` (default 90, `FACT_STALE_DAYS`).
* `POST confirm/ { type, id, source_url?, source_type?, note? }` - sets `last_verified_at/verified_by`, confidence `high`, recomputes `price_status`.
* `POST correct/ { type, id, amount_qar|amount_minor|null, label_en, unit, conditions, ...fields, source_url?, note }` - needs a source link or a note; audited with before/after.

## 5. Clients
* Company: `GET|PATCH /company/` (registrations with expiry and days left, contact, approval threshold), `GET /compliance/` -> `{ score 0-100, fix[3], counts }`, `GET /compliance/history/` (17.5), `GET /radar/?within_days=90`.
* Employees: `GET /employees/?q=&status=&department=&expiring_within=30&ordering=next_expiry`, `POST /employees/`, `GET|PATCH|DELETE /employees/{id}/` (detail has `documents[]` and `lifecycle{phase,stages,next_services}`),
  `POST /employees/import/` (`file` or `csv`, `dry_run`) -> `{ rows, created, errors[{row,error}] }`, `POST|DELETE /employees/{id}/self-service-link/`.
* Self-service (no login, token link): `GET /self-service/{token}/`, `POST /self-service/{token}/documents/{slot_id}/upload/`.
* Individual: `GET|PATCH /individual/`, `GET|POST /individual/family/`, `GET|PATCH|DELETE /individual/family/{id}/`.

## 6. Requests
`POST /requests/` (staff may add `company` or `individual`, see 17.1) `{ service | bundle, employee_ids?[], family_ids?[], new_hire_name?, quantity?, note?, delivery?{method,address} }` -> `201` request. One request, one estimate, **one invoice** (bundles create `items[]`).
```json
{ "ref": "PQ-24817", "service": {"id":"rp-renew","name":{...},"authority":"MOI","category":"residence"}, "bundle": null, "owner": {"type":"company","id":3,"name":"..."},
  "stage": 2, "stages": [{"n":1,"label":{"en":"Request received","ar":"..."}}, ...6], "status": "needs-docs", "priority": "normal", "progress": 33,
  "officer": {"id":5,"name":"..."}, "eta_date": null, "sla_due_date": "2026-12-06", "sla_breached": false, "version": 1,
  "fees": {"fee_minor":25000,"gov_fee_minor":30000,"discount_minor":0,"total_minor":55000,"currency":"QAR","gov_fee_at_cost":true},
  "approval": {"status":"pending|approved|rejected|none"}, "items": [], "subjects": [], "open_documents": 2 }
```
Statuses: `needs-docs | in-progress | waiting | ready | done | on-hold`. Stage is 1..6 with the service-specific labels in `stages`.
`GET /requests/?status=&open=1&stage=&service=&employee=&q=&needs_action=1&ordering=`, `GET /requests/{ref}/` (adds `history[]`, `documents[]`, `invoices[]`, `delivery`, `approval`), `GET|POST /requests/{ref}/messages/` (multipart `files` for attachments; internal notes never appear),
`GET /requests/{ref}/documents/`, `POST /requests/{ref}/approve|reject/ {note}` (manager; cannot approve own request), `POST /requests/{ref}/rate/ {stars 1-5, comment}` (after completion), `POST /requests/estimate/`.
Approval: when the company requires it and the estimate exceeds `approval.threshold_minor` (default QAR 2,000), a request created by a user without approve rights starts `on-hold` with `approval.status = pending`.

### Workflow rules (flow `rules`, editable by staff)
Moving forward needs: required documents approved/waived before stage 3 (`documents_not_approved`); invoice paid before stage 3 (before stage 6 for Business Care/Enterprise: `payment_required`); government receipts uploaded before closing (`receipt_required`); no approval pending.
Every change writes `history[]`; clients are notified (in-app, e-mail, WhatsApp per preferences).

### Staff (`/staff/requests/...`)
`GET /staff/requests/?stage=&authority=&officer=&category=&company=&status=&priority=&mine=1&unassigned=1&breached=1&stuck=1&group=stage` (kanban: `{board,counts}`) · `GET /staff/requests/{ref}/` (adds internal messages, checklist, canned replies) ·
`POST transition/ {stage?, status?, note?, client_note?, item?}` · `POST assign/ {officer}` · `POST escalate/ {note}` · `POST priority/ {priority}` · `POST notes/ {body, internal?, minutes?}` ·
`PUT delivery/ {status: packed|out|delivered, courier_name, courier_phone, address, scheduled_for}` · `POST document-requests/ {document_type, note, due_date, employee_id?}` (extra document request + secure upload link) ·
`POST reopen-under-version/ {version}` · `POST /staff/requests/bulk/status|assign/ {refs[], stage?, status?, officer?}` · `GET /staff/requests/stuck/` · canned replies `GET|POST /staff/canned-replies/` · saved views `GET|POST /staff/saved-views/`, `DELETE /staff/saved-views/{id}/`.

## 7. Documents (real files)
* Vault: `GET /documents/?document_type=&employee=&kind=company&expiring_within=`, `POST /documents/` (multipart: `document_type`, `files`, `employee_id|family_member_id`, `number`, `expiry_date`), `GET|PATCH|DELETE /documents/{id}/` (versions in `files[]`; soft delete),
  `GET /documents/{id}/download-url/?version=&thumb=1`, `POST /documents/{id}/extract/` (OCR hook; the stub returns `fields: {}`), `POST /documents/{id}/extraction/confirm/ {expiry_date, number}` (only confirmed expiry dates feed the Expiry Radar).
* **Requested documents inbox**: `GET /document-requests/?status=&open=1&request=&update=&source=service|staff|update&group_by=request|update` -> slots
  `{ id, request, update_id, document_type, name, required, source, status: requested|uploaded|under_review|approved|rejected|waived, due_date, overdue, note, instructions, subject, accepted_types, max_size_mb, template_url, current_file, rejection{reason,text}, waived_reason }`.
  `POST /document-requests/{id}/upload/` (files). A rejected slot re-opens for upload; an approved one is final.
* Secure link (no login): `GET|POST /upload/{token}/`. Files: `GET /files/download/{signed_token}/` (410 after expiry).
* Staff: `GET /staff/document-requests/?status=uploaded` (review queue), `POST /staff/document-requests/{id}/review/ {decision: approved|rejected, reason_code, reason_text}` (bilingual canned reasons: `GET /rejection-reasons/`),
  `POST /staff/document-requests/{id}/waive/ {reason}` (manager; audited), `GET /staff/document-files/{id}/url/`.
* Privacy: `GET /me/export/` (JSON export), `POST /me/deletion-request/ {document_ids[]}` (soft delete, purged after `DELETED_FILE_RETENTION_DAYS` by `purge_retention`).

## 8. Billing
* `GET /invoices/`, `GET /invoices/{number}/` (lines: `service_fee`, `gov_fee` at cost with `receipt_url`, `discount`, `delivery`), `GET /invoices/{number}/html/` (printable; `?lang=ar`).
* `GET /integrations/payment-methods/?amount_minor=` -> `{ methods: ["wallet","bank_transfer","fawran","card"], card_providers, default_card_provider, surcharge{pct,fixed_minor}, min_minor, max_minor, card_configured }`.
  **Only methods that really work are listed** (bank transfer/Fawran appear only when the bank details exist in the business profile; `card` only when a provider is enabled).
* `POST /invoices/{number}/pay/` `{ method: wallet|bank_transfer|fawran|card, idempotency_key, provider?, reference? }` + `proof` file for bank transfer. Card returns `payment.redirect_url` (hosted payment page) and status `pending`;
  poll `GET /payments/{id}/`. If the provider is down: `502 payment_provider_error` with `fields.alternatives`; the invoice stays unpaid, nothing is lost.
* Wallet: `GET /wallet/`, `GET /wallet/transactions/`, `GET|POST /wallet/topups/ {amount_minor, idempotency_key, reference}` + `proof`. Low-balance alert is sent once per dip.
* Staff finance: `GET /staff/invoices/`, `POST /staff/invoices/` (custom), `POST /staff/invoices/{number}/void|line|credit-note/`, `GET /staff/payments/?status=pending|succeeded|all&refundable=1&q=` (17.6), `POST /staff/payments/{id}/confirm|reject|refund/`, `POST /staff/payments/reconcile/`,
  `GET /staff/topups/`, `POST /staff/topups/{id}/confirm|reject/`, `POST /staff/invoice-lines/{id}/receipt/` (receipt + `paid_minor`), `GET /staff/fee-ledger/?status=&authority=&format=csv`, `POST /staff/fee-ledger/{id}/reconcile/`, `GET /staff/fee-ledger/summary/`.
  Demo invoices are hidden unless `?include_demo=1`.

## 9. Integrations hub (staff admin/finance; secrets encrypted, never returned)
`GET /staff/integrations/?kind=payment|whatsapp|sms|email|storage|ocr` · `GET|PUT /staff/integrations/{kind}/{provider}/` (`{ public_config{}, secrets{} }`; blank secret = keep) · `POST .../enable/ {enabled, mode: test|live}` ·
`POST .../test-connection/` · `POST .../sandbox-test/` (payments: minimal payment + status poll; messaging: `{ to }` test message) · `POST .../rotate-secret/ {field, value}` · `GET|POST .../checklist/` (`{step: webhook_registered|refund_checked}`) ·
`GET .../webhooks/` (inbox: signature valid, status, error, replays) · `POST /staff/integrations/webhooks/{id}/replay/`. Payment policy: `GET /staff/payment-policy/`, `PUT /staff/payment-policy/{company|individual}/ {methods[], min_minor, max_minor, default_card_provider, surcharge_pct, surcharge_fixed_minor}`.
Providers: payment `myfatoorah | skipcash | paytabs | bank_gateway (extension point, cannot be enabled)`; whatsapp `meta`, `twilio`; sms `twilio`; email `smtp`; storage `local | s3`; ocr `stub | tesseract`.
`serialize` returns per provider: `public_fields`, `secret_fields` (`{set, masked}`), `health`, `last_error` (redacted), `checklist{items[],ready_for_live}`, `webhook{webhook_url, return_url}` (paste these into the provider's portal). **Live mode is refused (`409 go_live_checklist_incomplete`) until the checklist is green.**
Public receivers: `POST|GET /integrations/webhooks/{kind}/{provider}/` (signature = authentication; always stored in the inbox), `GET /integrations/return/{provider}/` (customer return from the hosted page, redirects to the app).

## 10. Notifications and the Expiry Radar
* `GET /notifications/?unread=1&kind=`, `GET /notifications/unread-count/`, `POST /notifications/{id}/read/`, `POST /notifications/read-all/`, `GET|PUT /notification-preferences/ {in_app,email,whatsapp,sms,lead_days[90,60,30,7],digest}`.
* `GET /radar/` -> `items[{document_id, name, owner, expiry_date, days_left, urgency: expired|d7|d30|d60|d90, renewal_service, renewable}]`; `POST /expiry/{document_id}/renew/` opens a **pre-filled renewal request** (409 `no_renewal_service` when none).
* Staff: `GET /staff/expiry/radar/?within_days=&company=`, `GET /staff/expiry/digest/` (who to call today), templates `GET /staff/message-templates/`, `PUT /staff/message-templates/{key}/`.
* Jobs (management commands): `send_expiry_alerts` (idempotent: one alert per document, expiry date and threshold; also deadline reminders and the staff digest), `reconcile_payments`, `purge_retention`.

## 11. Government updates
**Client**: `GET /updates/?authority=&unread=1` (feed with `read`, `reasons`, `open_documents`), `GET /updates/{id}/` (with the requirement changes), `POST /updates/{id}/read/`; requested documents inbox: section 7 (`group_by=update`).
**Public**: `GET /public/updates/?authority=MOL&service=work-visa&q=` (only published items flagged `is_public`).
**Staff console** (`/staff/updates/...`; officers read, managers manage/publish):
* `POST /staff/updates/` `{ title{en,ar}, body{en,ar}, authority, reference_no, source_url, update_type: new_document|document_removed|fee_change|process_change|deadline|service_suspended, severity, effective_date, client_deadline, is_public, audience[], renewal_window_days, reopen_open_requests, changes[{service, fee_minor?, gov_fee_estimate_minor?, days_min?, days_max?, extra_step{en,ar}?, blocks_progress, suspended, documents[{document_type, action: add|remove, required, instructions{en,ar}}]}] }` (multipart `attachment` = the circular, stored privately).
* `GET /staff/updates/{id}/impact/?audience=open_requests,upcoming_renewals,past_users&window_days=90` -> counts and clients **before** publishing.
* `POST /staff/updates/{id}/publish/ {audience[], window_days?, reopen_open_requests?}` -> creates the **new service requirement version(s)** (effective on `effective_date`), then fans out **idempotently**: DocumentRequests (due = deadline), status back to `needs-docs`, notices/feed, in-app/e-mail/WhatsApp/SMS with secure upload link, renewal tasks for upcoming renewals. Calling it again only resumes.
* `POST .../withdraw/ {reason}` (voids its versions, waives its open requests), `POST .../supersede/ {superseded_by}`, `POST .../remind/ {only_overdue?}`, `GET .../tracker/` (per client/request status counts, overdue), `PATCH|DELETE` drafts only.
* Draft updates from the 2025/2026 rule changes found by the research are created by `seed_catalogue` (`origin: research`, with `sources`, `confidence`, `needs_verification`); **they are never published automatically**.
* Versions: each request records `version` (the requirement version it was opened under); old versions stay readable.

## 12. Business profile, setup, demo, system
* `GET /public/business/` - legal/trade name, logo, registrations, address, contacts, hours, social links; unset fields are `null` and listed in `missing[]` (apps show "not configured"). Signed-in users also get `bank{...}`.
* `GET /public/policies/` and `/public/policies/{privacy|terms|refund}/` - versioned texts (`{kind, configured:false}` when none).
* Staff admin: `GET|PATCH /staff/business/` (multipart `logo_file`), `GET|POST /staff/policies/` (each POST is a new version), `GET /staff/setup-checklist/` -> `{ items[{key,done,label}], ready }` (business profile, own fees, policies, card provider, WhatsApp, SMS, e-mail, staff, demo removed).
* `GET /system/status/` (public) -> `{ demo_mode, demo_allowed, counts{users,companies,individuals,records}, business_configured, business_missing_count }`. **Show a "Demo data loaded" banner whenever `demo_mode` is true** (also when the signed-in user has `is_demo`).
* Demo (admin, only when `ALLOW_DEMO_DATA`): `GET /staff/demo/`, `POST /staff/demo/load/`, `POST /staff/demo/purge/ {dry_run?}`; command line `seed_demo --yes` / `purge_demo [--dry-run]`.

## 13. Public
`POST /public/track/ {reference, contact}` (contact = last 4+ digits of the phone or the e-mail on the account; identical `404` for every mismatch), `POST /public/contact/ {name, email|phone, message, company_name?, topic?, partner_code?}`,
`GET /public/partners/{code}/`, `POST /public/estimate/`, catalogue (section 4), `GET /public/updates/`, `GET /public/business/`, sign-up (section 3).

## 14. Staff operations and reports
* `GET /staff/companies/?q=&plan=&officer=&min_score=&max_score=&ordering=`, `GET|PATCH /staff/companies/{id}/` (360: company, employees, requests, invoices, radar, members, compliance), `POST /staff/companies/bulk-assign/ {officer, companies[]}`, `GET /staff/individuals/`,
  `GET /staff/workload/` (open, capacity, utilisation, breaches), `GET /staff/upsell/`, `GET|POST|PATCH /staff/users/` (admin), `GET|POST|PATCH /staff/partners/`, `POST /staff/commissions/{id}/pay/`, `GET|PATCH /staff/inquiries/`, `GET /staff/audit/?q=&actor=&action=&entity_type=&company=&from=&to=&format=csv`.
* Client reports: `GET /reports/compliance/?month=YYYY-MM`, `/reports/cost-per-employee/`, `/reports/requests-per-month/` (`?format=csv`).
* Staff reports: `GET /staff/reports/revenue|sla|satisfaction|funnel|company-compliance/`. Demo data is excluded unless `?include_demo=1`.

## 15. Tenancy guarantee
Every client query goes through one scoping function (`core.tenancy.scope_queryset`). Another tenant's object is always `404` (never `403`), including documents, files, messages, invoices and notices. Employee-role members see only their own record.

## 17. Additions for the four frontends (staff on behalf, e-signature, reminders, score history, refunds)

### 17.1 Staff open a request on behalf of a client
`POST /requests/` (same body as section 6) now also accepts, **for staff only**, exactly one of `company` (id) or `individual` (id). Permission `staff.requests.create` (officer, senior officer, manager, admin; not finance).
`employee_ids` are resolved against THAT company and `family_ids` against THAT individual (an id from another account is `400 validation_error` on `employee_ids` / `family_ids`). Missing or both owners: `400` on `company`; unknown id: `400`. Quote/approval/fee rules are the same as for the client (`409 quote_required` when our fee is not set; a company that requires approval still puts an over-threshold request `on-hold`).
Response `201`: the request with `staff` fields (`escalated`, `time_spent_minutes`, `stuck`). Audit: `request.created` and `request.created_on_behalf` (actor = the staff member, company = the client).
Client behaviour is unchanged: a client's `company` / `individual` field is ignored and the acting account (header) is always used.

### 17.2 Staff create a client company
`POST /staff/companies/` (permission `staff.companies.edit`: senior officer, manager, admin). Body `{ name (required, max 200), name_ar?, cr_no?, plan?: payg|business-care|enterprise (default payg), assigned_officer?: staff user id, city? }`.
`201` returns the company row shape of `GET /staff/companies/` (`id, name{en,ar}, plan, city, since, employees, open_requests, next_expiry, outstanding_minor, officer, compliance_score`). Errors: `400 validation_error` with `fields` (name, plan, assigned_officer must be an active staff user, cr_no format), `409 conflict` when the CR number already exists. Audit `company.staff_created`.

### 17.3 E-signature (in product, no third party)
A signature request is a text the client reads and signs inside the app. Kinds: `poa` (power of attorney to ProQatar), `authorisation`, `engagement`, `other` (staff supply the text). The standard `poa` / `authorisation` texts are generated in English and Arabic from the client name and CR number (**legal wording must be reviewed before go-live**).
Status: `pending | signed | declined | cancelled | expired` (expiry default 14 days, set `expires_in_days` 1-90).
**Who may sign**: for a company, only an active **owner or admin** of that company (and only the `designated_signer` when one is set; a designated signer must be owner/admin); for an individual, the individual. Staff never sign (`403 signer_not_allowed`). HR, manager, finance and employee roles can view (hr, manager) or nothing (finance, employee).

Signature object (`signature_dict`):
```json
{ "ref": "SIG-00001", "kind": "poa", "status": "pending", "owner": {"type":"company","id":3,"name":"..."}, "title": {"en":"...","ar":"..."}, "requested_at": "...", "expires_at": "...",
  "requested_by": {"id":5,"name":"...","staff":true}, "designated_signer": null, "content_sha256": "64 hex", "valid_months": 12, "can_sign": true,
  "signed_at": null, "valid_until": null, "signer": null, "method": null, "record_sha256": null, "decided_reason": null, "decided_at": null,
  "body": {"en":"...","ar":"..."} }   // body, evidence only in detail responses
```
When signed, `signer {id,name,role,id_type,id_number}`, `method` (`drawn|typed`), `record_sha256`, `valid_until` and (detail) `evidence {signer_ip, signer_user_agent, signature_text, seal, verification{valid, checks{content, record, seal, signature_image}}}`.

| Method | Path | Permission | Notes |
|---|---|---|---|
| `GET` | `/signatures/` , `/staff/signatures/` | `signatures.view` / `staff.signatures.view` | paginated; `?status=pending,signed&kind=&q=`; staff also `?company=&individual=`. Clients see their account only (other tenants 404/empty). |
| `POST` | `/signatures/` | `signatures.sign` (client owner/admin, individual) | `{kind: "poa"|"authorisation"}` the client asks for the standard text for their own account; idempotent (an open request of that kind is returned with `200`). Custom text is ignored for clients. |
| `POST` | `/staff/signatures/` | `staff.signatures.manage` (senior officer+) | `{company|individual, kind, title_en?, title_ar?, body_en?, body_ar? (own wording), scope?, valid_months?, designated_signer? (user id), expires_in_days?}` -> `201`. Notifies the eligible signers. |
| `GET` | `/signatures/{ref}/` , `/staff/signatures/{ref}/` | view | detail incl. `body`, `evidence` and a fresh `verification` once signed. |
| `POST` | `/signatures/{ref}/sign/` | `signatures.sign` + the rules above | `{method: "drawn"\|"typed", signature: <PNG data URL or base64> (drawn; or multipart file field signature_image), typed_name (typed), signer_name, id_type: "qid"\|"passport", id_number (QID = 11 digits), accept: true, document_hash?: content_sha256 the user saw}`. IP, user agent and time come from the request, never the body. Errors: `400 validation_error` (identity, empty drawing), `415` (not a PNG), `413`, `409 already_signed | signature_closed | document_changed`, `403 signer_not_allowed`. |
| `POST` | `/signatures/{ref}/decline/` | `signatures.sign` | `{reason?}` |
| `POST` | `/staff/signatures/{ref}/cancel/` | `staff.signatures.manage` | `{reason?}` (open requests only) |
| `POST` | `/staff/signatures/{ref}/remind/` | `staff.signatures.manage` | `-> {sent}` notifies the eligible signers (once per hour) |
| `GET` | `/signatures/{ref}/certificate/` (also under `/staff/signatures/`) | view | the signed record as JSON with verification; `409 not_signed` before signing |
| `GET` | `/signatures/{ref}/record/` (also under `/staff/signatures/`) | view | printable HTML signed record (signature image, signer, time, IP, hashes, verification); `?lang=ar`; fetch with the bearer token and open as a blob |
| `GET` | `/signatures/{ref}/download-url/` (also under `/staff/signatures/`) | view | `{url, expires_in}` signed URL for the stored signature PNG |

**Tamper evidence.** `content_sha256` = SHA-256 of the canonical text shown (ref, kind, owner, titles, bodies, validity). `record_sha256` = SHA-256 of the content hash, signer id/role/name/identity, method, signature image checksum, time, IP, user agent and validity; `seal` = HMAC-SHA256 of that hash with a key derived from the server secret. `verification.checks` recomputes all of them and re-hashes the stored image, so a changed field, a changed image or a forged hash is reported (`valid: false`). The signature image is stored privately (never a public path). Audit actions: `signature.requested|signed|declined|cancelled|reminded|record_read|image_url`.

### 17.4 Per-document, per-employee and per-family-member reminders
The account-level `GET|PUT /notification-preferences/` (`lead_days`) stays the default. Precedence used by the Expiry Radar job (`send_expiry_alerts`): **document, then the person (family member or employee), then the account preference**. `enabled: false` mutes expiry alerts for the target (nothing is recorded, so re-enabling alerts at the current threshold); an empty `lead_days` inherits.

| Method | Path | Permission | Notes |
|---|---|---|---|
| `GET` | `/documents/{id}/reminder/` | `documents.view` | effective setting |
| `PUT`,`PATCH` | `/documents/{id}/reminder/` | `documents.upload` | `{enabled?: bool, lead_days?: subset of [90,60,30,7]}` |
| `DELETE` | `/documents/{id}/reminder/` | `documents.upload` | reset to the person / account setting |
| `GET`,`PUT`,`PATCH`,`DELETE` | `/individual/family/{id}/reminder/` | get `documents.view`, write `family.manage` | same body |
| `GET`,`PUT`,`PATCH`,`DELETE` | `/employees/{id}/reminder/` | get `employees.view` or `employees.view_self`, write `employees.manage` | same body |
| `GET` | `/reminders/` | `documents.view` | `{count, results[{target{type,id}, enabled, lead_days, updated_at}], account_lead_days, available_lead_days}` |
| `POST` | `/documents/{id}/remind/` | `documents.upload` | **remind now**: notifies the document owners (company owner/admin/hr, or the individual) in-app plus their channels; at most once per hour per person. `-> {recipients, sent, already_sent_recently}` |
| `POST` | `/staff/documents/{id}/remind/` | `staff.expiry.view` | staff nudge a client; same response |

Response of the GET/PUT: `{ target{type: document|employee|family_member, id}, enabled, lead_days (effective), own (has its own row), own_lead_days, source: document|family_member|employee|account, account_lead_days, available_lead_days, updated_at, document_id?, next_reminder? {days_before, date} }`. Other tenants' ids are `404`.

### 17.5 Compliance score history
`GET /compliance/history/?days=90` (7-730; permission `company.view` or `documents.view`) -> `{ days, current{date, score, counts}, points[{date, score, counts}], change, first_recorded, source: "snapshots", enough_history }`.
`points` are the **recorded** daily readings (one per day, written whenever the score is refreshed and by the daily `send_expiry_alerts` job / `snapshot_all`) plus today's live score as the last point. Nothing is back-filled or invented: a new account has one point and `enough_history: false` (show an empty state for the trend). Individuals get the same endpoint. Staff: `GET /staff/companies/{id}/compliance-history/?days=` (`staff.companies.view`).

### 17.6 Staff payments for the refund dialog, invoice lines for the receipt dialog
* `GET /staff/payments/` (`staff.billing.view`): `?status=pending` (default) | `succeeded` | `refunded` | `failed` | `all` (comma list allowed), **`?refundable=1`** = paid card payments with an amount left to refund, `?q=` (invoice number or client name). Rows add `client`, `refunded_minor`, `refundable_minor`, `refundable`. Refund with the existing `POST /staff/payments/{id}/refund/ {amount_minor, reason}` (card payments only: `409 payment_not_refundable` otherwise; `400` when above the remaining amount; `502 refund_failed` when the provider refuses or is not configured). Bank/wallet payments are returned with a credit note (`POST /staff/invoices/{number}/credit-note/`).
* `GET /invoices/{number}/` (client `billing.view`, or staff `staff.billing.view`) returns `lines[].id`; use it for `POST /staff/invoice-lines/{id}/receipt/` (multipart `receipt`, `paid_minor`; `staff.ledger.manage`). Ledger rows from `GET /staff/fee-ledger/` now include `invoice_line_id`.

### 17.7 Needs an external account (honest state, nothing faked)
Card gateways (MyFatoorah, SkipCash, PayTabs): adapters are written but unverified until merchant keys are added in the Integrations hub; `GET /integrations/payment-methods/` omits `card` and says `card_configured: false` until a provider is enabled. OCR: `POST /documents/{id}/extract/` returns `fields: {}` with the stub engine until a real engine (tesseract/other) is configured. SMS and WhatsApp: logged, not sent, until Twilio/Meta credentials are enabled (`GET /staff/integrations/`).

### 17.8 Staff tasks ("My tasks")
Permission `staff.tasks` (every staff role). A user sees the tasks **assigned to them or created by them**; another staff member's task is `404`. Managers and admins (`staff.tasks.all`) can add `?scope=all` to list everyone's and may delete any task.
Task: `{ id, title, notes, due_date, overdue, done, done_at, assignee{id,name}, created_by{id,name}|null, request (ref)|null, company{id,name}|null, individual{id,name}|null, created_at }`.

| Method | Path | Notes |
|---|---|---|
| `GET` | `/staff/tasks/` | paginated; `?status=open` (default) `done` `all`, `?due=overdue|today|week`, `?assignee=`, `?company=`, `?request=<ref>`, `?scope=all` (manager/admin) |
| `POST` | `/staff/tasks/` | `{title (required, max 200), notes?, due_date? (YYYY-MM-DD), assignee? (staff user id, default me), request? (ref), company?, individual?}` -> `201`. A task linked to a request takes that request's client. Assigning someone else notifies them. |
| `GET`,`PATCH` | `/staff/tasks/{id}/` | same fields; reassigning notifies the new assignee |
| `DELETE` | `/staff/tasks/{id}/` | `204`; creator, or manager/admin |
| `POST` | `/staff/tasks/{id}/complete/` | `{undo?: true}` ticks / un-ticks |
Errors: `400 validation_error` with `fields` (title, due_date, assignee must be an active staff user, request, company). Audit `task.created|updated|completed|reopened|deleted`.

### 17.9 Lifecycle: per-stage counts, potential revenue, campaigns
* `GET /staff/lifecycle/?include_demo=1` (`staff.catalogue.view`) -> `{ currency, include_demo, stages[{ id, kind: employee|company, name{en,ar}, clients, companies, prospects, our_fee_per_client_minor, unpriced_services, potential_revenue_minor, orders, services[{id,name,our_fee_minor|null}], basis{en,ar} }], total_potential_revenue_minor }`.
  Employee stage: `clients` = employees (not exited) whose `lifecycle_phase` is the stage; `prospects` = the same; `potential_revenue_minor` = prospects x our fees of the stage's services **that have an own fee set** (`unpriced_services` counts those without, they add nothing). Company stage: `clients` = companies that already ordered a stage service, `prospects` = companies that never did. Demo companies are excluded unless `include_demo`.
* `GET /staff/lifecycle/campaigns/?stage=` (`staff.catalogue.view`) -> paginated `{id, kind, stage, title{en,ar}, body{en,ar}, service|null, status: draft|sent, recipients, sent_at, created_at, created_by}`.
* `POST /staff/lifecycle/campaigns/` (`staff.companies.edit`) `{kind: employee|company, stage (slug), title_en, title_ar?, body_en (max 500), body_ar?, service?}` -> `201` draft.
* `POST /staff/lifecycle/campaigns/{id}/send/` (`staff.companies.edit`) `{dry_run?: true, include_demo?}` -> `{dry_run, recipients, companies}`. Sends an in-app notice (plus e-mail per preference) to owner/admin/hr of the companies in the stage (company stages: owner/admin). Once only: `409 campaign_sent`. Audit `lifecycle.campaign_created|sent`.

### 17.10 Dismiss a government update (client feed) and an upsell suggestion (staff)
* `POST /updates/{id}/dismiss/` and `DELETE /updates/{id}/dismiss/` (`updates.view`) -> `{dismissed, notice_id}`. Per user: colleagues still see the notice. `GET /updates/` hides dismissed notices by default; `?dismissed=1` lists only dismissed, `?include_dismissed=1` lists all; every row has `dismissed`. Another account's update is `404`.
* `GET /staff/upsell/` items now carry `key` (`<type>:<company_id>`) and `dismissed`; dismissed items are hidden unless `?show_dismissed=1`. `POST /staff/upsell/dismiss/ {key, days?}` (`staff.upsell.view`) hides it for this staff member (until `days` 1-365, or until undone) -> `{key, dismissed, until}`; `DELETE /staff/upsell/dismiss/` with `{key}` (or `?key=`) brings it back.

### 17.11 Partner invitation reminder and referral-link copy tracking
Partner rows (`GET /staff/partners/`, `/staff/partners/{id}/`) gain `referral_url` (absolute), `invite_text{en,ar}` (ready to copy), `invites_sent`, `reminders_sent`, `last_invited_at`, `last_reminded_at`, `link_copies`, `last_link_copied_at`, `text_copies`. Permission `staff.partners.manage` (manager, admin).
* `POST /staff/partners/{id}/remind/` `{channel?: "email" (default) | "whatsapp"}` -> `201 {kind: invite_sent|invite_reminder, channel, delivery: sent|logged|failed, partner}`. The first send is the invitation, later ones are reminders. `delivery: "logged"` means no provider is configured: nothing left the server (shown honestly). Errors: `409 no_contact`, `409 partner_paused`, `429 too_soon` (one per hour), `400`.
* `POST /staff/partners/{id}/copied/` `{what?: "link" (default) | "text"}` -> `201 {recorded, referral_url, invite_text, ...counts}` records that staff copied the link or the invitation text.

### 17.12 Public "what changes" list on updates
`GET /public/updates/` rows and the new `GET /public/updates/{id}/` (published and public only, otherwise `404`) now include `changes[{service, name{en,ar}, days{min,max}|null, extra_step{en,ar}|null, suspended, documents[{document_type, name{en,ar}, action: add|remove, required, instructions{en,ar}}]}]`, `documents_added[]` and `documents_removed[]` (document type codes). Our own fees and internal version ids are never public. The authenticated update detail and the staff editor payload (`changes[].documents[]`) also carry the document `name`.

### 17.13 Staff renewal on behalf of a client
`POST /expiry/{document_id}/renew/` now also accepts staff with `staff.requests.create`: the request is opened for the document's own company or individual (the employee or family member of the document becomes the subject), returns `201` with the staff view of the request. `409 no_renewal_service` and `404` as before; finance staff get `403`. Audit `request.renewed_on_behalf`.

### 17.14 Still not buildable (needs an external account or is demo-only)
Card payments and saved cards (merchant account), real OCR, SMS/WhatsApp/e-mail delivery (provider accounts; sends are logged until configured), the live delivery map (no tracking provider), the demo's multi-company switcher and reset buttons (demo-only).

## 18. Endpoint reference (generated from the code, `python scripts/gen_routes.py`)

| Methods | Path | Permission |
|---|---|---|
| `POST` | `/api/v1/auth/2fa/disable/` | any signed-in user |
| `POST` | `/api/v1/auth/2fa/enable/` | any signed-in user |
| `POST` | `/api/v1/auth/2fa/setup/` | any signed-in user |
| `POST` | `/api/v1/auth/invitations/accept/` | public |
| `GET` | `/api/v1/auth/invitations/lookup/` | public |
| `POST` | `/api/v1/auth/login/` | public |
| `POST` | `/api/v1/auth/login/otp/request/` | public |
| `POST` | `/api/v1/auth/login/verify/` | public |
| `POST` | `/api/v1/auth/logout/` | any signed-in user |
| `GET,PATCH` | `/api/v1/auth/me/` | any signed-in user |
| `POST` | `/api/v1/auth/password/change/` | any signed-in user |
| `POST` | `/api/v1/auth/password/forgot/` | public |
| `POST` | `/api/v1/auth/password/reset/` | public |
| `POST` | `/api/v1/auth/register/company/` | public |
| `POST` | `/api/v1/auth/register/individual/` | public |
| `GET` | `/api/v1/auth/roles/` | public |
| `GET` | `/api/v1/auth/sessions/` | any signed-in user |
| `DELETE` | `/api/v1/auth/sessions/{sid}/` | any signed-in user |
| `POST` | `/api/v1/auth/token/refresh/` | public |
| `POST` | `/api/v1/auth/verify/{kind}/confirm/` | any signed-in user |
| `POST` | `/api/v1/auth/verify/{kind}/request/` | any signed-in user |
| `GET` | `/api/v1/catalogue/authorities/` | public |
| `GET` | `/api/v1/catalogue/bundles/` | public |
| `GET` | `/api/v1/catalogue/bundles/{slug}/` | public |
| `GET` | `/api/v1/catalogue/categories/` | public |
| `GET` | `/api/v1/catalogue/document-types/` | public |
| `POST` | `/api/v1/catalogue/estimate/` | public |
| `GET` | `/api/v1/catalogue/flows/` | public |
| `GET` | `/api/v1/catalogue/lifecycles/` | public |
| `GET` | `/api/v1/catalogue/modules/` | public |
| `GET` | `/api/v1/catalogue/services/` | public |
| `GET` | `/api/v1/catalogue/services/{slug}/` | public |
| `GET` | `/api/v1/catalogue/services/{slug}/versions/` | public |
| `GET,PATCH` | `/api/v1/company/` | get: company.view; patch: company.edit |
| `GET` | `/api/v1/compliance/` | get: company.view/documents.view |
| `GET` | `/api/v1/compliance/history/` | get: company.view/documents.view |
| `GET` | `/api/v1/document-requests/` | documents.view |
| `GET` | `/api/v1/document-requests/{pk}/` | documents.view |
| `POST` | `/api/v1/document-requests/{pk}/upload/` | documents.upload |
| `GET,POST` | `/api/v1/documents/` | get: documents.view; post: documents.upload |
| `GET,PATCH,DELETE` | `/api/v1/documents/{pk}/` | get: documents.view; patch: documents.upload; delete: documents.delete |
| `GET` | `/api/v1/documents/{pk}/download-url/` | documents.view |
| `POST` | `/api/v1/documents/{pk}/extract/` | get: documents.view; post: documents.upload |
| `POST` | `/api/v1/documents/{pk}/extraction/confirm/` | get: documents.view; post: documents.upload |
| `POST` | `/api/v1/documents/{pk}/remind/` | documents.upload |
| `GET,PUT,PATCH,DELETE` | `/api/v1/documents/{pk}/reminder/` | get: documents.view; *: documents.upload |
| `GET,POST` | `/api/v1/employees/` | get: employees.view/employees.view_self; post: employees.manage |
| `POST` | `/api/v1/employees/import/` | employees.manage |
| `GET,PATCH,DELETE` | `/api/v1/employees/{pk}/` | get: employees.view/employees.view_self; patch: employees.manage; delete: employees.manage |
| `GET,PUT,PATCH,DELETE` | `/api/v1/employees/{pk}/reminder/` | get: employees.view/employees.view_self; *: employees.manage |
| `POST,DELETE` | `/api/v1/employees/{pk}/self-service-link/` | employees.manage |
| `POST` | `/api/v1/expiry/{pk}/renew/` | requests.create/staff.requests.create |
| `GET` | `/api/v1/files/download/{token}/` | public |
| `GET,PATCH` | `/api/v1/individual/` | get: documents.view; patch: profile.edit |
| `GET,POST,PATCH` | `/api/v1/individual/family/` | get: documents.view; post: family.manage |
| `GET,PATCH,DELETE` | `/api/v1/individual/family/{pk}/` | get: documents.view; patch: family.manage; delete: family.manage |
| `GET,PUT,PATCH,DELETE` | `/api/v1/individual/family/{pk}/reminder/` | get: documents.view; *: family.manage |
| `GET` | `/api/v1/integrations/payment-methods/` | any signed-in user |
| `GET` | `/api/v1/integrations/return/{provider}/` | public |
| `GET,POST` | `/api/v1/integrations/webhooks/{kind}/{provider}/` | public |
| `GET` | `/api/v1/invoices/` | billing.view |
| `GET` | `/api/v1/invoices/{number}/` | billing.view/staff.billing.view |
| `GET` | `/api/v1/invoices/{number}/html/` | billing.view |
| `POST` | `/api/v1/invoices/{number}/pay/` | billing.pay |
| `POST` | `/api/v1/me/deletion-request/` | data.delete |
| `GET` | `/api/v1/me/export/` | data.export |
| `GET,PUT,PATCH` | `/api/v1/notification-preferences/` | any signed-in user |
| `GET` | `/api/v1/notifications/` | any signed-in user |
| `POST` | `/api/v1/notifications/read-all/` | any signed-in user |
| `GET` | `/api/v1/notifications/unread-count/` | any signed-in user |
| `POST` | `/api/v1/notifications/{pk}/read/` | any signed-in user |
| `GET` | `/api/v1/payments/` | billing.view |
| `GET` | `/api/v1/payments/{pk}/` | billing.view |
| `GET` | `/api/v1/public/business/` | public |
| `POST` | `/api/v1/public/contact/` | public |
| `POST` | `/api/v1/public/estimate/` | public |
| `GET` | `/api/v1/public/partners/{code}/` | public |
| `GET` | `/api/v1/public/policies/` | public |
| `GET` | `/api/v1/public/policies/{kind}/` | public |
| `POST` | `/api/v1/public/track/` | public |
| `GET` | `/api/v1/public/updates/` | public |
| `GET` | `/api/v1/public/updates/{pk}/` | public |
| `GET` | `/api/v1/radar/` | get: documents.view/employees.view_self |
| `GET` | `/api/v1/rejection-reasons/` | any signed-in user |
| `GET` | `/api/v1/reminders/` | get: documents.view/employees.view_self |
| `GET` | `/api/v1/reports/compliance/` | reports.view |
| `GET` | `/api/v1/reports/cost-per-employee/` | reports.view |
| `GET` | `/api/v1/reports/requests-per-month/` | reports.view |
| `GET,POST` | `/api/v1/requests/` | get: requests.view; post: requests.create/staff.requests.create |
| `POST` | `/api/v1/requests/estimate/` | requests.view |
| `GET` | `/api/v1/requests/{ref}/` | requests.view |
| `GET` | `/api/v1/requests/{ref}/documents/` | documents.view |
| `GET,POST` | `/api/v1/requests/{ref}/messages/` | get: requests.view; post: messages.send |
| `POST` | `/api/v1/requests/{ref}/rate/` | requests.rate |
| `POST` | `/api/v1/requests/{ref}/{decision}/` | requests.approve |
| `GET` | `/api/v1/self-service/{token}/` | public |
| `POST` | `/api/v1/self-service/{token}/documents/{pk}/upload/` | public |
| `GET,POST` | `/api/v1/signatures/` | get: signatures.view/staff.signatures.view; post: signatures.sign/staff.signatures.manage |
| `GET` | `/api/v1/signatures/{ref}/` | get: signatures.view/staff.signatures.view |
| `GET` | `/api/v1/signatures/{ref}/certificate/` | get: signatures.view/staff.signatures.view |
| `POST` | `/api/v1/signatures/{ref}/decline/` | post: signatures.sign |
| `GET` | `/api/v1/signatures/{ref}/download-url/` | get: signatures.view/staff.signatures.view |
| `GET` | `/api/v1/signatures/{ref}/record/` | get: signatures.view/staff.signatures.view |
| `POST` | `/api/v1/signatures/{ref}/sign/` | post: signatures.sign |
| `GET` | `/api/v1/staff/audit/` | staff.audit.view |
| `GET,PUT,PATCH` | `/api/v1/staff/business/` | get: staff.access; *: staff.business.manage |
| `GET,POST` | `/api/v1/staff/canned-replies/` | staff.messages |
| `GET,POST` | `/api/v1/staff/catalogue/bundles/` | get: staff.catalogue.view; *: staff.catalogue.edit |
| `PATCH` | `/api/v1/staff/catalogue/bundles/{slug}/` | get: staff.catalogue.view; *: staff.catalogue.edit |
| `POST` | `/api/v1/staff/catalogue/document-types/` | get: staff.catalogue.view; *: staff.catalogue.edit |
| `PATCH` | `/api/v1/staff/catalogue/document-types/{code}/` | get: staff.catalogue.view; *: staff.catalogue.edit |
| `PATCH` | `/api/v1/staff/catalogue/flows/{key}/` | get: staff.catalogue.view; *: staff.catalogue.edit |
| `PATCH` | `/api/v1/staff/catalogue/services/{slug}/` | get: staff.catalogue.view; *: staff.catalogue.edit |
| `PUT` | `/api/v1/staff/catalogue/services/{slug}/our-fee/` | get: staff.catalogue.view; *: staff.catalogue.edit |
| `POST` | `/api/v1/staff/catalogue/services/{slug}/versions/` | get: staff.catalogue.view; *: staff.catalogue.edit |
| `POST` | `/api/v1/staff/catalogue/verification/confirm/` | get: staff.catalogue.view; *: staff.catalogue.verify |
| `POST` | `/api/v1/staff/catalogue/verification/correct/` | get: staff.catalogue.view; *: staff.catalogue.verify |
| `GET` | `/api/v1/staff/catalogue/verification/queue/` | get: staff.catalogue.view; *: staff.catalogue.verify |
| `GET` | `/api/v1/staff/catalogue/verification/stats/` | get: staff.catalogue.view; *: staff.catalogue.verify |
| `POST` | `/api/v1/staff/commissions/{pk}/pay/` | staff.partners.manage |
| `GET,POST` | `/api/v1/staff/companies/` | get: staff.companies.view; *: staff.companies.edit |
| `POST` | `/api/v1/staff/companies/bulk-assign/` | staff.requests.bulk |
| `GET,PATCH` | `/api/v1/staff/companies/{pk}/` | get: staff.companies.view; *: staff.companies.edit |
| `GET` | `/api/v1/staff/companies/{pk}/compliance-history/` | staff.companies.view |
| `GET,POST` | `/api/v1/staff/demo/` | get: staff.access; *: staff.demo.manage |
| `GET,POST` | `/api/v1/staff/demo/{action}/` | get: staff.access; *: staff.demo.manage |
| `GET` | `/api/v1/staff/document-files/{pk}/url/` | staff.documents.review |
| `GET` | `/api/v1/staff/document-requests/` | staff.documents.review |
| `POST` | `/api/v1/staff/document-requests/{pk}/review/` | staff.documents.review |
| `POST` | `/api/v1/staff/document-requests/{pk}/waive/` | staff.waive |
| `POST` | `/api/v1/staff/documents/{pk}/remind/` | staff.expiry.view |
| `GET` | `/api/v1/staff/expiry/digest/` | staff.expiry.view |
| `GET` | `/api/v1/staff/expiry/radar/` | staff.expiry.view |
| `GET,POST` | `/api/v1/staff/fee-ledger/` | get: staff.billing.view; *: staff.ledger.manage |
| `GET` | `/api/v1/staff/fee-ledger/summary/` | staff.billing.view |
| `GET,POST` | `/api/v1/staff/fee-ledger/{pk}/reconcile/` | get: staff.billing.view; *: staff.ledger.manage |
| `GET` | `/api/v1/staff/individuals/` | staff.companies.view |
| `GET,PATCH` | `/api/v1/staff/inquiries/` | get: staff.companies.view; *: staff.companies.edit |
| `GET,PATCH` | `/api/v1/staff/inquiries/{pk}/` | get: staff.companies.view; *: staff.companies.edit |
| `GET` | `/api/v1/staff/integrations/` | staff.integrations.manage |
| `POST` | `/api/v1/staff/integrations/webhooks/{pk}/replay/` | staff.integrations.manage |
| `GET,PUT` | `/api/v1/staff/integrations/{kind}/{provider}/` | staff.integrations.manage |
| `GET,POST` | `/api/v1/staff/integrations/{kind}/{provider}/checklist/` | staff.integrations.manage |
| `POST` | `/api/v1/staff/integrations/{kind}/{provider}/enable/` | staff.integrations.manage |
| `POST` | `/api/v1/staff/integrations/{kind}/{provider}/rotate-secret/` | staff.integrations.manage |
| `POST` | `/api/v1/staff/integrations/{kind}/{provider}/sandbox-test/` | staff.integrations.manage |
| `POST` | `/api/v1/staff/integrations/{kind}/{provider}/test-connection/` | staff.integrations.manage |
| `GET` | `/api/v1/staff/integrations/{kind}/{provider}/webhooks/` | staff.integrations.manage |
| `POST` | `/api/v1/staff/invoice-lines/{pk}/receipt/` | staff.ledger.manage |
| `GET,POST` | `/api/v1/staff/invoices/` | get: staff.billing.view; *: staff.billing.manage |
| `POST` | `/api/v1/staff/invoices/{number}/{action}/` | get: staff.billing.view; *: staff.billing.manage |
| `GET` | `/api/v1/staff/lifecycle/` | staff.catalogue.view |
| `GET,POST` | `/api/v1/staff/lifecycle/campaigns/` | get: staff.catalogue.view; post: staff.companies.edit |
| `POST` | `/api/v1/staff/lifecycle/campaigns/{pk}/send/` | staff.companies.edit |
| `GET,PUT` | `/api/v1/staff/message-templates/` | get: staff.messages; *: staff.settings.manage |
| `GET,PUT` | `/api/v1/staff/message-templates/{key}/` | get: staff.messages; *: staff.settings.manage |
| `GET,POST` | `/api/v1/staff/partners/` | get: staff.partners.manage; *: staff.partners.manage |
| `GET,PATCH` | `/api/v1/staff/partners/{pk}/` | staff.partners.manage |
| `POST` | `/api/v1/staff/partners/{pk}/copied/` | staff.partners.manage |
| `POST` | `/api/v1/staff/partners/{pk}/remind/` | staff.partners.manage |
| `GET,PUT` | `/api/v1/staff/payment-policy/` | get: staff.billing.view; *: staff.integrations.manage |
| `GET,PUT` | `/api/v1/staff/payment-policy/{customer_type}/` | get: staff.billing.view; *: staff.integrations.manage |
| `GET,POST` | `/api/v1/staff/payments/` | get: staff.billing.view; *: staff.billing.manage |
| `POST` | `/api/v1/staff/payments/reconcile/` | get: staff.billing.view; *: staff.billing.manage |
| `GET,POST` | `/api/v1/staff/payments/{pk}/{action}/` | get: staff.billing.view; *: staff.billing.manage |
| `GET,POST` | `/api/v1/staff/policies/` | get: staff.access; *: staff.business.manage |
| `GET` | `/api/v1/staff/reports/company-compliance/` | staff.reports.view |
| `GET` | `/api/v1/staff/reports/funnel/` | staff.reports.view |
| `GET` | `/api/v1/staff/reports/revenue/` | staff.reports.view |
| `GET` | `/api/v1/staff/reports/satisfaction/` | staff.reports.view |
| `GET` | `/api/v1/staff/reports/sla/` | staff.reports.view |
| `GET` | `/api/v1/staff/requests/` | staff.requests.work |
| `POST` | `/api/v1/staff/requests/bulk/{action}/` | staff.requests.bulk |
| `GET` | `/api/v1/staff/requests/stuck/` | staff.requests.work |
| `GET` | `/api/v1/staff/requests/{ref}/` | staff.requests.work |
| `POST` | `/api/v1/staff/requests/{ref}/assign/` | staff.requests.assign |
| `PUT` | `/api/v1/staff/requests/{ref}/delivery/` | staff.requests.work |
| `POST` | `/api/v1/staff/requests/{ref}/document-requests/` | staff.documents.request |
| `POST` | `/api/v1/staff/requests/{ref}/escalate/` | staff.requests.escalate |
| `POST` | `/api/v1/staff/requests/{ref}/notes/` | staff.messages |
| `POST` | `/api/v1/staff/requests/{ref}/priority/` | staff.requests.work |
| `POST` | `/api/v1/staff/requests/{ref}/reopen-under-version/` | staff.requests.assign |
| `POST` | `/api/v1/staff/requests/{ref}/transition/` | staff.requests.work |
| `GET,POST,DELETE` | `/api/v1/staff/saved-views/` | staff.requests.work |
| `GET,POST,DELETE` | `/api/v1/staff/saved-views/{pk}/` | staff.requests.work |
| `GET` | `/api/v1/staff/setup-checklist/` | staff.access |
| `GET,POST` | `/api/v1/staff/signatures/` | get: signatures.view/staff.signatures.view; post: signatures.sign/staff.signatures.manage |
| `GET` | `/api/v1/staff/signatures/{ref}/` | get: signatures.view/staff.signatures.view |
| `POST` | `/api/v1/staff/signatures/{ref}/cancel/` | staff.signatures.manage |
| `GET` | `/api/v1/staff/signatures/{ref}/certificate/` | get: signatures.view/staff.signatures.view |
| `POST` | `/api/v1/staff/signatures/{ref}/decline/` | post: signatures.sign |
| `GET` | `/api/v1/staff/signatures/{ref}/download-url/` | get: signatures.view/staff.signatures.view |
| `GET` | `/api/v1/staff/signatures/{ref}/record/` | get: signatures.view/staff.signatures.view |
| `POST` | `/api/v1/staff/signatures/{ref}/remind/` | staff.signatures.manage |
| `POST` | `/api/v1/staff/signatures/{ref}/sign/` | post: signatures.sign |
| `GET,POST` | `/api/v1/staff/tasks/` | staff.tasks |
| `GET,PATCH,DELETE` | `/api/v1/staff/tasks/{pk}/` | staff.tasks |
| `GET,POST,PATCH,DELETE` | `/api/v1/staff/tasks/{pk}/complete/` | staff.tasks |
| `GET,POST` | `/api/v1/staff/topups/` | get: staff.billing.view; *: staff.billing.manage |
| `GET,POST` | `/api/v1/staff/topups/{pk}/{action}/` | get: staff.billing.view; *: staff.billing.manage |
| `GET,POST` | `/api/v1/staff/updates/` | get: staff.updates.view; *: staff.updates.manage |
| `GET,PATCH,DELETE` | `/api/v1/staff/updates/{pk}/` | get: staff.updates.view; *: staff.updates.manage |
| `GET,PATCH,DELETE` | `/api/v1/staff/updates/{pk}/impact/` | get: staff.updates.view; *: staff.updates.manage |
| `GET,PATCH,DELETE` | `/api/v1/staff/updates/{pk}/tracker/` | get: staff.updates.view; *: staff.updates.manage |
| `GET,POST,PATCH,DELETE` | `/api/v1/staff/updates/{pk}/{action}/` | get: staff.updates.view; *: staff.updates.publish |
| `GET` | `/api/v1/staff/upsell/` | staff.upsell.view |
| `POST,DELETE` | `/api/v1/staff/upsell/dismiss/` | staff.upsell.view |
| `GET,POST,PATCH` | `/api/v1/staff/users/` | get: staff.access; *: staff.users.manage |
| `GET,POST,PATCH` | `/api/v1/staff/users/{pk}/` | get: staff.access; *: staff.users.manage |
| `GET` | `/api/v1/staff/workload/` | staff.workload.view |
| `GET` | `/api/v1/system/status/` | public |
| `GET,POST` | `/api/v1/team/invitations/` | get: team.view; post: team.manage |
| `DELETE` | `/api/v1/team/invitations/{pk}/` | team.manage |
| `GET` | `/api/v1/team/members/` | team.view |
| `PATCH,DELETE` | `/api/v1/team/members/{pk}/` | team.manage |
| `GET` | `/api/v1/updates/` | updates.view |
| `GET` | `/api/v1/updates/{pk}/` | updates.view |
| `POST,DELETE` | `/api/v1/updates/{pk}/dismiss/` | updates.view |
| `POST` | `/api/v1/updates/{pk}/read/` | updates.view |
| `GET,POST` | `/api/v1/upload/{token}/` | public |
| `GET,PATCH` | `/api/v1/wallet/` | billing.view |
| `GET,POST` | `/api/v1/wallet/topups/` | get: billing.view; post: wallet.topup |
| `GET` | `/api/v1/wallet/transactions/` | billing.view |
