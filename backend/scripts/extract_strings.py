"""List every translatable msgid used in the code (gettext/_ calls with a literal string)."""
import ast, pathlib, sys
root = pathlib.Path(__file__).resolve().parent.parent
ids = {}
for path in root.rglob("*.py"):
    if ".venv" in path.parts or "migrations" in path.parts or "scripts" in path.parts or "tests" in path.parts:
        continue
    tree = ast.parse(path.read_text(encoding="utf-8"))
    for node in ast.walk(tree):
        if isinstance(node, ast.Call) and getattr(node.func, "id", getattr(node.func, "attr", "")) in ("_", "gettext", "gettext_lazy") and node.args:
            a = node.args[0]
            if isinstance(a, ast.Constant) and isinstance(a.value, str):
                ids.setdefault(a.value, []).append(f"{path.relative_to(root)}:{node.lineno}")
if __name__ == "__main__":
    for k in sorted(ids):
        print(repr(k))
    print(len(ids), file=sys.stderr)
