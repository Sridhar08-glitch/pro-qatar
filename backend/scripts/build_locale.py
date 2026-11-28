"""Build locale/ar/LC_MESSAGES/django.po and django.mo from the code and locale/ar_dict.py (no GNU gettext needed).

    python scripts/build_locale.py        # fails if any message used in the code has no Arabic text
"""
from __future__ import annotations

import pathlib
import sys

import polib

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from extract_strings import ids, root  # noqa: E402

sys.path.insert(0, str(root / "locale"))
from ar_dict import AR  # noqa: E402

missing = sorted(set(ids) - set(AR))
if missing:
    print("Missing Arabic for:", *missing, sep="\n  ")
    raise SystemExit(1)

po = polib.POFile()
po.metadata = {"Project-Id-Version": "ProQatar", "Language": "ar", "Content-Type": "text/plain; charset=UTF-8", "Content-Transfer-Encoding": "8bit",
               "Plural-Forms": "nplurals=6; plural=(n==0 ? 0 : n==1 ? 1 : n==2 ? 2 : n%100>=3 && n%100<=10 ? 3 : n%100>=11 ? 4 : 5);"}
for msgid in sorted(ids):
    po.append(polib.POEntry(msgid=msgid, msgstr=AR[msgid], occurrences=[(loc.split(":")[0], loc.split(":")[1]) for loc in ids[msgid][:2]]))
out = root / "locale" / "ar" / "LC_MESSAGES"
out.mkdir(parents=True, exist_ok=True)
po.save(str(out / "django.po"))
po.save_as_mofile(str(out / "django.mo"))
print(f"wrote {len(po)} messages")
