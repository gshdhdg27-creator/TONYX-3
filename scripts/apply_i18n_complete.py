#!/usr/bin/env python3
"""Complete i18n fixes: collection filters, market status, hero shop, arena strings, i18n keys."""
from pathlib import Path
import re

i18n = Path("artifacts/mini-app/src/lib/i18n.ts")
t = i18n.read_text()
if "statusAvailable:" not in t:
    t = t.replace(
        'toastCreated: "Ордер создан успешно!",\n      errNetwork: "Ошибка сети",',
        '''toastCreated: "Ордер создан успешно!",
      statusAvailable: "Доступен",
      statusInQueue: "В очереди",
      yourTonyxBalance: "ВАШ БАЛАНС TONYX",
      priceForBuyer: "ЦЕНА ДЛЯ ПОКУПАТЕЛЯ",
      tonyxSellAmount: "КОЛИЧЕСТВО TONYX ДЛЯ ПРОДАЖИ",
      minTonyxPlaceholder: "Мин. 3 000 TONYX (= 3 TON)",
      tierDetected: "ОПРЕДЕЛЁН УРОВЕНЬ",
      bonusWord: "бонус",
      minTonyxNote: "⚠️ Минимум 3 000 TONYX (эквивалент 3 TON · уровень START)",
      youLock: "Вы блокируете",
      buyerGets: "Покупатель получит",
      buyerBonus: "Бонус покупателя",
      buyerProfitLabel: "Прибыль покупателя",
      insufficientTonyxDetail: (need: number, have: number) => `Недостаточно TONYX: нужно ${need.toLocaleString()}, у вас ${have.toLocaleString()}`,
      errorGeneric: "Ошибка",
      buybackOwnTitle: "⚠️ Выкуп своего ордера",
      orderIdLabel: (id: number | string) => `Ордер #${id}`,
      orderCost: "СТОИМОСТЬ ОРДЕРА",
      receivedTon: (n: number | string) => `✅ Получено ${n} TON`,
      yourTonyxShort: "ВАШИ TONYX",
      youReceive: "ПОЛУЧИТЕ",
      deducted: "СПИСЫВАЕТСЯ",
      cancel: "Отмена",
      processing: "Выполняется...",
      buybackWithTon: (n: number | string) => `Выкупить · +${n} TON`,
      errNetwork: "Ошибка сети",''',
        1,
    )
    t = t.replace(
        'toastCreated: "Order created successfully!",\n      errNetwork: "Network error",',
        '''toastCreated: "Order created successfully!",
      statusAvailable: "Available",
      statusInQueue: "In queue",
      yourTonyxBalance: "YOUR TONYX BALANCE",
      priceForBuyer: "PRICE FOR BUYER",
      tonyxSellAmount: "TONYX AMOUNT TO SELL",
      minTonyxPlaceholder: "Min. 3,000 TONYX (= 3 TON)",
      tierDetected: "TIER DETECTED",
      bonusWord: "bonus",
      minTonyxNote: "⚠️ Minimum 3,000 TONYX (equals 3 TON · START tier)",
      youLock: "You lock",
      buyerGets: "Buyer receives",
      buyerBonus: "Buyer bonus",
      buyerProfitLabel: "Buyer profit",
      insufficientTonyxDetail: (need: number, have: number) => `Insufficient TONYX: need ${need.toLocaleString()}, you have ${have.toLocaleString()}`,
      errorGeneric: "Error",
      buybackOwnTitle: "⚠️ Buy back your order",
      orderIdLabel: (id: number | string) => `Order #${id}`,
      orderCost: "ORDER COST",
      receivedTon: (n: number | string) => `✅ Received ${n} TON`,
      yourTonyxShort: "YOUR TONYX",
      youReceive: "YOU RECEIVE",
      deducted: "DEDUCTED",
      cancel: "Cancel",
      processing: "Processing...",
      buybackWithTon: (n: number | string) => `Buy back · +${n} TON`,
      errNetwork: "Network error",''',
        1,
    )
    i18n.write_text(t)
    print("i18n.ts OK")
