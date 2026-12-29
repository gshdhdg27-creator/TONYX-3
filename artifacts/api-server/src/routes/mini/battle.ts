import { Router, type IRouter, type Request, type Response } from "express";
import { db } from "@workspace/db";
import {
  usersTable,
  miniUserMagesTable,
  miniUserLoadoutTable,
  miniUserBossStateTable,
  miniBattlesTable,
  miniNftInventoryTable,
  miniUserBattleBoostsTable,
  miniUserBossKeysTable,
} from "@workspace/db/schema";
import { eq, and } from "drizzle-orm";
import {
  BOSSES,
  BOSS_REVIVE_COST,
  BOSS_RESPAWN_MS,
  BATTLE_MAX_AGE_MS,
  KILL_TIME_TOLERANCE,
  getMageDps,
  getMageById,
  getUpgradeCost,
  MAX_MAGE_LEVEL,
  NFT_IDS,
  NFT_FULL_DROP_CHANCE,
  NFT_FRAGMENT_DROP_CHANCE,
  NFT_FRAGMENTS_NEEDED,
  STARTER_MAGE_ID,
  type BossLevel,
} from "../../lib/game-constants.js";

const router: IRouter = Router();

function getTelegramId(res: Response): string | null {
  return (res.locals as Record<string, unknown>)["verifiedTelegramId"] as string | null;
}

function isBossLevel(n: number): n is BossLevel {
  return n === 1 || n === 2 || n === 3 || n === 4 || n === 5;
}

async function ensureGameProfile(telegramId: string) {
  const existingMages = await db.select().from(miniUserMagesTable).where(eq(miniUserMagesTable.telegramId, telegramId));
  if (existingMages.length === 0) {
    await db.insert(miniUserMagesTable).values({ telegramId, mageId: STARTER_MAGE_ID, level: 1 });
  }
  const loadout = await db.select().from(miniUserLoadoutTable).where(eq(miniUserLoadoutTable.telegramId, telegramId)).then((r) => r[0] ?? null);
  if (!loadout) {
    await db.insert(miniUserLoadoutTable).values({ telegramId, equippedSlots: [STARTER_MAGE_ID, null, null, null, null] });
  }
  const boosts = await db.select().from(miniUserBattleBoostsTable).where(eq(miniUserBattleBoostsTable.telegramId, telegramId)).then((r) => r[0] ?? null);
  if (!boosts) {
    await db.insert(miniUserBattleBoostsTable).values({ telegramId });
  }
  const nft = await db.select().from(miniNftInventoryTable).where(eq(miniNftInventoryTable.telegramId, telegramId)).then((r) => r[0] ?? null);
  if (!nft) {
    await db.insert(miniNftInventoryTable).values({ telegramId });
  }
}

async function calcServerDps(telegramId: string): Promise<number> {
  const [loadout, mages, boostRow] = await Promise.all([
    db.select().from(miniUserLoadoutTable).where(eq(miniUserLoadoutTable.telegramId, telegramId)).then((r) => r[0] ?? null),
    db.select().from(miniUserMagesTable).where(eq(miniUserMagesTable.telegramId, telegramId)),
    db.select().from(miniUserBattleBoostsTable).where(eq(miniUserBattleBoostsTable.telegramId, telegramId)).then((r) => r[0] ?? null),
  ]);
  const slots = (loadout?.equippedSlots ?? [null, null, null, null, null]) as (string | null)[];
  const equippedIds = slots.filter(Boolean) as string[];
  let rawDps = 0;
  for (const mageId of equippedIds) {
    const owned = mages.find((m) => m.mageId === mageId);
    const cfg = getMageById(mageId);
    if (!owned || !cfg) continue;
    rawDps += getMageDps(cfg.baseDps, owned.level);
  }
  const now = Date.now();
  let mult = 1;
  if (boostRow) {
    const dpsMult = Number(boostRow.dpsMultiplier ?? 1);
    const tonMult = Number(boostRow.tonBoostMultiplier ?? 1);
    const speedMult = Number(boostRow.speedMultiplier ?? 1);
    if (boostRow.boostExpiresAt && boostRow.boostExpiresAt.getTime() > now) mult *= dpsMult;
    if (boostRow.tonBoostExpiresAt && boostRow.tonBoostExpiresAt.getTime() > now) mult *= tonMult;
    mult *= speedMult;
  }
  return rawDps * mult;
}

