import axe from "axe-core";
import { describe, expect, it } from "vitest";
import { screen, waitFor } from "@testing-library/react";
import { LoginForm } from "@/features/auth/LoginForm";
import { StyleGuide } from "@/features/styleguide/StyleGuide";
import { ApplyWizard } from "@/features/apply/ApplyWizard";
import { INDIVIDUAL, installMockFetch, renderUi } from "./utils";

async function violations(container: HTMLElement) {
  const res = await axe.run(container, { rules: { "color-contrast": { enabled: false }, region: { enabled: false } } });
  return res.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(" | ")}`);
}

describe("accessibility (axe) on key screens", () => {
  it("sign-in form", async () => {
    const { container } = renderUi(<LoginForm />);
    expect(await violations(container)).toEqual([]);
  });
  it("sign-in form in Arabic", async () => {
    const { container } = renderUi(<LoginForm />, { locale: "ar" });
    expect(await violations(container)).toEqual([]);
  });
  it("style guide, English", async () => {
    const { container } = renderUi(<StyleGuide />);
    expect(await violations(container)).toEqual([]);
  });
  it("style guide, Arabic", async () => {
    const { container } = renderUi(<StyleGuide />, { locale: "ar" });
    expect(await violations(container)).toEqual([]);
  });
  it("apply: service step", async () => {
    const restore = installMockFetch();
    const { container } = renderUi(<ApplyWizard />, { user: INDIVIDUAL });
    await screen.findByTestId("service-rp-renew");
    await waitFor(() => expect(screen.getAllByRole("listitem").length).toBeGreaterThan(5));
    expect(await violations(container)).toEqual([]);
    restore();
  });
});
