#!/usr/bin/env python3
import pathlib, re, ast

p = pathlib.Path("artifacts/mini-app/src/lib/tr.ts")
if not p.exists():
    raise SystemExit("tr.ts missing — run gen_tr.py first")
text = p.read_text()
en_map = {}
for m in re.finditer(r"  (.+?):\s*(.+?),?\n", text):
    try:
        k = ast.literal_eval(m.group(1))
        v = ast.literal_eval(m.group(2).rstrip(","))
        if isinstance(k, str) and isinstance(v, str):
            en_map[k] = v
    except Exception:
        pass
print("keys", len(en_map))

TARGET_FILES = [
  "components/collection/CollectionScreen.tsx",
  "pages/inventory.tsx", "pages/nft-market.tsx", "pages/market.tsx",
  "pages/profile.tsx", "pages/referrals.tsx", "pages/pvp.tsx", "pages/solo.tsx",
  "pages/games/index.tsx", "pages/tasks.tsx", "App.tsx",
  "components/SpinGame.tsx", "components/MinesGame.tsx", "components/CrashGame.tsx",
  "components/UpgradeGame.tsx", "components/PlinkoGame.tsx", "components/CoinFlipGame.tsx",
  "components/RaceGame.tsx", "components/CasesGameFull.tsx", "components/PickaxeGame.tsx",
  "components/ArenaGame.tsx", "components/BoostModal.tsx", "components/FairnessModal.tsx",
  "components/SpinHistoryModal.tsx", "components/ArenaHistoryModal.tsx",
  "components/OnboardingTour.tsx", "components/HomeScreen.tsx",
  "components/hero-shop/HeroShopScreen.tsx", "components/RocketScene.tsx",
]
root = pathlib.Path("artifacts/mini-app/src")

def ensure_imports(src, rel_lib):
    if "lib/tr" not in src:
        if 'from "@/' in src:
            src = 'import { tr } from "@/lib/tr";\n' + src
        else:
            src = 'import { tr } from "' + rel_lib + '/tr";\n' + src
    if "useLang" not in src:
        if 'from "@/' in src:
            src = 'import { useLang } from "@/lib/LanguageContext";\n' + src
        else:
            src = 'import { useLang } from "' + rel_lib + '/LanguageContext";\n' + src
    return src

def inject_lang(src):
    if "const { lang }" in src or "lang } = useLang" in src:
        return src
    m = re.search(r"export default function \w+\([^)]*\)\s*\{", src)
    if m:
        return src[:m.end()] + "\n  const { lang } = useLang();" + src[m.end():]
    m = re.search(r"^export function \w+\([^)]*\)\s*\{", src, re.M)
    if m:
        return src[:m.end()] + "\n  const { lang } = useLang();" + src[m.end():]
    return src

def wrap_strings(src):
    keys = sorted(en_map.keys(), key=len, reverse=True)
    for ru in keys:
        if ru not in src:
            continue
        src = src.replace(">" + ru + "<", ">{tr(lang, " + repr(ru) + ")}<")
        src = src.replace('="' + ru + '"', "={tr(lang, " + repr(ru) + ")}")
        def repl_quoted(m, ru=ru):
            pre = m.string[max(0, m.start()-12):m.start()]
            if "tr(lang" in pre:
                return m.group(0)
            return "tr(lang, " + repr(ru) + ")"
        src = re.sub(r'(?<![\w])"' + re.escape(ru) + r'"(?![\w])', repl_quoted, src)
    return src

def rel_lib(path):
    parts = path.relative_to(root).parts
    if len(parts) == 1:
        return "./lib"
    return "/".join([".."] * (len(parts) - 1)) + "/lib"

