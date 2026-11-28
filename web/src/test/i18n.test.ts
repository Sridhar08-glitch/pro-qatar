import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import en from "../../messages/en.json";
import ar from "../../messages/ar.json";
import { ROUTES } from "@/config/routes";

function flatten(o: unknown, prefix = ""): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(o as Record<string, unknown>)) {
    const key = prefix ? `${prefix}.${k}` : k;
    if (typeof v === "string") out[key] = v;
    else Object.assign(out, flatten(v, key));
  }
  return out;
}
const E = flatten(en);
const A = flatten(ar);

describe("message catalogues", () => {
  it("English and Arabic have exactly the same keys", () => {
    expect(Object.keys(A).sort()).toEqual(Object.keys(E).sort());
  });
  it("has no empty strings and Arabic really is Arabic where it carries text", () => {
    for (const [k, v] of Object.entries(E)) expect(v.trim(), k).not.toBe("");
    for (const [k, v] of Object.entries(A)) {
      expect(v.trim(), k).not.toBe("");
      if (/[a-z]{4,}/i.test(v.replace(/\{[^}]*\}/g, "").replace(/\b(WhatsApp|SMS|IBAN|QAR|PDF|JPG|PNG|Ctrl|Esc|Enter|MB|KB)\b/g, ""))) {
        // allow ICU plural keywords and proper names
        expect(v.replace(/\{[^}]*\}/g, "").replace(/plural|other|one|two|few|many|zero/g, "")).toMatch(/[؀-ۿ]|^[^a-z]*$/i);
      }
    }
  });
  it("has a title for every route", () => {
    for (const r of ROUTES) expect(E[`routes.${r.id}`], r.id).toBeTruthy();
  });
  it("every translation key used in the source exists", () => {
    const missing: string[] = [];
    const walk = (dir: string) => {
      for (const f of fs.readdirSync(dir, { withFileTypes: true })) {
        const p = path.join(dir, f.name);
        if (f.isDirectory()) walk(p);
        else if (/\.tsx?$/.test(f.name)) check(p);
      }
    };
    const check = (file: string) => {
      if (file.includes("i18n.test")) return;
      const src = fs.readFileSync(file, "utf8");
      // const t = useTranslations("ns") ... t("key"): a key is valid when it exists under any namespace that file declares for that name
      const decl = [...src.matchAll(/const (\w+) = (?:useTranslations|await getTranslations)\(("[\w.]+")?\)/g)];
      const names = new Map<string, string[]>();
      for (const d of decl) names.set(d[1]!, [...(names.get(d[1]!) ?? []), d[2] ? d[2].slice(1, -1) : ""]);
      for (const [name, nss] of names) {
        const tick = String.fromCharCode(96);
        const call = new RegExp(String.raw`\b${name}\(\s*(?:"([\w.\-]+)"|${tick}([\w.\-]+)${tick})`, "g");
        for (const m of src.matchAll(call)) {
          const key = (m[1] ?? m[2])!;
          const ok = nss.some((ns) => {
            const full = ns ? `${ns}.${key}` : key;
            return full in E || Object.keys(E).some((k) => k.startsWith(`${full}.`));
          });
          if (!ok) missing.push(`${path.relative(process.cwd(), file)}: ${key}`);
        }
      }
    };
    walk(path.join(process.cwd(), "src"));
    expect(missing).toEqual([]);
  });
});
