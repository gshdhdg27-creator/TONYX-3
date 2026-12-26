/** Server-authoritative battle API. All economy mutations go through here. */

export type ChestReward = {
  type: "ton" | "tonyx" | "nft_fragment" | "nft_full" | "boss_key";
  amount?: number;
  nftId?: string;
  fragmentNftId?: string;
  bossLevel?: number;
};

export type ActiveBattleInfo = {
  battleId: number;
  bossLevel: number;
  totalDps: number;
  bossMaxHp: number;
  startedAt: string;
  bossHpPercent?: number;
  canClaim?: boolean;
  requiredSec?: number;
};

export type GameStateResponse = {
  balances: { ton: number; tonyx: number };
  ownedMages: { id: string; level: number }[];
  equippedSlots: (string | null)[];
  bossRespawnAt: Record<number, number | null>;
  reviveAdProgress: Record<number, number>;
  boost: {
    adWatchedCount: number;
    dpsMultiplier: number;
    boostExpiresAt: number | null;
    tonBoostMultiplier: number;
    tonBoostExpiresAt: number | null;
    speedMultiplier: number;
  };
  nftInventory: {
    fragments: Record<string, number>;
    assembled: string[];
  };
  activeBattle?: ActiveBattleInfo | null;
  /** Unix ms from server clock — client must anchor to this */
  serverNow?: number;
};

export type StartBattleResponse = {
  battleId: number;
  bossLevel: number;
  totalDps: number;
  bossMaxHp: number;
  startedAt: string;
  serverNow?: number;
  requiredSec?: number;
};

export type BattleProgressResponse = {
  active: boolean;
  battleId?: number;
  bossLevel?: number;
  totalDps?: number;
  bossMaxHp?: number;
  startedAt?: string;
  bossHpPercent?: number;
  canClaim?: boolean;
  requiredSec?: number;
  elapsedSec?: number;
  remainingSec?: number;
  serverNow: number;
  expired?: boolean;
};

export type ClaimBattleResponse = {
  rewards: ChestReward[];
  balances: { ton: number; tonyx: number };
  nftInventory: {
    fragments: Record<string, number>;
    assembled: string[];
  };
  bossRespawnAt: number;
};

async function api<T>(path: string, options?: RequestInit): Promise<T> {
  const res = await fetch(path, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(options?.headers ?? {}),
    },
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg = (data as { error?: string })?.error ?? `HTTP ${res.status}`;
    throw new Error(msg);
  }
  return data as T;
}

export const battleApi = {
  getGameState: () => api<GameStateResponse>("/api/mini/battle/game-state"),

  /** Server-clock HP — never use client Date for kill timing */
  progress: () => api<BattleProgressResponse>("/api/mini/battle/progress"),

  start: (bossLevel: number) =>
    api<StartBattleResponse>("/api/mini/battle/start", {
      method: "POST",
      body: JSON.stringify({ bossLevel }),
    }),

  claim: (battleId: number) =>
    api<ClaimBattleResponse>("/api/mini/battle/claim", {
      method: "POST",
      body: JSON.stringify({ battleId }),
    }),

  revive: (bossLevel: number, method: "ton" | "ad") =>
    api<{
      ok: boolean;
      method: string;
      balances?: { ton: number };
      deductedTon?: number;
      bossRespawnAt: number | null;
      revived?: boolean;
      reviveAdsWatched?: number;
      adsRequired?: number;
    }>("/api/mini/battle/revive", {
      method: "POST",
      body: JSON.stringify({ bossLevel, method }),
    }),

  buyMage: (mageId: string) =>
    api<{ ok: boolean; mageId: string; level: number; balances: { ton: number } }>(
      "/api/mini/battle/mage/buy",
      {
        method: "POST",
        body: JSON.stringify({ mageId }),
      },
    ),

  upgradeMage: (mageId: string) =>
    api<{ ok: boolean; mageId: string; level: number; balances: { tonyx: number } }>(
      "/api/mini/battle/mage/upgrade",
      {
        method: "POST",
        body: JSON.stringify({ mageId }),
      },
    ),

  buyBoost: (tier: 1 | 2 | 3 | 4) =>
    api<{
      ok: boolean;
      tier: number;
      label: string;
      tonBoostMultiplier: number;
      tonBoostExpiresAt: number;
      balances: { ton: number };
      totalDps?: number;
      activeBattle?: {
        battleId: number;
        bossLevel: number;
        totalDps: number;
        bossMaxHp: number;
        startedAt: string;
        bossHpPercent: number;
        requiredSec: number;
      } | null;
    }>("/api/mini/battle/boost/buy", {
      method: "POST",
      body: JSON.stringify({ tier }),
    }),

  setLoadout: (equippedSlots: (string | null)[]) =>
    api<{ ok: boolean; equippedSlots: (string | null)[] }>("/api/mini/battle/loadout", {
      method: "POST",
      body: JSON.stringify({ equippedSlots }),
    }),
};
