import AxeBuilder from "@axe-core/playwright";
import { expect, type Page } from "@playwright/test";

export const PASSWORD = "Demo#2026";

export function watchConsole(page: Page): string[] {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(`console: ${m.text()}`);
  });
  return errors;
}

export async function signIn(page: Page, email: string, password = PASSWORD) {
  await page.goto("/login");
  await page.getByLabel(/E-mail or mobile number/).fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
}

export async function setLocale(page: Page, locale: "en" | "ar") {
  await page.context().addCookies([{ name: "pq_locale", value: locale, url: "http://127.0.0.1:3301" }]);
}
export async function setTheme(page: Page, theme: "light" | "dark") {
  await page.context().addCookies([{ name: "pq_theme", value: theme, url: "http://127.0.0.1:3301" }]);
}

export async function expectNoAxeViolations(page: Page) {
  const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
  const summary = results.violations.map((v) => `${v.id} (${v.impact}): ${v.nodes.map((n) => n.target.join(" ")).slice(0, 3).join(" | ")}`);
  expect(summary).toEqual([]);
}

/** Signs in through the auth proxy (sets the httpOnly cookies), independent of the page language. */
export async function signInAndWait(page: Page, email: string) {
  const res = await page.context().request.post("/api/auth/login", { data: { identifier: email, password: PASSWORD } });
  expect(res.ok()).toBe(true);
}

/** A small but structurally valid one-page PDF (xref offsets computed), padded past 1 KB. The real backend parses the file, so magic bytes alone are not enough. */
export function pdfBuffer(): Buffer {
  const NL = "\n";
  const pad = `% ${"x".repeat(1100)}`;
  const objs = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 200 200] /Contents 4 0 R >>",
    `<< /Length ${pad.length + 1} >>${NL}stream${NL}${pad}${NL}endstream`,
  ];
  let out = `%PDF-1.4${NL}`;
  const offsets: number[] = [];
  objs.forEach((o, i) => {
    offsets.push(out.length);
    out += `${i + 1} 0 obj${NL}${o}${NL}endobj${NL}`;
  });
  const xref = out.length;
  out += `xref${NL}0 ${objs.length + 1}${NL}0000000000 65535 f ${NL}`;
  out += offsets.map((o) => `${String(o).padStart(10, "0")} 00000 n ${NL}`).join("");
  out += `trailer${NL}<< /Size ${objs.length + 1} /Root 1 0 R >>${NL}startxref${NL}${xref}${NL}%%EOF${NL}`;
  return Buffer.from(out, "latin1");
}
