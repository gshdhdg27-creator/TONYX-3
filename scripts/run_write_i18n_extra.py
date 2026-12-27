#!/usr/bin/env python3
from pathlib import Path
import subprocess
a = Path("scripts/write_i18n_extra_a.txt").read_text()
b = Path("scripts/write_i18n_extra_b.txt").read_text()
Path("scripts/write_i18n_extra.py").write_text(a + b)
subprocess.check_call(["python3", "scripts/write_i18n_extra.py"])
print("i18nExtra installed")
