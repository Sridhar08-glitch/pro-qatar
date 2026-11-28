"""Convert the design catalogue (catalog.js + data.js) to catalogue/data/catalogue.json.

Run once whenever the design catalogue changes::

    python scripts/convert_catalog.py [path/to/assets]

The services are NOT retyped: the JavaScript files are evaluated by Node in a sandbox and the
resulting ``window.PRO`` object is dumped as JSON. The government fee estimates come from the
company app's GOVX table (parsed with a regular expression) and a documented fallback rule.
"""
from __future__ import annotations

import json

import subprocess
import sys
import tempfile
from pathlib import Path

ASSETS = Path(sys.argv[1]) if len(sys.argv) > 1 else Path(r"C:\hope\pro-qatar-design\assets")
OUT = Path(__file__).resolve().parent.parent / "catalogue" / "data" / "catalogue.json"

NODE_SCRIPT = r"""
const fs = require('fs'), vm = require('vm');
const ctx = { window: {}, console };
ctx.window.window = ctx.window;
vm.createContext(ctx);
for (const f of process.argv.slice(2)) vm.runInContext(fs.readFileSync(f, 'utf8'), ctx, { filename: f });
const P = ctx.window.PRO;
process.stdout.write(JSON.stringify({
  authorities: P.authorities, categories: P.categories, docs: P.docs, services: P.services,
  flows: P.flows, bundles: P.bundles, lifecycles: P.lifecycles, modules: P.modules, stages: P.stages, plans: P.plans,
  statuses: P.statuses, brand: P.brand,
}));
"""


def main() -> None:
    with tempfile.NamedTemporaryFile("w", suffix=".js", delete=False, encoding="utf-8") as fh:
        fh.write(NODE_SCRIPT)
        runner = fh.name
    out = subprocess.run(
        ["node", runner, str(ASSETS / "data.js"), str(ASSETS / "catalog.js")],
        capture_output=True, text=True, encoding="utf-8", check=True,
    ).stdout
    data = json.loads(out)

    demo_fees = {svc["id"]: svc["fee"] for svc in data["services"] if "fee" in svc}
    # The design catalogue holds SAMPLE fees, durations, discounts and a demo brand. None of that is real,
    # so only the structure (names, categories, authorities, documents, flows, lifecycles) is kept.
    for svc in data["services"]:
        svc.pop("fee", None)
        svc.pop("days", None)
    for bundle in data["bundles"]:
        bundle.pop("discount", None)
        bundle.pop("days", None)
    for key in ("brand", "plans", "statuses"):
        data.pop(key, None)

    demo_out = OUT.parent / "demo_fees.json"
    demo_out.write_text(json.dumps({"note": "DEMO ONLY: sample own-service fees in QAR from the design catalogue, loaded by seed_demo.", "fees_qar": demo_fees}, indent=1), encoding="utf-8", newline="\n")
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(data, ensure_ascii=False, indent=1), encoding="utf-8", newline="\n")
    print(f"wrote {OUT}: {len(data['services'])} services, {len(data['categories'])} categories, {len(data['bundles'])} bundles")


if __name__ == "__main__":
    main()
