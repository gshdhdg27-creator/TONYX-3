#!/usr/bin/env python3
import base64, pathlib
for name in ["apply_lang_wrap_v2.py", "gen_tr.py"]:
    b64p = pathlib.Path(f"scripts/{name}.b64")
    if not b64p.exists():
        print("skip", name)
        continue
    pathlib.Path(f"scripts/{name}").write_bytes(base64.b64decode(b64p.read_text().strip()))
    print("decoded", name)