router.get("/game-state", async (_req: Request, res: Response) => {
  try {
    const telegramId = getTelegramId(res);
    if (!telegramId) { res.status(401).json({ error: "Unauthorized" }); return; }
    await ensureGameProfile(telegramId);
    const [user, mages, loadout, bossStates, boosts, nft, keys, activeBattles] = await Promise.all([
      db.select().from(usersTable).where(eq(usersTable.telegramId, telegramId)).then((r) => r[0] ?? null),
      db.select().from(miniUserMagesTable).where(eq(miniUserMagesTable.telegramId, telegramId)),
      db.select().from(miniUserLoadoutTable).where(eq(miniUserLoadoutTable.telegramId, telegramId)).then((r) => r[0] ?? null),
      db.select().from(miniUserBossStateTable).where(eq(miniUserBossStateTable.telegramId, telegramId)),
      db.select().from(miniUserBattleBoostsTable).where(eq(miniUserBattleBoostsTable.telegramId, telegramId)).then((r) => r[0] ?? null),
      db.select().from(miniNftInventoryTable).where(eq(miniNftInventoryTable.telegramId, telegramId)).then((r) => r[0] ?? null),
      db.select().from(miniUserBossKeysTable).where(eq(miniUserBossKeysTable.telegramId, telegramId)),
      db.select().from(miniBattlesTable).where(and(eq(miniBattlesTable.telegramId, telegramId), eq(miniBattlesTable.status, "active"))),
    ]);
    if (!user) { res.status(404).json({ error: "User not found" }); return; }
    const bossRespawnAt: Record<number, number | null> = {};
    const reviveAdProgress: Record<number, number> = {};
    for (const s of bossStates) {
      bossRespawnAt[s.bossLevel] = s.respawnAt ? s.respawnAt.getTime() : null;
      reviveAdProgress[s.bossLevel] = s.reviveAdsWatched;
    }

    const serverNow = Date.now();
    let activeBattle: null | {
      battleId: number;
      bossLevel: number;
      totalDps: number;
      bossMaxHp: number;
      startedAt: string;
      bossHpPercent: number;
      canClaim: boolean;
      requiredSec: number;
    } = null;
    // Sync DPS if boost expired while fight still active
    await reconcileActiveBattleDps(telegramId);
    const activeBattles2 = await db
      .select()
      .from(miniBattlesTable)
      .where(and(eq(miniBattlesTable.telegramId, telegramId), eq(miniBattlesTable.status, "active")));
    const ab = activeBattles2
      .slice()
      .sort((a, b) => b.startedAt.getTime() - a.startedAt.getTime())[0];
    if (ab) {
      const age = serverNow - ab.startedAt.getTime();
      if (age > BATTLE_MAX_AGE_MS) {
        await db.update(miniBattlesTable).set({ status: "expired", expiredAt: new Date() }).where(eq(miniBattlesTable.id, ab.id));
      } else {
        const bl = ab.bossLevel as BossLevel;
        const boss = BOSSES[bl];
        const totalDps = Number(ab.totalDpsSnapshot);
        const requiredSec = totalDps > 0 ? boss.maxHp / totalDps : Infinity;
        const elapsedSec = age / 1000;
        const bossHpPercent = Math.max(0, Math.min(100, 100 - (elapsedSec / requiredSec) * 100));
        const minSec = requiredSec * (1 - KILL_TIME_TOLERANCE);
        activeBattle = {
          battleId: ab.id,
          bossLevel: bl,
          totalDps,
          bossMaxHp: boss.maxHp,
          startedAt: ab.startedAt.toISOString(),
          bossHpPercent,
          canClaim: elapsedSec >= minSec,
          requiredSec,
        };
      }
    }

    res.json({
      balances: { ton: Number(user.ton), tonyx: user.tonyxCoins },
      ownedMages: mages.map((m) => ({ id: m.mageId, level: m.level })),
      equippedSlots: loadout?.equippedSlots ?? [null, null, null, null, null],
      bossRespawnAt,
      reviveAdProgress,
      bossKeys: Object.fromEntries(keys.map((k) => [k.bossLevel, k.keysCount])),
      boost: {
        adWatchedCount: boosts?.adWatchedCount ?? 0,
        dpsMultiplier: Number(boosts?.dpsMultiplier ?? 1),
        boostExpiresAt: boosts?.boostExpiresAt?.getTime() ?? null,
        tonBoostMultiplier: Number(boosts?.tonBoostMultiplier ?? 1),
        tonBoostExpiresAt: boosts?.tonBoostExpiresAt?.getTime() ?? null,
        speedMultiplier: Number(boosts?.speedMultiplier ?? 1),
      },
      nftInventory: { fragments: nft?.fragments ?? {}, assembled: nft?.assembled ?? [] },
      activeBattle,
      serverNow,
    });
  } catch (err) {
    console.error("[battle/game-state]", err);
    res.status(500).json({ error: "Internal server error" });
  }
});
  }
});

