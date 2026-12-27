#!/bin/bash
set -e
echo "=== gen_tr ==="
python3 scripts/gen_tr.py
echo "=== wrap ==="
python3 scripts/apply_lang_wrap_v2.py
echo "=== done ==="
