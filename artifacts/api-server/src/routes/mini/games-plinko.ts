import { Router, type IRouter } from "express";
import { db } from "@workspace/db";
import { usersTable } from "@workspace/db/schema";
import { eq } from "drizzle-orm";
import { isGameEnabled, GAME_DISABLED_MESSAGE } from "../../lib/game-config.js";
import { randomBytes } from "crypto";

const router: IRouter = Router();
const MIN_STAKE = 0.1;
const MIN_ROWS = 8;
const MAX_ROWS = 16;
const MAX_BATCH = 50;

function buildTable(rows: number, risk: "low" | "med" | "high"): number[] {
  const TABLES: Record<string, Record<number, number[]>> = {
    low: {
      8:  [1.8, 1.3, 1.1, 0.9, 0.5, 0.9, 1.1, 1.3, 1.8],
      9:  [2.0, 1.4, 1.1, 0.9, 0.6, 0.6, 0.9, 1.1, 1.4, 2.0],
      10: [2.2, 1.5, 1.2, 0.95, 0.7, 0.45, 0.7, 0.95, 1.2, 1.5, 2.2],
      11: [2.5, 1.6, 1.2, 1.0, 0.75, 0.5, 0.5, 0.75, 1.0, 1.2, 1.6, 2.5],
      12: [2.8, 1.7, 1.3, 1.0, 0.8, 0.55, 0.4, 0.55, 0.8, 1.0, 1.3, 1.7, 2.8],
      13: [3.2, 1.9, 1.35, 1.05, 0.85, 0.6, 0.45, 0.45, 0.6, 0.85, 1.05, 1.35, 1.9, 3.2],
      14: [3.6, 2.1, 1.4, 1.1, 0.85, 0.65, 0.5, 0.35, 0.5, 0.65, 0.85, 1.1, 1.4, 2.1, 3.6],
      15: [4.0, 2.3, 1.5, 1.15, 0.9, 0.7, 0.5, 0.35, 0.35, 0.5, 0.7, 0.9, 1.15, 1.5, 2.3, 4.0],
      16: [4.5, 2.5, 1.6, 1.2, 0.95, 0.7, 0.55, 0.4, 0.3, 0.4, 0.55, 0.7, 0.95, 1.2, 1.6, 2.5, 4.5],
    },
    med: {
      8:  [3.5, 1.6, 1.0, 0.6, 0.35, 0.6, 1.0, 1.6, 3.5],
      9:  [4.2, 1.8, 1.1, 0.7, 0.4, 0.4, 0.7, 1.1, 1.8, 4.2],
      10: [5.0, 2.1, 1.2, 0.75, 0.45, 0.3, 0.45, 0.75, 1.2, 2.1, 5.0],
      11: [6.0, 2.4, 1.3, 0.8, 0.5, 0.3, 0.3, 0.5, 0.8, 1.3, 2.4, 6.0],
      12: [7.5, 2.8, 1.4, 0.9, 0.55, 0.3, 0.2, 0.3, 0.55, 0.9, 1.4, 2.8, 7.5],
      13: [9.0, 3.2, 1.5, 0.95, 0.6, 0.35, 0.2, 0.2, 0.35, 0.6, 0.95, 1.5, 3.2, 9.0],
      14: [11, 3.6, 1.7, 1.0, 0.65, 0.4, 0.25, 0.15, 0.25, 0.4, 0.65, 1.0, 1.7, 3.6, 11],
      15: [13, 4.0, 1.9, 1.1, 0.7, 0.4, 0.25, 0.15, 0.15, 0.25, 0.4, 0.7, 1.1, 1.9, 4.0, 13],
      16: [16, 4.5, 2.1, 1.2, 0.75, 0.45, 0.3, 0.15, 0.1, 0.15, 0.3, 0.45, 0.75, 1.2, 2.1, 4.5, 16],
    },
    high: {
      8:  [10, 2.8, 1.1, 0.45, 0.2, 0.45, 1.1, 2.8, 10],
      9:  [13, 3.2, 1.2, 0.5, 0.2, 0.2, 0.5, 1.2, 3.2, 13],
      10: [16, 3.8, 1.3, 0.55, 0.25, 0.15, 0.25, 0.55, 1.3, 3.8, 16],
      11: [20, 4.5, 1.4, 0.6, 0.25, 0.15, 0.15, 0.25, 0.6, 1.4, 4.5, 20],
      12: [25, 5.0, 1.6, 0.65, 0.3, 0.15, 0.1, 0.15, 0.3, 0.65, 1.6, 5.0, 25],
      13: [30, 5.5, 1.8, 0.7, 0.3, 0.15, 0.1, 0.1, 0.15, 0.3, 0.7, 1.8, 5.5, 30],
      14: [38, 6.5, 2.0, 0.8, 0.35, 0.2, 0.1, 0.08, 0.1, 0.2, 0.35, 0.8, 2.0, 6.5, 38],
      15: [45, 7.5, 2.2, 0.9, 0.4, 0.2, 0.1, 0.08, 0.08, 0.1, 0.2, 0.4, 0.9, 2.2, 7.5, 45],
      16: [55, 9.0, 2.5, 1.0, 0.4, 0.2, 0.12, 0.08, 0.05, 0.08, 0.12, 0.2, 0.4, 1.0, 2.5, 9.0, 55],
    },
  };
  const byRisk = TABLES[risk] ?? TABLES.med;
  const table = byRisk[rows];
  if (table && table.length === rows + 1) return table;
  const keys = Object.keys(byRisk).map(Number).sort((a, b) => a - b);
  const nearest = keys.reduce((a, b) => (Math.abs(b - rows) < Math.abs(a - rows) ? b : a), 12);
  return byRisk[nearest] ?? TABLES.med![12]!;
}