router.post("/start", async (req: Request, res: Response) => {
  try {
    const telegramId = getTelegramId(res);
    if (!telegramId) { res.status(401).json({ error: "Unauthorized" }); return; }
    const bossLevel = Number(req.body?.bossLevel);
    if (!isBossLevel(bossLevel)) { res.status(400).json({ error: "Invalid bossLevel" }); return; }
    await ensureGameProfile(telegramId);
    const bossState = await db.select().from(miniUserBossStateTable).where(and(eq(miniUserBossStateTable.telegramId, telegramId), eq(miniUserBossStateTable.bossLevel, bossLevel))).then((r) => r[0] ?? null);
    if (bossState?.respawnAt && bossState.respawnAt.getTime() > Date.now()) {
      res.status(400).json({ error: "Boss is dead", respawnAt: bossState.respawnAt.getTime() });
      return;
    }
    await db.update(miniBattlesTable).set({ status: "expired", expiredAt: new Date() }).where(and(eq(miniBattlesTable.telegramId, telegramId), eq(miniBattlesTable.status, "active")));
    const loadout = await db.select().from(miniUserLoadoutTable).where(eq(miniUserLoadoutTable.telegramId, telegramId)).then((r) => r[0] ?? null);
    const slots = (loadout?.equippedSlots ?? [null, null, null, null, null]) as (string | null)[];
    const equippedMageIds = slots.filter(Boolean) as string[];
    if (equippedMageIds.length === 0) { res.status(400).json({ error: "No mages equipped" }); return; }
    const totalDps = await calcServerDps(telegramId);
    if (totalDps <= 0) { res.status(400).json({ error: "DPS is zero" }); return; }
    const [battle] = await db.insert(miniBattlesTable).values({ telegramId, bossLevel, equippedMageIds, totalDpsSnapshot: String(totalDps), status: "active" }).returning();
    res.json({
      battleId: battle.id,
      bossLevel,
      totalDps,
      bossMaxHp: BOSSES[bossLevel].maxHp,
      startedAt: battle.startedAt.toISOString(),
      serverNow: Date.now(),
      requiredSec: totalDps > 0 ? BOSSES[bossLevel].maxHp / totalDps : 0,
    });
  } catch (err) {
    console.error("[battle/start]", err);
    res.status(500).json({ error: "Internal server error" });
  }
});
  }
});

