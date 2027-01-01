import { Router, type IRouter } from "express";
import { db } from "@workspace/db";
import { usersTable, miniTasksTable, miniTaskCompletionsTable, miniUserMagesTable } from "@workspace/db/schema";
import { eq, and } from "drizzle-orm";

const router: IRouter = Router();

/* GET /tasks/:telegramId — list available tasks */
router.get("/:telegramId", async (req, res) => {
  const telegramId = String(req.params.telegramId ?? "").trim();
  if (!telegramId) { res.status(400).json({ error: "telegramId required" }); return; }

  const [tasks, completions] = await Promise.all([
    db.select().from(miniTasksTable).where(eq(miniTasksTable.isActive, "true")).orderBy(miniTasksTable.createdAt),
    db.select().from(miniTaskCompletionsTable).where(eq(miniTaskCompletionsTable.telegramId, telegramId)),
  ]);

  const completedSet = new Set(completions.map((c) => c.taskId));

  const formatted = tasks
    .filter((t) => {
      if (t.maxCompletions != null && t.currentCompletions >= t.maxCompletions && !completedSet.has(t.id)) {
        return false;
      }
      return true;
    })
    .map((t) => {
      const comp = completions.find((c) => c.taskId === t.id);
      return {
        id: t.id,
        ownerId: t.ownerId ?? null,
        title: t.title,
        description: t.description ?? null,
        type: t.type,
        link: t.link ?? null,
        reward: t.reward,
        rewardTon: t.rewardTon !== null ? Number(t.rewardTon) : null,
        maxCompletions: t.maxCompletions ?? null,
        currentCompletions: t.currentCompletions,
        completed: completedSet.has(t.id),
        completedAt: comp?.completedAt.toISOString() ?? null,
        createdAt: t.createdAt.toISOString(),
      };
    });

  res.json({ tasks: formatted });
});

/* POST /tasks/:id/complete */
router.post("/:id/complete", async (req, res) => {
  const id = parseInt(req.params.id);
  if (isNaN(id)) { res.status(400).json({ error: "Invalid task id" }); return; }
  const telegramId = String(req.body?.telegramId ?? "").trim();
  if (!telegramId) { res.status(400).json({ error: "telegramId required" }); return; }

  const [task, user] = await Promise.all([
    db.select().from(miniTasksTable).where(eq(miniTasksTable.id, id)).then((r) => r[0] ?? null),
    db.select().from(usersTable).where(eq(usersTable.telegramId, telegramId)).then((r) => r[0] ?? null),
  ]);

  if (!task) { res.status(404).json({ error: "Task not found" }); return; }
  if (!user) { res.status(404).json({ error: "User not found" }); return; }
  if (task.isActive !== "true") { res.status(400).json({ error: "Task is not active" }); return; }

  if (task.maxCompletions != null && task.currentCompletions >= task.maxCompletions) {
    res.status(400).json({ error: "Task has reached its completion limit" }); return;
  }

  const existing = await db.select()
    .from(miniTaskCompletionsTable)
    .where(and(eq(miniTaskCompletionsTable.taskId, id), eq(miniTaskCompletionsTable.telegramId, telegramId)))
    .then((r) => r[0] ?? null);

  if (existing) { res.status(400).json({ error: "Task already completed" }); return; }

  await db.insert(miniTaskCompletionsTable).values({ taskId: id, telegramId });

  await db.update(miniTasksTable)
    .set({ currentCompletions: task.currentCompletions + 1 })
    .where(eq(miniTasksTable.id, id));

  const tonReward = task.rewardTon !== null ? Number(task.rewardTon) : 0;
  const tonyxReward = task.reward ?? 0;
  const newTonyx = user.tonyxCoins + tonyxReward;
  const newTon = tonReward > 0
    ? String(Math.round((Number(user.ton) + tonReward) * 1e6) / 1e6)
    : user.ton;

  await db.update(usersTable)
    .set({ tonyxCoins: newTonyx, ton: newTon, updatedAt: new Date() })
    .where(eq(usersTable.telegramId, telegramId));

  if (tonyxReward > 0 && user.referredBy && user.referredBy !== telegramId) {
    const referrer = await db.select().from(usersTable)
      .where(eq(usersTable.telegramId, user.referredBy)).then(r => r[0] ?? null);
    if (referrer && !referrer.isBlocked) {
      const bonus = Math.max(1, Math.round(tonyxReward * 0.1));
      await db.update(usersTable)
        .set({ tonyxCoins: referrer.tonyxCoins + bonus, referralEarnings: referrer.referralEarnings + bonus, updatedAt: new Date() })
        .where(eq(usersTable.telegramId, user.referredBy));
    }
  }

  res.json({
    tonyxEarned: tonyxReward,
    tonEarned: tonReward,
    newBalance: newTonyx,
    newTon: Number(newTon),
    taskTitle: task.title,
  });
});

