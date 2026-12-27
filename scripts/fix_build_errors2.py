#!/usr/bin/env python3
from pathlib import Path

p = Path("artifacts/mini-app/src/pages/profile.tsx")
t = p.read_text()
old = """  const { lang } = useLang();\n  const { telegramId, username, firstName, photoUrl } = useTelegram();\n  const { t, lang, setLang } = useLang();"""
new = """  const { t, lang, setLang } = useLang();\n  const { telegramId, username, firstName, photoUrl } = useTelegram();"""
if old in t:
    t = t.replace(old, new, 1)
    p.write_text(t)
    print("profile: merged useLang")
elif t.count("useLang()") <= 1:
    print("profile: already ok")
else:
    lines = t.splitlines(True)
    out = []
    removed = False
    for line in lines:
        if (not removed) and "useLang()" in line and "const { lang }" in line and "setLang" not in line:
            removed = True
            print("profile: removed bare useLang line")
            continue
        out.append(line)
    p.write_text("".join(out))

p = Path("artifacts/mini-app/src/components/collection/CollectionScreen.tsx")
t = p.read_text()
old = """import {\nimport { useLang } from \"@/lib/LanguageContext\";\nimport { giftTitle, ui } from \"@/lib/i18nExtra\";\n  getInventoryCache,\n  setInventoryCache,\n  refreshInventoryInBackground,\n  subscribeDataCache,\n} from \"@/lib/dataCache\";\n"""
new = """import { useLang } from \"@/lib/LanguageContext\";\nimport { giftTitle, ui } from \"@/lib/i18nExtra\";\nimport {\n  getInventoryCache,\n  setInventoryCache,\n  refreshInventoryInBackground,\n  subscribeDataCache,\n} from \"@/lib/dataCache\";\n"""
if old in t:
    t = t.replace(old, new, 1)
    p.write_text(t)
    print("collection: imports fixed")
elif "import {\nimport { useLang }" in t:
    import re
    t2, n = re.subn(
        r"import \{\s*\nimport \{ useLang \} from \"@/lib/LanguageContext\";\s*\nimport \{ giftTitle, ui \} from \"@/lib/i18nExtra\";\s*\n  getInventoryCache,\s*\n  setInventoryCache,\s*\n  refreshInventoryInBackground,\s*\n  subscribeDataCache,\s*\n\} from \"@/lib/dataCache\";",
        new.strip(),
        t,
        count=1,
    )
    if n:
        p.write_text(t2)
        print("collection: regex fixed")
    else:
        print("collection: pattern miss")
else:
    print("collection: already ok")
print("DONE")
