import { Router, type IRouter } from "express";
import { db } from "@workspace/db";
import { usersTable } from "@workspace/db/schema";
import {
  GetReferralsParams,
  GetReferralsResponse,
} from "@workspace/api-zod";
import { eq, sql } from "drizzle-orm";

const router: IRouter = Router();

const BOT_USERNAME = process.env.BOT_USERNAME ?? "TONYX_game_bot";
const MIN_WITHDRAW_TON = 1;

/** referralEarnings historically stored coin points; TON balances use optional numeric columns if present. */
function readAvailableTon(user: Record<string, unknown>): number {
  const raw =
    user.referralTonAvailable ??
    user.referral_ton_available ??
    null;
  if (raw != null && raw !== "") {
    const n = Number(raw);
    if (Number.isFinite(n)) return Math.max(0, n);
  }
  // Fallback: integer referralEarnings treated as TON * 1e4 (4 decimals) if large, else 0 for legacy coin scores
  const legacy = Number(user.referralEarnings ?? 0);
  if (!Number.isFinite(legacy) || legacy <= 0) return 0;
  // If value looks like coin points (< 100 and integer-ish), don't show as TON
  if (legacy < 100 && Number.isInteger(legacy)) return 0;
  return Math.max(0, legacy / 10000);
}

function readTotalEarnedTon(user: Record<string, unknown>, available: number): number {
  const raw = user.referralTonTotal ?? user.referral_ton_total ?? null;
  if (raw != null && raw !== "") {
    const n = Number(raw);
    if (Number.isFinite(n)) return Math.max(available, n);
  }
  return available;
}

router.post("/withdraw", async (req, res) => {
  try {
    const telegramId = String(req.body?.telegramId ?? "").trim();
    const amount = Number(req.body?.amount);
    if (!telegramId) {
      res.status(400).json({ error: "telegramId required" });
      return;
    }
    if (!Number.isFinite(amount) || amount < MIN_WITHDRAW_TON) {
      res.status(400).json({ error: `Minimum withdraw is ${MIN_WITHDRAW_TON} TON` });
      return;
    }

    const user = await db
      .select()
      .from(usersTable)
      .where(eq(usersTable.telegramId, telegramId))
      .then((rows) => rows[0] ?? null);

    if (!user) {
      res.status(404).json({ error: "User not found" });
      return;
    }

    const u = user as unknown as Record<string, unknown>;
    const available = readAvailableTon(u);
    if (amount > available + 1e-9) {
      res.status(400).json({ error: "Insufficient referral balance" });
      return;
    }

    const newAvailable = Math.max(0, available - amount);
    const currentTon = Number(user.ton ?? 0);
    const newTon = currentTon + amount;

    // Prefer dedicated numeric columns when present; also keep referralEarnings in sync as TON*1e4
    try {
      await db.execute(sql`
        UPDATE users SET
          ton = ${String(newTon)},
          referral_ton_available = ${String(newAvailable)},
          referral_earnings = ${Math.round(newAvailable * 10000)},
          updated_at = NOW()
        WHERE telegram_id = ${telegramId}
      `);
    } catch {
      await db
        .update(usersTable)
        .set({
          ton: String(newTon) as any,
          referralEarnings: Math.round(newAvailable * 10000),
          updatedAt: new Date(),
        })
        .where(eq(usersTable.telegramId, telegramId));
    }

    res.json({
      ok: true,
      amount,
      availableTon: newAvailable,
      ton: newTon,
      message: `+${amount} TON`,
    });
  } catch (e) {
    console.error("[referrals/withdraw]", e);
    res.status(500).json({ error: "Server error" });
  }
});

router.get("/:telegramId", async (req, res) => {
  const params = GetReferralsParams.parse(req.params);

  const user = await db
    .select()
    .from(usersTable)
    .where(eq(usersTable.telegramId, params.telegramId))
    .then((rows) => rows[0] ?? null);

  if (!user) {
    res.status(404).json({ error: "User not found" });
    return;
  }

  const referrals = await db
    .select()
    .from(usersTable)
    .where(eq(usersTable.referredBy, params.telegramId));

  const u = user as unknown as Record<string, unknown>;
  const availableTon = readAvailableTon(u);
  const totalEarnedTon = readTotalEarnedTon(u, availableTon);

  const data = GetReferralsResponse.parse({
    referralCode: params.telegramId,
    referralLink: `https://t.me/${BOT_USERNAME}?start=${params.telegramId}`,
    totalReferrals: referrals.length,
    referralEarnings: availableTon,
    referrals: referrals.map((r) => ({
      ...(r.username ? { username: r.username } : {}),
      ...(r.firstName ? { firstName: r.firstName } : {}),
      joinedAt: r.createdAt,
      coinsEarned: 0,
    })),
  });

  res.json({
    ...data,
    availableTon,
    totalEarnedTon,
  });
});

export default router;
