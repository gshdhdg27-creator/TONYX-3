#!/usr/bin/env python3
from pathlib import Path
p = Path("artifacts/mini-app/src/pages/games/index.tsx")
t = p.read_text()
old = '  const [lang] = useState<Lang>((profile as any)?.lang === "en" ? "en" : "ru");\n'
if old in t:
    t = t.replace(old, "", 1)
    p.write_text(t)
    print("removed duplicate lang")
elif "const [lang] = useState" in t:
    import re
    t2, n = re.subn(r"^  const \[lang\] = useState<Lang>\([^\n]*\);\n", "", t, count=1, flags=re.M)
    if n:
        p.write_text(t2)
        print("removed via regex")
    else:
        print("pattern miss")
else:
    print("already fixed")
print("DONE")
