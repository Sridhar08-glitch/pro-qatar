import { chromium } from "@playwright/test";
const b = await chromium.launch({ executablePath: process.env.PW_CHROMIUM });
const ctx = await b.newContext({ baseURL: "http://127.0.0.1:3312" });
const p = await ctx.newPage(); p.setDefaultTimeout(60000);
const t0 = Date.now(); const log = (m) => console.log(((Date.now() - t0) / 1000).toFixed(1), m);
p.on("pageerror", (e) => log("pageerror " + e.message.slice(0, 300)));
await ctx.request.post("/api/auth/login", { data: { identifier: "hamad.demo@example.com", password: "Demo-Pass-2026!" } }); log("login");
await p.goto("/company/team", { waitUntil: "domcontentloaded" }); log("dom");
const first = p.locator("[data-testid^="member-"]").first(); await first.waitFor(); log("list");
log("member");

await p.screenshot({ path: ".livedb-company/upd.png" });
const t = await Promise.race([p.evaluate(() => document.title), new Promise((r) => setTimeout(() => r("FROZEN"), 10000))]); log("eval " + t);
await b.close();
