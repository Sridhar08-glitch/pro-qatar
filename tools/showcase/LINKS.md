# ProQatar local showcase (127.0.0.1 only, this PC only, nothing deployed)

Password for every demo account: `Demo-Pass-2026!` (demo data, from seed_demo)

| App | Open in Chrome | Backend (API) | Demo login |
|---|---|---|---|
| Website (public) | http://127.0.0.1:3311 | http://127.0.0.1:8311/api/v1 | public site, no login needed (client user hamad.demo@example.com also works) |
| Company portal | http://127.0.0.1:3312/login | http://127.0.0.1:8312/api/v1 | hamad.demo@example.com (company owner). Others: layla.demo@example.com (HR), noor.demo@example.com (finance), tariq.demo@example.com (manager), multi.demo@example.com (two companies) |
| Individual portal | http://127.0.0.1:3313/login | http://127.0.0.1:8313/api/v1 | aisha.demo@example.com |
| Staff console | http://127.0.0.1:3314/login | http://127.0.0.1:8314/api/v1 | fatima.demo@example.com (senior officer). Others: admin.demo@example.com (admin), omar.demo@example.com (officer), finance.demo@example.com (finance), manager.demo@example.com (manager) |

Start: `powershell -File C:\hope\handoff\showcase\start-showcase.ps1` (add `-Apps staff` for one app, `-Reseed` for a fresh database).
Stop: `powershell -File C:\hope\handoff\showcase\stop-showcase.ps1` (kills only the processes listening on 3311-3314 and 8311-8314).
Databases: `web\.livedb-<app>\showcase.sqlite3`. Logs: `C:\hope\handoff\showcase\logs`.
