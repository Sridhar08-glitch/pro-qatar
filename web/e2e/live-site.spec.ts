import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

/**
 * PUBLIC WEBSITE against the REAL Django backend (copy database with seed_catalogue + seed_demo, port 8311).
 * Run: npm run e2e:live-site  (config: playwright.live-site.config.ts, web port 3311, dist .next-site).
 */
const API = process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:8311/api/v1";
const ORIGIN = "http://127.0.0.1:3311";

async function setLocale(page: Page, locale: "en" | "ar") {
  await page.context().addCookies([{ name: "pq_locale", value: locale, url: ORIGIN }]);
}
async function setTheme(page: Page, theme: "light" | "dark") {
  await page.context().addCookies([{ name: "pq_theme", value: theme, url: ORIGIN }]);
}
/** The API throttles anonymous calls (120 per minute per address). Wait until it answers before a test that depends on a client-side call. */
async function apiReady(page: Page, path: string) {
  for (let i = 0; i < 8; i++) {
    const res = await page.request.get(`${API}${path}`);
    if (res.status() === 200) return res.json();
    await page.waitForTimeout(10_000);
  }
  throw new Error(`API not ready: ${path}`);
}
function watchConsole(page: Page): string[] {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
  page.on("console", (m) => {
    if (m.type() === "error" && !/Failed to load resource|favicon/.test(m.text())) errors.push(`console: ${m.text()}`);
  });
  return errors;
}
async function axe(page: Page) {
  const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
  const summary = results.violations.map((v) => `${v.id} (${v.impact}): ${v.nodes.map((n) => n.target.join(" ")).slice(0, 3).join(" | ")}`);
  expect(summary).toEqual([]);
}

test.describe("home and data from the real API", () => {
  test("renders the landing page with real catalogue numbers, the demo banner and no console errors", async ({ page }) => {
    const errors = watchConsole(page);
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Every government service for your business");
    const services = await (await page.request.get(`${API}/catalogue/services/?page_size=200`)).json();
    const active = (services.results as { active: boolean }[]).filter((s) => s.active).length;
    await expect(page.locator(".hero-stats")).toContainText(String(active));
    await expect(page.getByRole("status").filter({ hasText: "Demo data is loaded" })).toBeVisible();
    // all 17 sections are on the landing page
    for (const id of ["top", "track", "updates", "services", "bundles", "journeys", "estimator", "platform", "radar", "tour", "how", "plans", "trust", "partners", "faq", "contact", "signin"]) {
      await expect(page.locator(`#${id}`)).toHaveCount(1);
    }
    // no sample content: no invented testimonials, customer counts or response-time promises
    const text = (await page.locator("main").innerText()).toLowerCase();
    for (const banned of ["testimonial", "penalties avoided", "within one working hour", "response goal", "sample prices", "iso 27001", "customers served"]) expect(text).not.toContain(banned);
    expect(errors).toEqual([]);
  });

  test("business facts come from the backend profile (WhatsApp link, phone, address)", async ({ page }) => {
    await page.goto("/contact");
    const biz = await (await page.request.get(`${API}/public/business/`)).json();
    const digits = String(biz.whatsapp).replace(/\D/g, "");
    await expect(page.getByRole("link", { name: /Chat on WhatsApp/ }).first()).toHaveAttribute("href", `https://wa.me/${digits}`);
    await expect(page.getByRole("link", { name: biz.phone }).first()).toBeVisible();
    await expect(page.getByText(biz.address.en).first()).toBeVisible();
  });
});

