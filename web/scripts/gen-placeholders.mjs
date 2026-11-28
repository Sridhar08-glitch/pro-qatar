// Generates a placeholder page for every route in src/config/routes.ts that is not marked implemented
// and has no page file yet. Re-run after adding a route to the map. Never overwrites an existing page.
import fs from "node:fs";
import path from "node:path";
const root = path.join(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1")), "..");
const src = fs.readFileSync(path.join(root, "src/config/routes.ts"), "utf8");
const re = /r\("([\w.]+)", "([^"]+)", "(\w+)"(.*)\),?$/gm;
const group = { site: "(site)", company: "(company)", personal: "(personal)", staff: "(staff)", auth: "(auth)" };
let made = 0;
for (const m of src.matchAll(re)) {
  const [, id, route, area, rest] = m;
  if (/implemented: true/.test(rest)) continue;
  const dir = path.join(root, "src/app", group[area], route === "/" ? "" : route);
  const file = path.join(dir, "page.tsx");
  if (fs.existsSync(file)) continue;
  const [ns, key] = id.split(".");
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(
    file,
    `import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { PlaceholderPage } from "@/components/domain/PlaceholderPage";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("routes.${ns}"))("${key}") };
}

export default function Page() {
  return <PlaceholderPage id="${id}" />;
}
`,
  );
  made++;
}
// eslint-disable-next-line no-console
console.log(`placeholder pages created: ${made}`);
