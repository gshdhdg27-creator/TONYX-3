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
  battleBossLevel: null, selectedBossLevel: 1,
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

/** Active boost multiplier (ad + TON + speed), matches server calcServerDps */
function getActiveBoostMult(boost: {
  dpsMultiplier: number;
  boostExpiresAt: number | null;
  tonBoostMultiplier: number;
  tonBoostExpiresAt: number | null;
  speedMultiplier: number;
}): number {
  const now = Date.now();
  let mult = 1;
  if (boost.boostExpiresAt && boost.boostExpiresAt > now) {
    mult *= boost.dpsMultiplier || 1;
  }
  if (boost.tonBoostExpiresAt && boost.tonBoostExpiresAt > now) {
    mult *= boost.tonBoostMultiplier || 1;
  }
  mult *= boost.speedMultiplier || 1;
  return mult;
}

function calcTotalDps(
  ownedMages: OwnedMage[],
  equippedSlots: (string | null)[],
  boostOrMult: number | {
    dpsMultiplier: number;
    boostExpiresAt: number | null;
    tonBoostMultiplier: number;
    tonBoostExpiresAt: number | null;
    speedMultiplier: number;
  },
): number {
  const equipped = equippedSlots
    .filter(Boolean)
    .map((id) => ownedMages.find((m) => m.id === id))
    .filter((m): m is OwnedMage => !!m);
  const raw = equipped.reduce((sum, m) => sum + getMageDps(m), 0);
  if (typeof boostOrMult === "number") {
    return raw * boostOrMult;
  }
  return raw * getActiveBoostMult(boostOrMult);
}


/** Estimate server unix ms without trusting client wall clock jumps */
function estimateServerNow(offsetMs: number): number {
  return performance.now() + offsetMs;
}

function applyServerClock(serverNow: number): number {
  // offset such that performance.now() + offset ≈ serverNow
  return serverNow - performance.now();
}

function hpFromServerElapsed(
  startedAtServer: number,
  totalDps: number,
  maxHp: number,
  offsetMs: number,
): number {
  if (totalDps <= 0 || maxHp <= 0) return 100;
  const elapsedSec = Math.max(0, (estimateServerNow(offsetMs) - startedAtServer) / 1000);
  const requiredSec = maxHp / totalDps;
  return Math.max(0, Math.min(100, 100 - (elapsedSec / requiredSec) * 100));
}

interface GameActions {
  setView: (view: ViewName) => void;
  selectBoss: (level: BossLevel) => void;
  toggleMage: (mageId: string) => void;
  upgradeMage: (mageId: string) => Promise<void>;
  startBattle: () => Promise<void>;
  tickBattle: (deltaMs: number) => void;
  finishBoss: () => Promise<void>;
  finishBossAd: () => void;
  resetBattle: () => void;
  setBossAnimState: (state: BossAnimState) => void;
  claimChestRewards: () => Promise<void>;
  watchAd: () => Promise<void>;
  buySpeedBoost: () => void;
  buyDpsBoost: (multiplier: number, costTon: number, tier?: 1 | 2 | 3 | 4) => Promise<void>;
  init: () => void;
  syncFromServer: () => Promise<void>;
  clickSlot: (index: number) => void;
  equipMageToSlot: (mageId: string) => Promise<void>;
  buyMage: (mageId: string) => Promise<void>;
  setTonBalance: (ton: number) => void;
  setTonyxBalance: (tonyx: number) => void;
  markTonInitialized: () => void;
  reviveBossWithTon: (level: BossLevel) => Promise<void>;
  watchAdForRevive: (level: BossLevel) => Promise<void>;
  bumpConfigVersion: () => void;
}

interface GameStore extends GameState, GameActions {
  bossAnimState: BossAnimState;
  activeBattleId: number | null;
  isSyncing: boolean;
  lastError: string | null;
  /** serverNow - performance.now() at last sync — anchors HP to server clock */
  serverTimeOffsetMs: number;
  /** server unix ms when battle started (from startedAt ISO) */
  battleStartedAtServer: number | null;
  bossMaxHp: number;
  requiredSec: number;
  claiming: boolean;
}