else:
    print("i18n.ts already")

m = Path("artifacts/mini-app/src/pages/market.tsx")
mt = m.read_text()
reps = [
    ('{isAvail ? "Доступен" : "В очереди"}', "{isAvail ? t.statusAvailable : t.statusInQueue}"),
    ('flash(d.error || "Ошибка", "error")', 'flash(d.error || t.errorGeneric, "error")'),
    ("ВАШ БАЛАНС TONYX", "{t.yourTonyxBalance}"),
    ("ЦЕНА ДЛЯ ПОКУПАТЕЛЯ", "{t.priceForBuyer}"),
    ("КОЛИЧЕСТВО TONYX ДЛЯ ПРОДАЖИ", "{t.tonyxSellAmount}"),
    ('placeholder="Мин. 3 000 TONYX (= 3 TON)"', "placeholder={t.minTonyxPlaceholder}"),
    ("ОПРЕДЕЛЁН УРОВЕНЬ", "{t.tierDetected}"),
    ("{TIER_CFG[tier].bonusLabel} бонус", "{TIER_CFG[tier].bonusLabel} {t.bonusWord}"),
    ("⚠️ Минимум 3 000 TONYX (эквивалент 3 TON · уровень START)", "{t.minTonyxNote}"),
    ('{ label: "Вы блокируете",', "{ label: t.youLock,"),
    ('{ label: "Покупатель получит",', "{ label: t.buyerGets,"),
    ('{ label: "Бонус покупателя",', "{ label: t.buyerBonus,"),
    ('{ label: "Прибыль покупателя",', "{ label: t.buyerProfitLabel,"),
    (
        "Недостаточно TONYX: нужно {tonyxNum.toLocaleString()}, у вас {tonyxBalance.toLocaleString()}",
        "{t.insufficientTonyxDetail(tonyxNum, tonyxBalance)}",
    ),
    ("⚠️ Выкуп своего ордера", "{t.buybackOwnTitle}"),
    ("Ордер #{order.id}", "{t.orderIdLabel(order.id)}"),
    ("СТОИМОСТЬ ОРДЕРА", "{t.orderCost}"),
    (
        'flash(`✅ Получено ${returnTon} TON`, "success")',
        'flash(t.receivedTon(returnTon), "success")',
    ),
    ("ВАШИ TONYX", "{t.yourTonyxShort}"),
    ("ПОЛУЧИТЕ", "{t.youReceive}"),
    ("СПИСЫВАЕТСЯ", "{t.deducted}"),
    (
        '{loading ? "Выполняется..." : `Выкупить · +${returnTon} TON}`',
        "{loading ? t.processing : t.buybackWithTon(returnTon)}",
    ),
]
for a, b in reps:
    if a in mt:
        mt = mt.replace(a, b)
mt2 = []
for line in mt.split("\n"):
    if line.strip() == "Отмена":
        line = line.replace("Отмена", "{t.cancel}")
    mt2.append(line)
mt = "\n".join(mt2)
m.write_text(mt)
print("market.tsx OK")

c = Path("artifacts/mini-app/src/components/collection/CollectionScreen.tsx")
ct = c.read_text()
if 'from "@/lib/i18nExtra"' not in ct and "i18nExtra" not in ct:
    ct = 'import { useLang } from "@/lib/LanguageContext";\nimport { giftTitle, ui } from "@/lib/i18nExtra";\n' + ct
old_f = '''const FILTERS: { key: SortFilter; label: string }[] = [
  { key: "cheap", label: "Дешёвые" },
  { key: "expensive", label: "Дорогие" },
  { key: "ready", label: "Собранные" },
];'''
new_f = '''function getCollectionFilters(u: ReturnType<typeof ui>): { key: SortFilter; label: string }[] {
  return [
    { key: "cheap", label: u.collection.filterCheap },
    { key: "expensive", label: u.collection.filterExpensive },
    { key: "ready", label: u.collection.filterReady },
  ];
}'''
if old_f in ct:
    ct = ct.replace(old_f, new_f)