test.describe("services showcase", () => {
  test("search, audience, authority, duration, A to Z, favourites that survive a reload, show more", async ({ page }) => {
    await page.goto("/services");
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Every PRO service");
    const count = page.locator("#svcCount");
    await expect(count).toContainText("Showing");
    const initial = await page.getByRole("article").count();
    expect(initial).toBeGreaterThan(8);
    // search narrows the list (and Arabic search works)
    await page.getByRole("searchbox", { name: "Search services" }).fill("visa");
    await expect(count).toContainText("of");
    const visa = await page.getByRole("article").count();
    expect(visa).toBeGreaterThan(0);
    expect(visa).toBeLessThan(initial + 1);
    await page.getByRole("searchbox", { name: "Search services" }).fill("تأشيرة");
    expect(await page.getByRole("article").count()).toBeGreaterThan(0);
    await page.getByRole("searchbox", { name: "Search services" }).fill("");
    // audience
    await page.getByRole("group", { name: "Who is it for" }).getByRole("button", { name: "Individuals" }).click();
    await expect(page.getByRole("group", { name: "Who is it for" }).getByRole("button", { name: "Individuals" })).toHaveAttribute("aria-pressed", "true");
    // authority + duration selects
    await page.getByLabel("Authority").selectOption({ index: 1 });
    await expect(count).toContainText("of");
    await page.getByLabel("Authority").selectOption("all");
    await page.getByLabel("Duration").selectOption("tbc");
    await expect(count).toContainText("of");
    await page.getByLabel("Duration").selectOption("all");
    // A to Z
    await page.getByRole("button", { name: "A to Z list" }).click();
    await expect(page.getByRole("navigation", { name: "Jump to letter" })).toBeVisible();
    await page.getByRole("navigation", { name: "Jump to letter" }).getByRole("link").first().click();
    await page.getByRole("button", { name: "Cards", exact: true }).click();
    // favourites survive a reload
    await page.getByRole("button", { name: /^Save / }).first().click();
    await expect(page.locator("#favN")).toHaveText("1");
    await page.reload();
    await expect(page.locator("#favN")).toHaveText("1");
    await page.getByRole("button", { name: /^Saved/ }).click();
    await expect(page.getByRole("article")).toHaveCount(1);
    await page.getByRole("button", { name: /^Saved/ }).click();
    // show more
    await page.getByRole("button", { name: /^Show \d+ more/ }).click();
    expect(await page.getByRole("article").count()).toBeGreaterThan(initial);
    // keyboard shortcut
    await page.locator("body").click({ position: { x: 5, y: 5 } });
    await page.keyboard.press("/");
    await expect(page.getByRole("searchbox", { name: "Search services" })).toBeFocused();
  });

  test("a card expands to the real documents and fees, and a service can be added to the quote", async ({ page }) => {
    await page.goto("/services");
    await page.getByRole("searchbox", { name: "Search services" }).fill("New employee work visa");
    const card = page.getByRole("article").filter({ hasText: "New employee work visa" }).first();
    await card.getByRole("button", { name: /Details/ }).click();
    await expect(card.getByText("Required documents")).toBeVisible();
    await expect(card.getByText("Valid passport")).toBeVisible();
    await expect(card.getByText(/At cost/)).toBeVisible();
    await card.getByRole("button", { name: "Add to quote" }).click();
    await expect(page.getByRole("region", { name: "Your quote" })).toContainText("1 item in your quote");
  });

  test("empty search shows the empty state with a next action", async ({ page }) => {
    await page.goto("/services");
    await page.getByRole("searchbox", { name: "Search services" }).fill("zzzzqqqq");
    await expect(page.getByText("No services match these filters")).toBeVisible();
    await expect(page.getByRole("button", { name: "Tell us what you need" })).toBeVisible();
    await page.getByRole("button", { name: "Clear filters" }).click();
    expect(await page.getByRole("article").count()).toBeGreaterThan(0);
  });
});

