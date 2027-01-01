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
      8: [6.6, 2.74, 1.23, 0.72, 0.59, 0.72, 1.23, 2.74, 6.6],
      9: [7, 3.2, 1.53, 0.88, 0.66, 0.66, 0.88, 1.53, 3.2, 7],
      10: [7.3, 3.63, 1.84, 1.06, 0.75, 0.66, 0.75, 1.06, 1.84, 3.63, 7.3],
      11: [7.6, 4.01, 2.15, 1.26, 0.86, 0.71, 0.71, 0.86, 1.26, 2.15, 4.01, 7.6],
      12: [7.8, 4.37, 2.45, 1.47, 0.99, 0.78, 0.71, 0.78, 0.99, 1.47, 2.45, 4.37, 7.8],
      13: [8, 4.68, 2.74, 1.68, 1.13, 0.86, 0.74, 0.74, 0.86, 1.13, 1.68, 2.74, 4.68, 8],
      14: [8.2, 4.98, 3.02, 1.89, 1.28, 0.96, 0.8, 0.74, 0.8, 0.96, 1.28, 1.89, 3.02, 4.98, 8.2],
      15: [8.3, 5.24, 3.28, 2.1, 1.43, 1.07, 0.87, 0.77, 0.77, 0.87, 1.07, 1.43, 2.1, 3.28, 5.24, 8.3],
      16: [8.5, 5.49, 3.53, 2.31, 1.59, 1.19, 0.94, 0.81, 0.76, 0.81, 0.94, 1.19, 1.59, 2.31, 3.53, 5.49, 8.5],
    },
    med: {
      8: [10.4, 4.02, 1.45, 0.51, 0.23, 0.51, 1.45, 4.02, 10.4],
      9: [11.8, 4.96, 1.95, 0.75, 0.29, 0.29, 0.75, 1.95, 4.96, 11.8],
      10: [13.1, 5.87, 2.47, 1.03, 0.48, 0.29, 0.48, 1.03, 2.47, 5.87, 13.1],
      11: [14.2, 6.7, 3, 1.34, 0.64, 0.34, 0.34, 0.64, 1.34, 3, 6.7, 14.2],
      12: [15.3, 8, 3.83, 1.71, 0.77, 0.43, 0.34, 0.43, 0.77, 1.71, 3.83, 8, 15.3],
      13: [16.3, 8.3, 4.09, 2, 1.01, 0.56, 0.39, 0.39, 0.56, 1.01, 2, 4.09, 8.3, 16.3],
      14: [17.2, 9.1, 4.67, 2.37, 1.21, 0.67, 0.44, 0.38, 0.44, 0.67, 1.21, 2.37, 4.67, 9.1, 17.2],
      15: [18, 9.8, 5.22, 2.74, 1.44, 0.81, 0.51, 0.42, 0.42, 0.51, 0.81, 1.44, 2.74, 5.22, 9.8, 18],
      16: [18.8, 10.5, 5.76, 3.12, 1.68, 0.96, 0.6, 0.45, 0.41, 0.45, 0.6, 0.96, 1.68, 3.12, 5.76, 10.5, 18.8],
    },
    high: {
      8: [10.3, 3.69, 0.93, 0.13, 0.02, 0.13, 0.93, 3.69, 10.3],
      9: [12.3, 4.85, 1.41, 0.28, 0.05, 0.05, 0.28, 1.41, 4.85, 12.3],
      10: [14.4, 6.1, 1.98, 0.5, 0.12, 0.03, 0.12, 0.5, 1.98, 6.1, 14.4],
      11: [16.5, 7.4, 2.63, 0.78, 0.23, 0.06, 0.06, 0.23, 0.78, 2.63, 7.4, 16.5],
      12: [18.7, 8.8, 3.37, 1.13, 0.37, 0.11, 0.04, 0.11, 0.37, 1.13, 3.37, 8.8, 18.7],
      13: [20.9, 10.2, 4.18, 1.54, 0.56, 0.19, 0.07, 0.07, 0.19, 0.56, 1.54, 4.18, 10.2, 20.9],
      14: [23.2, 11.8, 5.07, 2.02, 0.79, 0.3, 0.12, 0.05, 0.12, 0.3, 0.79, 2.02, 5.07, 11.8, 23.2],
      15: [25.4, 13.4, 6.02, 2.56, 1.08, 0.44, 0.18, 0.08, 0.08, 0.18, 0.44, 1.08, 2.56, 6.02, 13.4, 25.4],
      16: [27.7, 17.2, 9.9, 5.3, 2.52, 1.03, 0.36, 0.12, 0.06, 0.12, 0.36, 1.03, 2.52, 5.3, 9.9, 17.2, 27.7],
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

    const currentTurnover = Number(user.totalTurnoverTon ?? 0);
    let newBalance = Math.round((bal - stake) * 1000) / 1000;
    await db
      .update(usersTable)
      .set({
        ton: String(newBalance),
        totalTurnoverTon: String(Math.round((currentTurnover + stake) * 1000) / 1000),
        updatedAt: new Date(),
      })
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
    const currentTurnover = Number(user.totalTurnoverTon ?? 0);
    let turnoverAdded = 0;

    for (let i = 0; i < count; i++) {
      newBalance = Math.round((newBalance - stake) * 1000) / 1000;
      turnoverAdded += stake;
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
        totalTurnoverTon: String(Math.round((currentTurnover + turnoverAdded) * 1000) / 1000),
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
