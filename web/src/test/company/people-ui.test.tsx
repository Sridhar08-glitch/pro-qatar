import axe from "axe-core";
import { describe, expect, it, vi } from "vitest";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderUi } from "../utils";
import { ImportDialog, SelfLinkDialog } from "@/features/company/people/dialogs";
import type { Employee } from "@/features/company/people/api";

vi.mock("@/features/company/CompanyProvider", () => ({
  useCompany: () => ({ companyId: "1", can: () => true, ready: true }),
  useCan: () => () => true,
}));

async function violations(container: HTMLElement) {
  const res = await axe.run(container, { rules: { "color-contrast": { enabled: false }, region: { enabled: false } } });
  return res.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(" | ")}`);
}

describe("company people dialogs", () => {
  it.each(["en", "ar"] as const)("import dialog is accessible and rejects a bad header (%s)", async (locale) => {
    renderUi(<ImportDialog open onClose={() => {}} existingQids={new Set()} />, { locale });
    expect(await violations(document.body)).toEqual([]);
    const input = screen.getByTestId("csv-file") as HTMLInputElement;
    await userEvent.upload(input, new File(["foo,bar\n1,2"], "x.csv", { type: "text/csv" }));
    expect(await screen.findByRole("alert")).toBeTruthy();
  });
  it("self-service dialog starts with the issue button and no link", () => {
    const e = { id: 1, name: { en: "Ahmed", ar: "أحمد" }, phone: "" } as Employee;
    renderUi(<SelfLinkDialog employee={e} onClose={() => {}} />);
    expect(screen.getByTestId("link-issue")).toBeTruthy();
    expect(screen.queryByTestId("link-url")).toBeNull();
  });
});
