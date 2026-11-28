import { test } from "@playwright/test";
import { expectNoAxeViolations, setLocale, setTheme, signInAndWait } from "./helpers";

for (const locale of ["en", "ar"] as const) {
  for (const theme of ["light", "dark"] as const) {
    test.describe(`axe ${locale} ${theme}`, () => {
      test.beforeEach(async ({ page }) => {
        await setLocale(page, locale);
        await setTheme(page, theme);
      });
      test("login", async ({ page }) => {
        await page.goto("/login");
        await expectNoAxeViolations(page);
      });
      test("style guide", async ({ page }) => {
        await page.goto("/styleguide");
        await expectNoAxeViolations(page);
      });
      test("registration", async ({ page }) => {
        await page.goto("/register/company");
        await expectNoAxeViolations(page);
      });
      test("apply wizard", async ({ page }) => {
        await signInAndWait(page, "noura@example.test");
        await page.goto("/me/apply");
        await page.getByTestId("service-rp-renew").waitFor();
        await expectNoAxeViolations(page);
      });
    });
  }
}
