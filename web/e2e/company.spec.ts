import { expect, test } from "@playwright/test";
import { signInAndWait, watchConsole } from "./helpers";

/** Company dashboard in MOCK mode (snapshot of the real API shapes): owner overview, requests list and detail, wizard first steps. */
test.describe("company dashboard (mock API)", () => {
  test("owner sees overview, requests and the new request wizard", async ({ page }) => {
    const errors = watchConsole(page);
    await signInAndWait(page, "owner@example.test");
    await page.goto("/company/overview");
    await expect(page.getByText("Are we compliant?")).toBeVisible();
    await expect(page.getByRole("heading", { name: "Expiry Radar" })).toBeVisible();
    await page.goto("/company/requests");
    await expect(page.getByRole("heading", { name: "Requests", level: 1 })).toBeVisible();
    await expect(page.locator("tr.tr-click").first()).toBeVisible();
    await page.locator("tr.tr-click").first().click();
    await expect(page).toHaveURL(/\/company\/requests\/PQ-/);
    await expect(page.getByText("Progress").first()).toBeVisible();
    await page.goto("/company/requests/new");
    await expect(page.getByRole("heading", { name: "New request", level: 1 })).toBeVisible();
    await expect(page.getByRole("searchbox", { name: "Search services" })).toBeVisible();
    expect(errors.filter((e) => !/favicon|scroll-behavior|preload/.test(e))).toEqual([]);
  });
});
