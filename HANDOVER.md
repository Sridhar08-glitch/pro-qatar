# ProQatar: handover for the next developer (read this first, then start)

Written 28 Nov 2026. Goal of this file: you can continue straight away, without re-reading the whole repo or re-deriving decisions. If you use a coding assistant, give it this file first, and tell it to read the other documents only when a task needs them.

## 1. What ProQatar is
A PRO-services platform for Qatar (government paperwork for companies and individuals). Four apps share one Django backend:

| App | Folder (web) | Demo design (HTML) | Local ports (web / backend) |
|---|---|---|---|
| Public website | `web/src/app/(site)`, `web/src/features/site` | `design/index.html` | 3311 / 8311 |
| Company dashboard | `web/src/app/(company)`, `web/src/features/company` | `design/client.html` | 3312 / 8312 |
| Individual app | `web/src/app/(personal)`, `web/src/features/personal` | `design/personal.html` | 3313 / 8313 |
| Staff console | `web/src/app/(staff)`, `web/src/features/staff` | `design/admin.html` | 3314 / 8314 |

Everything runs locally: Next.js 15 + React 19 + TypeScript (web), Django 5 + DRF (backend, SQLite by default). No cloud service is needed.

## 2. Folder map
- `backend/` Django project. Apps: accounts, audit, billing, catalogue, clients, core, documents, integrations, notifications, partners, reports, requests_app, signatures (e-signature), staffops (tasks, lifecycle), updates. Commands: `seed_catalogue` (real researched catalogue), `seed_demo` (showcase data), `purge_demo`, `create_staff`, `setup_business`, `send_expiry_alerts`. Details in `backend/README.md`.
- `web/` Next.js app. Config for routes and roles: `web/src/config/routes.ts`. Messages (English and Arabic, identical keys required by a test): `web/messages/en.json`, `ar.json`. Mock API (used by unit and mock tests): `web/src/mocks/`.
- `design/` the original static HTML demos plus `design/shots/` (855 reference screenshots) and `design/BRIEF.md`.
- `research/` the 2026 research behind the catalogue (fees, documents, sources, confidence).
- Briefs: `PRODUCT_BRIEF.md` (backend), `WEB_BRIEF.md` (web architecture), `PORT_BRIEF.md` (rules for porting each demo, owner requirements), `API_CONTRACT.md` (every endpoint; section 17 holds the newest ones), `web/ARCHITECTURE.md`, `web/PARITY.md` (one row per demo item: done, NO REAL SOURCE, blocked, in progress).
- `tools/` helper scripts used while building (`lockq.sh` queue lock, `showcase/` start and stop scripts and demo logins). Paths inside assume the repo lives at `C:\hope\ProQatar`; change them if you clone elsewhere.
- `web/.livedb-*/` small helper scripts per app (`multi.py`, `final*.sh`, `phase*.sh`): the recipes that built, seeded and ran each live test suite. Databases and logs are not stored in git.

## 3. Owner rules that must not be broken
1. Real product, no demo data in the app code. Demo data only through `seed_demo` (the app shows a "Demo data loaded" banner when the backend says so).
2. Nothing from the demo may be missing, or it must be recorded in `web/PARITY.md` as NO REAL SOURCE with a reason.
3. No Stripe test shortcut in production. Card payment shows "not configured" until a gateway is set up. OCR, SMS and WhatsApp are the same: honest "not configured" states, adapters ready for keys.
4. English and Arabic (right-to-left) first class, light and dark mode, keyboard and screen-reader friendly, responsive at 390, 1024 and 1440 pixels.
5. No attribution of any tool or brand in commits, code, comments or files. Commit as the repository owner, no co-author lines.
6. No secrets in the repo. `.env` files are ignored; use `.env.example`.

## 4. Quick start (about 10 minutes)
```powershell
# backend
cd backend
python -m venv .venv
.venv\Scripts\python -m pip install -r requirements.txt
copy .env.example .env
.venv\Scripts\python manage.py migrate
.venv\Scripts\python manage.py seed_catalogue
.venv\Scripts\python manage.py seed_demo --yes        # showcase accounts
.venv\Scripts\python manage.py runserver 8300

# web (new window)
cd web
npm install
copy .env.example .env.local                           # set SESSION_SECRET and the API address
npm run dev                                            # http://localhost:3300
```
Per-app ports (3311 to 3314) and their separate build folders are used by the test scripts: see `web/.livedb-<app>/final*.sh` and `tools/showcase/start-showcase.ps1` (starts all four on fresh demo databases, binds to 127.0.0.1 only; `stop-showcase.ps1` stops them by port).

Demo accounts (created by `seed_demo`; password for all: `Demo-Pass-2026!`, demo data only): company owner `hamad.demo@example.com`, individual `aisha.demo@example.com`, staff senior officer `fatima.demo@example.com`. Full list in `tools/showcase/LINKS.md`. The two-company user `multi.demo@example.com` is NOT created by `seed_demo`: run `web/.livedb-company/multi.py` after seeding (via `manage.py shell -c "exec(open(...).read())"`).

