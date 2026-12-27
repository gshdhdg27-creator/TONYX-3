import type { Lang } from "./i18n";

export const BOSS_NAMES: Record<Lang, Record<number, string>> = {
  ru: { 1: "Теневой Щенок", 2: "Яростный Пёс", 3: "Инферно Пёс", 4: "Штормовой Пёс", 5: "Босс Пёс Прайм" },
  en: { 1: "Shadow Pup", 2: "Rage Dog", 3: "Inferno Dog", 4: "Storm Dog", 5: "Boss Dog Prime" },
};

export function bossName(lang: Lang, level: number, fallback?: string): string {
  return BOSS_NAMES[lang][level] ?? fallback ?? `Boss ${level}`;
}

export const MAGE_NAMES: Record<Lang, Record<string, string>> = {
  ru: {
    "wind-whisperer": "Шёпот Ветра", "storm-weaver": "Ткач Бури", "frost-weaver": "Ткач Мороза",
    "pyreclastic-arcanist": "Пирокластический Арканист", "aether-scholar": "Эфирный Учёный",
    "elara-void-weaver": "Элара, Ткачиха Пустоты", "aethel-thunderlord": "Этель, Повелитель Грома",
    "korvin-thunderclap": "Корвин, Громовой Удар", "kaeleda-void-dancer": "Каэледа, Танцовщица Пустоты",
    "kalen-inferno-blaze": "Кален, Инферно", "silas-starsinger": "Сайлас, Звёздный Певец",
    "lyra-cosmic-weaver": "Лира, Космическая Ткачиха", "aethel-abyss-weaver": "Этель, Ткач Бездны",
    "solaris-chronos-shaper": "Солярис, Ваятель Хроноса", "lyra-emerald-chronomancer": "Лира, Изумрудный Хрономант",
  },
  en: {
    "wind-whisperer": "Wind Whisperer", "storm-weaver": "Storm Weaver", "frost-weaver": "Frost Weaver",
    "pyreclastic-arcanist": "Pyreclastic Arcanist", "aether-scholar": "Aether Scholar",
    "elara-void-weaver": "Elara, Void Weaver", "aethel-thunderlord": "Aethel, Thunderlord",
    "korvin-thunderclap": "Korvin, Thunderclap", "kaeleda-void-dancer": "Kaeleda, Void Dancer",
    "kalen-inferno-blaze": "Kalen, Inferno Blaze", "silas-starsinger": "Silas, Starsinger",
    "lyra-cosmic-weaver": "Lyra, Cosmic Weaver", "aethel-abyss-weaver": "Aethel, Abyss Weaver",
    "solaris-chronos-shaper": "Solaris, Chronos Shaper", "lyra-emerald-chronomancer": "Lyra, Emerald Chronomancer",
  },
};

export function mageName(lang: Lang, id: string, fallback?: string): string {
  return MAGE_NAMES[lang][id] ?? fallback ?? id;
}