router.post("/claim", async (req: Request, res: Response) => {
  try {
    const telegramId = getTelegramId(res);
    if (!telegramId) { res.status(401).json({ error: "Unauthorized" }); return; }
    const battleId = Number(req.body?.battleId);
    if (!Number.isFinite(battleId)) { res.status(400).json({ error: "Invalid battleId" }); return; }
    const battle = await db.select().from(miniBattlesTable).where(and(eq(miniBattlesTable.id, battleId), eq(miniBattlesTable.telegramId, telegramId))).then((r) => r[0] ?? null);
    if (!battle) { res.status(404).json({ error: "Battle not found" }); return; }
    if (battle.status === "claimed") { res.status(400).json({ error: "Already claimed", rewards: battle.rewards }); return; }
    if (battle.status === "expired") { res.status(400).json({ error: "Battle expired" }); return; }
    // If boost expired mid-fight, roll DPS back before kill-time check
    await reconcileActiveBattleDps(telegramId);
    const battleFresh = await db.select().from(miniBattlesTable).where(and(eq(miniBattlesTable.id, battleId), eq(miniBattlesTable.telegramId, telegramId))).then((r) => r[0] ?? null);
    if (!battleFresh || battleFresh.status !== "active") {
      res.status(400).json({ error: "Battle not active" });
      return;
    }
    const battle2 = battleFresh;
    const now = Date.now();
    const elapsedMs = now - battle2.startedAt.getTime();
    if (elapsedMs > BATTLE_MAX_AGE_MS) {
      await db.update(miniBattlesTable).set({ status: "expired", expiredAt: new Date() }).where(eq(miniBattlesTable.id, battleId));
      res.status(400).json({ error: "Battle expired (too old)" });
      return;
    }
    const bossLevel = battle2.bossLevel as BossLevel;
    const boss = BOSSES[bossLevel];
    const totalDps = Number(battle2.totalDpsSnapshot);
    const requiredSec = totalDps > 0 ? boss.maxHp / totalDps : Infinity;
    const minSec = requiredSec * (1 - KILL_TIME_TOLERANCE);
    if (elapsedMs / 1000 < minSec) {
      res.status(400).json({
        error: "Too early to claim",
        requiredSec: Math.ceil(minSec),
        elapsedSec: Math.floor(elapsedMs / 1000),
        serverNow: now,
        remainingSec: Math.ceil(minSec - elapsedMs / 1000),
      });
      return;
    }
    // Boss kill reward = case key only (no TON / TONYX / NFT)
    const rewards: Array<{ type: "boss_key"; amount?: number; bossLevel?: number }> = [
      { type: "boss_key", amount: 1, bossLevel },
    ];
    const user = await db.select().from(usersTable).where(eq(usersTable.telegramId, telegramId)).then((r) => r[0] ?? null);
    if (!user) { res.status(404).json({ error: "User not found" }); return; }
    const newTon = Number(user.ton);
    const newTonyx = user.tonyxCoins;
    let nftRow = await db.select().from(miniNftInventoryTable).where(eq(miniNftInventoryTable.telegramId, telegramId)).then((r) => r[0] ?? null);
    if (!nftRow) {
      await db.insert(miniNftInventoryTable).values({ telegramId });
      nftRow = await db.select().from(miniNftInventoryTable).where(eq(miniNftInventoryTable.telegramId, telegramId)).then((r) => r[0]!);
    }
    const fragments = { ...(nftRow.fragments as Record<string, number>) };
    const assembled = [...(nftRow.assembled as string[])];
    const respawnAt = new Date(now + BOSS_RESPAWN_MS);
    const existingBoss = await db.select().from(miniUserBossStateTable).where(and(eq(miniUserBossStateTable.telegramId, telegramId), eq(miniUserBossStateTable.bossLevel, bossLevel))).then((r) => r[0] ?? null);
    if (existingBoss) {
      await db.update(miniUserBossStateTable).set({ respawnAt, reviveAdsWatched: 0, updatedAt: new Date() }).where(eq(miniUserBossStateTable.id, existingBoss.id));
    } else {
      await db.insert(miniUserBossStateTable).values({ telegramId, bossLevel, respawnAt, reviveAdsWatched: 0 });
    }
    const existingKey = await db.select().from(miniUserBossKeysTable).where(and(eq(miniUserBossKeysTable.telegramId, telegramId), eq(miniUserBossKeysTable.bossLevel, bossLevel))).then((r) => r[0] ?? null);
    let newKeysCount = 1;
    if (existingKey) {
      newKeysCount = existingKey.keysCount + 1;
      await db.update(miniUserBossKeysTable).set({ keysCount: newKeysCount, updatedAt: new Date() }).where(eq(miniUserBossKeysTable.id, existingKey.id));
    } else {
      await db.insert(miniUserBossKeysTable).values({ telegramId, bossLevel, keysCount: 1 });
    }
    await db.update(miniBattlesTable).set({ status: "claimed", rewards, claimedAt: new Date() }).where(eq(miniBattlesTable.id, battleId));
    res.json({ rewards, balances: { ton: newTon, tonyx: newTonyx }, nftInventory: { fragments, assembled }, bossRespawnAt: respawnAt.getTime(), bossKeyAwarded: 1, bossKeysCount: newKeysCount });
  } catch (err) {
    console.error("[battle/claim]", err);
    res.status(500).json({ error: "Internal server error" });
  }
});
  }
});

const BATTLE_BOOST_TIERS: Record<number, { costTon: number; multiplier: number; label: string }> = {
  1: { costTon: 0.1, multiplier: 1.5, label: "+50%" },
  2: { costTon: 0.5, multiplier: 2.0, label: "+100%" },
  3: { costTon: 2.5, multiplier: 3.5, label: "+250%" },
  4: { costTon: 10, multiplier: 6.0, label: "+500%" },
};
const BOOST_DURATION_MS = 24 * 60 * 60 * 1000;

/**
 * If user has an active boss fight, apply new DPS without resetting HP:
 * keep damage already dealt, retarget startedAt so remaining HP drains at new rate.
 * When DPS drops (boost expired), account for boosted period until expireTime if provided.
 */
