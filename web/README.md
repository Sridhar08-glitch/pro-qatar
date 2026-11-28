# ProQatar web

The React application for the four ProQatar apps (public site, company dashboard, individual app, staff console). See `ARCHITECTURE.md` for the structure and `PARITY.md` for the port inventory.

## Run it

```bash
npm install
cp .env.example .env.local        # mock API by default, no backend needed
npm run dev                        # http://localhost:3300
```

Mock accounts (development only, password `Demo#2026`): `noura@example.test` (individual), `owner@example.test` (company owner + individual), `staff@example.test` (staff), `otp@example.test` (asks for the code `123456`).
Open `/styleguide` for every component in English and Arabic, light and dark.

## Against the Django backend

```bash
NEXT_PUBLIC_API_MODE=live
NEXT_PUBLIC_API_URL=http://127.0.0.1:8300/api/v1
```

`npm run api:types` generates types from `/api/schema/` once the backend serves it.

## Live mode: run against the real backend

1. Backend on a COPY database (never the main one):
   `DATABASE_URL=sqlite:///C:/path/live.sqlite3 PRIVATE_STORAGE_ROOT=C:/path/private DJANGO_DEBUG=1 ALLOW_DEMO_DATA=1 CORS_ALLOWED_ORIGINS=http://127.0.0.1:3300,http://127.0.0.1:3302 .venv\Scripts\python manage.py migrate`, then `seed_catalogue`, then (testing only) `seed_demo --yes`, then `runserver 8300`.
2. Web: `NEXT_PUBLIC_API_MODE=live` and `NEXT_PUBLIC_API_URL=http://127.0.0.1:8300/api/v1` (inlined at build time).
3. `npm run e2e:live` builds a separate copy (`.next-live`, port 3302) and runs `e2e/live.spec.ts` against the backend with the demo logins (`aisha.demo@example.com`, `fatima.demo@example.com`, password `Demo-Pass-2026!`).
4. `npm run api:types` regenerates `src/lib/api/schema.gen.ts` from `/api/schema/`.

## Scripts

| Script | What |
|---|---|
| `npm run dev` / `build` / `start` | dev server on 3300, production build, serve |
| `npm run lint` / `typecheck` / `test` | ESLint (zero warnings), `tsc --noEmit`, Vitest |
| `npm run e2e` | Playwright smoke and accessibility (builds and serves on 3301; `PW_CHROMIUM=<path to chrome.exe>` to reuse an installed Chromium) |
| `npm run e2e:live` | Playwright against the real Django API (see "Live mode") |
| `npm run parity` | visual diff of each demo view against its React page into `parity-report/` (React app must be running; see `scripts/parity.mjs`) |
| `npm run parity:inventory` | regenerate `PARITY.md` from the demos |
| `npm run demo:export` | regenerate the mock fixtures from the static demos |

## Environment

See `.env.example`. `NEXT_PUBLIC_API_MODE`, `NEXT_PUBLIC_API_URL`, `SESSION_SECRET` (signs the role hint cookie; set a long random value, never commit it), `NEXT_PUBLIC_FEATURES` (simulated features: `ocr,whatsapp,card-gateway,esign`), `ALLOW_MOCK_IN_PRODUCTION=1` (only for the e2e run; production builds refuse the mock API otherwise).