export const useGameStore = create<GameStore>()(
  persist(
    (set, get) => ({
      ...initialState,
      bossAnimState: "idle",
      activeBattleId: null,
      isSyncing: false,
      lastError: null,
      serverTimeOffsetMs: 0,
      battleStartedAtServer: null,
      bossMaxHp: 0,
      requiredSec: 0,
      claiming: false,

      setView: (view) => {
        const prev = get().view;
        set({ view });
        if (prev !== view) notifyMenuSection(view);
      },

      selectBoss: (level) => {
        const { ownedMages, equippedSlots, boost, battle } = get();
        if (battle.active) {
          set({ selectedBossLevel: level });
          return;
        }
        const dps = calcTotalDps(ownedMages, equippedSlots, boost);
        set({ selectedBossLevel: level, battle: { ...initialState.battle, totalDps: dps } });
      },

      toggleMage: (_mageId) => {},

      upgradeMage: async (mageId) => {
        try {
          set({ lastError: null });
          const res = await battleApi.upgradeMage(mageId);
          const { ownedMages, equippedSlots, boost } = get();
          const updated = ownedMages.map((m) =>
            m.id === mageId ? { ...m, level: res.level } : m,
          );
          const dps = calcTotalDps(updated, equippedSlots, boost);
          set({
            ownedMages: updated,
            balances: { ...get().balances, tonyx: res.balances.tonyx },
            battle: { ...get().battle, totalDps: dps },
          });
        } catch (e) {
          set({ lastError: e instanceof Error ? e.message : "Upgrade failed" });
        }
      },

      startBattle: async () => {
        const { equippedSlots } = get();
        if (!equippedSlots.some(Boolean)) return;
        const randomBoss = (Math.floor(Math.random() * 5) + 1) as 1|2|3|4|5;
        try {
          set({ lastError: null, selectedBossLevel: randomBoss });
          const res = await battleApi.start(randomBoss);
          const serverNow = res.serverNow ?? Date.now();
          const offset = applyServerClock(serverNow);
          const startedAtServer = new Date(res.startedAt).getTime();
          const maxHp = res.bossMaxHp || BOSSES[randomBoss].maxHp;
          const requiredSec = res.requiredSec ?? (res.totalDps > 0 ? maxHp / res.totalDps : 0);
          set({
            battleBossLevel: randomBoss,
            activeBattleId: res.battleId,
            serverTimeOffsetMs: offset,
            battleStartedAtServer: startedAtServer,
            bossMaxHp: maxHp,
            requiredSec,
            claiming: false,
            battle: {
              active: true,
              bossHpPercent: 100,
              heroHp: 100,
              totalDps: res.totalDps,
              lastRewards: null,
              battleStartedAt: startedAtServer,
            },
          });
        } catch (e) {
          set({ lastError: e instanceof Error ? e.message : "Start battle failed" });
        }
      },

      /** HP from server-anchored elapsed time — clock changes on phone do nothing */
      tickBattle: (_deltaMs) => {
        const {
          battle,
          battleBossLevel,
          serverTimeOffsetMs,
          battleStartedAtServer,
          bossMaxHp,
          claiming,
        } = get();
        if (!battle.active || !battleBossLevel || claiming) return;
        const started = battleStartedAtServer ?? battle.battleStartedAt;
        if (!started) return;
        const maxHp = bossMaxHp || BOSSES[battleBossLevel].maxHp;
        const newBossHp = hpFromServerElapsed(
          started,
          battle.totalDps,
          maxHp,
          serverTimeOffsetMs,
        );
        if (newBossHp <= 0) {
          // Visual kill — try server claim (authoritative)
          void get().finishBoss();
          return;
        }
        // Avoid noisy setState if unchanged at 2 decimals
        if (Math.abs(newBossHp - battle.bossHpPercent) < 0.001) return;
        set({ battle: { ...battle, bossHpPercent: newBossHp } });
      },

      finishBoss: async () => {
        const { activeBattleId, claiming, battle } = get();
        if (claiming) return;
        if (!activeBattleId) {
          set({
            battle: { ...battle, active: false, bossHpPercent: 0 },
            view: "chest",
            battleBossLevel: null, selectedBossLevel: 1,
          });
          return;
        }
        set({ claiming: true, lastError: null });
        try {
          const res = await battleApi.claim(activeBattleId);
          const level = get().selectedBossLevel;
          set({
            balances: res.balances,
            nftInventory: {
              fragments: {
                shadow_dogg: res.nftInventory.fragments.shadow_dogg ?? 0,
                flame_dogg: res.nftInventory.fragments.flame_dogg ?? 0,
                ice_dogg: res.nftInventory.fragments.ice_dogg ?? 0,
              },
              assembled: res.nftInventory.assembled as ("shadow_dogg" | "flame_dogg" | "ice_dogg")[],
            },
            bossRespawnAt: {
              ...get().bossRespawnAt,
              [level]: res.bossRespawnAt,
            },
            battle: {
              ...get().battle,
              active: false,
              bossHpPercent: 0,
              lastRewards: res.rewards as import("../types/game").ChestReward[],
            },
            activeBattleId: null,
            battleStartedAtServer: null,
            claiming: false,
            view: "chest",
            battleBossLevel: null, selectedBossLevel: 1,
          });
        } catch (e) {
          const msg = e instanceof Error ? e.message : "Claim failed";
          // Too early: resync from server progress and keep fighting
          try {
            const prog = await battleApi.progress();
            if (prog.serverNow) {
              set({ serverTimeOffsetMs: applyServerClock(prog.serverNow) });
            }
            if (prog.active && prog.bossHpPercent != null) {
              set({
                claiming: false,
                battle: {
                  ...get().battle,
                  active: true,
                  bossHpPercent: Math.max(0.5, prog.bossHpPercent),
                  totalDps: prog.totalDps ?? get().battle.totalDps,
                },
                lastError: msg.includes("Too early")
                  ? null
                  : msg,
              });
              return;
            }
          } catch { /* ignore */ }
          set({ claiming: false, lastError: msg });
        }
      },

      finishBossAd: () => {
        const { battle } = get();
        if (!battle.active || battle.bossHpPercent > 25) return;
        const newHp = Math.max(0, battle.bossHpPercent - 1);
        if (newHp <= 0) {
          get().finishBoss();
          return;
        }
        set({ battle: { ...battle, bossHpPercent: newHp } });
      },

      resetBattle: async () => {
        // Hard reset: delete on server, clear everything, force full reload
        try {
          const res = await fetch("/api/mini/battle/reset", { method: "POST", credentials: "include" });
          console.log("[reset] server response", res.status);
        } catch (e) { console.warn("[reset] fetch failed", e); }
        // Clear ALL localStorage related to game/battle
        try {
          const keys = Object.keys(localStorage);
          keys.forEach(k => {
            if (k.toLowerCase().includes("battle") || k.toLowerCase().includes("boss") || k.toLowerCase().includes("game") || k.toLowerCase().includes("tonyx")) {
              localStorage.removeItem(k);
            }
          });
        } catch {}
        // Clear sessionStorage too
        try { sessionStorage.clear(); } catch {}
        // Reset local state immediately
        set({
          battle: { ...initialState.battle, active: false, battleStartedAt: null, bossHpPercent: 100, lastRewards: null },
          activeBattleId: null,
          battleBossLevel: null,
          selectedBossLevel: 1,
          battleStartedAtServer: null,
          bossMaxHp: 0,
          requiredSec: 0,
          view: "home",
        });
        // No reload — just clear state and re-sync
        try { await get().syncFromServer(); } catch {}
      },

      setBossAnimState: (state) => set({ bossAnimState: state }),

      claimChestRewards: async () => {
        // Rewards already granted in finishBoss (server claim). Button only dismisses.
        const { activeBattleId, battle } = get();
        if (battle.lastRewards) {
          set({
            battle: { ...battle, lastRewards: null },
            view: "home",
            activeBattleId: null,
            battleStartedAtServer: null,
          });
          return;
        }
        if (!activeBattleId) {
          set({ battle: { ...battle, lastRewards: null }, view: "home" });
          return;
        }
        // Fallback: try server claim if somehow not claimed yet
        try {
          set({ lastError: null });
          const res = await battleApi.claim(activeBattleId);
          const level = get().selectedBossLevel;
          set({
            balances: res.balances,
            nftInventory: {
              fragments: {
                shadow_dogg: res.nftInventory.fragments.shadow_dogg ?? 0,
                flame_dogg: res.nftInventory.fragments.flame_dogg ?? 0,
                ice_dogg: res.nftInventory.fragments.ice_dogg ?? 0,
              },
              assembled: res.nftInventory.assembled as ("shadow_dogg" | "flame_dogg" | "ice_dogg")[],
            },
            bossRespawnAt: {
              ...get().bossRespawnAt,
              [level]: res.bossRespawnAt,
            },
            battle: {
              ...get().battle,
              lastRewards: null,
              active: false,
            },
            activeBattleId: null,
            battleStartedAtServer: null,
            view: "home",
          });
        } catch (e) {
          set({ lastError: e instanceof Error ? e.message : "Claim failed" });
        }
      },

      watchAd: async () => {
        await new Promise<void>((resolve) => setTimeout(resolve, 1500));
        const { boost, ownedMages, equippedSlots } = get();
        const newCount = boost.adWatchedCount + 1;
        let newMultiplier = boost.dpsMultiplier;
        let expiresAt = boost.boostExpiresAt;
        if (newCount >= 10 && boost.dpsMultiplier < 1.2) {
          newMultiplier = 1.2;
          expiresAt = Date.now() + 24 * 60 * 60 * 1000;
        }
        const dps = calcTotalDps(ownedMages, equippedSlots, {
          ...boost,
          dpsMultiplier: newMultiplier,
          boostExpiresAt: expiresAt,
        });
        set({
          boost: {
            ...boost,
            adWatchedCount: newCount,
            dpsMultiplier: newMultiplier,
            boostExpiresAt: expiresAt,
          },
          battle: { ...get().battle, totalDps: dps },
        });
      },

      buySpeedBoost: () => {},

      buyDpsBoost: async (multiplier, _costTon, tierArg) => {
        let tier: 1 | 2 | 3 | 4 = tierArg ?? 1;
        if (tierArg == null) {
          if (multiplier >= 5.5) tier = 4;
          else if (multiplier >= 3.0) tier = 3;
          else if (multiplier >= 1.9) tier = 2;
          else tier = 1;
        }
        try {
          set({ lastError: null });
          const data = await battleApi.buyBoost(tier);
          const { ownedMages, equippedSlots, boost, battle } = get();
          const tonMult = data.tonBoostMultiplier;
          const ab = data.activeBattle;
          const dps =
            typeof data.totalDps === "number" && data.totalDps > 0
              ? data.totalDps
              : calcTotalDps(ownedMages, equippedSlots, {
                  ...boost,
                  tonBoostMultiplier: tonMult,
                  tonBoostExpiresAt: data.tonBoostExpiresAt,
                });

          if (ab && battle.active) {
            const startedAtServer = new Date(ab.startedAt).getTime();
            const serverNow = Date.now();
            set({
              balances: {
                ...get().balances,
                ton: data.balances.ton,
              },
              boost: {
                ...boost,
                tonBoostMultiplier: data.tonBoostMultiplier,
                tonBoostExpiresAt: data.tonBoostExpiresAt,
              },
              battle: {
                ...battle,
                totalDps: ab.totalDps,
                bossHpPercent: ab.bossHpPercent,
                battleStartedAt: startedAtServer,
              },
              battleStartedAtServer: startedAtServer,
              bossMaxHp: ab.bossMaxHp,
              requiredSec: ab.requiredSec,
              serverTimeOffsetMs: serverNow - performance.now(),
              lastError: null,
            });
          } else {
            set({
              balances: {
                ...get().balances,
                ton: data.balances.ton,
              },
              boost: {
                ...boost,
                tonBoostMultiplier: data.tonBoostMultiplier,
                tonBoostExpiresAt: data.tonBoostExpiresAt,
              },
              battle: { ...get().battle, totalDps: dps },
              lastError: null,
            });
          }
        } catch (e) {
          const msg = e instanceof Error ? e.message : "Boost buy failed";
          set({ lastError: msg });
          throw e;
        }
      },

      syncFromServer: async () => {
        try {
          set({ isSyncing: true, lastError: null });
          const data = await battleApi.getGameState();
          const ownedMages: OwnedMage[] = data.ownedMages.map((m) => {
            const cfg = MAGES.find((c) => c.id === m.id);
            return {
              ...(cfg ?? {
                id: m.id,
                name: m.id,
                type: "wind" as const,
                rarity: "rare" as const,
                atk: 1,
                interval: 4,
                dps: 10,
                priceTon: 0,
                image: "",
                baseDps: 10,
                upgradeCost: 0,
                level: 1,
                emoji: "🌀",
                attackColor: "#34d399",
              }),
              level: m.level,
            };
          });
          const slots = data.equippedSlots as (string | null)[];
          const dps = calcTotalDps(ownedMages, slots, data.boost);
          const bossRespawnAt: Partial<Record<BossLevel, number>> = {};
          for (const [k, v] of Object.entries(data.bossRespawnAt)) {
            if (v != null) bossRespawnAt[Number(k) as BossLevel] = v;
          }
          const ab = data.activeBattle;
          let serverTimeOffsetMs = get().serverTimeOffsetMs;
          if (typeof data.serverNow === "number") {
            serverTimeOffsetMs = applyServerClock(data.serverNow);
          }

          let battlePatch = { ...get().battle, totalDps: dps };
          let battleBossLevel: BossLevel | null = get().battleBossLevel;
          let activeBattleId: number | null = get().activeBattleId;
          let selectedBossLevel = get().selectedBossLevel;
          let battleStartedAtServer: number | null = get().battleStartedAtServer;
          let bossMaxHp = get().bossMaxHp;
          let requiredSec = get().requiredSec;

          if (ab && ab.battleId && ab.totalDps > 0) {
            const startedAtServer = new Date(ab.startedAt).getTime();
            const maxHp = ab.bossMaxHp || BOSSES[ab.bossLevel as BossLevel]?.maxHp || 1;
            const hp =
              ab.bossHpPercent != null
                ? ab.bossHpPercent
                : hpFromServerElapsed(startedAtServer, ab.totalDps, maxHp, serverTimeOffsetMs);
            battlePatch = {
              active: true,
              bossHpPercent: Math.max(0.01, hp),
              heroHp: 100,
              totalDps: ab.totalDps,
              lastRewards: null,
              battleStartedAt: startedAtServer,
            };
            battleBossLevel = ab.bossLevel as BossLevel;
            activeBattleId = ab.battleId;
            selectedBossLevel = ab.bossLevel as BossLevel;
            battleStartedAtServer = startedAtServer;
            bossMaxHp = maxHp;
            requiredSec = ab.requiredSec ?? maxHp / ab.totalDps;
          } else if (!ab && get().battle.active) {
            battlePatch = {
              active: false,
              bossHpPercent: 100,
              heroHp: 100,
              totalDps: dps,
              lastRewards: null,
              battleStartedAt: null,
            };
            battleBossLevel = null;
            activeBattleId = null;
            battleStartedAtServer = null;
          }

          set({
            balances: data.balances,
            ownedMages,
            equippedSlots: slots,
            bossRespawnAt,
            reviveAdProgress: data.reviveAdProgress as Partial<Record<BossLevel, number>>,
            boost: {
              adWatchedCount: data.boost.adWatchedCount,
              dpsMultiplier: data.boost.dpsMultiplier,
              boostExpiresAt: data.boost.boostExpiresAt,
              speedMultiplier: data.boost.speedMultiplier,
              tonBoostMultiplier: data.boost.tonBoostMultiplier,
              tonBoostExpiresAt: data.boost.tonBoostExpiresAt,
            },
            nftInventory: {
              fragments: {
                shadow_dogg: data.nftInventory.fragments.shadow_dogg ?? 0,
                flame_dogg: data.nftInventory.fragments.flame_dogg ?? 0,
                ice_dogg: data.nftInventory.fragments.ice_dogg ?? 0,
              },
              assembled: data.nftInventory.assembled as ("shadow_dogg" | "flame_dogg" | "ice_dogg")[],
            },
            battle: battlePatch,
            battleBossLevel,
            activeBattleId,
            selectedBossLevel,
            serverTimeOffsetMs,
            battleStartedAtServer,
            bossMaxHp,
            requiredSec,
            hasInitializedTonFromBackend: true,
            isSyncing: false,
          });
        } catch (e) {
          set({
            isSyncing: false,
            lastError: e instanceof Error ? e.message : "Sync failed",
          });
        }
      },

      init: () => {
        // Always refresh from server so owned cards never stay empty after failed/partial load
        if (get().view !== "loading") {
          void get().syncFromServer();
          return;
        }
        const { boost, ownedMages, equippedSlots } = get();
        let dpsMultiplier = boost.dpsMultiplier;
        let currentBoost = boost;
        if (boost.boostExpiresAt && Date.now() > boost.boostExpiresAt) {
          dpsMultiplier = 1.0;
          currentBoost = {
            ...boost,
            dpsMultiplier: 1.0,
            boostExpiresAt: null,
            adWatchedCount: 0,
          };
          set({ boost: currentBoost });
        }
        if (currentBoost.tonBoostExpiresAt && Date.now() > currentBoost.tonBoostExpiresAt) {
          currentBoost = {
            ...currentBoost,
            tonBoostMultiplier: 1.0,
            tonBoostExpiresAt: null,
          };
          set({ boost: currentBoost });
        }
        const dps = calcTotalDps(ownedMages, equippedSlots, { ...currentBoost, dpsMultiplier });
        // Wait for models to load before showing home
        const waitForModels = () => {
          if ((window as any).__modelsReady) {
            set({ view: "home", battle: { ...get().battle, totalDps: dps } });
            void get().syncFromServer();
          } else {
            setTimeout(waitForModels, 200);
          }
        };
        // Start preloading models
        import("../components/boss/BossBattleScene").then(m => {
          // Trigger preload by accessing the module
          setTimeout(waitForModels, 100);
        });
        waitForModels();
      },

      clickSlot: (index) => {
        set({ pendingSlotIndex: index });
        get().setView("hero-shop");
      },

      equipMageToSlot: async (mageId) => {
        const { pendingSlotIndex, equippedSlots, ownedMages, boost } = get();
        if (pendingSlotIndex === null) return;
        if (pendingSlotIndex < 0 || pendingSlotIndex > 4) return;
        if (!ownedMages.find((m) => m.id === mageId)) return;
        const newSlots = equippedSlots.map((id) =>
          id === mageId ? null : id,
        ) as (string | null)[];
        newSlots[pendingSlotIndex] = mageId;
        try {
          set({ lastError: null });
          await battleApi.setLoadout(newSlots);
          const dps = calcTotalDps(ownedMages, newSlots, boost);
          set({
            equippedSlots: newSlots,
            pendingSlotIndex: null,
            battle: { ...get().battle, totalDps: dps },
          });
          get().setView("home");
        } catch (e) {
          set({ lastError: e instanceof Error ? e.message : "Loadout failed" });
        }
      },

      buyMage: async (mageId) => {
        try {
          set({ lastError: null });
          const res = await battleApi.buyMage(mageId);
          const cfg = MAGES.find((m) => m.id === mageId);
          if (!cfg) return;
          const { ownedMages, equippedSlots, boost } = get();
          if (ownedMages.find((m) => m.id === mageId)) return;
          const newOwned = [...ownedMages, { ...cfg, level: res.level }];
          const dps = calcTotalDps(newOwned, equippedSlots, boost);
          set({
            ownedMages: newOwned,
            balances: { ...get().balances, ton: res.balances.ton },
            battle: { ...get().battle, totalDps: dps },
          });
        } catch (e) {
          set({ lastError: e instanceof Error ? e.message : "Buy failed" });
        }
      },

      setTonBalance: (ton) => {
        set({ balances: { ...get().balances, ton } });
      },

      setTonyxBalance: (tonyx) => {
        set({ balances: { ...get().balances, tonyx } });
      },

      markTonInitialized: () => {
        set({ hasInitializedTonFromBackend: true });
      },

      reviveBossWithTon: async (level) => {
        try {
          set({ lastError: null });
          const res = await battleApi.revive(level, "ton");
          const newRespawnAt = { ...get().bossRespawnAt };
          delete newRespawnAt[level];
          if (res.balances && typeof res.balances.ton === "number") {
            set({
              balances: { ...get().balances, ton: res.balances.ton },
              bossRespawnAt: newRespawnAt,
            });
          } else {
            const costMap: Record<number, number> = { 1: 0.1, 2: 0.25, 3: 0.5, 4: 1.0, 5: 2.5 };
            const cost = res.deductedTon ?? costMap[level] ?? 0;
            const ton = Math.max(0, Math.round((get().balances.ton - cost) * 1e6) / 1e6);
            set({ balances: { ...get().balances, ton }, bossRespawnAt: newRespawnAt });
          }
          try {
            window.dispatchEvent(new CustomEvent("tonyx-balance-changed", { detail: { ton: get().balances.ton } }));
          } catch { /* ignore */ }
        } catch (e) {
          set({ lastError: e instanceof Error ? e.message : "Revive failed" });
        }
      },

      watchAdForRevive: async (level) => {
        try {
          set({ lastError: null });
          const res = await battleApi.revive(level, "ad");
          if (res.revived) {
            const newRespawnAt = { ...get().bossRespawnAt };
            delete newRespawnAt[level];
            const newProgress = { ...get().reviveAdProgress };
            delete newProgress[level];
            set({ bossRespawnAt: newRespawnAt, reviveAdProgress: newProgress });
          } else {
            set({
              reviveAdProgress: {
                ...get().reviveAdProgress,
                [level]: res.reviveAdsWatched ?? 0,
              },
            });
          }
        } catch (e) {
          set({ lastError: e instanceof Error ? e.message : "Revive ad failed" });
        }
      },

      bumpConfigVersion: () => set((s) => ({ configVersion: s.configVersion + 1 })),
    }),
    {
      name: "tonyx-game-state-v3",
      storage: createJSONStorage(() => localStorage),
      partialize: (state) => ({
        selectedBossLevel: state.selectedBossLevel,
        battleBossLevel: state.battleBossLevel,
        activeBattleId: state.activeBattleId,
        battle: state.battle,
        battleStartedAtServer: state.battleStartedAtServer,
        bossMaxHp: state.bossMaxHp,
        requiredSec: state.requiredSec,
        // offset re-synced on next server response
        serverTimeOffsetMs: state.serverTimeOffsetMs,
      }),
    },
  ),
);
