import { describe, expect, it, vi } from "vitest";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { DocumentSlot } from "@/lib/api/types";
import { makeFile, renderUi } from "../utils";

const upload = vi.fn();
vi.mock("@/features/company/CompanyProvider", () => ({ useCompany: () => ({ companyId: "1", can: () => true, role: "owner" }), useCan: () => () => true }));
vi.mock("@/features/company/inbox/api", async (orig) => ({
  ...(await orig<typeof import("@/features/company/inbox/api")>()),
  uploadSlotFiles: (...a: unknown[]) => upload(...a),
  useRejectionReasons: () => ({ data: [{ code: "blur", name: { en: "Image is blurred", ar: "x" } }] }),
  useInvalidateSlots: () => () => undefined,
  useSlots: () => ({ data: [], isLoading: false }),
  useUpdates: () => ({ data: [] }),
}));
import { UploadDialog } from "@/features/company/inbox/RequestedDocs";

const slot = { id: 7, request: "PQ-1", update_id: null, document_type: "qid", name: { en: "QID copy", ar: "نسخة الهوية" }, required: true, source: "service", status: "requested", due_date: null, overdue: false, note: "", instructions: { en: "", ar: "" }, subject: { employee_id: 1, family_member_id: null, name: "Rahim" }, accepted_types: ["pdf"], max_size_mb: 10, has_expiry: true, template_url: null, current_file: null, rejection: null, waived_reason: null } as DocumentSlot;

describe("UploadDialog", () => {
  it("refuses a fake PDF by its content, accepts a real one and shows the sent state", async () => {
    upload.mockImplementation(async (_id: number, _files: File[], on: { progress?: (n: number) => void; checking?: () => void }) => {
      on.progress?.(1);
      on.checking?.();
      return { ...slot, status: "uploaded" };
    });
    const user = userEvent.setup();
    renderUi(<UploadDialog slot={slot} onClose={() => undefined} />);
    const input = screen.getByTestId("file-input");
    await user.upload(input, makeFile("fake.pdf", "text"));
    await waitFor(() => expect(screen.getByText(/does not match the file type/)).toBeInTheDocument());
    expect(screen.getByRole("button", { name: "Send for review" })).toBeDisabled();
    await user.click(screen.getByRole("button", { name: /Remove fake.pdf/ }));
    await user.upload(input, makeFile("good.pdf"));
    await waitFor(() => expect(screen.getByText("Ready to send")).toBeInTheDocument());
    await user.click(screen.getByRole("button", { name: "Send for review" }));
    await waitFor(() => expect(screen.getByRole("heading", { name: "Sent for review" })).toBeInTheDocument());
    expect(upload).toHaveBeenCalledTimes(1);
    expect(upload.mock.calls[0]?.[0]).toBe(7);
    expect(upload.mock.calls[0]?.[2]).toMatchObject({ companyId: "1" });
  });
  it("shows the server message when the upload is refused and keeps the files", async () => {
    upload.mockRejectedValueOnce(Object.assign(new Error("Only PDF, JPG and PNG files are accepted."), { name: "ApiError", status: 415, code: "file_type_not_allowed" }));
    const user = userEvent.setup();
    renderUi(<UploadDialog slot={slot} onClose={() => undefined} />);
    await user.upload(screen.getByTestId("file-input"), makeFile("good.pdf"));
    await waitFor(() => expect(screen.getByText("Ready to send")).toBeInTheDocument());
    await user.click(screen.getByRole("button", { name: "Send for review" }));
    await waitFor(() => expect(screen.getByRole("alert")).toBeInTheDocument());
    expect(screen.getByText("good.pdf")).toBeInTheDocument();
  });
});