test.describe("service detail and price honesty", () => {
  test("shows documents, fee components with sources and our fee status for work-visa", async ({ page }) => {
    const errors = watchConsole(page);
    await page.goto("/services/work-visa");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("New employee work visa");
    await expect(page.getByText("Valid passport").first()).toBeVisible();
    await expect(page.getByText("Annual work permit, private sector worker")).toBeVisible();
    await expect(page.getByRole("link", { name: /Official source|Secondary source/ }).first()).toHaveAttribute("href", /^https:\/\//);
    await expect(page.getByText("Demo fee").first()).toBeVisible();
    await expect(page.getByRole("group", { name: "Fee breakdown" })).toBeVisible();
    // structured data and metadata for search engines
    const ld = JSON.parse((await page.locator('script[type="application/ld+json"]').first().textContent()) ?? "{}");
    expect(ld["@type"]).toBe("Service");
    expect(ld.name).toBe("New employee work visa");
    await expect(page).toHaveTitle(/New employee work visa/);
    await expect(page.locator('meta[property="og:title"]')).toHaveAttribute("content", /New employee work visa/);
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", /\/services\/work-visa$/);
    expect(errors).toEqual([]);
  });

  test("a government fee that is to be confirmed never shows an amount", async ({ page }) => {
    const res = await (await page.request.get(`${API}/catalogue/services/?page_size=200`)).json();
    const tbc = (res.results as { id: string; active: boolean; name: { en: string }; gov_fee: { status: string; estimate_minor: number | null } }[]).find((s) => s.active && s.gov_fee.status === "to_confirm");
    expect(tbc, "the seeded catalogue has services whose government fee is to be confirmed").toBeTruthy();
    expect(tbc!.gov_fee.estimate_minor).toBeNull();
    await page.goto(`/services/${tbc!.id}`);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(tbc!.name.en);
    const row = page.locator(".sd-fee-row");
    await expect(row.getByText("To be confirmed").first()).toBeVisible();
    await expect(row.locator(":scope > div").nth(1)).not.toContainText(/QAR/);
  });

  test("an unknown service is a real 404", async ({ page }) => {
    const res = await page.goto("/services/does-not-exist-xyz");
    expect(res?.status()).toBe(404);
  });

  test("the request button opens the quote dialog for this service", async ({ page }) => {
    await page.goto("/services/work-visa");
    await page.getByRole("button", { name: "Request this service" }).click();
    const dlg = page.getByRole("dialog", { name: "Request a quote" });
    await expect(dlg).toBeVisible();
    await expect(dlg.getByText("New employee work visa")).toBeVisible();
    await expect(dlg.getByText(/Estimated total|Total \(partly to be confirmed\)/)).toBeVisible();
  });
});

test.describe("packs, journeys, estimator", () => {
  test("packs list the real packs and add to the quote", async ({ page }) => {
    await page.goto("/packs");
    await expect(page.getByRole("tab", { name: /New employee onboarding/ })).toBeVisible();
    await page.getByRole("tab", { name: /New employee onboarding/ }).click();
    await expect(page.locator("#bunDetail")).toContainText("Priced per employee");
    await page.getByRole("button", { name: "Add to quote" }).click();
    await expect(page.getByRole("button", { name: "In your quote" })).toBeVisible();
    // pack savings only when the API reports a discount (all packs have 0% today)
    await expect(page.locator("#bunDetail")).not.toContainText("Pack saving");
  });

  test("journeys follow the lifecycle stages from the API", async ({ page }) => {
    await page.goto("/journeys");
    await expect(page.getByRole("button", { name: /^1 Start/ })).toBeVisible();
    await page.getByRole("button", { name: "Next step" }).click();
    await expect(page.getByText("Step 2 of 5")).toBeVisible();
    await page.getByRole("button", { name: "Employee journey" }).click();
    await expect(page.getByText("Step 1 of 5")).toBeVisible();
    await page.getByRole("button", { name: "Add" }).first().click();
    await expect(page.getByRole("region", { name: "Your quote" })).toBeVisible();
  });

  test("the estimator uses POST /public/estimate/ and labels unconfirmed amounts", async ({ page }) => {
    await page.goto("/estimator");
    await expect(page.getByText("Nothing selected yet")).toBeVisible();
    const est = page.waitForResponse((r) => r.url().includes("/public/estimate/") && r.request().method() === "POST");
    await page.getByRole("button", { name: /New employee onboarding/ }).first().click();
    expect((await est).status()).toBe(200);
    const sum = page.locator("#estSum");
    await expect(sum).toContainText("Our fees");
    await expect(sum).toContainText("Government fees (at cost)");
    // the onboarding pack contains a service whose government fee is to be confirmed: the total is a minimum, never firm
    await expect(sum).toContainText("partly to be confirmed");
    await expect(sum.getByText("To be confirmed").first()).toBeVisible();
    // employees counter drives the estimate
    const again = page.waitForResponse((r) => r.url().includes("/public/estimate/") && JSON.parse(r.request().postData() ?? "{}").employees === 13);
    await page.getByRole("button", { name: "More employees" }).click();
    await again;
    await page.getByRole("button", { name: "Clear" }).click();
    await expect(page.getByText("Nothing selected yet")).toBeVisible();
  });
});

test.describe("track a request", () => {
  test("a matching reference and phone digits show the real stages; a mismatch is a clear, identical 'not found'", async ({ page }) => {
    await page.goto("/track");
    await page.getByLabel("Request reference").fill("pq-24813");
    await page.getByLabel("Phone digits or e-mail").fill("0999");
    await page.getByRole("button", { name: "Track" }).click();
    await expect(page.locator("#trackOut")).toContainText("PQ-24813");
    await expect(page.locator("#trackOut")).toContainText("Family residence visa");
    await expect(page.locator("#trackOut")).toContainText("Passport and medical check");
    await expect(page.locator("#trackOut")).toContainText("Documents needed");
    await expect(page.getByRole("link", { name: "Sign in to upload" })).toBeVisible();
    await page.getByLabel("Phone digits or e-mail").fill("1234");
    await page.getByRole("button", { name: "Track" }).click();
    await expect(page.getByText("No request found")).toBeVisible();
    await page.getByLabel("Request reference").fill("");
    await page.getByRole("button", { name: "Track" }).click();
    await expect(page.getByText("Enter a reference such as PQ-24817.")).toBeVisible();
  });
});

test.describe("government updates", () => {
  test("lists the public update, opens details, and 'Check if this affects me' starts a quote request", async ({ page }) => {
    await page.goto("/updates");
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Rules change");
    const card = page.locator(".upd-card").first();
    await expect(card).toContainText("residence renewal");
    await card.getByRole("button", { name: "Read details" }).click();
    const dlg = page.getByRole("dialog", { name: "Government update" });
    await expect(dlg).toContainText("Deadline for clients");
    await expect(dlg.getByRole("link", { name: /Residence permit/ }).first()).toBeVisible();
    // per-document "what changes" list from GET /public/updates/ (API_CONTRACT 17.12)
    await expect(dlg.getByRole("heading", { name: "What changes for your documents" })).toBeVisible();
    const added = dlg.locator(".dchg li.add");
    await expect(added).toHaveCount(1);
    await expect(added.first()).toContainText("Added");
    await expect(added.first()).toContainText(/Passport-size photo/);
    await expect(added.first()).toContainText("Required");
    await expect(dlg.getByTestId("upd-change")).toHaveCount(1);
    await page.keyboard.press("Escape");
    await expect(dlg).toBeHidden();
    await card.getByRole("button", { name: "Check if this affects me" }).click();
    const quote = page.getByRole("dialog", { name: "Request a quote" });
    await expect(quote.getByRole("textbox", { name: /Notes/ })).toHaveValue(/residence renewal/i);
    // search that finds nothing, then reset
    await page.keyboard.press("Escape");
    await page.getByRole("searchbox", { name: "Search updates" }).fill("zzzzqq");
    await expect(page.getByText("No announcements match")).toBeVisible();
    await page.getByRole("button", { name: "Clear filters" }).click();
    await expect(page.locator(".upd-card")).toHaveCount(1);
  });
});

test.describe("contact and quote requests reach the real enquiry endpoint", () => {
  test("the contact form validates and posts to /public/contact/", async ({ page }) => {
    await page.goto("/contact");
    await page.getByRole("button", { name: "Send message" }).click();
    await expect(page.getByText("This field is required.").first()).toBeVisible();
    await page.getByLabel(/Full name/).fill("E2E Website Visitor");
    await page.getByLabel(/Phone or WhatsApp/).fill("+974 5500 7788");
    await page.getByLabel("Topic").selectOption("pricing");
    await page.getByLabel(/How can we help/).fill("End-to-end test enquiry from the live website suite.");
    const post = page.waitForResponse((r) => r.url().includes("/public/contact/") && r.request().method() === "POST");
    await page.getByRole("button", { name: "Send message" }).click();
    const res = await post;
    expect(res.status()).toBe(201);
    expect(JSON.parse(res.request().postData() ?? "{}")).toMatchObject({ name: "E2E Website Visitor", topic: "pricing" });
    expect(await res.json()).toMatchObject({ received: true });
    await expect(page.getByText("Message received")).toBeVisible();
  });

  test("a quote request carries the selected services and the estimate context", async ({ page }) => {
    await page.goto("/services/work-visa");
    await page.getByRole("button", { name: "Request this service" }).click();
    const dlg = page.getByRole("dialog", { name: "Request a quote" });
    await dlg.getByLabel(/Full name/).fill("E2E Quote Visitor");
    await dlg.getByLabel(/Phone or WhatsApp/).fill("+974 5500 9900");
    const post = page.waitForResponse((r) => r.url().includes("/public/contact/") && r.request().method() === "POST");
    await dlg.getByRole("button", { name: "Send request" }).click();
    const res = await post;
    expect(res.status()).toBe(201);
    const body = JSON.parse(res.request().postData() ?? "{}") as { message: string; topic: string };
    expect(body.topic).toBe("quote");
    expect(body.message).toContain("work-visa");
    await expect(page.getByRole("dialog").getByText("Request received")).toBeVisible();
    await page.getByRole("dialog").getByRole("button", { name: "Close" }).click();
    await expect(page.getByRole("region", { name: "Your quote" })).toBeHidden();
  });

  test("a throttled or failing API shows an honest error, not a success", async ({ page }) => {
    await page.route("**/public/contact/", (route) => route.fulfill({ status: 429, contentType: "application/json", body: JSON.stringify({ error: { code: "throttled", message: "Too many requests", fields: {} } }) }));
    await page.goto("/contact");
    await page.getByLabel(/Full name/).fill("Throttled Visitor");
    await page.getByLabel(/Phone or WhatsApp/).fill("+974 5500 1100");
    await page.getByLabel(/How can we help/).fill("Please call me back about a licence renewal.");
    await page.getByRole("button", { name: "Send message" }).click();
    await expect(page.getByText(/Too many attempts/)).toBeVisible();
    await expect(page.getByText("Message received")).toBeHidden();
  });
});

test.describe("pricing, trust, partners, faq", () => {
  test("pricing shows live catalogue numbers and no invented plan prices", async ({ page }) => {
    await page.goto("/pricing");
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Pay per request");
    await expect(page.getByText(/services: fee verified with the authority/)).toBeVisible();
    await expect(page.getByText(/services: amount to be confirmed/)).toBeVisible();
    await expect(page.getByRole("table")).toContainText("New LLC");
    const text = await page.locator("main").innerText();
    expect(text).not.toMatch(/Business Care|Enterprise|per month|2 months free|Most chosen/);
  });

  test("trust page lists the versioned policies from the API and says when one is missing", async ({ page }) => {
    await page.goto("/trust");
    await expect(page.getByRole("heading", { level: 1 })).toContainText("vault");
    const pol = await apiReady(page, "/public/policies/");
    await page.getByText(pol.privacy.title.en).click();
    await expect(page.getByText(pol.privacy.body.en)).toBeVisible();
    expect(JSON.stringify(await page.locator("main").innerText())).not.toMatch(/ISO 27001|SOC 2|certified/i);
  });

  test("partner referral link shows who referred the visitor and sends the partner code", async ({ page }) => {
    await apiReady(page, "/public/partners/demo-al-dana/");
    await page.goto("/p/demo-al-dana");
    await expect(page).toHaveURL(/\/partners\?ref=demo-al-dana/);
    await expect(page.getByText(/You were referred by/)).toBeVisible();
    await page.getByLabel(/Full name/).fill("Partner Lead");
    await page.getByLabel(/Phone or WhatsApp/).fill("+974 5500 3344");
    await page.getByLabel(/About your firm/).fill("We are an accounting firm.");
    const post = page.waitForResponse((r) => r.url().includes("/public/contact/") && r.request().method() === "POST");
    await page.getByRole("button", { name: "Send enquiry" }).click();
    expect(JSON.parse((await post).request().postData() ?? "{}")).toMatchObject({ topic: "partner", partner_code: "demo-al-dana" });
    await expect(page.getByText("Thank you")).toBeVisible();
  });

  test("faq answers use the live service count and ship FAQPage structured data", async ({ page }) => {
    await page.goto("/faq");
    await page.getByText("What if my service is not listed?").click();
    await expect(page.getByText(/The catalogue covers \d+ services/)).toBeVisible();
    const ld = JSON.parse((await page.locator('script[type="application/ld+json"]').first().textContent()) ?? "{}");
    expect(ld["@type"]).toBe("FAQPage");
    expect(ld.mainEntity.length).toBeGreaterThanOrEqual(6);
  });
});

test.describe("chrome, language, theme, SEO", () => {
  test("language and theme toggles persist; Arabic is right to left", async ({ page }) => {
    await page.goto("/");
    await page.getByTestId("language-toggle").click();
    await expect(page.locator("html")).toHaveAttribute("lang", "ar");
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
    await expect(page.getByRole("heading", { level: 1 })).toContainText("كل الخدمات الحكومية");
    await page.getByTestId("theme-toggle").click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", /dark|light/);
    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("lang", "ar");
    await page.getByTestId("language-toggle").click();
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
  });

  test("header sign-in menu offers the three doors, the mobile drawer works, footer has the disclaimer", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page.getByRole("menuitem")).toHaveCount(3);
    await page.keyboard.press("Escape");
    await expect(page.getByRole("menuitem").first()).toBeHidden();
    await expect(page.locator("footer .disclaimer")).toContainText("not a government entity");
    await page.setViewportSize({ width: 390, height: 800 });
    await page.getByRole("button", { name: "Open menu" }).click();
    const drawer = page.getByRole("dialog", { name: "Menu" });
    await expect(drawer.getByRole("link", { name: "Services" })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(drawer).toBeHidden();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
  });

  test("sitemap lists every active service, robots keeps the private areas out, metadata is present", async ({ page }) => {
    const sm = await (await page.request.get("/sitemap.xml")).text();
    expect(sm).toContain("/services/work-visa");
    expect(sm).toContain("/pricing");
    expect(sm).not.toContain("/staff/");
    const robots = await (await page.request.get("/robots.txt")).text();
    expect(robots).toMatch(/Disallow: \/staff\//);
    expect(robots).toMatch(/Sitemap: .*\/sitemap\.xml/);
    await page.goto("/");
    await expect(page.locator('meta[name="description"]')).toHaveAttribute("content", /Government paperwork in Qatar/);
    await expect(page.locator('meta[property="og:site_name"]')).toHaveAttribute("content", "ProQatar");
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", /127\.0\.0\.1:3311\/?$/);
  });
});

test.describe("accessibility (axe) in English and Arabic, light and dark", () => {
  const pages = ["/", "/services", "/services/work-visa", "/track", "/updates", "/estimator", "/pricing", "/contact"];
  for (const [locale, theme] of [["en", "light"], ["ar", "dark"], ["ar", "light"], ["en", "dark"]] as const) {
    for (const path of pages) {
      test(`${path} (${locale}, ${theme})`, async ({ page }) => {
        // the full matrix is large: the home page runs in all four modes, other pages in the two main ones
        test.skip(path !== "/" && (locale === "ar" ? theme === "light" : theme === "dark"), "covered by the two main modes");
        await setLocale(page, locale);
        await setTheme(page, theme);
        await page.goto(path);
        await expect(page.locator("main")).toBeVisible();
        await page.waitForLoadState("networkidle");
        await axe(page);
      });
    }
  }
  test("the quote dialog and the update details dialog are accessible and trap focus", async ({ page }) => {
    await page.goto("/updates");
    await page.getByRole("button", { name: "Read details" }).first().click();
    const dlg = page.getByRole("dialog", { name: "Government update" });
    await expect(dlg).toBeVisible();
    await axe(page);
    for (let i = 0; i < 8; i++) await page.keyboard.press("Tab");
    expect(await page.evaluate(() => !!document.activeElement?.closest('[role="dialog"]'))).toBe(true);
    await page.keyboard.press("Escape");
    await page.getByRole("button", { name: "Check if this affects me" }).first().click();
    await expect(page.getByRole("dialog", { name: "Request a quote" })).toBeVisible();
    await axe(page);
  });
});
