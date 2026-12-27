#!/usr/bin/env python3
from pathlib import Path
p1 = Path("scripts/i18n_extra_part1.txt").read_text()
p2 = Path("scripts/i18n_extra_part2.txt").read_text() if Path("scripts/i18n_extra_part2.txt").exists() else ""
out = Path("artifacts/mini-app/src/lib/i18nExtra.ts")
out.parent.mkdir(parents=True, exist_ok=True)
out.write_text(p1 + p2)
print("stitched", out, out.stat().st_size)
