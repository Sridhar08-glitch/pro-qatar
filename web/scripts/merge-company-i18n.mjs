// Merges src/features/company/i18n/<part>.<en|ar>.json fragments into the "company" namespace of messages/en.json and messages/ar.json.
// Run after editing a fragment: node scripts/merge-company-i18n.mjs  (replaces only the "company" key; keeps the rest of the file byte-compatible JSON.stringify(…, 2)).
import fs from "node:fs";
import path from "node:path";
const dir = "src/features/company/i18n";
function merge(a, b, where) {
  for (const [k, v] of Object.entries(b)) {
    if (v && typeof v === "object" && !Array.isArray(v)) a[k] = merge(a[k] && typeof a[k] === "object" ? a[k] : {}, v, `${where}.${k}`);
    else {
      if (k in a && a[k] !== v) console.warn(`duplicate key ${where}.${k}`);
      a[k] = v;
    }
  }
  return a;
}
for (const lang of ["en", "ar"]) {
  const out = {};
  for (const f of fs.readdirSync(dir).filter((f) => f.endsWith(`.${lang}.json`)).sort()) merge(out, JSON.parse(fs.readFileSync(path.join(dir, f), "utf8")), f);
  const file = `messages/${lang}.json`;
  const json = JSON.parse(fs.readFileSync(file, "utf8"));
  json.company = out;
  fs.writeFileSync(file, JSON.stringify(json, null, 2) + "\n");
  console.warn(lang, "company keys:", JSON.stringify(out).length, "bytes");
}
