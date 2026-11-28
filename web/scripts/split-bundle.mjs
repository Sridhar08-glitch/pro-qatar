// Dev helper: splits a text bundle ("=== relative/path" header lines) into files under the web root.
import fs from "node:fs";
import path from "node:path";
const root = path.join(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1")), "..");
const text = fs.readFileSync(process.argv[2], "utf8").replace(/\r\n/g, "\n");
const parts = text.split(/^=== (.+)$/m);
let n = 0;
for (let i = 1; i < parts.length; i += 2) {
  const rel = parts[i].trim();
  const body = parts[i + 1].replace(/^\n/, "");
  const file = path.join(root, rel);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, body.replace(/\n+$/, "\n"));
  n++;
}
// eslint-disable-next-line no-console
console.log(`wrote ${n} files`);
