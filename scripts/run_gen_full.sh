#!/bin/bash
set -e
cat scripts/gen_tr_part1.txt scripts/gen_tr_part2.txt > scripts/gen_tr.py
python3 scripts/gen_tr.py
