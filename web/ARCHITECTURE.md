# ProQatar web: architecture

One Next.js 15 (App Router) + React 19 + TypeScript (strict) project holds the public website, the company dashboard, the individual app and the staff console, plus the auth screens. Plain CSS (variables + CSS Modules), TanStack Query for server state, `next-intl` for English and Arabic (RTL first class).

## Folder structure

```
messages/en.json, ar.json     all UI strings (identical key sets; a test enforces it)
scripts/                      export-demo-data (fixtures for the mock), gen-placeholders, parity-inventory, parity (visual diff)
e2e/                          Playwright: smoke, apply (reference slice), axe
src/
  app/
    layout.tsx                html lang/dir/theme from cookies, fonts, providers
    (site)/                   public website (SiteShell)            / /services /packs ... /styleguide
    (auth)/                   sign in, sign up, reset, invite, employee link
    (company)/company/...     company dashboard (RequireRole + DashboardShell)
    (personal)/me/...         individual app (RequireRole + PersonalShell, bottom tab bar on phones)
    (staff)/staff/...         staff console
    api/auth/*                auth proxy: refresh token in an httpOnly cookie, access token returned to memory
    api/mock/v1/[...path]     mock API (dev/test only; refuses in production unless ALLOW_MOCK_IN_PRODUCTION=1)
  middleware.ts               role routing from a signed httpOnly "session hint" cookie
  components/
    ui/                       design system (Button, Dialog, Table, UploadDropzone, Tracker, Charts, ... index.ts re-exports)
    shell/                    SiteShell, DashboardShell, PersonalShell, Footer, NotificationsPanel, UserMenu, DemoBanner
    domain/                   shared business components (FeeBreakdown, PlaceholderPage)
    auth/                     AuthProvider, RequireRole
    providers/                Theme, Query
  config/                     routes.ts (the route map), roles.ts, constants.ts (stages, statuses, tones, upload rules)
  features/                   one folder per feature: apply/ (reference slice), auth/, styleguide/
  hooks/                      useCatalogue, useUpload, useNotifications, useSystem, useFocusTrap ...
  lib/
    api/                      client.ts, errors.ts, types.ts (wire types), mappers.ts, live-adapter.ts, endpoints/*.ts
    auth/                     token-store, session-cookie, guard, server (proxy helpers), cookies
    catalogue/filter.ts       pure search/filter/group functions
    billing/pricing.ts        price status rules
    format/                   money (QAR minor units), dates, phone, QID mask, file size
    i18n/                     config (locales, pick), request.ts (next-intl)
    upload/validate.ts        magic-byte sniffing and size/type rules
  mocks/                      backend.ts (pure handleMock), data/*.json generated from the demos
  styles/                     tokens.css (white theme + dark), base.css
  test/                       Vitest + Testing Library + axe
```

## Data flow

`component -> hook (TanStack Query) -> lib/api/endpoints/* -> lib/api/client.ts -> fetch`.
- `api()` adds the bearer token (kept **in memory** only), `Accept-Language`, parses the error envelope `{ "error": { "code", "message", "fields" } }` into `ApiError`, and on a 401 does one single-flight refresh through `/api/auth/refresh`, then retries.
- Forms map `ApiError.fields` to inline errors (`fieldErrors(e)`), and show toasts for the rest.
- `NEXT_PUBLIC_API_MODE=mock|live` chooses the base URL: `/api/mock/v1` (in-process mock) or `NEXT_PUBLIC_API_URL` (default `http://127.0.0.1:8300/api/v1`).
- Everything contract-specific lives in `lib/api/types.ts`, `mappers.ts`, `live-adapter.ts` and `endpoints/*`. When `API_CONTRACT.md` changes something, edit those files only; components use app types (`Service`, `ServiceRequest`, ...).
- When the backend serves `/api/schema/`, run `npm run api:types` to generate `src/lib/api/schema.gen.ts` and alias the hand-written types to it.

## Auth