## 5. How to test (and not run out of memory)
The developer PC had about 8 GB of memory, so heavy commands were queued one at a time with `tools/lockq.sh`:
`bash tools/lockq.sh run <name> -- <command>` (status: `bash tools/lockq.sh status`). Only run one build, test run or browser run at a time.
- Web checks (from `web/`): `npm run typecheck`, `npm run lint`, `npm test` (unit tests: 255 pass), `npm run build`.
- Mock browser tests: `npx playwright test` (uses the mock API). Live browser tests: one Playwright config per app (`playwright.live-site.config.ts`, `playwright.live-company*.config.ts`, `playwright.live-personal.config.ts`, `playwright.live-staff.config.ts`) against the real backend on that app's backend port, on a FRESH copy database (migrate, `seed_catalogue`, `seed_demo --yes`). Playwright's own Chromium may be missing: set `PW_CHROMIUM` to an installed Chrome, for example `C:/Program Files/Google/Chrome/Application/chrome.exe`.
- Backend tests: `cd backend; .venv\Scripts\python manage.py test --noinput` (235 pass). Use a throwaway SQLite database through `DATABASE_URL`, never a database you care about.
- Design comparison against the HTML demos: `npm run parity` (shared report folder, overwritten each run) and `node scripts/parity-staff.mjs`.
- Space the live sign-in specs with short pauses: the API throttles sign-ins (HTTP 429) and back-to-back runs can flake.

## 6. What has been done
Backend (all with tests, endpoints in `API_CONTRACT.md`):
- Full API for the four apps, researched catalogue (116 services), request workflow, documents, invoices and wallet, notifications and expiry alerts, audit log, roles and tenant isolation, government updates, partners.
- Added in the last rounds: staff open a request on a client's behalf; staff create a client company; real e-signature (drawn or typed, signer identity, IP, tamper-evident hash and seal, certificate and printable record); per-document, per-family-member and per-employee reminders with remind-now; compliance score history; refundable-payments list; receipt line ids; staff tasks; lifecycle stages and campaigns; update dismiss (and staff upsell dismiss); partner invite, remind and copy tracking; public "what changes" per update; staff-side renewal; `purge_demo` fix for records created after seeding.
Frontends: every demo screen built as a real route and wired to the API in all four apps, with English and Arabic strings, mock handlers, unit tests and live browser tests. 611 tracked items in `web/PARITY.md`: 587 done, 14 NO REAL SOURCE, 10 in progress (nine shared shell and search helpers on the company list, one staff stylesheet row).
Latest test results:
- Backend 235 passed.
- Staff: lint clean, 255/255 unit, 15/15 mock, 22/22 live.
- Individual: 56 live passed.
- Company: 255/255 unit, lint and type-check clean, live specs passed (main 6, roles 4, inbox 5, people 5, money 5, trust 7).
- Website: 43 live passed, 14 skipped by design (accessibility matrix), 0 failed.
Notable fixes: N shortcut pre-fills the company on a company page; task tick is optimistic; company bundles no longer ask for an employee; board arrow button click works (scroll-snap off for fine pointers).

## 7. What is pending (in priority order)
1. Design match with the HTML demos. Last numbers (content that differs, English light at 1440 / 1024 / 390): individual documents 67/61/46, payments 79/74/65, family 48/43/47, updates 34/47/34; website mean 19 percent English light and 22 Arabic light; staff mean 19 English light and 31 dark; company 8 to 54 percent by view. Much of the gap is demo-only content with no real data source (eight sample updates against one seeded, a commission calculator, plan prices, an e-signature row per family member). Closing it needs more seeded showcase data and some restructuring of the staff team, radar and overview screens. Decide first whether to seed more demo data.
2. The 10 in-progress and 14 NO REAL SOURCE rows in `web/PARITY.md`.
3. Arabic wording and the e-signature legal text need a native speaker or lawyer.
4. Needs the owner's accounts: card gateways (MyFatoorah, SkipCash, PayTabs), real OCR engine, SMS or WhatsApp provider, e-mail (SMTP), live delivery map, Lighthouse and production deployment.
5. Real-device camera capture has not been tested.
6. The refund dialog has never been exercised against a real paid card payment.

## 8. Gotchas that cost time before
- Windows: `pkill` does not stop `next start`; stop servers by the process that owns the port. Never run broad kill commands, other servers share the machine.
- A server wrapper must never run inside the queue lock, or every other job waits forever. If jobs wait too long, look for a stale lock folder (`.shoot.lock`, `.heavy.lock`) and orphan waiter loops.
- `NEXT_PUBLIC_*` values are baked in at build time: rebuild after changing the API address.
- SQLite copy databases can answer "database is locked" under concurrent writes in tests: re-run on a fresh database.
- The "Demo data loaded" banner shifts pages by 36 px; the parity scripts hide it.
- Subagent or tool transcripts are very large: never read them in full.
- PowerShell: a quoted program path needs `&` in front. Windows Command Prompt sets variables with `set NAME=value`, PowerShell with `$env:NAME = "value"`.

## 9. Where to save work
This repository: https://github.com/Sridhar08-glitch/pro-qatar . Commit with the owner's identity (Sridhar M, sridharansridhar22@gmail.com) and plain descriptive messages.
