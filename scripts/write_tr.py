#!/usr/bin/env python3
import base64, pathlib
a = pathlib.Path("scripts/tr_b64_1.txt").read_text().strip()
b = pathlib.Path("scripts/tr_b64_2.txt").read_text().strip() if pathlib.Path("scripts/tr_b64_2.txt").exists() else ""
p = pathlib.Path("artifacts/mini-app/src/lib/tr.ts")
p.parent.mkdir(parents=True, exist_ok=True)
p.write_bytes(base64.b64decode(a + b))
print("tr.ts", p.stat().st_size)