for rel in TARGET_FILES:
    fp = root / rel
    if not fp.exists():
        continue
    src0 = fp.read_text()
    if not re.search(r"[А-Яа-яЁё]", src0):
        continue
    src = ensure_imports(src0, rel_lib(fp))
    src = inject_lang(src)
    src = wrap_strings(src)
    if rel.endswith("CollectionScreen.tsx"):
        for ru in list(en_map.keys()):
            if any(x in ru for x in ["леденец", "Статуя", "торт", "Кулон", "сигар", "пёс", "череп", "шлем", "Кнопка", "Gift"]):
                src = src.replace("tr(lang, " + repr(ru) + ")", repr(ru))
        src = src.replace("{list.length} подарков", '{list.length} {tr(lang, "подарков")}')
    if rel.endswith("inventory.tsx"):
        src = src.replace("Не выставл. {items.length}", '{tr(lang, "Не выставл.")} {items.length}')
        src = src.replace("Выставл. {listed.length}", '{tr(lang, "Выставл.")} {listed.length}')
    fp.write_text(src)
    print("patched", rel)

ot = root / "components/OnboardingTour.tsx"
t = ot.read_text()
start = t.find("const STEPS: TourStep[] = [")
if start < 0:
    start = t.find("function getSteps")
end = t.find("const PAD = 10;")
if start >= 0 and end > start:
    new = (
        'function getSteps(lang: "ru" | "en"): TourStep[] {\n'
        "  return [\n"
        "  {\n"
        '    route: "/",\n'
        "    selector: '[data-tour=\"home-mining\"]',\n"
        '    title: tr(lang, "Главная — Твой пассивный доход"),\n'
        '    desc: tr(lang, "Здесь запущен автоматический майнинг TON!\\n\\nБазовый доход +1.0% в день. Нажми «🚀 БУСТ», чтобы ускорить майнинг и зарабатывать больше каждую секунду!"),\n'
        "  },\n"
        "  {\n"
        '    route: "/market",\n'
        "    selector: '[data-tour=\"market-orders\"]',\n"
        '    title: tr(lang, "Маркет — P2P торговля"),\n'
        '    desc: tr(lang, "Полноценный P2P рынок внутри TONYX. Пользователи обменивают TON на токен TONYX.\\n\\nВыбирай ордера (START, BASE, PRO, ELITE) или нажми «+ Создать предложение» внизу!"),\n'
        "  },\n"
        "  {\n"
        '    route: "/games",\n'
        "    selector: '[data-tour=\"games-section\"]',\n"
        '    title: tr(lang, "Игры — Развлекайся и побеждай"),\n'
        '    desc: tr(lang, "Хочешь быстро приумножить монеты?\\n\\n⚔️ PvP Арена — сражайся с другими игроками за весь банк.\\n💣 Mines и Игромания — обходи мины и выбирай уровень риска сам!"),\n'
        "  },\n"
        "  {\n"
        '    route: "/tasks",\n'
        "    selector: '[data-tour=\"tasks-watchad\"]',\n"
        '    title: tr(lang, "Задания — Лёгкий TON без вложений"),\n'
        '    desc: tr(lang, "Самый простой способ получить первые монеты!\\n\\nСмотри рекламу и сразу получай +0.0001 TON за просмотр. До 100 просмотров в день!"),\n'
        "  },\n"
        "  {\n"
        '    route: "/profile",\n'
        "    selector: '[data-tour=\"profile-referral\"]',\n"
        '    title: tr(lang, "Профиль — Реферальная программа"),\n'
        '    desc: tr(lang, "Скопируй ссылку и приглашай друзей — ты навсегда получаешь 10% от TON-наград каждого реферала!\\n\\nЗдесь же — кошельки TON и TONYX, история операций и вывод средств."),\n'
        "  },\n"
        "  ];\n"
        "}\n\n"
    )
    t = t[:start] + new + t[end:]
    if "const { lang } = useLang()" not in t:
        t = t.replace(
            "export function OnboardingTour({ onDone }: { onDone: () => void }) {\n  const [step, setStep] = useState(0);",
            "export function OnboardingTour({ onDone }: { onDone: () => void }) {\n  const { lang } = useLang();\n  const [step, setStep] = useState(0);",
        )
    if "const STEPS = getSteps(lang)" not in t:
        t = t.replace("const current = STEPS[step];", "const STEPS = getSteps(lang);\n  const current = STEPS[step];")
    ot.write_text(t)
    print("OnboardingTour fixed")
print("DONE")
