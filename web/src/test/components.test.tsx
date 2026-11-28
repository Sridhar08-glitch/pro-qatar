import { describe, expect, it, vi } from "vitest";
import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { Button, Dialog, Tabs, Table, Combobox, UploadDropzone, PriceTag, Tracker, Pagination, Toast_unused, Input, useGridState, useToast, ToastProvider } from "./ui-exports";
import { renderUi } from "./utils";
import type { UploadEntry } from "@/hooks/useUpload";

void Toast_unused;

describe("Button", () => {
  it("renders a link when given href and a busy button when loading", () => {
    renderUi(
      <>
        <Button href="/login">Go</Button>
        <Button loading>Save</Button>
      </>,
    );
    expect(screen.getByRole("link", { name: "Go" })).toHaveAttribute("href", "/login");
    expect(screen.getByRole("button", { name: "Save" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Save" })).toHaveAttribute("aria-busy", "true");
  });
});

describe("Dialog", () => {
  function Demo() {
    const [open, setOpen] = useState(false);
    return (
      <>
        <button onClick={() => setOpen(true)}>open</button>
        <Dialog open={open} onClose={() => setOpen(false)} title="Title" description="Desc" footer={<button>ok</button>}>
          <input aria-label="field" />
        </Dialog>
      </>
    );
  }
  it("is an accessible modal: labelled, focus moves in and is trapped, Escape closes and focus returns", async () => {
    const user = userEvent.setup();
    renderUi(<Demo />);
    const opener = screen.getByRole("button", { name: "open" });
    await user.click(opener);
    const dialog = screen.getByRole("dialog", { name: "Title" });
    expect(dialog).toHaveAttribute("aria-modal", "true");
    expect(dialog).toHaveAccessibleDescription("Desc");
    expect(dialog.contains(document.activeElement)).toBe(true);
    for (let i = 0; i < 6; i++) await user.tab();
    expect(dialog.contains(document.activeElement)).toBe(true);
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(opener).toHaveFocus();
  });
});

describe("Tabs", () => {
  function Demo() {
    const [v, setV] = useState("a");
    return <Tabs label="t" value={v} onChange={setV} tabs={[{ id: "a", label: "A" }, { id: "b", label: "B" }, { id: "c", label: "C" }]} />;
  }
  it("uses roving tabindex and arrow keys", async () => {
    const user = userEvent.setup();
    renderUi(<Demo />);
    const a = screen.getByRole("tab", { name: "A" });
    a.focus();
    await user.keyboard("{ArrowRight}");
    expect(screen.getByRole("tab", { name: "B" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("tab", { name: "A" })).toHaveAttribute("tabindex", "-1");
    await user.keyboard("{End}");
    expect(screen.getByRole("tab", { name: "C" })).toHaveAttribute("aria-selected", "true");
  });
  it("mirrors the arrow keys in Arabic", async () => {
    const user = userEvent.setup();
    renderUi(<Demo />, { locale: "ar" });
    screen.getAllByRole("tab")[0]!.focus();
    await user.keyboard("{ArrowLeft}");
    expect(screen.getAllByRole("tab")[1]).toHaveAttribute("aria-selected", "true");
  });
});

describe("Table and grid state", () => {
  interface R { id: string; n: string; v: number }
  const rows: R[] = [{ id: "1", n: "b", v: 2 }, { id: "2", n: "a", v: 3 }, { id: "3", n: "c", v: 1 }];
  function Demo() {
    const g = useGridState(rows, { accessors: { n: (r) => r.n, v: (r) => r.v }, getId: (r) => r.id, pageSize: 2 });
    return (
      <>
        <Table caption="cap" rows={g.visible} getId={(r) => r.id} sort={g.sort} onSort={g.toggleSort} columns={[{ key: "n", header: "Name", sortable: true, cell: (r) => r.n }, { key: "v", header: "Value", sortable: true, numeric: true, cell: (r) => r.v }]} selectable selected={g.selected} onToggleRow={g.toggleRow} onToggleAll={g.toggleAllVisible} allSelected={g.allVisibleSelected} />
        <Pagination page={g.page} pages={g.pages} onChange={g.setPage} total={g.total} />
      </>
    );
  }
  it("sorts by column with aria-sort, pages and selects", async () => {
    const user = userEvent.setup();
    renderUi(<Demo />);
    await user.click(screen.getByRole("button", { name: /Name/ }));
    expect(screen.getByRole("columnheader", { name: /Name/ })).toHaveAttribute("aria-sort", "ascending");
    const firstRow = screen.getAllByRole("row")[1]!;
    expect(within(firstRow).getByText("a")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /Name/ }));
    expect(screen.getByRole("columnheader", { name: /Name/ })).toHaveAttribute("aria-sort", "descending");
    await user.click(screen.getAllByRole("checkbox", { name: /Select row/ })[0]!);
    expect(screen.getAllByRole("checkbox", { name: /Select row/ })[0]).toBeChecked();
    await user.click(screen.getByRole("button", { name: "Page 2" }));
    expect(screen.getAllByRole("row")).toHaveLength(2);
  });
});

describe("Combobox", () => {
  function Demo() {
    const [v, setV] = useState<string | null>(null);
    return <Combobox label="Service" items={[{ value: "a", label: "Residence permit" }, { value: "b", label: "Health card" }]} value={v} onChange={setV} />;
  }
  it("filters while typing and selects with the keyboard", async () => {
    const user = userEvent.setup();
    renderUi(<Demo />);
    const input = screen.getByRole("combobox", { name: "Service" });
    await user.click(input);
    await user.type(input, "health");
    expect(screen.getAllByRole("option")).toHaveLength(1);
    await user.keyboard("{Enter}");
    expect(input).toHaveValue("Health card");
  });
  it("says so when nothing matches", async () => {
    const user = userEvent.setup();
    renderUi(<Demo />);
    await user.type(screen.getByRole("combobox"), "zzz");
    expect(screen.getByText("No matches")).toBeInTheDocument();
  });
});

describe("Input", () => {
  it("links label, hint and error to the control and announces the error", () => {
    renderUi(<Input label="Email" hint="We write to you" error="Enter a valid e-mail address." required />);
    const input = screen.getByLabelText(/Email/);
    expect(input).toHaveAttribute("aria-invalid", "true");
    expect(input).toHaveAccessibleDescription(/We write to you.*Enter a valid/);
    expect(screen.getByRole("alert")).toHaveTextContent("Enter a valid e-mail address.");
  });
});

describe("UploadDropzone", () => {
  const entries: UploadEntry[] = [
    { id: "1", name: "a.pdf", size: 2048, state: "uploading", progress: 0.4 },
    { id: "2", name: "b.jpg", size: 2048, state: "checking", progress: 1 },
    { id: "3", name: "c.png", size: 2048, state: "accepted", progress: 1 },
    { id: "4", name: "d.pdf", size: 2048, state: "rejected", progress: 1, reason: { code: "content" } },
    { id: "5", name: "e.pdf", size: 2048, state: "failed", progress: 0, reason: { code: "network" } },
  ];
  it("shows every per-file state with reasons and a retry only where it makes sense", async () => {
    const onRetry = vi.fn();
    const user = userEvent.setup();
    renderUi(<UploadDropzone label="Passport copy" entries={entries} onFiles={() => undefined} onRetry={onRetry} onRemove={() => undefined} />);
    for (const s of ["Uploading", "Checking", "Accepted", "Rejected", "Failed"]) expect(screen.getByText(s)).toBeInTheDocument();
    expect(screen.getByText(/does not match the file type/)).toBeInTheDocument();
    expect(screen.getByText(/Network problem/)).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: "Try again" })).toHaveLength(1);
    await user.click(screen.getByRole("button", { name: "Try again" }));
    expect(onRetry).toHaveBeenCalledWith("5");
    expect(screen.getAllByRole("progressbar")).toHaveLength(2);
  });
  it("accepts several dropped files", () => {
    const onFiles = vi.fn();
    renderUi(<UploadDropzone label="Docs" entries={[]} onFiles={onFiles} />);
    const f1 = new File(["x"], "a.pdf");
    const f2 = new File(["y"], "b.pdf");
    const input = screen.getByTestId("file-input");
    expect(input).toHaveAttribute("multiple");
    expect(input).toHaveAttribute("accept", expect.stringContaining("application/pdf"));
    act(() => {
      const zone = input.closest("div")!.parentElement!;
      const ev = new Event("drop", { bubbles: true }) as unknown as DragEvent;
      Object.defineProperty(ev, "dataTransfer", { value: { files: [f1, f2] } });
      zone.dispatchEvent(ev);
    });
    expect(onFiles).toHaveBeenCalledWith([f1, f2]);
  });
});

