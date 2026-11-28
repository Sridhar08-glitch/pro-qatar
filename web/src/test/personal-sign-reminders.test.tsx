import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Documents } from "@/features/personal/Documents";
import { Family } from "@/features/personal/Family";
import { Updates } from "@/features/personal/Updates";
import { effectiveReminder } from "@/features/personal/hooks";
import { INDIVIDUAL, installMockFetch, renderUi } from "./utils";

let restore: () => void;
beforeEach(() => {
  restore = installMockFetch();
  globalThis.__nav.search = "";
});
afterEach(() => {
  restore();
  delete process.env.MOCK_PERSONAL_HISTORY;
});

describe("effectiveReminder (document, then person, then account)", () => {
  const list = { count: 2, available_lead_days: [90, 60, 30, 7], account_lead_days: [90, 60, 30, 7], results: [
    { target: { type: "document" as const, id: 5 }, enabled: true, lead_days: [30], updated_at: null },
    { target: { type: "family_member" as const, id: 2 }, enabled: false, lead_days: [], updated_at: null },
  ] };
  it("uses the document row first", () => {
    expect(effectiveReminder(list, 5, 2, [90, 60, 30, 7])).toMatchObject({ source: "document", lead_days: [30], enabled: true, own: true });
  });
  it("falls back to the person, and an empty list inherits the account days", () => {
    expect(effectiveReminder(list, 9, 2, [90, 60, 30, 7])).toMatchObject({ source: "family_member", enabled: false, lead_days: [90, 60, 30, 7] });
  });
  it("falls back to the account default", () => {
    expect(effectiveReminder(list, 9, null, [90, 7])).toMatchObject({ source: "account", enabled: true });
  });
});

describe("e-signature on the documents page", () => {
  it("requests the authorisation, signs it by typing and shows the certificate", async () => {
    const user = userEvent.setup();
    renderUi(<Documents />, { user: INDIVIDUAL });
    const card = await screen.findByTestId("authorisation");
    expect(await within(card).findByText("You have not authorised ProQatar yet")).toBeInTheDocument();
    await user.click(within(card).getByTestId("sig-request"));
    const dialog = await screen.findByRole("dialog", { name: "Sign the authorisation" });
    expect(await within(dialog).findByTestId("sig-hash")).toHaveTextContent(/^[0-9a-f]{64}$/);
    await user.click(within(dialog).getByRole("button", { name: "Type" }));
    // submitting empty shows every error and does not call the API
    await user.click(within(dialog).getByTestId("sig-submit"));
    expect(within(dialog).getByText("Tick the box to confirm")).toBeInTheDocument();
    const idField = within(dialog).getByLabelText(/ID number/);
    await user.clear(idField);
    await user.click(within(dialog).getByTestId("sig-submit"));
    expect(within(dialog).getByText("A QID has 11 digits")).toBeInTheDocument();
    await user.type(idField, "29876543210");
    await user.type(within(dialog).getByTestId("sig-typed"), "Aisha Demo");
    await user.click(within(dialog).getByTestId("sig-accept"));
    await user.click(within(dialog).getByTestId("sig-submit"));
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "Sign the authorisation" })).toBeNull());
    expect(await within(screen.getByTestId("authorisation")).findByText("Signed")).toBeInTheDocument();
    await user.click(screen.getByTestId("sig-cert"));
    const cert = await screen.findByRole("dialog", { name: "Signature certificate" });
    expect(await within(cert).findByTestId("sig-verified")).toHaveTextContent("Verified: nothing changed after signing.");
  });

  it("declines a pending authorisation and offers to request it again", async () => {
    const user = userEvent.setup();
    renderUi(<Documents />, { user: INDIVIDUAL });
    const card = await screen.findByTestId("authorisation");
    await user.click(await within(card).findByTestId("sig-request"));
    await user.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Close" }));
    await user.click(await within(card).findByRole("button", { name: "Decline" }));
    await user.click(await screen.findByTestId("sig-decline-confirm"));
    expect(await within(screen.getByTestId("authorisation")).findByText("Declined", { selector: ".chip" })).toBeInTheDocument();
    expect(within(screen.getByTestId("authorisation")).getByRole("button", { name: "Request again" })).toBeInTheDocument();
  });

  it("renders the authorisation block in Arabic", async () => {
    renderUi(<Documents />, { user: INDIVIDUAL, locale: "ar" });
    expect(await screen.findByText("التفويض لبرو قطر")).toBeInTheDocument();
    expect(await screen.findByRole("button", { name: "اطلب التفويض" })).toBeInTheDocument();
  });
});

