#!/usr/bin/env python3
from pathlib import Path
import re

def fix_history(path: Path):
    t = path.read_text()
    if "function getTabs" in t and "const TABS = getTabs(lang)" in t:
        print(path.name, "already fixed")
        return
    new = """function getTabs(lang: \"ru\" | \"en\"): { id: TabId; label: string }[] {
  return [
    { id: \"date\", label: tr(lang, \"По дате\") },
    { id: \"lucky\", label: tr(lang, \"Везучие\") },
    { id: \"big\", label: tr(lang, \"Крупные\") },
    { id: \"mine\", label: tr(lang, \"Мои игры\") },
  ];
}"""
    m = re.search(r"const TABS: \{ id: TabId; label: string \}\[\] = \[[\s\S]*?\];", t)
    if m and "tr(lang" in m.group(0):
        t = t.replace(m.group(0), new)
        print(path.name, "TABS -> getTabs")
    elif "function getTabs" not in t:
        print(path.name, "no TABS pattern")
        return
    if "const TABS = getTabs(lang)" not in t:
        if "const { lang } = useLang();" in t:
            t = t.replace("const { lang } = useLang();", "const { lang } = useLang();\n  const TABS = getTabs(lang);", 1)
            print(path.name, "injected")
    path.write_text(t)

fix_history(Path("artifacts/mini-app/src/components/ArenaHistoryModal.tsx"))
fix_history(Path("artifacts/mini-app/src/components/SpinHistoryModal.tsx"))

p = Path("artifacts/mini-app/src/pages/games/index.tsx")
t = p.read_text()
t2 = t
for a,b in [
    ("titleRu: tr(lang, 'Арена')", 'titleRu: "Арена"'),
    ('titleRu: tr(lang, "Арена")', 'titleRu: "Арена"'),
    ("titleRu: tr(lang, 'Кейсы')", 'titleRu: "Кейсы"'),
    ('titleRu: tr(lang, "Кейсы")', 'titleRu: "Кейсы"'),
]:
    t2 = t2.replace(a,b)
if t2 != t:
    p.write_text(t2)
    print("games/index fixed")
else:
    print("games/index ok")
print("DONE")
