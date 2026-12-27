#!/bin/bash
set -e
python3 scripts/gen_tr.py
python3 scripts/apply_lang_wrap_v2.py