if "const { lang } = useLang()" not in ct:
    ct = ct.replace(
        "export default function CollectionScreen() {",
        "export default function CollectionScreen() {\n  const { lang } = useLang();\n  const u = ui(lang);",
    )
if "const FILTERS = getCollectionFilters" not in ct and "getCollectionFilters" in ct:
    ct = ct.replace("  const u = ui(lang);", "  const u = ui(lang);\n  const FILTERS = getCollectionFilters(u);")
ct = ct.replace("{c.nameRu}", "{giftTitle(lang, c)}")
c.write_text(ct)
print("CollectionScreen OK")

Path("artifacts/mini-app/src/lib/i18nGames.ts").write_text(
    '''import type { Lang } from "./i18n";\n\nexport const GAMES_UI = {\n  ru: {\n    players: "Игроки",\n    gameNum: (id: number | string) => `Игра #${id}`,\n    noOneYet: "Пока никого",\n    you: "(вы)",\n    firstBet: "Сделайте первую ставку",\n    allIn: "Ва-банк",\n    balance: "Баланс",\n    addOn: "докид",\n    pickGifts: "Выбрать гифты",\n    pickGiftsHint: "Можно несколько. По умолчанию — самый дешёвый.",\n    loading: "Загрузка…",\n    placeBet: "Поставить",\n    addBet: "Добавить",\n    total: "Тотал",\n  },\n  en: {\n    players: "Players",\n    gameNum: (id: number | string) => `Game #${id}`,\n    noOneYet: "No one yet",\n    you: "(you)",\n    firstBet: "Place the first bet",\n    allIn: "All-in",\n    balance: "Balance",\n    addOn: "add-on",\n    pickGifts: "Select gifts",\n    pickGiftsHint: "You can pick several. Default is the cheapest.",\n    loading: "Loading…",\n    placeBet: "Bet",\n    addBet: "Add",\n    total: "Total",\n  },\n} as const;\n\nexport function gamesUi(lang: Lang) {\n  return GAMES_UI[lang];\n}\n'''
)
print("i18nGames.ts OK")

a = Path("artifacts/mini-app/src/components/ArenaGame.tsx")
at = a.read_text()
if "gamesUi" not in at:
    at = 'import { useLang } from "@/lib/LanguageContext";\nimport { gamesUi } from "@/lib/i18nGames";\n' + at
    m3 = re.search(r"export default function ArenaGame\([^)]*\)\s*\{", at)
    if m3:
        pos = m3.end()
        at = at[:pos] + "\n  const { lang } = useLang();\n  const g = gamesUi(lang);" + at[pos:]
    for old, new in [
        ("Сделайте первую ставку", "{g.firstBet}"),
        ("Ва-банк", "{g.allIn}"),
        ("Выбрать гифты", "{g.pickGifts}"),
        ("Можно несколько. По умолчанию — самый дешёвый.", "{g.pickGiftsHint}"),
        ("Пока никого", "{g.noOneYet}"),
        ('{s.telegramId === telegramId ? " (вы)" : ""}', '{s.telegramId === telegramId ? ` ${g.you}` : ""}'),
        ("Загрузка…", "{g.loading}"),
        ("Тотал", "{g.total}"),
        ("Баланс:", "{g.balance}:"),
        ('{meIn ? " · докид" : ""}', '{meIn ? ` · ${g.addOn}` : ""}'),
        ("ИГРОКИ ·", "{g.players} ·"),
        ("Игроки ", "{g.players} "),
        ("`Игра #${arena.id}`", "g.gameNum(arena.id)"),
        ('{meIn ? "Добавить" : "Поставить"}', "{meIn ? g.addBet : g.placeBet}"),
    ]:
        if old in at:
            at = at.replace(old, new)
    a.write_text(at)
    print("ArenaGame OK")
else:
    print("ArenaGame already")

h = Path("artifacts/mini-app/src/components/hero-shop/HeroShopScreen.tsx")
ht = h.read_text()
if 'from "../../lib/i18nExtra"' not in ht and "i18nExtra" not in ht:
    ht = 'import { useLang } from "../../lib/LanguageContext";\nimport { mageName, ui } from "../../lib/i18nExtra";\n' + ht
