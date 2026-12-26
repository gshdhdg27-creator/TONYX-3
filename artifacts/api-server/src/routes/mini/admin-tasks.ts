import { Router, type IRouter } from "express";
import { db } from "@workspace/db";
import { miniTasksTable } from "@workspace/db/schema";
import { eq, desc } from "drizzle-orm";

const router: IRouter = Router();

function normalizeId(raw: unknown): string {
if (raw == null) return "";
return String(raw).trim();
}

function extractAdminId(req: import("express").Request, res: import("express").Response): string {
const verified = normalizeId((res.locals as Record<string, unknown>)["verifiedTelegramId"]);
if (verified) return verified;
return normalizeId(req.query.adminId ?? req.body?.adminId ?? req.headers["x-admin-id"]);
}

router.get("/tasks-list", async (req, res) => {
const adminId = extractAdminId(req, res);
if (!adminId) { res.status(401).json({ error: "Unauthorized" }); return; }
try {
  const rows = await db.select().from(miniTasksTable).orderBy(desc(miniTasksTable.id));
  const tasks = rows.map((t) => ({
    id: t.id,
    title: t.title,
    description: t.description,
    type: t.type,
    link: t.link,
    reward: t.reward ?? 0,
    rewardTon: t.rewardTon != null ? Number(t.rewardTon) : null,
    maxCompletions: t.maxCompletions,
    currentCompletions: t.currentCompletions ?? 0,
    isActive: String(t.isActive ?? "true") !== "false",
    createdAt: t.createdAt ? new Date(t.createdAt).toISOString() : new Date().toISOString(),
  }));
  res.json({ tasks });
} catch (e) {
  console.error("[Admin] tasks-list", e);
  res.status(500).json({ error: String(e), tasks: [] });
}
});

router.post("/tasks-create", async (req, res) => {
const adminId = extractAdminId(req, res);
if (!adminId) { res.status(401).json({ error: "Unauthorized" }); return; }
try {
  const title = String(req.body?.title ?? "").trim();
  if (!title) { res.status(400).json({ error: "title required" }); return; }
  const description = req.body?.description ? String(req.body.description).trim() : null;
  const type = String(req.body?.type ?? "visit");
  const link = req.body?.link ? String(req.body.link).trim() : null;
  const reward = parseInt(String(req.body?.reward ?? "0"), 10) || 0;
  const rewardTonRaw = req.body?.rewardTon;
  const rewardTon = rewardTonRaw != null && rewardTonRaw !== "" ? String(Number(rewardTonRaw)) : null;
  const maxCompletions = req.body?.maxCompletions != null && req.body?.maxCompletions !== ""
    ? parseInt(String(req.body.maxCompletions), 10) : null;
  const inserted = await db.insert(miniTasksTable).values({
    title, description, type, link, reward, rewardTon,
    maxCompletions: Number.isFinite(maxCompletions as number) ? maxCompletions : null,
    currentCompletions: 0, isActive: "true",
  }).returning();
  res.json({ ok: true, message: "✅ Задание создано", task: inserted[0] ?? null });
} catch (e) {
  console.error("[Admin] tasks-create", e);
  res.status(500).json({ error: String(e) });
}
});

router.post("/tasks/:id/toggle", async (req, res) => {
const adminId = extractAdminId(req, res);
if (!adminId) { res.status(401).json({ error: "Unauthorized" }); return; }
try {
  const id = parseInt(String(req.params.id), 10);
  if (!Number.isFinite(id)) { res.status(400).json({ error: "invalid id" }); return; }
  const active = Boolean(req.body?.active);
  await db.update(miniTasksTable).set({ isActive: active ? "true" : "false" }).where(eq(miniTasksTable.id, id));
  res.json({ ok: true, message: active ? "Включено" : "Выключено" });
} catch (e) {
  res.status(500).json({ error: String(e) });
}
});

router.delete("/tasks/:id", async (req, res) => {
const adminId = extractAdminId(req, res);
if (!adminId) { res.status(401).json({ error: "Unauthorized" }); return; }
try {
  const id = parseInt(String(req.params.id), 10);
  if (!Number.isFinite(id)) { res.status(400).json({ error: "invalid id" }); return; }
  await db.delete(miniTasksTable).where(eq(miniTasksTable.id, id));
  res.json({ ok: true, message: "Удалено" });
} catch (e) {
  res.status(500).json({ error: String(e) });
}
});

export default router;
