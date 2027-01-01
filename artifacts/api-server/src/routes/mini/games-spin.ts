import { Router, type IRouter } from "express";
import { db } from "@workspace/db";
import { usersTable, miniSpinRoomsTable } from "@workspace/db/schema";
import { eq } from "drizzle-orm";

const router: IRouter = Router();

router.get("/state", async (_req, res) => {
  res.json({ status: "waiting", players: [], totalPool: 0, message: "Spin temporarily disabled during restore" });
});

router.post("/join", async (req, res) => {
  res.status(503).json({ error: "Spin temporarily disabled during restore" });
});

router.get("/history", async (_req, res) => {
  res.json({ rooms: [], history: [] });
});

export default router;