function dropBall(slots: number): { path: number[]; slot: number } {
  const path: number[] = [];
  let pos = 0;
  const rows = slots - 1;
  for (let i = 0; i < rows; i++) {
    const right = (randomBytes(1)[0]! & 1) === 1;
    path.push(right ? 1 : 0);
    if (right) pos += 1;
  }
  return { path, slot: pos };
}

router.get("/info", (_req, res) => {
  res.json({
    minStake: MIN_STAKE,
    minRows: MIN_ROWS,
    maxRows: MAX_ROWS,
    maxBatch: MAX_BATCH,
    risks: ["low", "med", "high"],
  });
});

router.post("/play", async (req, res) => {
  try {
    if (!(await isGameEnabled("plinko"))) {
      res.status(403).json({ error: GAME_DISABLED_MESSAGE });
      return;
    }

    const telegramId = String(req.body?.telegramId ?? "");
    const stakeRaw = Number(req.body?.stake);
    const risk = (String(req.body?.risk ?? "med") as "low" | "med" | "high");
    let rows = Math.round(Number(req.body?.rows ?? 12));
    if (!Number.isFinite(rows) || rows < MIN_ROWS || rows > MAX_ROWS) rows = 12;

    if (!telegramId) {
      res.status(400).json({ error: "telegramId required" });
      return;
    }
    if (!Number.isFinite(stakeRaw) || stakeRaw < MIN_STAKE) {
      res.status(400).json({ error: `Minimum stake is ${MIN_STAKE} TON` });
      return;
    }

    const table = buildTable(rows, risk === "low" || risk === "high" ? risk : "med");
    const stake = Math.round(stakeRaw * 1000) / 1000;

    const user = await db
      .select()
      .from(usersTable)
      .where(eq(usersTable.telegramId, telegramId))
      .then((r) => r[0] ?? null);

    if (!user) {
      res.status(404).json({ error: "User not found" });
      return;
    }

    const bal = Number(user.ton ?? 0);
    if (bal < stake) {
      res.status(400).json({ error: `Insufficient TON. You have ${bal}` });
      return;
    }

    let newBalance = Math.round((bal - stake) * 1000) / 1000;
    await db
      .update(usersTable)
      .set({ ton: String(newBalance), updatedAt: new Date() })
      .where(eq(usersTable.telegramId, telegramId));

    let { path, slot } = dropBall(table.length);
    if (user.forceWin) {
      const best = table.reduce((bi, v, i, a) => (v > a[bi]! ? i : bi), 0);
      slot = best;
      path = Array.from({ length: rows }, (_, i) => (i < best ? 1 : 0));
    }

    const mult = table[slot] ?? 0;
    const payout = Math.round(stake * mult * 1000) / 1000;

    if (payout > 0) {
      newBalance = Math.round((newBalance + payout) * 1000) / 1000;
      await db
        .update(usersTable)
        .set({
          ton: String(newBalance),
          wins: (user.wins ?? 0) + (payout >= stake ? 1 : 0),
          losses: (user.losses ?? 0) + (payout < stake ? 1 : 0),
          totalGamesPlayed: (user.totalGamesPlayed ?? 0) + 1,
          updatedAt: new Date(),
        })
        .where(eq(usersTable.telegramId, telegramId));
    } else {
      await db
        .update(usersTable)
        .set({
          losses: (user.losses ?? 0) + 1,
          totalGamesPlayed: (user.totalGamesPlayed ?? 0) + 1,
          updatedAt: new Date(),
        })
        .where(eq(usersTable.telegramId, telegramId));
    }

    res.json({
      ok: true,
      stake,
      risk,
      rows,
      path,
      slot,
      multiplier: mult,
      multipliers: table,
      payout,
      profit: Math.round((payout - stake) * 1000) / 1000,
      newBalance,
    });
  } catch (e: any) {
    console.error("[plinko/play]", e);
    res.status(500).json({ error: e?.message ?? "Plinko failed" });
  }
});

