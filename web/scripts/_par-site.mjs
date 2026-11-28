// Visual parity tool: opens each demo view (static HTML, read only) and the matching React page, at 1440/1024/390, English/Arabic, light/dark,
// screenshots both, diffs them with pixelmatch and writes parity-report/ (report.json, report.html, side-by-side and diff images).
//
// Usage (React app must be running, e.g. `npx next start -p 3301` with NEXT_PUBLIC_API_MODE=mock ALLOW_MOCK_IN_PRODUCTION=1):
//   PW_CHROMIUM="C:/.../chrome.exe" npm run parity -- [--views id,id] [--widths 1440,390] [--langs en,ar] [--themes light,dark] [--keep-text] [--threshold 0.1]
// By default text is made transparent in both pages so the comparison is about LAYOUT and COMPONENTS, not sample data (the demos and the mock API use different fixtures).
// Dynamic content (times, relative dates, animations, carets) is hidden/frozen before the screenshot.
import fs from "node:fs";
import path from "node:path";
import { chromium } from "@playwright/test";
import pixelmatch from "pixelmatch";
import { PNG } from "pngjs";

const root = path.join(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1")), "..");
const cfg = JSON.parse(fs.readFileSync(path.join(root, "parity", "views.json"), "utf8"));
const arg = (name, def) => {
  const i = process.argv.indexOf(`--${name}`);
  return i < 0 ? def : (process.argv[i + 1] ?? def);
};
const flag = (name) => process.argv.includes(`--${name}`);
const list = (v) => v.split(",").map((s) => s.trim()).filter(Boolean);

cfg.reactBase = arg("base", cfg.reactBase);
if (process.env.PARITY_COMPANY_ID) cfg.accounts.company = { identifier: process.env.PARITY_COMPANY_ID, password: process.env.PARITY_COMPANY_PW };
const onlyViews = arg("views", "") ? list(arg("views", "")) : null;
const widths = list(arg("widths", "1440,1024,390")).map(Number);
const langs = list(arg("langs", "en,ar"));
const themes = list(arg("themes", "light,dark"));
const keepText = flag("keep-text");
const threshold = Number(arg("threshold", "0.1"));
const out = path.join(root, "parity-report-site");
fs.mkdirSync(path.join(out, "img"), { recursive: true });

const HIDE_DYNAMIC = `
[role="status"][class*="demo"] { display: none !important; }
*, *::before, *::after { animation: none !important; transition: none !important; caret-color: transparent !important; scroll-behavior: auto !important; }
time, [data-dynamic], .skeleton, .sk { visibility: hidden !important; }
${keepText ? "" : "* { color: transparent !important; text-shadow: none !important; } input::placeholder, textarea::placeholder { color: transparent !important; }"}
`;

function crop(png, w, h) {
  const o = new PNG({ width: w, height: h });
  o.data.fill(255);
  PNG.bitblt(png, o, 0, 0, Math.min(png.width, w), Math.min(png.height, h), 0, 0);
  return o;
}

async function shoot(page, url, { lang, theme, width, kind, sel }) {
  await page.setViewportSize({ width, height: 900 });
  if (kind === "demo") {
    await page.addInitScript(([l, t]) => {
      try { localStorage.setItem("pro-lang", l); } catch { /* ignore */ }
      document.addEventListener("DOMContentLoaded", () => document.documentElement.setAttribute("data-theme", t));
    }, [lang, theme]);
  }
  await page.goto(url, { waitUntil: "networkidle" });
  if (kind === "demo") {
    await page.evaluate(([l, t]) => { document.documentElement.setAttribute("data-theme", t); if (window.PRO_I18N && window.PRO_I18N.lang !== l) window.PRO_I18N.set(l); }, [lang, theme]);
  }
  if (kind !== "demo" && process.env.EXTRA_CSS) await page.addStyleTag({ content: fs.readFileSync(process.env.EXTRA_CSS, "utf8") });
  await page.addStyleTag({ content: HIDE_DYNAMIC + (sel ? ".site-header, .quote-pill { visibility: hidden !important; } .rv { opacity: 1 !important; transform: none !important; }" : "") });
  await page.evaluate(() => document.fonts && document.fonts.ready);
  await page.waitForTimeout(400);
  if (sel) {
    const el = page.locator(sel).first();
    await el.scrollIntoViewIfNeeded();
    return el.screenshot();
  }
  return page.screenshot({ fullPage: true });
}

const browser = await chromium.launch({ executablePath: process.env.PW_CHROMIUM || undefined });
const results = [];
const views = cfg.views.filter((v) => !onlyViews || onlyViews.includes(v.id));

for (const lang of langs) {
  for (const theme of themes) {
    // one React context per language/theme with the cookies set, one per account
    const contexts = new Map();
    const ctxFor = async (account) => {
      const key = account ?? "anon";
      if (contexts.has(key)) return contexts.get(key);
      const ctx = await browser.newContext({ baseURL: cfg.reactBase });
      await ctx.addCookies([{ name: "pq_locale", value: lang, url: cfg.reactBase }, { name: "pq_theme", value: theme, url: cfg.reactBase }]);
      if (account) {
        const res = await ctx.request.post("/api/auth/login", { data: cfg.accounts[account] });
        if (!res.ok()) throw new Error(`login failed for ${account}: ${res.status()}`);
      }
      contexts.set(key, ctx);
      return ctx;
    };
    for (const v of views) {
      for (const width of widths) {
        const id = `${v.id}-${lang}-${theme}-${width}`;
        const row = { id, view: v.id, lang, theme, width, demo: v.demo, react: v.react };
        try {
          const demoCtx = await browser.newContext();
          const demoPage = await demoCtx.newPage();
          const demoUrl = `file:///${cfg.demoDir.replace(/\\/g, "/")}/${v.demo}`;
          const demoPng = PNG.sync.read(await shoot(demoPage, demoUrl, { lang, theme, width, kind: "demo", sel: v.demoSel }));
          await demoCtx.close();
          const rctx = await ctxFor(v.account);
          const reactPage = await rctx.newPage();
          const consoleErrors = [];
          reactPage.on("pageerror", (e) => consoleErrors.push(e.message));
          const reactPng = PNG.sync.read(await shoot(reactPage, v.react, { lang, theme, width, kind: "react", sel: v.reactSel }));
          await reactPage.close();
          const W = Math.max(demoPng.width, reactPng.width);
          const H = Math.max(demoPng.height, reactPng.height);
          const a = crop(demoPng, W, H);
          const b = crop(reactPng, W, H);
          const diff = new PNG({ width: W, height: H });
          const changed = pixelmatch(a.data, b.data, diff.data, W, H, { threshold, includeAA: false });
          // White pages hide differences in the plain percentage, so also measure against the "ink" area (pixels that are not background in either page).
          let ink = 0;
          for (let i = 0; i < a.data.length; i += 4) {
            const na = a.data[i] < 244 || a.data[i + 1] < 244 || a.data[i + 2] < 244;
            const nb = b.data[i] < 244 || b.data[i + 1] < 244 || b.data[i + 2] < 244;
            if (na || nb) ink++;
          }
          Object.assign(row, {
            inkMismatchPercent: Number(((changed / Math.max(ink, 1)) * 100).toFixed(1)),
            mismatchPercent: Number(((changed / (W * H)) * 100).toFixed(2)),
            demoSize: [demoPng.width, demoPng.height],
            reactSize: [reactPng.width, reactPng.height],
            heightDeltaPercent: Number((((reactPng.height - demoPng.height) / demoPng.height) * 100).toFixed(1)),
            consoleErrors,
          });
          fs.writeFileSync(path.join(out, "img", `${id}-demo.png`), PNG.sync.write(demoPng));
          fs.writeFileSync(path.join(out, "img", `${id}-react.png`), PNG.sync.write(reactPng));
          fs.writeFileSync(path.join(out, "img", `${id}-diff.png`), PNG.sync.write(diff));
        } catch (e) {
          row.error = String(e.message || e).split("\n")[0];
        }
        results.push(row);
        // eslint-disable-next-line no-console
        console.log(row.error ? `ERR  ${id}: ${row.error}` : `${String(row.inkMismatchPercent).padStart(6)}% of content differs (${row.mismatchPercent}% of page, height ${row.heightDeltaPercent}%)  ${id}`);
      }
    }
    for (const c of contexts.values()) await c.close();
  }
}
await browser.close();

fs.writeFileSync(path.join(out, "report.json"), JSON.stringify({ generated: new Date().toISOString(), textMasked: !keepText, threshold, results }, null, 1));
const sorted = [...results].sort((x, y) => (y.inkMismatchPercent ?? 101) - (x.inkMismatchPercent ?? 101));
const html = `<!doctype html><meta charset="utf-8"><title>Parity report</title>
<style>body{font:14px system-ui;margin:24px;color:#15151a}table{border-collapse:collapse;width:100%}td,th{border-bottom:1px solid #e8e8ec;padding:8px;text-align:start}img{max-width:100%;border:1px solid #ddd}.bad{color:#b3261e;font-weight:700}.ok{color:#1d7a4e;font-weight:700}details{margin:6px 0}.row{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}</style>
<h1>Visual parity report</h1><p>Generated ${new Date().toISOString()}. Text masked: ${!keepText}. pixelmatch threshold ${threshold}. Page mismatch is the share of all pixels that differ after padding both pages to the same size; content mismatch is the share of the non-background area that differs (the useful number on white designs).</p>
<table><tr><th>View</th><th>Lang</th><th>Theme</th><th>Width</th><th>Content mismatch</th><th>Page mismatch</th><th>Height delta</th><th>Images</th></tr>
${sorted.map((r) => `<tr><td>${r.view}</td><td>${r.lang}</td><td>${r.theme}</td><td>${r.width}</td><td class="${(r.inkMismatchPercent ?? 100) > 25 ? "bad" : "ok"}">${r.error ? "ERROR " + r.error : r.inkMismatchPercent + "%"}</td><td>${r.mismatchPercent ?? ""}%</td><td>${r.heightDeltaPercent ?? ""}%</td><td>${r.error ? "" : `<details><summary>show</summary><div class="row"><div>demo<img loading="lazy" src="img/${r.id}-demo.png"></div><div>react<img loading="lazy" src="img/${r.id}-react.png"></div><div>diff<img loading="lazy" src="img/${r.id}-diff.png"></div></div></details>`}</td></tr>`).join("\n")}
</table>`;
fs.writeFileSync(path.join(out, "report.html"), html);
// eslint-disable-next-line no-console
console.log(`report: ${path.join(out, "report.html")}`);