describe("PriceTag never presents an unverified fee as firm", () => {
  it("verified shows the date and a source link", () => {
    renderUi(<PriceTag amountMinor={45000} status="verified" lastVerifiedAt="2026-11-12" sourceUrl="https://example.test/s" />);
    expect(screen.getByText("QAR 450")).toBeInTheDocument();
    expect(screen.getByText(/Verified on 12 Nov 2026/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Official source" })).toHaveAttribute("href", "https://example.test/s");
  });
  it("indicative is marked with an approximate sign and a badge", () => {
    renderUi(<PriceTag amountMinor={45000} status="indicative" />);
    expect(screen.getByText("Indicative")).toBeInTheDocument();
    expect(screen.getByText(/≈/)).toBeInTheDocument();
  });
  it("to be confirmed shows no number at all, even if an amount is passed", () => {
    renderUi(<PriceTag amountMinor={45000} status="to_confirm" />);
    expect(screen.queryByText(/450/)).toBeNull();
    expect(screen.getAllByText("To be confirmed").length).toBeGreaterThan(0);
  });
  it("renders in Arabic", () => {
    renderUi(<PriceTag amountMinor={45000} status="to_confirm" />, { locale: "ar" });
    expect(screen.getAllByText("قيد التأكيد").length).toBeGreaterThan(0);
  });
});

describe("Tracker", () => {
  const flow = [1, 2, 3, 4, 5, 6].map((i) => ({ n: i, label: { en: `Stage ${i}`, ar: `مرحلة ${i}` } }));
  it("shows six service-specific stages with the current one marked", () => {
    renderUi(<Tracker stages={flow} stage={3} />);
    const items = screen.getAllByRole("listitem");
    expect(items).toHaveLength(6);
    expect(items[2]).toHaveAttribute("aria-current", "step");
    expect(items[0]).toHaveTextContent("Completed");
  });
});

describe("Toast", () => {
  function Demo() {
    const t = useToast();
    return <button onClick={() => t.success("Saved", "All good")}>go</button>;
  }
  it("announces in a polite live region", async () => {
    const user = userEvent.setup();
    renderUi(<ToastProvider><Demo /></ToastProvider>);
    await user.click(screen.getByRole("button", { name: "go" }));
    const region = await screen.findByText("Saved");
    expect(region.closest('[aria-live="polite"]')).not.toBeNull();
    await waitFor(() => expect(screen.getByText("All good")).toBeInTheDocument());
  });
});