async function applyDpsToActiveBattle(
  telegramId: string,
  newDps: number,
  opts?: { boostEndedAt?: number | null },
) {
  if (newDps <= 0) return null;
  const rows = await db
    .select()
    .from(miniBattlesTable)
    .where(and(eq(miniBattlesTable.telegramId, telegramId), eq(miniBattlesTable.status, "active")));
  const ab = rows.slice().sort((a, b) => b.startedAt.getTime() - a.startedAt.getTime())[0];
  if (!ab) return null;
  const bl = ab.bossLevel as BossLevel;
  const boss = BOSSES[bl];
  if (!boss) return null;
  const now = Date.now();
  const startedMs = ab.startedAt.getTime();
  const oldDps = Number(ab.totalDpsSnapshot);
  let damageDone: number;
  const endAt = opts?.boostEndedAt ?? null;
  if (
    endAt != null &&
    oldDps > newDps &&
    endAt > startedMs &&
    endAt < now
  ) {
    // Boosted DPS until expiry, then base DPS
    const boostSec = Math.max(0, (endAt - startedMs) / 1000);
    const baseSec = Math.max(0, (now - endAt) / 1000);
    damageDone = Math.min(boss.maxHp, Math.max(0, oldDps * boostSec + newDps * baseSec));
  } else {
    const elapsedSec = Math.max(0, (now - startedMs) / 1000);
    damageDone = Math.min(boss.maxHp, Math.max(0, oldDps * elapsedSec));
  }
  const remaining = Math.max(0, boss.maxHp - damageDone);
  const newElapsedSec = damageDone / newDps;
  const newStartedAt = new Date(now - newElapsedSec * 1000);
  await db
    .update(miniBattlesTable)
    .set({ totalDpsSnapshot: String(newDps), startedAt: newStartedAt })
    .where(eq(miniBattlesTable.id, ab.id));
  const requiredSec = boss.maxHp / newDps;
  const bossHpPercent = Math.max(0, Math.min(100, (remaining / boss.maxHp) * 100));
  return {
    battleId: ab.id,
    bossLevel: bl,
    totalDps: newDps,
    bossMaxHp: boss.maxHp,
    startedAt: newStartedAt.toISOString(),
    bossHpPercent,
    requiredSec,
  };
}

/** When boost expires mid-fight, snap DPS back to live (base) rate without HP jump. */
async function reconcileActiveBattleDps(telegramId: string) {
  const liveDps = await calcServerDps(telegramId);
  const rows = await db
    .select()
    .from(miniBattlesTable)
    .where(and(eq(miniBattlesTable.telegramId, telegramId), eq(miniBattlesTable.status, "active")));
  const ab = rows.slice().sort((a, b) => b.startedAt.getTime() - a.startedAt.getTime())[0];
  if (!ab) return null;
  const oldDps = Number(ab.totalDpsSnapshot);
  if (!(liveDps > 0) || Math.abs(oldDps - liveDps) < 1e-6) {
    return null; // already in sync
  }
  const boostRow = await db
    .select()
    .from(miniUserBattleBoostsTable)
    .where(eq(miniUserBattleBoostsTable.telegramId, telegramId))
    .then((r) => r[0] ?? null);
  const now = Date.now();
  const startedMs = ab.startedAt.getTime();
  // Latest boost end that falls inside this battle (for piecewise damage)
  const ends: number[] = [];
  if (boostRow?.boostExpiresAt) {
    const t = boostRow.boostExpiresAt.getTime();
    if (t > startedMs && t <= now) ends.push(t);
  }
  if (boostRow?.tonBoostExpiresAt) {
    const t = boostRow.tonBoostExpiresAt.getTime();
    if (t > startedMs && t <= now) ends.push(t);
  }
  const boostEndedAt = ends.length ? Math.max(...ends) : null;
  return applyDpsToActiveBattle(telegramId, liveDps, { boostEndedAt });
}

