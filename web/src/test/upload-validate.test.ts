import { describe, expect, it } from "vitest";
import { safeFileName, sniffBytes, validateFile } from "@/lib/upload/validate";
import { makeFile } from "./utils";

describe("content sniffing", () => {
  it("recognises pdf, jpeg and png by magic bytes", () => {
    expect(sniffBytes(new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d]))).toBe("application/pdf");
    expect(sniffBytes(new Uint8Array([0xff, 0xd8, 0xff]))).toBe("image/jpeg");
    expect(sniffBytes(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))).toBe("image/png");
    expect(sniffBytes(new Uint8Array([1, 2, 3]))).toBeNull();
  });
});

describe("validateFile", () => {
  it("accepts a real PDF, PNG and JPG", async () => {
    expect((await validateFile(makeFile("a.pdf", "pdf"))).ok).toBe(true);
    expect((await validateFile(makeFile("a.png", "png"))).ok).toBe(true);
    expect((await validateFile(makeFile("a.jpg", "jpg"))).ok).toBe(true);
  });
  it("rejects by extension", async () => {
    expect(await validateFile(makeFile("a.exe", "pdf"))).toEqual({ ok: false, code: "type" });
  });
  it("rejects a file whose content does not match its extension", async () => {
    expect(await validateFile(makeFile("fake.pdf", "text"))).toEqual({ ok: false, code: "content" });
    expect(await validateFile(makeFile("fake.png", "pdf"))).toEqual({ ok: false, code: "content" });
  });
  it("rejects empty, tiny and oversize files", async () => {
    expect(await validateFile(new File([], "a.pdf"))).toEqual({ ok: false, code: "empty" });
    expect(await validateFile(makeFile("a.pdf", "pdf", 100))).toEqual({ ok: false, code: "tooSmall" });
    expect(await validateFile(makeFile("a.pdf", "pdf", 11 * 1024 * 1024))).toEqual({ ok: false, code: "tooLarge" });
  });
  it("strips path parts and control characters from names", () => {
    expect(safeFileName("..\\..\\evil<name>.pdf")).toBe("evil_name_.pdf");
    expect(safeFileName("../../etc/passwd")).toBe("passwd");
  });
});
