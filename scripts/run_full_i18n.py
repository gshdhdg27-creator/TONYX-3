#!/usr/bin/env python3
import base64, pathlib, subprocess, sys
root = pathlib.Path("scripts")

def assemble(prefix, out_name, n):
    parts = []
    for i in range(n):
        p = root / "chunks" / f"{prefix}_{i}.txt"
        if not p.exists():
            raise SystemExit(f"missing {p}")
        parts.append(p.read_text().strip())
    data = base64.b64decode("".join(parts))
    out = root / out_name
    out.write_bytes(data)
    print("wrote", out, len(data))

assemble("wrap", "apply_lang_wrap_v2.py", 4)
assemble("gen", "gen_tr.py", 5)
subprocess.check_call([sys.executable, "scripts/gen_tr.py"])
subprocess.check_call([sys.executable, "scripts/apply_lang_wrap_v2.py"])
print("FULL I18N DONE")