router.post("/boost/buy", async (req: Request, res: Response) => {
  try {
    const telegramId = getTelegramId(res);
    if (!telegramId) { res.status(401).json({ error: "Unauthorized" }); return; }
    const tier = Number(req.body?.tier);
    const pkg = BATTLE_BOOST_TIERS[tier];
    if (!pkg) { res.status(400).json({ error: "Unknown boost tier. Use 1, 2, 3 or 4." }); return; }
    await ensureGameProfile(telegramId);
    const user = await db.select().from(usersTable).where(eq(usersTable.telegramId, telegramId)).then((r) => r[0] ?? null);
    if (!user) { res.status(404).json({ error: "User not found" }); return; }
    const userTon = Number(user.ton);
    if (userTon < pkg.costTon) { res.status(400).json({ error: "Not enough TON", need: pkg.costTon, have: userTon }); return; }
    const boostRow = await db.select().from(miniUserBattleBoostsTable).where(eq(miniUserBattleBoostsTable.telegramId, telegramId)).then((r) => r[0] ?? null);
    const now = Date.now();
    const currentMult = Number(boostRow?.tonBoostMultiplier ?? 1);
    const currentExp = boostRow?.tonBoostExpiresAt?.getTime() ?? 0;
    if (currentExp > now && currentMult >= pkg.multiplier) {
      res.status(400).json({ error: "This boost (or stronger) is already active", tonBoostMultiplier: currentMult, tonBoostExpiresAt: currentExp });
      return;
    }
    const newTon = Math.round((userTon - pkg.costTon) * 1e6) / 1e6;
    const expiresAt = new Date(now + BOOST_DURATION_MS);
    await Promise.all([
      db.update(usersTable).set({ ton: String(newTon), updatedAt: new Date() }).where(eq(usersTable.telegramId, telegramId)),
      db.update(miniUserBattleBoostsTable).set({ tonBoostMultiplier: String(pkg.multiplier), tonBoostExpiresAt: expiresAt, updatedAt: new Date() }).where(eq(miniUserBattleBoostsTable.telegramId, telegramId)),
    ]);
    // Mid-fight: update battle DPS snapshot so boost actually applies (keep current HP)
    const newDps = await calcServerDps(telegramId);
    const activeBattle = await applyDpsToActiveBattle(telegramId, newDps);
    res.json({
      ok: true,
      tier,
      label: pkg.label,
      tonBoostMultiplier: pkg.multiplier,
      tonBoostExpiresAt: expiresAt.getTime(),
      balances: { ton: newTon },
      totalDps: newDps,
      activeBattle: activeBattle ?? null,
    });
  } catch (err) {
    console.error("[battle/boost/buy]", err);
    res.status(500).json({ error: "Internal server error" });
  }
});
  }
});


router.post("/revive", async (req: Request, res: Response) => {
  try {
    const telegramId = getTelegramId(res);
    if (!telegramId) { res.status(401).json({ error: "Unauthorized" }); return; }
    const bossLevel = Number(req.body?.bossLevel);
    const method = req.body?.method as "ton" | "ad";
    if (!isBossLevel(bossLevel)) { res.status(400).json({ error: "Invalid bossLevel" }); return; }
    if (method !== "ton" && method !== "ad") { res.status(400).json({ error: "method must be ton or ad" }); return; }
    const cost = BOSS_REVIVE_COST[bossLevel];
    const bossState = await db.select().from(miniUserBossStateTable).where(and(eq(miniUserBossStateTable.telegramId, telegramId), eq(miniUserBossStateTable.bossLevel, bossLevel))).then((r) => r[0] ?? null);
    if (!bossState?.respawnAt || bossState.respawnAt.getTime() <= Date.now()) {
      res.status(400).json({ error: "Boss is already alive" });
      return;
    }
    if (method === "ton") {
      const costTon = Number(cost?.ton ?? 0);
      if (!(costTon > 0)) { res.status(400).json({ error: "Invalid revive cost" }); return; }
      const user = await db.select().from(usersTable).where(eq(usersTable.telegramId, telegramId)).then((r) => r[0] ?? null);
      if (!user) { res.status(404).json({ error: "User not found" }); return; }
      const userTon = Number(user.ton);
      if (!(userTon >= costTon)) { res.status(400).json({ error: "Not enough TON", need: costTon, have: userTon }); return; }
      const newTon = Math.round((userTon - costTon) * 1e6) / 1e6;
      await db.update(usersTable).set({ ton: String(newTon), updatedAt: new Date() }).where(eq(usersTable.telegramId, telegramId));
      await db.update(miniUserBossStateTable).set({ respawnAt: null, reviveAdsWatched: 0, updatedAt: new Date() }).where(eq(miniUserBossStateTable.id, bossState.id));
      // Re-read authoritative balance after write
      const refreshed = await db.select().from(usersTable).where(eq(usersTable.telegramId, telegramId)).then((r) => r[0] ?? null);
      const finalTon = refreshed ? Number(refreshed.ton) : newTon;
      res.json({ ok: true, method: "ton", balances: { ton: finalTon }, deductedTon: costTon, bossRespawnAt: null });
      return;
    }
    if (cost.ads === null) { res.status(400).json({ error: "This boss can only be revived with TON" }); return; }
    const newAds = (bossState.reviveAdsWatched ?? 0) + 1;
    if (newAds >= cost.ads) {
      await db.update(miniUserBossStateTable).set({ respawnAt: null, reviveAdsWatched: 0, updatedAt: new Date() }).where(eq(miniUserBossStateTable.id, bossState.id));
      res.json({ ok: true, method: "ad", revived: true, reviveAdsWatched: 0, bossRespawnAt: null });
    } else {
      await db.update(miniUserBossStateTable).set({ reviveAdsWatched: newAds, updatedAt: new Date() }).where(eq(miniUserBossStateTable.id, bossState.id));
      res.json({ ok: true, method: "ad", revived: false, reviveAdsWatched: newAds, adsRequired: cost.ads, bossRespawnAt: bossState.respawnAt.getTime() });
    }
  } catch (err) {
    console.error("[battle/revive]", err);
    res.status(500).json({ error: "Internal server error" });
  }
});
  }
});