/** Batch: all balls in one request, client streams animations */
router.post("/play-batch", async (req, res) => {
  try {
    if (!(await isGameEnabled("plinko"))) {
      res.status(403).json({ error: GAME_DISABLED_MESSAGE });
      return;
    }

    const telegramId = String(req.body?.telegramId ?? "");
    const stakeRaw = Number(req.body?.stake);
    const risk = (String(req.body?.risk ?? "med") as "low" | "med" | "high");
    let rows = Math.round(Number(req.body?.rows ?? 12));
    let count = Math.round(Number(req.body?.count ?? 1));
    if (!Number.isFinite(rows) || rows < MIN_ROWS || rows > MAX_ROWS) rows = 12;
    if (!Number.isFinite(count) || count < 1) count = 1;
    count = Math.min(MAX_BATCH, count);

    if (!telegramId) {
      res.status(400).json({ error: "telegramId required" });
      return;
    }
    if (!Number.isFinite(stakeRaw) || stakeRaw < MIN_STAKE) {
      res.status(400).json({ error: `Minimum stake is ${MIN_STAKE} TON` });
      return;
    }

    const table = buildTable(rows, risk === "low" || risk === "high" ? risk : "med");
    const stake = Math.round(stakeRaw * 1000) / 1000;
    const totalCost = Math.round(stake * count * 1000) / 1000;

    const user = await db
      .select()
      .from(usersTable)
      .where(eq(usersTable.telegramId, telegramId))
      .then((r) => r[0] ?? null);

    if (!user) {
      res.status(404).json({ error: "User not found" });
      return;
    }

    let bal = Number(user.ton ?? 0);
    if (bal < totalCost) {
      count = Math.floor(bal / stake);
      if (count < 1) {
        res.status(400).json({ error: `Insufficient TON. You have ${bal}` });
        return;
      }
    }

    const results: Array<{
      path: number[];
      slot: number;
      multiplier: number;
      payout: number;
      profit: number;
    }> = [];

    let wins = 0;
    let losses = 0;
    let newBalance = bal;

    for (let i = 0; i < count; i++) {
      newBalance = Math.round((newBalance - stake) * 1000) / 1000;
      let { path, slot } = dropBall(table.length);
      if (user.forceWin) {
        const best = table.reduce((bi, v, j, a) => (v > a[bi]! ? j : bi), 0);
        slot = best;
        path = Array.from({ length: rows }, (_, k) => (k < best ? 1 : 0));
      }
      const mult = table[slot] ?? 0;
      const payout = Math.round(stake * mult * 1000) / 1000;
      if (payout > 0) newBalance = Math.round((newBalance + payout) * 1000) / 1000;
      if (payout >= stake) wins += 1;
      else losses += 1;
      results.push({
        path,
        slot,
        multiplier: mult,
        payout,
        profit: Math.round((payout - stake) * 1000) / 1000,
      });
    }

    await db
      .update(usersTable)
      .set({
        ton: String(newBalance),
        wins: (user.wins ?? 0) + wins,
        losses: (user.losses ?? 0) + losses,
        totalGamesPlayed: (user.totalGamesPlayed ?? 0) + results.length,
        updatedAt: new Date(),
      })
      .where(eq(usersTable.telegramId, telegramId));

    res.json({
      ok: true,
      stake,
      risk,
      rows,
      count: results.length,
      results,
      multipliers: table,
      newBalance,
      totalProfit: Math.round(results.reduce((a, r) => a + r.profit, 0) * 1000) / 1000,
    });
  } catch (e: any) {
    console.error("[plinko/play-batch]", e);
    res.status(500).json({ error: e?.message ?? "Plinko batch failed" });
  }
});

export default router;