/* ─── Rare Mage Achievements ─── */
const RARE_MAGE_ACHIEVEMENTS = [
  { mageId: "storm-weaver", name: "Storm Weaver", requirement: 250, type: "ads" as const, description: "Посмотри 250 реклам" },
  { mageId: "frost-weaver", name: "Frost Weaver", requirement: 50, type: "tasks" as const, description: "Выполни 50 заданий" },
  { mageId: "pyreclastic-arcanist", name: "Pyreclastic Arcanist", requirement: 25, type: "deposit" as const, description: "Пополни на 25 TON" },
  { mageId: "aether-scholar", name: "Aether Scholar", requirement: 100, type: "turnover" as const, description: "Оборот 100 TON" },
];

async function getProgress(telegramId: string, type: "ads" | "tasks" | "deposit" | "turnover"): Promise<number> {
  const user = await db.select().from(usersTable).where(eq(usersTable.telegramId, telegramId)).then(r => r[0] ?? null);
  if (!user) return 0;

  if (type === "ads") return user.totalAdsWatched ?? 0;
  if (type === "tasks") {
    const rows = await db.select().from(miniTaskCompletionsTable).where(eq(miniTaskCompletionsTable.telegramId, telegramId));
    return rows.length;
  }
  if (type === "deposit") return Number(user.totalTonDeposited ?? 0);
  if (type === "turnover") {
    // Turnover: total TON deposited + games volume proxy (totalGamesPlayed * avg stake estimate)
    // For now use totalTonDeposited as base; can be refined with market/game volume later
    return Number(user.totalTonDeposited ?? 0);
  }
  return 0;
}

/* GET /tasks/achievements/:telegramId */
router.get("/achievements/:telegramId", async (req, res) => {
  const telegramId = String(req.params.telegramId ?? "").trim();
  if (!telegramId) { res.status(400).json({ error: "telegramId required" }); return; }

  const owned = await db.select().from(miniUserMagesTable).where(eq(miniUserMagesTable.telegramId, telegramId));
  const ownedIds = new Set(owned.map(m => m.mageId));

  const list = await Promise.all(RARE_MAGE_ACHIEVEMENTS.map(async (ach) => {
    const progress = await getProgress(telegramId, ach.type);
    const unlocked = progress >= ach.requirement;
    const ownedMage = ownedIds.has(ach.mageId);
    return {
      ...ach,
      progress: Math.min(progress, ach.requirement),
      unlocked,
      owned: ownedMage,
      canClaim: unlocked && !ownedMage,
    };
  }));

  res.json({ achievements: list });
});

/* POST /tasks/achievements/claim */
router.post("/achievements/claim", async (req, res) => {
  const telegramId = String(req.body?.telegramId ?? "").trim();
  const mageId = String(req.body?.mageId ?? "");
  if (!telegramId || !mageId) { res.status(400).json({ error: "telegramId and mageId required" }); return; }

  const ach = RARE_MAGE_ACHIEVEMENTS.find(a => a.mageId === mageId);
  if (!ach) { res.status(400).json({ error: "Unknown achievement" }); return; }

  const progress = await getProgress(telegramId, ach.type);
  if (progress < ach.requirement) { res.status(400).json({ error: "Requirement not met" }); return; }

  const owned = await db.select().from(miniUserMagesTable)
    .where(and(eq(miniUserMagesTable.telegramId, telegramId), eq(miniUserMagesTable.mageId, mageId)))
    .then(r => r[0] ?? null);
  if (owned) { res.status(400).json({ error: "Already owned" }); return; }

  await db.insert(miniUserMagesTable).values({ telegramId, mageId, level: 1 });

  res.json({ ok: true, mageId, name: ach.name });
});

export default router;