router.post("/mage/buy", async (req: Request, res: Response) => {
  try {
    const telegramId = getTelegramId(res);
    if (!telegramId) { res.status(401).json({ error: "Unauthorized" }); return; }
    const mageId = String(req.body?.mageId ?? "");
    const cfg = getMageById(mageId);
    if (!cfg) { res.status(400).json({ error: "Unknown mage" }); return; }
    await ensureGameProfile(telegramId);
    const owned = await db.select().from(miniUserMagesTable).where(and(eq(miniUserMagesTable.telegramId, telegramId), eq(miniUserMagesTable.mageId, mageId))).then((r) => r[0] ?? null);
    if (owned) { res.status(400).json({ error: "Already owned" }); return; }
    const user = await db.select().from(usersTable).where(eq(usersTable.telegramId, telegramId)).then((r) => r[0] ?? null);
    if (!user) { res.status(404).json({ error: "User not found" }); return; }
    const userTon = Number(user.ton);
    if (userTon < cfg.priceTon) { res.status(400).json({ error: "Not enough TON", need: cfg.priceTon, have: userTon }); return; }
    const newTon = Math.round((userTon - cfg.priceTon) * 1e6) / 1e6;
    await Promise.all([
      db.update(usersTable).set({ ton: String(newTon), updatedAt: new Date() }).where(eq(usersTable.telegramId, telegramId)),
      db.insert(miniUserMagesTable).values({ telegramId, mageId, level: 1 }),
    ]);
    res.json({ ok: true, mageId, level: 1, balances: { ton: newTon } });
  } catch (err) {
    console.error("[battle/mage/buy]", err);
    res.status(500).json({ error: "Internal server error" });
  }
});
  }
});

router.post("/mage/upgrade", async (req: Request, res: Response) => {
  try {
    const telegramId = getTelegramId(res);
    if (!telegramId) { res.status(401).json({ error: "Unauthorized" }); return; }
    const mageId = String(req.body?.mageId ?? "");
    const cfg = getMageById(mageId);
    if (!cfg) { res.status(400).json({ error: "Unknown mage" }); return; }
    const owned = await db.select().from(miniUserMagesTable).where(and(eq(miniUserMagesTable.telegramId, telegramId), eq(miniUserMagesTable.mageId, mageId))).then((r) => r[0] ?? null);
    if (!owned) { res.status(400).json({ error: "Mage not owned" }); return; }
    if (owned.level >= MAX_MAGE_LEVEL) { res.status(400).json({ error: "Max level" }); return; }
    const cost = getUpgradeCost(cfg.upgradeCost, owned.level);
    const user = await db.select().from(usersTable).where(eq(usersTable.telegramId, telegramId)).then((r) => r[0] ?? null);
    if (!user) { res.status(404).json({ error: "User not found" }); return; }
    if (user.tonyxCoins < cost) { res.status(400).json({ error: "Not enough TONYX", need: cost, have: user.tonyxCoins }); return; }
    const newLevel = owned.level + 1;
    const newTonyx = user.tonyxCoins - cost;
    await Promise.all([
      db.update(usersTable).set({ tonyxCoins: newTonyx, updatedAt: new Date() }).where(eq(usersTable.telegramId, telegramId)),
      db.update(miniUserMagesTable).set({ level: newLevel }).where(eq(miniUserMagesTable.id, owned.id)),
    ]);
    res.json({ ok: true, mageId, level: newLevel, balances: { tonyx: newTonyx } });
  } catch (err) {
    console.error("[battle/mage/upgrade]", err);
    res.status(500).json({ error: "Internal server error" });
  }
});
  }
});

