#!/bin/bash
set -e
cat scripts/lang_wrap_a.txt scripts/lang_wrap_b.txt > scripts/apply_lang_wrap.py
python3 scripts/apply_lang_wrap.py
