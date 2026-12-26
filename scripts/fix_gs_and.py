#!/usr/bin/env python3
from pathlib import Path
p = Path("artifacts/mini-app/src/store/gameStore.ts")
t = p.read_text()
old = 'typeof data.totalDps === "number" and data.totalDps > 0'
new = 'typeof data.totalDps === "number" && data.totalDps > 0'
if old not in t:
    print("pattern not found")
else:
    p.write_text(t.replace(old, new, 1))
    print("fixed gameStore and->&&")