export function giftTitle(
  lang: Lang,
  item: { nameRu?: string | null; nameEn?: string | null; collectionName?: string | null; itemId?: string | null },
): string {
  if (lang === "en") {
    return item.nameEn || item.collectionName || (item.nameRu || "").replace(/\s*#\d+\s*$/, "").trim() || String(item.itemId || "").split("#")[0] || "Gift";
  }
  return item.nameRu || item.collectionName || item.nameEn || String(item.itemId || "").split("#")[0] || "Подарок";
}

export const UI = {
  ru: {
    bosses: {
      dpsPerSec: "ДПС/с",
      adsBoost: (n: number, max: number) => `${n}/${max} реклам → +20% АТК на 24ч`,
      dead: (name: string) => `${name} мёртв`,
      reviveIn: "Возрождение через",
      orReviveNow: "— или возроди сейчас —",
      loading: "⏳ загрузка...",
      fightRunning: "⚔️ Бой уже запущен",
      startFight: "⚔️ Начать бой",
      days: (d: number) => `${d}д`,
    },
    battle: {
      retreat: "← Отступить",
      finishBoss: "💀 Добить босса",
      adMinusHp: "📺 Реклама → −1% HP",
    },
    chest: {
      title: "Босс побеждён!",
      key: (level: string | number) => `Ключ от кейса (босс ${level})`,
      claim: "Забрать награды",
    },
    collection: {
      filterCheap: "Дешёвые",
      filterExpensive: "Дорогие",
      filterReady: "Собранные",
      giftsCount: (n: number) => `${n} подарков`,
      loading: "Загрузка...",
      emptyReady: "Нет NFT с фрагментами",
      empty: "Коллекция пуста",
      showAll: "Показать все →",
      defaultDesc: "Telegram Gift коллекция",
      claimNft: "Забрать NFT",
      of9: (n: number) => `${n} из 9`,
      loadError: "Не удалось загрузить коллекцию",
      addedInventory: (name: string) => `✨ ${name} добавлен в инвентарь`,
      error: "Ошибка",
      desc: {} as Record<string, string>,
    },
    inventory: {
      gifts: "Гифты",
      offers: "Офферы",
      history: "История",
      offersSoon: "Офферы скоро",
      historySoon: "История скоро",
      notListed: (n: number) => `Не выставл. ${n}`,
      listed: (n: number) => `Выставл. ${n}`,
      search: "Быстрый поиск",
      loading: "Загрузка…",
      emptyTitle: "Если подарков нет",
      emptyBuy: "Купите их на маркетплейсе",
      emptyListed: "Нет лотов на продаже",
      sellPrice: "Цена продажи (TON)",
      pricePlaceholder: "Например 2.5",
      listOnMarket: "Выставить на маркет",
      unlist: "Снять с продажи",
    },
    cards: {
      getFree: "Получить бесплатно",
      buyTon: (n: number) => `Купить ${n} TON`,
      inSlot: "⚔️ В слоте",
      select: "✔ Выбрать",
      alreadyOwned: "✓ Уже куплен",
      ownedBadge: "✓ ЕСТЬ",
      interval: "Интервал",
      filterAll: "Все",
      filterOwned: "Куплено",
      slotPick: (n: number) => `⚔️ Слот ${n} — выбери мага`,
      shopTitle: "⚔️ Магазин магов",
      slotHint: "Выбери купленного мага или купи нового",
      shopHint: (n: number) => `${n} магов · покупай для сражений с боссом`,
      tip: "Нажми «Выбрать» под купленным магом — он встанет в слот",
      emptyOwned: "Нет купленных магов",
      empty: "Нет магов",
      goShop: "Перейти в магазин →",
      sec: (n: number) => `${n}с`,
    },
  },
  en: {
    bosses: {
      dpsPerSec: "DPS/s",
      adsBoost: (n: number, max: number) => `${n}/${max} ads → +20% ATK for 24h`,
      dead: (name: string) => `${name} is dead`,
      reviveIn: "Respawn in",
      orReviveNow: "— or revive now —",
      loading: "⏳ loading...",
      fightRunning: "⚔️ Fight already running",
      startFight: "⚔️ Start fight",
      days: (d: number) => `${d}d`,
    },
    battle: {
      retreat: "← Retreat",
      finishBoss: "💀 Finish boss",
      adMinusHp: "📺 Ad → −1% HP",
    },
    chest: {
      title: "Boss defeated!",
      key: (level: string | number) => `Case key (boss ${level})`,
      claim: "Claim rewards",
    },
    collection: {
      filterCheap: "Cheap",
      filterExpensive: "Expensive",
      filterReady: "Collected",
      giftsCount: (n: number) => `${n} gifts`,
      loading: "Loading...",
      emptyReady: "No NFTs with fragments",
      empty: "Collection is empty",
      showAll: "Show all →",
      defaultDesc: "Telegram Gift collection",
      claimNft: "Claim NFT",
      of9: (n: number) => `${n} of 9`,
      loadError: "Failed to load collection",
      addedInventory: (name: string) => `✨ ${name} added to inventory`,
      error: "Error",
      desc: {} as Record<string, string>,
    },
    inventory: {
      gifts: "Gifts",
      offers: "Offers",
      history: "History",
      offersSoon: "Offers coming soon",
      historySoon: "History coming soon",
      notListed: (n: number) => `Unlisted ${n}`,
      listed: (n: number) => `Listed ${n}`,
      search: "Quick search",
      loading: "Loading…",
      emptyTitle: "No gifts yet",
      emptyBuy: "Buy them on the marketplace",
      emptyListed: "No lots for sale",
      sellPrice: "Sale price (TON)",
      pricePlaceholder: "e.g. 2.5",
      listOnMarket: "List on market",
      unlist: "Unlist",
    },
    cards: {
      getFree: "Get free",
      buyTon: (n: number) => `Buy ${n} TON`,
      inSlot: "⚔️ Equipped",
      select: "✔ Select",
      alreadyOwned: "✓ Owned",
      ownedBadge: "✓ OWNED",
      interval: "Interval",
      filterAll: "All",
      filterOwned: "Owned",
      slotPick: (n: number) => `⚔️ Slot ${n} — pick a mage`,
      shopTitle: "⚔️ Mage shop",
      slotHint: "Pick an owned mage or buy a new one",
      shopHint: (n: number) => `${n} mages · buy them to fight bosses`,
      tip: "Tap Select under an owned mage to equip",
      emptyOwned: "No owned mages",
      empty: "No mages",
      goShop: "Go to shop →",
      sec: (n: number) => `${n}s`,
    },
  },
} as const;

export function ui(lang: Lang) {
  return UI[lang];
}
