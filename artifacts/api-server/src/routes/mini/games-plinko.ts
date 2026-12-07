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
      8: [5, 2, 1.2, 1, 0.5, 1, 1.2, 2, 5],
      9: [5.6, 2.1, 1.3, 1, 0.7, 0.7, 1, 1.3, 2.1, 5.6],
      10: [6, 2.2, 1.4, 1.1, 0.8, 0.5, 0.8, 1.1, 1.4, 2.2, 6],
      11: [7, 2.4, 1.5, 1.1, 0.9, 0.6, 0.6, 0.9, 1.1, 1.5, 2.4, 7],
      12: [8, 2.6, 1.6, 1.2, 1, 0.8, 0.5, 0.8, 1, 1.2, 1.6, 2.6, 8],
      13: [9, 2.8, 1.7, 1.2, 1, 0.8, 0.6, 0.6, 0.8, 1, 1.2, 1.7, 2.8, 9],
      14: [10, 3, 1.8, 1.3, 1, 0.9, 0.7, 0.5, 0.7, 0.9, 1, 1.3, 1.8, 3, 10],
      15: [11, 3.2, 1.9, 1.3, 1.1, 0.9, 0.7, 0.5, 0.5, 0.7, 0.9, 1.1, 1.3, 1.9, 3.2, 11],
      16: [13, 3.5, 2, 1.4, 1.1, 0.9, 0.7, 0.55, 0.4, 0.55, 0.7, 0.9, 1.1, 1.4, 2, 3.5, 13],
    },
    med: {
      8: [11, 3, 1.4, 0.7, 0.4, 0.7, 1.4, 3, 11],
      9: [13, 3.5, 1.5, 0.8, 0.5, 0.5, 0.8, 1.5, 3.5, 13],
      10: [15, 4, 1.6, 0.9, 0.5, 0.3, 0.5, 0.9, 1.6, 4, 15],
      11: [18, 4.5, 1.7, 1, 0.6, 0.35, 0.35, 0.6, 1, 1.7, 4.5, 18],
      12: [22, 5, 1.9, 1.1, 0.7, 0.4, 0.25, 0.4, 0.7, 1.1, 1.9, 5, 22],
      13: [26, 5.5, 2, 1.1, 0.7, 0.45, 0.3, 0.3, 0.45, 0.7, 1.1, 2, 5.5, 26],
      14: [33, 6.5, 2.2, 1.2, 0.8, 0.5, 0.3, 0.2, 0.3, 0.5, 0.8, 1.2, 2.2, 6.5, 33],
      15: [40, 7.5, 2.4, 1.3, 0.85, 0.5, 0.3, 0.2, 0.2, 0.3, 0.5, 0.85, 1.3, 2.4, 7.5, 40],
      16: [50, 9, 2.6, 1.4, 0.9, 0.55, 0.35, 0.2, 0.15, 0.2, 0.35, 0.55, 0.9, 1.4, 2.6, 9, 50],
    },
    high: {
      8: [29, 4, 1.5, 0.3, 0.2, 0.3, 1.5, 4, 29],
      9: [43, 5, 1.6, 0.4, 0.2, 0.2, 0.4, 1.6, 5, 43],
      10: [55, 6, 1.8, 0.45, 0.25, 0.15, 0.25, 0.45, 1.8, 6, 55],
      11: [70, 7, 2, 0.5, 0.25, 0.15, 0.15, 0.25, 0.5, 2, 7, 70],
      12: [90, 8, 2.2, 0.55, 0.3, 0.15, 0.1, 0.15, 0.3, 0.55, 2.2, 8, 90],
      13: [110, 10, 2.4, 0.6, 0.3, 0.15, 0.1, 0.1, 0.15, 0.3, 0.6, 2.4, 10, 110],
      14: [140, 12, 2.6, 0.7, 0.35, 0.2, 0.12, 0.08, 0.12, 0.2, 0.35, 0.7, 2.6, 12, 140],
      15: [180, 14, 2.8, 0.8, 0.4, 0.2, 0.12, 0.08, 0.08, 0.12, 0.2, 0.4, 0.8, 2.8, 14, 180],
      16: [250, 18, 3.2, 0.9, 0.45, 0.25, 0.15, 0.1, 0.05, 0.1, 0.15, 0.25, 0.45, 0.9, 3.2, 18, 250],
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
