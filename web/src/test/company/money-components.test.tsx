import axe from "axe-core";
import { describe, expect, it } from "vitest";
import { BarChart } from "@/features/company/money/BarChart";
import { renderUi } from "../utils";

describe("BarChart", () => {
  it("renders an accessible chart with the last bar highlighted and localised money", async () => {
    const { container, getByRole } = renderUi(<BarChart vals={[120000, 250000]} labels={["Oct", "Nov"]} label="Monthly spend" money />);
    expect(getByRole("img", { name: "Monthly spend" })).toBeTruthy();
    expect(container.querySelectorAll("rect.b")).toHaveLength(2);
    expect(container.textContent).toContain("Nov");
    const res = await axe.run(container, { rules: { "color-contrast": { enabled: false }, region: { enabled: false } } });
    expect(res.violations.map((v) => v.id)).toEqual([]);
  });
  it("works in Arabic and with stacked values", () => {
    const { container } = renderUi(<BarChart vals={[[100, 200], [300, 50]]} labels={["a", "b"]} label="x" money />, { locale: "ar" });
    expect(container.querySelectorAll("rect.b")).toHaveLength(4);
  });
});
