import axe from "axe-core";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { installMockFetch, renderUi } from "../utils";
import { SignaturesSection } from "@/features/company/trust/Signatures";
import { ReminderDialog } from "@/features/company/trust/Reminders";
import { ScoreTrend, trendPath } from "@/features/company/trust/ScoreTrend";
import { tokenStore } from "@/lib/auth/token-store";
import { issueTokens } from "@/mocks/backend";
import { resetTrustMock } from "@/mocks/company-trust";

const perms = vi.hoisted(() => ({ set: new Set<string>() }));
vi.mock("@/features/company/CompanyProvider", () => ({
  useCompany: () => ({ companyId: "1", can: (p: string) => perms.set.has(p), ready: true }),
  useCan: () => (p: string) => perms.set.has(p),
}));

let restore = () => {};
beforeEach(() => {
  perms.set = new Set(["signatures.view", "signatures.sign", "documents.view", "documents.upload", "employees.view", "employees.manage"]);
  resetTrustMock();
  restore = installMockFetch();
  tokenStore.set(issueTokens(102).access, 1800);
});
afterEach(() => restore());

async function violations(container: HTMLElement) {
  const res = await axe.run(container, { rules: { "color-contrast": { enabled: false }, region: { enabled: false } } });
  return res.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(" | ")}`);
}

describe("e-signature section", () => {
  it("lists the request and signs by typed name with validation first", async () => {
    const user = userEvent.setup();
    const { container } = renderUi(<SignaturesSection />);
    expect(await screen.findByTestId("sig-SIG-00001")).toBeTruthy();
    expect(await violations(container)).toEqual([]);
    await user.click(screen.getByTestId("sign-SIG-00001"));
    const dlg = await screen.findByRole("dialog");
    await within(dlg).findByTestId("sign-body");
    await user.click(within(dlg).getByTestId("sign-submit"));
    expect(await within(dlg).findByText("Type your full name.")).toBeTruthy();
    expect(within(dlg).getByText("A QID has 11 digits.")).toBeTruthy();
    expect(within(dlg).getByText("Tick the box to confirm.")).toBeTruthy();
    await user.type(within(dlg).getByTestId("sign-typed"), "Hamad Al-Kuwari");
    await user.clear(within(dlg).getByTestId("sign-name"));
    await user.type(within(dlg).getByTestId("sign-name"), "Hamad Al-Kuwari");
    await user.type(within(dlg).getByTestId("sign-idnumber"), "29850000001");
    await user.click(within(dlg).getByTestId("sign-accept"));
    await user.click(within(dlg).getByTestId("sign-submit"));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    await waitFor(() => expect(screen.getByTestId("sig-SIG-00001").textContent).toContain("Signed"));
  });
  it("someone who may only view sees no sign or request buttons", async () => {
    perms.set = new Set(["signatures.view"]);
    renderUi(<SignaturesSection />);
    expect(await screen.findByTestId("sig-SIG-00001")).toBeTruthy();
    expect(screen.queryByTestId("sign-SIG-00001")).toBeNull();
    expect(screen.queryByTestId("esign-request")).toBeNull();
  });
  it("shows nothing at all without signatures.view", () => {
    perms.set = new Set();
    const { container } = renderUi(<SignaturesSection />);
    expect(container.textContent).toBe("");
  });
  it("renders in Arabic with the drawing alternative", async () => {
    const user = userEvent.setup();
    renderUi(<SignaturesSection />, { locale: "ar" });
    await user.click(await screen.findByTestId("sign-SIG-00001"));
    const dlg = await screen.findByRole("dialog");
    await user.click(await within(dlg).findByRole("button", { name: "ارسم" }));
    expect(within(dlg).getByTestId("sig-canvas").getAttribute("role")).toBe("img");
  });
});

describe("reminders", () => {
  it("saves a custom setting and shows the already-sent message on a second remind", async () => {
    const user = userEvent.setup();
    renderUi(<ReminderDialog kind="document" id={7} title="Trade licence" onClose={() => {}} />);
    await user.click(await screen.findByTestId("reminder-custom"));
    await user.click(screen.getByLabelText("30 days before"));
    await user.click(screen.getByTestId("reminder-save"));
    expect(await screen.findByTestId("reminder-reset")).toBeTruthy();
    await user.click(screen.getByTestId("remind-now"));
    await waitFor(() => expect(screen.getByTestId("remind-result").textContent).toContain("Reminder sent to 1 person."));
    await user.click(screen.getByTestId("remind-now"));
    await waitFor(() => expect(screen.getByTestId("remind-result").textContent).toContain("already sent recently"));
  });
});

describe("score trend", () => {
  it("geometry: one point per reading, last dot at the right edge", () => {
    const p = trendPath([70, 80, 90]);
    expect(p.d.startsWith("M0.0")).toBe(true);
    expect(p.last[0]).toBeCloseTo(110);
    expect(trendPath([80]).d).toMatch(/^M110/);
  });
  it("draws the chart with an accessible summary", async () => {
    renderUi(<ScoreTrend />);
    const chart = await screen.findByTestId("trend-chart");
    expect(chart.querySelector("svg")?.getAttribute("aria-label")).toContain("Compliance score over the last 90 days");
  });
  it("shows an honest empty state when there is not enough history", async () => {
    const real = globalThis.fetch;
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
      if (url.includes("/compliance/history/")) {
        return new Response(JSON.stringify({ days: 90, current: { date: "2026-11-28", score: 80, counts: {} }, points: [{ date: "2026-11-28", score: 80, counts: {} }], change: null, first_recorded: "2026-11-28", source: "snapshots", enough_history: false }), { status: 200, headers: { "Content-Type": "application/json" } });
      }
      return real(input, init);
    }) as typeof fetch;
    renderUi(<ScoreTrend />);
    expect((await screen.findByTestId("trend-empty")).textContent).toContain("history");
    expect(screen.queryByTestId("trend-chart")).toBeNull();
  });
});