- Sign in goes through `/api/auth/login` (a Next route handler): the refresh token is stored in the `pq_rt` httpOnly cookie (path `/api/auth`), the browser only gets the short-lived access token (memory) and the user.
- `pq_session` is a signed (HMAC, `SESSION_SECRET`) httpOnly cookie with the roles; `middleware.ts` reads it to redirect by role (`lib/auth/guard.ts` `decideAccess`, unit tested). It is a UX gate: the API still authorises every call. `pq_hs` is a non-sensitive flag so signed-out visitors make no session request.
- `AuthProvider` restores the session on load (`/api/auth/session`), exposes `useAuth()`, broadcasts logout to other tabs, and `signOut(everywhere)` blacklists the refresh token (and revokes other sessions in live mode).
- `RequireRole` (client) is the second guard and renders a not-allowed state. Roles per route are declared once in `config/routes.ts`.
- Live mode adapts the Django account payloads (`memberships`, `individual`, `kind`, `staff_role`) in `live-adapter.ts`. The login payload has no roles, so the proxy also calls `/auth/me/`. The access token lives 30 minutes (refresh at 25). `X-Company-Id` is sent only inside `/company/*` for the first membership.
- The mock layer (`src/mocks/backend.ts`) serves the SAME paths and shapes as the contract (verified by `mock-api.test.ts` and by running the same e2e flows in live mode), so mock and live behave alike.

## How to add a page

1. Add the route to `src/config/routes.ts` (id, path, area, roles, nav). That drives the sidebar, the command palette, the middleware guard and the placeholder.
2. Add the title in `messages/en.json` and `ar.json` under `routes.<area>.<name>`.
3. Run `node scripts/gen-placeholders.mjs` (creates `src/app/(group)/<path>/page.tsx` only if missing), or write the page yourself. Put the screen in `src/features/<feature>/` and keep `page.tsx` thin (metadata + the feature component, wrapped in `Suspense` when it uses `useSearchParams`).
4. Use the design system from `@/components/ui`; do not write one-off buttons or dialogs. Heavy views (charts, calendars, editors): `next/dynamic` the heavy component.
5. Mark the route `implemented: true` in `routes.ts` and update the status in `PARITY.md`.

## How to add an endpoint

1. Add/adjust the wire type in `lib/api/types.ts` (mirror `API_CONTRACT.md`; mappers for any renames).
2. One function per endpoint in `lib/api/endpoints/<area>.ts` using `api<T>()`; export it from `lib/api/index.ts`.
3. Wrap it in a hook with TanStack Query (`useQuery`/`useMutation`); keys like `["requests", filters]`; invalidate on mutations.
4. Add the same route to `src/mocks/backend.ts` with the same shape (and a test in `src/test/mock-api.test.ts`) so the screen works without the backend.

## How to add a string

Add the key to BOTH `messages/en.json` and `messages/ar.json` (same path). `useTranslations("ns")` in components, `getTranslations` on the server. ICU for plurals and variables (`{count, plural, ...}`). The test `i18n.test.ts` fails when key sets differ or a used key is missing. Service and catalogue text comes from the API (`{en, ar}`, read with `pick(value, locale)`), never from messages.

## RTL rules

- `<html dir>` follows the locale. Use logical CSS only: `margin-inline`, `padding-inline`, `inset-inline-start`, `text-align: start`, `border-inline-*`. No `left/right` in component CSS.
- Directional icons carry `flip` (`<Icon name="arrow" flip />`, mirrored by CSS in RTL); `Button iconEnd="arrow"` does it for you.
- Charts mirror in RTL (categories run right to left, value axis on the right): data order is reversed inside the chart components; do not pre-reverse.
- Numbers, dates and money only through `lib/format` (`Intl`, QAR, minor units). Phone numbers, IBANs, QIDs and references are isolated with `.bidi-ltr` or `dir="ltr"`.
- Arabic text uses `html[lang="ar"]` rules (line height, no letter spacing, no uppercase). Test every screen in both languages (`axe` and Playwright run in both).

