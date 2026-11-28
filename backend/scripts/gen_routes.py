"""Print the endpoint table (method, path, who may call it) for API_CONTRACT.md."""
import os, re, sys
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
os.environ.setdefault("DJANGO_SETTINGS_MODULE", "proqatar.settings")
import django
django.setup()
from django.urls import get_resolver

def walk(patterns, prefix=""):
    for p in patterns:
        if hasattr(p, "url_patterns"):
            yield from walk(p.url_patterns, prefix + str(p.pattern))
        else:
            yield prefix + str(p.pattern), p.callback

def who(view):
    perms = getattr(view, "perm_map", None) or getattr(view, "required_perm", None)
    classes = [c.__name__ for c in getattr(view, "permission_classes", [])]
    if "AllowAny" in classes:
        return "public"
    if perms is None:
        return "any signed-in user"
    if isinstance(perms, str):
        return perms
    if isinstance(perms, (tuple, list)):
        return "/".join(perms)
    return "; ".join(f"{k}: {v if isinstance(v, str) else '/'.join(v)}" for k, v in perms.items())

rows = []
for route, cb in walk(get_resolver().url_patterns):
    if not route.startswith("api/v1/"):
        continue
    view = getattr(cb, "view_class", None)
    if view is None:
        continue
    methods = [m.upper() for m in ("get", "post", "put", "patch", "delete") if hasattr(view, m)]
    path = "/" + re.sub(r"<(?:\w+:)?(\w+)>", r"{\1}", route)
    rows.append((path, ",".join(methods), who(view)))
for path, m, w in sorted(rows):
    print(f"| `{m}` | `{path}` | {w} |")
print(len(rows), file=sys.stderr)
