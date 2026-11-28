import { describe, expect, it } from "vitest";
import { addDays, daysLeft, formatDate, formatFileSize, formatMoney, formatPhone, initialsOf, isValidQatarPhone, maskQid } from "@/lib/format";
import { urgencyOf } from "@/config/constants";

describe("formatMoney (QAR, minor units)", () => {
  it("formats whole amounts without decimals in English", () => {
    expect(formatMoney(150000, "en")).toBe("QAR 1,500");
  });
  it("keeps dirhams when present", () => {
    expect(formatMoney(150050, "en")).toBe("QAR 1,500.50");
  });
  it("uses the Arabic currency suffix and Arabic-Indic digits", () => {
    const v = formatMoney(150000, "ar");
    expect(v.endsWith("ر.ق")).toBe(true);
    expect(v).toMatch(/[٠-٩]/);
  });
});

describe("dates", () => {
  it("formats ISO dates", () => {
    expect(formatDate("2026-11-26", "en")).toContain("2026");
    expect(formatDate(null, "en")).toBe("");
  });
  it("computes days left, negative when expired", () => {
    const today = new Date(2026, 10, 26);
    expect(daysLeft("2026-12-05", today)).toBe(9);
    expect(daysLeft("2026-11-20", today)).toBe(-6);
    expect(addDays("2026-11-26", 5)).toBe("2026-12-01");
  });
  it("maps days to urgency", () => {
    expect(urgencyOf(-1)).toBe("expired");
    expect(urgencyOf(7)).toBe("critical");
    expect(urgencyOf(30)).toBe("soon");
    expect(urgencyOf(90)).toBe("upcoming");
    expect(urgencyOf(91)).toBe("ok");
  });
});

describe("phone, QID, file size, initials", () => {
  it("formats and validates Qatar numbers", () => {
    expect(formatPhone("+97455120001")).toBe("+974 5512 0001");
    expect(formatPhone("55120001")).toBe("+974 5512 0001");
    expect(isValidQatarPhone("5512 0001")).toBe(true);
    expect(isValidQatarPhone("123")).toBe(false);
  });
  it("masks the QID keeping first four and last two", () => {
    expect(maskQid("28401234512")).toBe("2840•••••12");
  });
  it("formats file sizes", () => {
    expect(formatFileSize(500)).toBe("500 B");
    expect(formatFileSize(10 * 1024 * 1024)).toBe("10 MB");
  });
  it("builds initials", () => {
    expect(initialsOf("Noura Al-Emadi")).toBe("NA");
  });
});
