import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import type {
  GameState,
  BossLevel,
  OwnedMage,
  ChestReward,
  BossAnimState,
  ViewName,
} from "../types/game";
import { BOSSES } from "../constants/bosses";
import { MAGES, getMageDps } from "../constants/mages";
import { battleApi } from "../lib/battleApi";

/** Keep bottom-nav in sync when boss/cards/collection view changes without route change. */
function notifyMenuSection(view: ViewName) {
  const map: Partial<Record<ViewName, "bosses" | "cards" | "collection">> = {
    home: "bosses",
    loading: "bosses",
    "hero-shop": "cards",
    collection: "collection",
  };
  const section = map[view];
  if (!section || typeof window === "undefined") return;
  try { sessionStorage.setItem("tonyx-open", section); } catch { /* ignore */ }
  window.dispatchEvent(new Event("tonyx-open"));
}


const initialState: GameState = {
  view: "loading",
  balances: { ton: 0, tonyx: 0 },
  selectedBossLevel: 1,
  battleBossLevel: null,
  bossRespawnAt: {},
  reviveAdProgress: {},
  battle: {
    active: false,
    bossHpPercent: 100,
    heroHp: 100,
    totalDps: 0,
    lastRewards: null,
    battleStartedAt: null,
  },
  ownedMages: [],
  activeMageIds: [],
  equippedSlots: [null, null, null, null, null],
  pendingSlotIndex: null,
  nftInventory: {
    fragments: { shadow_dogg: 0, flame_dogg: 0, ice_dogg: 0 },
    assembled: [],
  },
  boost: {
    dpsMultiplier: 1.0,
    adWatchedCount: 0,
    boostExpiresAt: null,
    speedMultiplier: 1,
    tonBoostMultiplier: 1.0,
    tonBoostExpiresAt: null,
  },
  hasInitializedTonFromBackend: false,
  configVersion: 0,
};
