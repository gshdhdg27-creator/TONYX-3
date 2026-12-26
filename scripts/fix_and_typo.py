#!/usr/bin/env python3
from pathlib import Path
p = Path("scripts/apply_boss_mid_boost.py")
t = p.read_text()
old = 'typeof data.totalDps === "number" and data.totalDps > 0'
new = 'typeof data.totalDps === "number" && data.totalDps > 0'
if old in t:
    p.write_text(t.replace(old, new))
    print("fixed and->&& in apply script")
else:
    print("already fixed or pattern missing")
