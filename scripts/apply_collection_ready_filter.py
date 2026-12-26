#!/usr/bin/env python3
from pathlib import Path
p = Path("artifacts/mini-app/src/components/collection/CollectionScreen.tsx")
t = p.read_text()
if "хотя бы 1 фрагмент" in t:
    print("already patched")
    raise SystemExit(0)

old_a = """  if (filter === \"ready\") {
    // Собранные = готовы к claim (полный пазл)
    items = items.filter((c) => c.canClaim);
  }

  if (filter === \"expensive\") {
    items.sort((a, b) => (b.valueTon ?? 0) - (a.valueTon ?? 0));
  } else {
    // cheap — от дешёвых к дорогим
    items.sort((a, b) => (a.valueTon ?? 0) - (b.valueTon ?? 0));
  }"""

new_a = """  if (filter === \"ready\") {
    // Собранные = есть хотя бы 1 фрагмент NFT (даже 1/9)
    items = items.filter((c) => (c.owned ?? 0) >= 1);
    items.sort((a, b) => (b.owned ?? 0) - (a.owned ?? 0) || (b.valueTon ?? 0) - (a.valueTon ?? 0));
  } else if (filter === \"expensive\") {
    items.sort((a, b) => (b.valueTon ?? 0) - (a.valueTon ?? 0));
  } else {
    // cheap — от дешёвых к дорогим
    items.sort((a, b) => (a.valueTon ?? 0) - (b.valueTon ?? 0));
  }"""

old_b = """  if (filter === \"ready\") {
    // Собранные = готовы к claim (полный пазл)
    items = items.filter((c) => c.canClaim);
    items.sort((a, b) => (a.valueTon ?? 0) - (b.valueTon ?? 0));
  } else if (filter === \"expensive\") {
    items.sort((a, b) => (b.valueTon ?? 0) - (a.valueTon ?? 0));
  } else {
    // cheap — от дешёвых к дорогим
    items.sort((a, b) => (a.valueTon ?? 0) - (b.valueTon ?? 0));
  }"""

new_b = """  if (filter === \"ready\") {
    // Собранные = есть хотя бы 1 фрагмент NFT (даже 1/9)
    items = items.filter((c) => (c.owned ?? 0) >= 1);
    items.sort((a, b) => (b.owned ?? 0) - (a.owned ?? 0) || (b.valueTon ?? 0) - (a.valueTon ?? 0));
  } else if (filter === \"expensive\") {
    items.sort((a, b) => (b.valueTon ?? 0) - (a.valueTon ?? 0));
  } else {
    // cheap — от дешёвых к дорогим
    items.sort((a, b) => (a.valueTon ?? 0) - (b.valueTon ?? 0));
  }"""

if old_a in t:
    t = t.replace(old_a, new_a, 1)
elif old_b in t:
    t = t.replace(old_b, new_b, 1)
elif "c.canClaim" in t and 'filter === "ready"' in t:
    t = t.replace(
        "items = items.filter((c) => c.canClaim);",
        "items = items.filter((c) => (c.owned ?? 0) >= 1);",
        1,
    )
    t = t.replace(
        "// Собранные = готовы к claim (полный пазл)",
        "// Собранные = есть хотя бы 1 фрагмент NFT (даже 1/9)",
        1,
    )
else:
    raise SystemExit("filter block not found")

t = t.replace("Нет собранных коллекций", "Нет NFT с фрагментами")
p.write_text(t)
print("patched CollectionScreen Собранные = owned >= 1")
