#!/usr/bin/env python3
"""Mid-fight boss boost: apply DPS to active battle + smooth HP (store/css)."""
from pathlib import Path

NEW_BOOST = r"""/**
 * If user has an active boss fight, apply new DPS without resetting HP:
 * keep damage already dealt, retarget startedAt so remaining HP drains at new rate.
 */
async function applyDpsToActiveBattle(telegramId: string, newDps: number) {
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
  const oldDps = Number(ab.totalDpsSnapshot);
  const elapsedSec = Math.max(0, (now - ab.startedAt.getTime()) / 1000);
  const damageDone = Math.min(boss.maxHp, Math.max(0, oldDps * elapsedSec));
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
"""

battle = Path("artifacts/api-server/src/routes/mini/battle.ts")
text = battle.read_text()
if "applyDpsToActiveBattle" in text:
    print("battle.ts already patched")
else:
    start = text.find('router.post("/boost/buy"')
    end = text.find('router.post("/revive"', start)
    if start < 0 or end < 0:
        raise SystemExit("markers not found in battle.ts")
    battle.write_text(text[:start] + NEW_BOOST + "\n\n" + text[end:])
    print("patched battle.ts")

gs = Path("artifacts/mini-app/src/store/gameStore.ts")
gt = gs.read_text()
OLD = """      buyDpsBoost: async (multiplier, _costTon, tierArg) => {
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
          const { ownedMages, equippedSlots, boost } = get();
          const tonMult = data.tonBoostMultiplier;
          const dps = calcTotalDps(ownedMages, equippedSlots, {
            ...boost,
            tonBoostMultiplier: tonMult,
            tonBoostExpiresAt: data.tonBoostExpiresAt,
          });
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
        } catch (e) {
          const msg = e instanceof Error ? e.message : "Boost buy failed";
          set({ lastError: msg });
          throw e;
        }
      },"""

NEW_GS = """      buyDpsBoost: async (multiplier, _costTon, tierArg) => {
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
            typeof data.totalDps === "number" and data.totalDps > 0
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
      },"""

if "ab && battle.active" in gt and "ab.totalDps" in gt and "buyDpsBoost" in gt:
    print("gameStore already patched for mid-fight boost")
elif OLD in gt:
    gs.write_text(gt.replace(OLD, NEW_GS, 1))
    print("patched gameStore.ts")
else:
    print("WARN: buyDpsBoost block not matched — check manually")

css = Path("artifacts/mini-app/src/styles/game.css")
ct = css.read_text()
if "hp-label-value" in ct:
    print("css already patched")
else:
    old = """.hp-bar-fill {
  height: 100%; border-radius: 4px;
  transition: width 0.2s ease;
  background: linear-gradient(90deg, #dc2626, #ef4444, #f87171);
}"""
    new = """.hp-bar-fill {
  height: 100%; border-radius: 4px;
  transition: width 0.35s cubic-bezier(0.22, 1, 0.36, 1);
  background: linear-gradient(90deg, #dc2626, #ef4444, #f87171);
  will-change: width;
}
.hp-label-value {
  font-variant-numeric: tabular-nums;
  letter-spacing: 0.02em;
}"""
    if old not in ct:
        raise SystemExit("hp-bar-fill block not found")
    css.write_text(ct.replace(old, new, 1))
    print("patched game.css")
