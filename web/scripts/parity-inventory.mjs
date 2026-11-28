// Crawls the four static demos (read only) and writes PARITY.md: one row per view, dialog, drawer, chart, shortcut, route, wizard step and component.
// Re-run after the demos change: node scripts/parity-inventory.mjs  (DESIGN_DIR can point elsewhere). Status/file columns are kept from the previous PARITY.md.
import fs from "node:fs";
import path from "node:path";

const root = path.join(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1")), "..");
const dir = process.env.DESIGN_DIR || "C:/hope/pro-qatar-design/assets";
const read = (f) => fs.readFileSync(path.join(dir, f), "utf8");

const APPS = {
  website: { js: ["website.js"], css: ["website.css"], page: "index.html", area: "(site)" },
  company: { js: ["client.js", "client-views.js"], css: ["client.css"], page: "client.html", area: "(company)" },
  personal: { js: ["personal.js"], css: ["personal.css"], page: "personal.html", area: "(personal)" },
  staff: { js: ["admin.js", "admin-views.js"], css: ["admin.css"], page: "admin.html", area: "(staff)" },
};

// What the foundation already provides (design system and the reference slice). key: demo function / topic regex -> [status, react file]
const DONE = [
  [/^(toast)$/i, "done", "src/components/ui/Toast.tsx"],
  [/^(modal|openDialog|closeDialog|trap|openLayer|closeLayer|openSheet|closeSheet|openDrawer|syncOverlays|drawerClosed)$/i, "done", "src/components/ui/Dialog.tsx (Dialog, Drawer, focus trap)"],
  [/^(showTip)$/i, "done", "src/components/ui/Tooltip.tsx"],
  [/^(fieldErr|checkForm|validate|valid|validateDetails|validateCard|formFields|guErrors)$/i, "done", "src/components/ui/forms/* + src/lib/validation.ts"],
  [/^(ringSvg|ring)$/i, "done", "src/components/ui/Progress.tsx (ProgressRing)"],
  [/^(trendSvg|barChart|docSvg)$/i, "done", "src/components/ui/charts/Charts.tsx"],
  [/^(miniCal|monthEvents|monthsLabels)$/i, "done", "src/components/ui/Calendar.tsx"],
  [/^(trackerHtml|stepsHtml|trackerOf|trackerTable)$/i, "done", "src/components/ui/Stepper.tsx (Tracker)"],
  [/^(palette|searchResults|paintSearch|shortcutsDialog)$/i, "in progress", "src/components/ui/CommandPalette.tsx (shell wiring done; shortcuts dialog todo)"],
  [/^(renderShell|buildShell|renderTop|shell|renderHeader|renderFooter|setActive|renderBell|notifDrawer|closeMenus|closeMenu|popMenu)$/i, "in progress", "src/components/shell/* (DashboardShell, PersonalShell, SiteShell, Footer, NotificationsPanel, UserMenu)"],
  [/^(initTheme|toggleTheme)$/i, "done", "src/components/providers/ThemeProvider.tsx + ui/Toggles.tsx"],
  [/^(wizService|wizDetails|wizDocs|wizReview|wizPay|wizDone|wizRefresh|vApply|newWizard|wizHTML|svcResults|suggest|finishPay|runUpload|runOcr|refreshDocs)$/i, "done", "src/features/apply/* (reference slice; OCR simulated flag todo)"],
  [/^(parse|parseHash|route|boot|start|persist|restore|loadViews|loadLazy)$/i, "done", "Next.js App Router + src/config/routes.ts"],
  [/^(renderSignin|renderStart|vSignin)$/i, "done", "src/features/auth/*"],
  [/^(svcRow|svcCard|catList|svcListHtml|recentIds|svcResults|matches|results|hayOf)$/i, "in progress", "src/features/apply/ServicePicker.tsx + src/lib/catalogue/filter.ts (website variant todo)"],
];

// Real-data source by topic. The first matching regex wins.
const SOURCES = [
  [/emp|ocr|csv|selfLink|phase/i, "GET/POST /employees/ (+ OCR hook, CSV import)"],
  [/req|bundle|queue|board|moveReq|escalat|statusFor|stuck/i, "GET/PATCH /requests/, /requests/{ref}/stage"],
  [/doc|upload|sign|poa|review|viewDoc|reject/i, "/documents/, /requests/{ref}/documents/, review endpoints"],
  [/inv|pay|ledger|receipt|refund|topup|wallet|billing/i, "/invoices/, /wallet/, /billing/*, fee ledger"],
  [/upd|gu[A-Z]|notice|ver[A-Z]|waive|withdraw|impact/i, "/updates/* (government updates, impact, fan-out, compliance)"],
  [/radar|expiry|renew|rx[A-Z]|ics/i, "/expiry-radar/, /renewals/"],
  [/chat|msg|message|reminder|note/i, "/requests/{ref}/messages/, /messages/"],
  [/team|invite|role|approval|approv|rebalance/i, "/team/, /invitations/, /approvals/"],
  [/service|svc|catalog|pricing|bundle|lifecycle|lc[A-Z]|journey|jr[A-Z]/i, "/catalogue/ (services, bundles, lifecycles)"],
  [/partner|offer|referral/i, "/partners/"],
  [/audit|au[A-Z]|activity|actLog/i, "/audit/"],
  [/upsell|module|platform/i, "/reports/upsell, /system/*"],
  [/rep|report|chart|kpi|overview|vOverview|vHome/i, "/reports/* (computed server side; show only what the API can compute)"],
  [/famil|profile|pr[A-Z]/i, "/family/, /auth/me/"],
  [/track|estimator|est[A-Z]|quote|contact|plans|trust|faq|how|tour|hero|platform|partners/i, "public endpoints: /public/track/, /public/estimate/, /public/contact/; static factual copy"],
  [/company|co[A-Z]|c360|coTable|coMatch|addCo/i, "/companies/ (staff 360)"],
];
const DEMO_ONLY = [
  [/fines?avoided|finesAvoided/i, "Fake statistic ('fines avoided'): remove or compute from real renewals only"],
  [/nps|satisf/i, "Needs real ratings data; hide when none"],
  [/testimonial|trusted by|customers/i, "Invented social proof: remove"],
  [/countUp/i, "Animated marketing counters: only with real numbers"],
  [/sample/i, "Contains 'Sample' labelled data: replace by real data or an empty state"],
];

function sourceFor(name) {
  for (const [re, src] of SOURCES) if (re.test(name)) return src;
  return "to be mapped when API_CONTRACT.md covers it";
}
function demoOnly(name, body) {
  for (const [re, why] of DEMO_ONLY) if (re.test(name)) return why;
  if (/\b(Sample|sample|indicative)\b/.test(body || "") && /fee|price|QAR/i.test(body || "")) return "Shows sample/indicative amounts: use PriceTag with real status";
  return "";
}

const previous = fs.existsSync(path.join(root, "PARITY.md")) ? fs.readFileSync(path.join(root, "PARITY.md"), "utf8") : "";
const kept = new Map();
for (const line of previous.split("\n")) {
  const m = /^\| (\w+):([^|]+) \|.*\| (todo|in progress|done|verified) \| ([^|]*) \|/.exec(line);
  if (m) kept.set(`${m[1]}:${m[2].trim()}`, [m[3], m[4].trim()]);
}

const rows = [];
const counts = {};
const add = (app, kind, name, desc, extra = {}) => {
  const key = `${app}:${kind}/${name}`;
  let status = "todo";
  let file = "";
  for (const [re, st, f] of DONE) if (re.test(name)) { status = st; file = f; break; }
  const k = kept.get(key);
  if (k && k[0] !== "todo") { status = k[0]; file = k[1] || file; }
  const only = extra.demoOnly || "";
  rows.push({ app, kind, name, desc, status, file, source: only ? "NO REAL SOURCE" : sourceFor(name), note: only });
  counts[app] = counts[app] || {};
  counts[app][kind] = (counts[app][kind] || 0) + 1;
};

const kindOf = (n) => {
  if (/Dialog$|^modal$|^openDialog$/.test(n)) return "dialog";
  if (/Drawer$|^openSheet|Sheet$/.test(n)) return "drawer";
  if (/^(v|render)[A-Z]/.test(n)) return "view";
  if (/Svg$|Chart$|^ring$|^trend|^spark/.test(n)) return "chart";
  if (/^wz|^wiz/.test(n)) return "wizard step";
  if (/Table$|Rows$|List$|Board|^card$/.test(n)) return "list/table";
  if (/Bar$|bulk/.test(n)) return "bulk/bar";
  if (/^open|^show/.test(n)) return "overlay";
  return "";
};

for (const [app, cfg] of Object.entries(APPS)) {
  const js = cfg.js.map(read).join("\n");
  const names = [...new Set([...js.matchAll(/^\s{0,6}(?:async )?function ([A-Za-z0-9_]+)\s*\(/gm)].map((m) => m[1]))];
  for (const n of names) {
    const body = js.slice(js.indexOf(`function ${n}`), js.indexOf(`function ${n}`) + 1800);
    const kind = kindOf(n);
    if (kind) add(app, kind, n, `demo function ${n}()`, { demoOnly: demoOnly(n, body) });
    else if (DONE.some(([re]) => re.test(n))) add(app, "component/behaviour", n, `demo function ${n}()`, { demoOnly: demoOnly(n, body) });
  }
  // hash routes / view keys
  const routes = new Set();
  for (const m of js.matchAll(/["'`]#?\/([a-z][a-z0-9-]*)(?:\/|["'`?])/g)) routes.add(m[1]);
  for (const r of routes) if (r.length > 2 && !/^(api|img|assets|index|admin|client|personal)$/.test(r)) add(app, "route", `/${r}`, `hash route #/${r}`);
  // action handlers (data-act="name")
  const acts = new Set([...js.matchAll(/data-act=["'\\]*([a-zA-Z0-9_-]+)/g)].map((m) => m[1]));
  for (const a of acts) add(app, "action", a, `data-act="${a}" handler`, { demoOnly: demoOnly(a) });
  // keyboard shortcuts
  const keys = new Set([...js.matchAll(/(?:e|ev|event)\.key(?:\.toLowerCase\(\))? === ["'](.{1,12})["']/g)].map((m) => m[1]));
  for (const k of keys) add(app, "shortcut", `key ${k}`, `keyboard handler for "${k}"`);
  // i18n string groups
  const pairs = [...js.matchAll(/\bL\(\s*["'`][^"'`]+["'`]\s*,\s*["'`][^"'`]+["'`]/g)].length;
  add(app, "strings", "bilingual strings", `${pairs} L(en, ar) pairs inline in JS (move to messages/*.json)`);
  // CSS component families
  const css = cfg.css.map(read).join("\n");
  const classes = new Set([...css.matchAll(/\.([a-z][a-z0-9]+)(?:[-_][a-z0-9]+)*\b/g)].map((m) => m[1]));
  add(app, "css", "stylesheet", `${css.length} bytes, ${(css.match(/\{/g) || []).length} rules, ${(css.match(/@media/g) || []).length} media queries, ${(css.match(/\[dir="rtl"\]/g) || []).length} RTL rules, ${classes.size} class families: port faithfully into CSS modules`);
}

// Requested-by-owner feature checklist (from the reports of the demos): always listed even when the crawl misses them.
const FEATURES = {
  company: ["Compliance score ring + fix list", "Expiry Radar timeline", "Bulk renewals sticky bar", "New request wizard with fee breakdown", "Approval step above QAR 2,000", "Bundles with sub-steps", "Lifecycle journey", "Employee drawer + self-service link", "OCR add-employee", "CSV import", "Documents vault + e-signature", "Renewals calendar + ICS export", "Billing + wallet top-up", "Messages (officer chat)", "Reports (compliance, cost per employee)", "Team and approvals", "Settings", "Government updates feed", "Requested documents inbox"],
  personal: ["Apply flow with OCR", "Packs", "Journey", "Delivery tracking", "Family members", "Documents + e-signature", "Payments and receipts", "Messages", "Profile and notifications", "Signed-out start screen + phone OTP"],
  staff: ["Queue board with drag and drop", "Request detail: document review + notification preview", "Expiry radar", "Fee ledger", "Services and pricing + bundle builder", "Verification queue", "Lifecycle view", "Modules map", "Upsell", "Partners", "Audit log", "Command palette and shortcuts", "Updates console (impact, publish, compliance)", "Integrations (payments, WhatsApp, SMS, e-mail, storage, OCR)", "Business profile + setup checklist"],
  website: ["Services showcase with filters, A to Z, favourites", "Bundles", "Journeys", "Price estimator", "Track a request", "Plans", "FAQ", "Contact form", "Product tour", "Government updates", "Trust and security", "Partner programme"],
};
for (const [app, list] of Object.entries(FEATURES)) for (const f of list) add(app, "feature", f, "feature from the demo report", { demoOnly: /fines|nps|testimonial/i.test(f) ? "demo statistic" : "" });

const order = ["website", "company", "personal", "staff"];
let md = `# PARITY.md: inventory of the four static demos and their React port

Generated by \`node scripts/parity-inventory.mjs\` from the demos in \`C:\\hope\\pro-qatar-design\\assets\\\` (read only). Re-run it when the demos change: status and file columns you edited are kept.
Status: **todo**, **in progress**, **done** (implemented), **verified** (matches the demo in the parity report: \`npm run parity\`).
"Real-data source" names the API field or setting that feeds the element; **NO REAL SOURCE** marks demo-only content that must be removed or replaced (see the owner rule: no demo content in the real app).

## Counts
| App | ${[...new Set(rows.map((r) => r.kind))].join(" | ")} | total |
|---|${[...new Set(rows.map((r) => r.kind))].map(() => "---").join("|")}|---|
`;
const kinds = [...new Set(rows.map((r) => r.kind))];
for (const app of order) md += `| ${app} | ${kinds.map((k) => counts[app]?.[k] || 0).join(" | ")} | ${rows.filter((r) => r.app === app).length} |\n`;
const tally = (s) => rows.filter((r) => r.status === s).length;
md += `\nRows: ${rows.length}. done ${tally("done")}, in progress ${tally("in progress")}, verified ${tally("verified")}, todo ${tally("todo")}. Demo-only items without a real source: ${rows.filter((r) => r.source === "NO REAL SOURCE").length}.\n`;
for (const app of order) {
  md += `\n## ${app} (${APPS[app].page}, React area ${APPS[app].area})\n\n| Item | Kind | Description | Status | React file | Real-data source | Note |\n|---|---|---|---|---|---|---|\n`;
  for (const r of rows.filter((x) => x.app === app)) md += `| ${app}:${r.kind}/${r.name} | ${r.kind} | ${r.desc} | ${r.status} | ${r.file} | ${r.source} | ${r.note} |\n`;
}
fs.writeFileSync(path.join(root, "PARITY.md"), md);
fs.writeFileSync(path.join(root, "scripts", "parity-inventory.json"), JSON.stringify({ generated: new Date().toISOString(), rows }, null, 1));
// eslint-disable-next-line no-console
console.log(`PARITY.md: ${rows.length} rows`, JSON.stringify(counts));