router.post("/loadout", async (req: Request, res: Response) => {
  try {
    const telegramId = getTelegramId(res);
    if (!telegramId) { res.status(401).json({ error: "Unauthorized" }); return; }
    const slots = req.body?.equippedSlots;
    if (!Array.isArray(slots) || slots.length !== 5) {
      res.status(400).json({ error: "equippedSlots must be array of 5" });
      return;
    }
    const owned = await db.select().from(miniUserMagesTable).where(eq(miniUserMagesTable.telegramId, telegramId));
    const ownedIds = new Set(owned.map((m) => m.mageId));
    const cleaned: (string | null)[] = [];
    for (const s of slots) {
      if (s === null || s === undefined) cleaned.push(null);
      else if (typeof s === "string" && ownedIds.has(s)) cleaned.push(s);
      else { res.status(400).json({ error: `Mage not owned: ${s}` }); return; }
    }
    const nonNull = cleaned.filter(Boolean);
    if (new Set(nonNull).size !== nonNull.length) {
      res.status(400).json({ error: "Duplicate mages in slots" });
      return;
    }
    const existing = await db.select().from(miniUserLoadoutTable).where(eq(miniUserLoadoutTable.telegramId, telegramId)).then((r) => r[0] ?? null);
    if (existing) {
      await db.update(miniUserLoadoutTable).set({ equippedSlots: cleaned, updatedAt: new Date() }).where(eq(miniUserLoadoutTable.id, existing.id));
    } else {
      await db.insert(miniUserLoadoutTable).values({ telegramId, equippedSlots: cleaned });
    }
    res.json({ ok: true, equippedSlots: cleaned });
  } catch (err) {
    console.error("[battle/loadout]", err);
    res.status(500).json({ error: "Internal server error" });
  }
});
  }
});


/** Authoritative HP / canClaim from SERVER clock only — never trust client time */
router.get("/progress", async (_req: Request, res: Response) => {
  try {
    const telegramId = getTelegramId(res);
    if (!telegramId) { res.status(401).json({ error: "Unauthorized" }); return; }
    const serverNow = Date.now();
    const rows = await db
      .select()
      .from(miniBattlesTable)
      .where(and(eq(miniBattlesTable.telegramId, telegramId), eq(miniBattlesTable.status, "active")));
    let ab = rows.slice().sort((a, b) => b.startedAt.getTime() - a.startedAt.getTime())[0];
    if (!ab) {
      res.json({ active: false, serverNow });
      return;
    }
    // Boost may have expired — sync DPS snapshot back to live rate
    await reconcileActiveBattleDps(telegramId);
    const rows2 = await db
      .select()
      .from(miniBattlesTable)
      .where(and(eq(miniBattlesTable.telegramId, telegramId), eq(miniBattlesTable.status, "active")));
    ab = rows2.slice().sort((a, b) => b.startedAt.getTime() - a.startedAt.getTime())[0];
    if (!ab) {
      res.json({ active: false, serverNow });
      return;
    }
    const age = serverNow - ab.startedAt.getTime();
    if (age > BATTLE_MAX_AGE_MS) {
      await db.update(miniBattlesTable).set({ status: "expired", expiredAt: new Date() }).where(eq(miniBattlesTable.id, ab.id));
      res.json({ active: false, serverNow, expired: true });
      return;
    }
    const bl = ab.bossLevel as BossLevel;
    const boss = BOSSES[bl];
    const totalDps = Number(ab.totalDpsSnapshot);
    const requiredSec = totalDps > 0 ? boss.maxHp / totalDps : Infinity;
    const elapsedSec = age / 1000;
    const bossHpPercent = Math.max(0, Math.min(100, 100 - (elapsedSec / requiredSec) * 100));
    const minSec = requiredSec * (1 - KILL_TIME_TOLERANCE);
    res.json({
      active: true,
      battleId: ab.id,
      bossLevel: bl,
      totalDps,
      bossMaxHp: boss.maxHp,
      startedAt: ab.startedAt.toISOString(),
      bossHpPercent,
      canClaim: elapsedSec >= minSec,
      requiredSec,
      elapsedSec,
      remainingSec: Math.max(0, minSec - elapsedSec),
      serverNow,
    });
  } catch (err) {
    console.error("[battle/progress]", err);
    res.status(500).json({ error: "Internal server error" });
  }
});

// Hard reset: completely delete all active battles for this user
router.post("/reset", async (req, res) => {
  try {
    const telegramId = getTelegramId(res);
    if (!telegramId) { res.status(401).json({ error: "Unauthorized" }); return; }
    const deleted = await db.delete(miniBattlesTable)
      .where(and(eq(miniBattlesTable.telegramId, telegramId), eq(miniBattlesTable.status, "active")))
      .returning({ id: miniBattlesTable.id });
    console.log("[battle/reset] deleted", deleted.length, "battles for", telegramId);
    res.json({ ok: true, deleted: deleted.length });
  } catch (err) {
    console.error("[battle/reset]", err);
    res.status(500).json({ error: "Internal server error" });
  }
});

export default router;
