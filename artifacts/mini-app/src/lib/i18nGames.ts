import type { Lang } from "./i18n";

export const GAMES_UI = {
  ru: {
    players: "Игроки",
    gameNum: (id: number | string) => `Игра #${id}`,
    noOneYet: "Пока никого",
    you: "(вы)",
    firstBet: "Сделайте первую ставку",
    allIn: "Ва-банк",
    balance: "Баланс",
    addOn: "докид",
    pickGifts: "Выбрать гифты",
    pickGiftsHint: "Можно несколько. По умолчанию — самый дешёвый.",
    loading: "Загрузка…",
    placeBet: "Поставить",
    addBet: "Добавить",
    total: "Тотал",
  },
  en: {
    players: "Players",
    gameNum: (id: number | string) => `Game #${id}`,
    noOneYet: "No one yet",
    you: "(you)",
    firstBet: "Place the first bet",
    allIn: "All-in",
    balance: "Balance",
    addOn: "add-on",
    pickGifts: "Select gifts",
    pickGiftsHint: "You can pick several. Default is the cheapest.",
    loading: "Loading…",
    placeBet: "Bet",
    addBet: "Add",
    total: "Total",
  },
} as const;

export function gamesUi(lang: Lang) {
  return GAMES_UI[lang];
}