describe("per-document reminders", () => {
  it("sets the lead days for one document, mutes it, resets it and reminds now", async () => {
    const user = userEvent.setup();
    renderUi(<Documents />, { user: INDIVIDUAL });
    const doc = await screen.findByTestId("reminder-document-1");
    expect(within(doc).getByTestId("reminder-state")).toHaveTextContent("Your default");
    await user.click(within(doc).getByRole("button", { name: "90 days" }));
    await waitFor(() => expect(within(screen.getByTestId("reminder-document-1")).getByTestId("reminder-state")).toHaveTextContent("Set for this one"));
    expect(within(screen.getByTestId("reminder-document-1")).getByRole("button", { name: "90 days" })).toHaveAttribute("aria-pressed", "false");
    await user.click(within(screen.getByTestId("reminder-document-1")).getByTestId("reminder-toggle"));
    await waitFor(() => expect(within(screen.getByTestId("reminder-document-1")).getByTestId("reminder-state")).toHaveTextContent("Reminders are off"));
    await user.click(within(screen.getByTestId("reminder-document-1")).getByTestId("reminder-reset"));
    await waitFor(() => expect(within(screen.getByTestId("reminder-document-1")).getByTestId("reminder-state")).toHaveTextContent("Your default"));
    await user.click(screen.getByTestId("remind-now-1"));
    expect(await screen.findByText("Reminder sent to you")).toBeInTheDocument();
    await user.click(screen.getByTestId("remind-now-1"));
    expect(await screen.findByText("A reminder was already sent in the last hour")).toBeInTheDocument();
  });

  it("sets a reminder for a family member", async () => {
    const user = userEvent.setup();
    renderUi(<Family />, { user: INDIVIDUAL });
    const first = (await screen.findAllByRole("button", { name: /More actions/ }))[0]!;
    await user.click(first);
    await user.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Reminders" }));
    const dialog = await screen.findByRole("dialog");
    await user.click(within(dialog).getByTestId("reminder-toggle"));
    await waitFor(() => expect(within(dialog).getByTestId("reminder-state")).toHaveTextContent("Reminders are off"));
    expect(within(dialog).getByRole("button", { name: "Turn on" })).toBeInTheDocument();
  });
});

describe("readiness trend", () => {
  it("shows an honest empty state while there is not enough history", async () => {
    renderUi(<Documents />, { user: INDIVIDUAL });
    const trend = await screen.findByTestId("readiness-trend");
    expect(await within(trend).findByText(/Not enough history yet/)).toBeInTheDocument();
  });

  it("draws the recorded points once there is history", async () => {
    process.env.MOCK_PERSONAL_HISTORY = "1";
    renderUi(<Documents />, { user: INDIVIDUAL });
    const trend = await screen.findByTestId("readiness-trend");
    expect(await within(trend).findByText("70 of 100")).toBeInTheDocument();
    expect(within(trend).getByRole("img", { name: /Readiness over the last 90 days, now 70 of 100/ })).toBeInTheDocument();
    expect(within(trend).getByText(/Up 18 points since/)).toBeInTheDocument();
  });
});

describe("dismiss a government update", () => {
  it("dismisses an informational update, lists it under Dismissed and shows it again", async () => {
    const user = userEvent.setup();
    renderUi(<Updates />, { user: INDIVIDUAL });
    const card = await screen.findByTestId("update-15");
    await user.click(within(card).getByTestId("dismiss-15"));
    await waitFor(() => expect(screen.queryByTestId("update-15")).toBeNull());
    await user.click(screen.getByRole("tab", { name: "Dismissed" }));
    const back = await screen.findByTestId("update-15");
    await user.click(within(back).getByRole("button", { name: "Show again" }));
    await waitFor(() => expect(screen.queryByTestId("update-15")).toBeNull());
    await user.click(screen.getByRole("tab", { name: "All" }));
    expect(await screen.findByTestId("update-15")).toBeInTheDocument();
  });
});
