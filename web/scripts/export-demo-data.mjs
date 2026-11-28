// Converts the static demo data (read only) into JSON used by the mock API layer.
// Usage: npm run demo:export  (needs the design folder next to this project: C:\hope\pro-qatar-design)
import vm from "node:vm";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const designDir = process.env.DESIGN_DIR || "C:/hope/pro-qatar-design/assets";
const out = path.join(here, "..", "src", "mocks", "data");

const sandbox = { window: {}, document: { readyState: "complete", addEventListener() {}, querySelectorAll: () => [] }, console };
sandbox.window = sandbox;
vm.createContext(sandbox);
for (const f of ["data.js", "catalog.js"]) vm.runInContext(fs.readFileSync(path.join(designDir, f), "utf8"), sandbox, { filename: f });
const PRO = sandbox.PRO;

const toJson = (v) => JSON.parse(JSON.stringify(v));
const catalogue = toJson({
  authorities: PRO.authorities,
  categories: PRO.categories,
  docs: PRO.docs,
  flows: PRO.flows,
  services: PRO.services,
  bundles: PRO.bundles,
  lifecycles: PRO.lifecycles,
  modules: PRO.modules,
  stages: PRO.stages,
  statuses: PRO.statuses,
});
const demo = toJson({
  brand: PRO.brand,
  officers: PRO.officers,
  company: PRO.company,
  employees: PRO.employees,
  requests: PRO.requests,
  invoices: PRO.invoices,
  documents: PRO.documents,
  notifications: PRO.notifications,
  plans: PRO.plans,
  clients: PRO.clients,
});
fs.mkdirSync(out, { recursive: true });
fs.writeFileSync(path.join(out, "catalogue.json"), JSON.stringify(catalogue, null, 1) + "\n");
fs.writeFileSync(path.join(out, "demo.json"), JSON.stringify(demo, null, 1) + "\n");
// eslint-disable-next-line no-console
console.log(`services=${catalogue.services.length} categories=${catalogue.categories.length} bundles=${catalogue.bundles.length} -> ${out}`);