old_hf = '''const FILTERS: { key: "all" | "owned" | "rare" | "epic" | "legendary"; label: string }[] = [
  { key: "all", label: "Все" },
  { key: "owned", label: "Куплено" },
  { key: "rare", label: "Rare" },
  { key: "epic", label: "Epic" },
  { key: "legendary", label: "Legendary" },
];'''
new_hf = '''function getHeroFilters(u: ReturnType<typeof ui>): { key: "all" | "owned" | "rare" | "epic" | "legendary"; label: string }[] {
  return [
    { key: "all", label: u.cards.filterAll },
    { key: "owned", label: u.cards.filterOwned },
    { key: "rare", label: "Rare" },
    { key: "epic", label: "Epic" },
    { key: "legendary", label: "Legendary" },
  ];
}'''
if old_hf in ht:
    ht = ht.replace(old_hf, new_hf)
if "export default function HeroShopScreen() {" in ht and "const { lang } = useLang()" not in ht.split("export default function HeroShopScreen")[1][:200]:
    ht = ht.replace(
        "export default function HeroShopScreen() {",
        "export default function HeroShopScreen() {\n  const { lang } = useLang();\n  const u = ui(lang);\n  const FILTERS = getHeroFilters(u);",
    )
elif "getHeroFilters" in ht and "const FILTERS = getHeroFilters" not in ht:
    ht = ht.replace("  const u = ui(lang);", "  const u = ui(lang);\n  const FILTERS = getHeroFilters(u);")
if "function MageCard" in ht and "const { lang } = useLang()" not in ht[ht.find("function MageCard"):ht.find("function MageCard")+200]:
    ht = ht.replace(
        "function MageCard({ mage, owned, equipped, selectMode, onBuy, onSelect }: MageCardProps) {\n  const rs = RARITY_STYLE[mage.rarity];",
        "function MageCard({ mage, owned, equipped, selectMode, onBuy, onSelect }: MageCardProps) {\n  const { lang } = useLang();\n  const u = ui(lang);\n  const rs = RARITY_STYLE[mage.rarity];",
    )
for a, b in [
    ('{free ? "Получить бесплатно" : `Купить ${mage.priceTon} TON}`', "{free ? u.cards.getFree : u.cards.buyTon(mage.priceTon)}"),
    ("⚔️ В слоте", "{u.cards.inSlot}"),
    ("✔ Выбрать", "{u.cards.select}"),
    ('{owned ? "✓ Уже куплен" : free ? "Получить бесплатно" : `${mage.priceTon} TON}`', "{owned ? u.cards.alreadyOwned : free ? u.cards.getFree : `${mage.priceTon} TON`}"),
    ('{equipped ? "⚔️" : "✓ ЕСТЬ"}', '{equipped ? "⚔️" : u.cards.ownedBadge}'),
    ('label="Интервал"', "label={u.cards.interval}"),
    ("value={`${mage.interval}с`}", "value={u.cards.sec(mage.interval)}"),
    ("`⚔️ Слот ${(pendingSlotIndex ?? 0) + 1} — выбери мага`", "u.cards.slotPick((pendingSlotIndex ?? 0) + 1)"),
    (': "⚔️ Магазин магов"}', ": u.cards.shopTitle}"),
    ('? "Выбери купленного мага или купи нового"', "? u.cards.slotHint"),
    (": `${MAGES.length} магов · покупай для сражений с боссом`", ": u.cards.shopHint(MAGES.length)"),
    ("Нажми «Выбрать» под купленным магом — он встанет в слот", "{u.cards.tip}"),
    ('{filter === "owned" ? "Нет купленных магов" : "Нет магов"}', '{filter === "owned" ? u.cards.emptyOwned : u.cards.empty}'),
    ("Перейти в магазин →", "{u.cards.goShop}"),
    ("{mage.name}", "{mageName(lang, mage.id, mage.name)}"),
]:
    if a in ht:
        ht = ht.replace(a, b)
h.write_text(ht)
print("HeroShop OK")
print("DONE")
