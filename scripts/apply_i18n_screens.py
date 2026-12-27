#!/usr/bin/env python3
"""Wire remaining screens to i18nExtra (idempotent)."""
from pathlib import Path

def ensure_import(t: str, line: str) -> str:
    if line in t:
        return t
    lines = t.split("\n")
    idx = 0
    for i, L in enumerate(lines):
        if L.startswith("import "):
            idx = i
    lines.insert(idx + 1, line)
    return "\n".join(lines)

p = Path("artifacts/mini-app/src/components/HomeScreen.tsx")
t = p.read_text()
if "i18nExtra" not in t:
    t = ensure_import(t, 'import { useLang } from "../lib/LanguageContext";')
    t = ensure_import(t, 'import { bossName, ui } from "../lib/i18nExtra";')
    if "const { lang } = useLang()" not in t:
        t = t.replace(
            "export default function HomeScreen() {",
            "export default function HomeScreen() {\n  const { lang } = useLang();\n  const u = ui(lang);",
        )
    reps = [
        ('ДПС/с', '{u.bosses.dpsPerSec}'),
        ('📺 {boost.adWatchedCount}/10 реклам → +20% АТК на 24ч', '{`📺 ${u.bosses.adsBoost(boost.adWatchedCount, 10)}`}'),
        ('{boss.name} мёртв', '{u.bosses.dead(bossName(lang, bossLevel, boss.name))}'),
        ('Возрождение через&nbsp;', '{u.bosses.reviveIn}&nbsp;'),
        ('— или возроди сейчас —', '{u.bosses.orReviveNow}'),
        ('? "⏳ загрузка..."', '? u.bosses.loading'),
        ('? "⚔️ Бой уже запущен"', '? u.bosses.fightRunning'),
        (': "⚔️ Начать бой"}', ': u.bosses.startFight}'),
        ('bossName={boss.name}', 'bossName={bossName(lang, bossLevel, boss.name)}'),
    ]
    for a, b in reps:
        if a in t:
            t = t.replace(a, b)
    p.write_text(t)
    print("HomeScreen patched")
else:
    print("HomeScreen already")

p = Path("artifacts/mini-app/src/components/collection/CollectionScreen.tsx")
t = p.read_text()
if "giftTitle" not in t:
    t = ensure_import(t, 'import { useLang } from "@/lib/LanguageContext";')
    t = ensure_import(t, 'import { giftTitle, ui } from "@/lib/i18nExtra";')
    if "const { lang } = useLang()" not in t:
        t = t.replace(
            "export default function CollectionScreen() {",
            "export default function CollectionScreen() {\n  const { lang } = useLang();\n  const u = ui(lang);",
        )
    t = t.replace('{c.nameRu}', '{giftTitle(lang, c)}')
    for old, new in [
        ('setMsg("Не удалось загрузить коллекцию")', 'setMsg(u.collection.loadError)'),
        ('"Нет NFT с фрагментами"', 'u.collection.emptyReady'),
        ('"Коллекция пуста"', 'u.collection.empty'),
        ('"Забрать NFT"', 'u.collection.claimNft'),
        ('"Telegram Gift коллекция"', 'u.collection.defaultDesc'),
        ('Загрузка...', '{u.collection.loading}'),
        ('Показать все →', '{u.collection.showAll}'),
    ]:
        if old in t:
            t = t.replace(old, new)
    p.write_text(t)
    print("Collection patched")
else:
    print("Collection already")

p = Path("artifacts/mini-app/src/pages/inventory.tsx")
t = p.read_text()
if "giftTitle" not in t:
    t = 'import { useLang } from "@/lib/LanguageContext";\nimport { giftTitle, ui } from "@/lib/i18nExtra";\n' + t
    if "export default function" in t and "const { lang } = useLang()" not in t:
        i = t.find("export default function")
        b = t.find("{", i)
        t = t[: b + 1] + "\n  const { lang } = useLang();\n  const u = ui(lang);" + t[b + 1 :]
    t = t.replace('{item.nameRu || item.nameEn || "Gift"}', "{giftTitle(lang, item)}")
    t = t.replace('{selected.nameRu || selected.nameEn || "Gift"}', "{giftTitle(lang, selected)}")
    t = t.replace('[["gifts", "Гифты"], ["offers", "Офферы"], ["history", "История"]]',
                  '[["gifts", u.inventory.gifts], ["offers", u.inventory.offers], ["history", u.inventory.history]]')
    p.write_text(t)
    print("inventory patched")
else:
    print("inventory already")

p = Path("artifacts/mini-app/src/pages/nft-market.tsx")
t = p.read_text()
if "giftTitle" not in t:
    t = 'import { useLang } from "@/lib/LanguageContext";\nimport { giftTitle } from "@/lib/i18nExtra";\n' + t
    if "export default function" in t and "const { lang } = useLang()" not in t:
        i = t.find("export default function")
        b = t.find("{", i)
        t = t[: b + 1] + "\n  const { lang } = useLang();" + t[b + 1 :]
    t = t.replace("{g.nameRu}", "{giftTitle(lang, g)}")
    t = t.replace("{selected.nameRu}", "{giftTitle(lang, selected)}")
    p.write_text(t)
    print("nft-market patched")
else:
    print("nft-market already")

print("DONE")
