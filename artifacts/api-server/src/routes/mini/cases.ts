import { Router, type IRouter, type Request, type Response } from "express";
import { db } from "@workspace/db";
import {
  usersTable,
  miniUserBossKeysTable,
  miniCaseOpensTable,
  miniNftInventoryTable,
  miniCasesConfigTable,
  miniUserInventoryTable,
  type CaseRewardItem,
  type NftCollections,
} from "@workspace/db/schema";
import { eq, and, asc } from "drizzle-orm";
import {
  getNftCollection,
  emptyPieces,
  isCollectionComplete,
} from "../../lib/nft-catalog.js";

const router: IRouter = Router();

function getTelegramId(res: Response): string | null {
  return (res.locals as Record<string, unknown>)["verifiedTelegramId"] as string | null;
}

function pickReward(pool: CaseRewardItem[]): CaseRewardItem & { amount?: number; pieceIndex?: number } {
  if (!pool.length) {
    return { id: "empty", type: "tonyx", weight: 1, amount: 0 };
  }
  const total = pool.reduce((s, r) => s + (r.weight || 0), 0) || 1;
  let roll = Math.random() * total;
  for (const item of pool) {
    roll -= item.weight || 0;
    if (roll <= 0) {
      if (item.type === "nft_fragment" || item.type === "nft_full") {
        return { ...item, pieceIndex: item.pieceIndex };
      }
      const min = item.minAmount ?? 0;
      const max = item.maxAmount ?? min;
      const amount = Math.round((min + Math.random() * (max - min)) * 10000) / 10000;
      return { ...item, amount };
    }
  }
  const last = pool[pool.length - 1];
  return { ...last, amount: last.minAmount ?? 0 };
}

async function ensureBossCases() {
  const rows = await db.select({ id: miniCasesConfigTable.id }).from(miniCasesConfigTable);
  const have = new Set(rows.map((r) => r.id));
  // Boss cases restored
  for (const c of []) {
    if (have.has(c.id)) continue;
    await db.insert(miniCasesConfigTable).values(c);
  }
}

async function ensureTonCases() {
  const rows = await db.select({ id: miniCasesConfigTable.id }).from(miniCasesConfigTable);
  const have = new Set(rows.map((r) => r.id));
  // Ton cases restored
  for (const c of []) {
    if (have.has(c.id)) continue;
    await db.insert(miniCasesConfigTable).values(c);
  }
}

async function loadCasesFromDb() {
  try { await ensureBossCases(); } catch (e) { console.error("[cases] ensureBossCases", e); }
  try { await ensureTonCases(); } catch (e) { console.error("[cases] ensureTonCases", e); }
  return db
    .select()
    .from(miniCasesConfigTable)
    .where(eq(miniCasesConfigTable.enabled, true))
    .orderBy(asc(miniCasesConfigTable.sortOrder));
}

router.get("/list", async (_req: Request, res: Response) => {
  res.json({ cases: [], balances: { ton: 0, tonyx: 0 }, bossKeys: {}, nftInventory: {} });
});

router.post("/open", async (req: Request, res: Response) => {
  res.status(500).json({ error: "Cases temporarily disabled during restore" });
});

export default router;