## Design system rules

- White surfaces, near-black ink, hairline borders; maroon (`--accent`) only as a small accent; gold touch; dark mode through tokens in `styles/tokens.css`. Never hard-code colours: use tokens.
- 44 px minimum targets (`--target`), visible focus ring (`--ring`), text contrast 4.5:1, chips always carry text, `aria-live` for async results, dialogs trap focus and close on Escape.
- Prices: always use `PriceTag`/`FeeBreakdown`. A government fee shows its status (`Verified on <date>`, `Indicative`, `To be confirmed`) and a link to the official source; a missing amount shows `To be confirmed`; a missing own fee shows `Request a quote`. An unverified amount is never rendered as a firm price (unit tested).
- Business facts (name, phone, WhatsApp, address, hours, bank details) come from `useBusinessProfile()`; missing means "not configured", never a literal.
- No demo content in production: the mock layer is only for dev/test (`mockAllowed()`); the `DemoBanner` appears when `/system/status/` reports `demo_mode`.

## Testing

- `npm test` (Vitest + Testing Library + axe-core): formatting, upload validation, catalogue filters, pricing rules, route guard, signed cookie, i18n parity, mock API contract, `useUpload` state machine, components (dialog focus trap, tabs RTL, table sort, combobox, dropzone, price status), the reference slice end to end, axe on key screens in English and Arabic.
- `npm run e2e` (Playwright, builds and serves on port 3301 with the mock API explicitly allowed; set `PW_CHROMIUM` to use an installed Chromium): login, guards, role switching, session restore, apply with upload and payment, bank transfer rule, language/theme, mobile tab bar, axe in 4 modes.
- `npm run parity` compares each demo view with its React page (see PARITY.md and `parity/views.json`).

## Shared contracts and types (the list ports must use)

| What | Where |
|---|---|
| Wire types (API shapes) | `src/lib/api/types.ts` (AuthUser, Service, PriceInfo, Bundle, Lifecycles, ServiceRequest, RequiredDocument, UploadedFile, FeeLine, Invoice, PaymentMethodsInfo, NotificationItem, BusinessProfile, SystemStatus, TrackResult) |
| Error envelope | `lib/api/errors.ts` (`ApiError`, `fieldErrors`, `parseErrorBody`) |
| Roles, workspaces, home by role | `config/roles.ts` |
| Route map (paths, roles, nav, titles) | `config/routes.ts` |
| Stages, request/document/invoice statuses and tones, urgency thresholds (90/60/30/7), upload rules, approval threshold | `config/constants.ts` |
| Localised value `{en, ar}` and `pick()` | `lib/i18n/config.ts` |
| Money/date/phone/QID formatting | `lib/format/index.ts` |
| Catalogue search/filter/group | `lib/catalogue/filter.ts`, hook `useCatalogue` |
| Price rules | `lib/billing/pricing.ts`, `PriceTag`, `FeeBreakdown` |
| Upload service | `hooks/useUpload.ts` (+ `lib/upload/validate.ts`, `lib/api/endpoints/documents.ts` transports) |
| Form validation | `lib/validation.ts` |
| Design system | `components/ui/index.ts` |

## Dependencies (and why)

Runtime: `next`, `react`, `react-dom` (framework), `next-intl` (English/Arabic, RTL, ICU), `@tanstack/react-query` (server state), `server-only` (keeps server helpers out of client bundles).
Dev: `typescript` (5.9; 7.x breaks the toolchain peers), `eslint` + `eslint-config-next` + `@eslint/eslintrc` (lint), `vitest` + `@vitejs/plugin-react` + `jsdom` + `@testing-library/*` (unit/component tests), `axe-core` + `@axe-core/playwright` (accessibility), `@playwright/test` (e2e), `openapi-typescript` (types from the backend schema), `pixelmatch` + `pngjs` (visual parity tool), type packages. No UI kit, no Tailwind, no chart library (charts are hand-built SVG).
