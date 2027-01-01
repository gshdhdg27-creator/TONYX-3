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
  const bosses = [
    {
      id: "boss_1", nameRu: "Кейс Shadow Pup", nameEn: "Shadow Pup Case", costType: "key", costValue: "1",
      imageUrl: "/cases/boss_1.jpg", enabled: true, sortOrder: 1,
      rewards: [
        { id: "r1", type: "ton", weight: 30, minAmount: 0.01, maxAmount: 0.01, labelRu: "0.01 TON", labelEn: "0.01 TON" },
        { id: "r2", type: "ton", weight: 20, minAmount: 0.02, maxAmount: 0.02, labelRu: "0.02 TON", labelEn: "0.02 TON" },
        { id: "r3", type: "tonyx", weight: 35, minAmount: 50, maxAmount: 50, labelRu: "50 TONYX", labelEn: "50 TONYX" },
        { id: "r4", type: "tonyx", weight: 10, minAmount: 100, maxAmount: 100, labelRu: "100 TONYX", labelEn: "100 TONYX" },
        { id: "r5", type: "nft_fragment", weight: 5, nftId: "hypno_lollipop" },
      ],
    },
    {
      id: "boss_2", nameRu: "Кейс Rage Dogg", nameEn: "Rage Dogg Case", costType: "key", costValue: "2",
      imageUrl: "/cases/boss_2.jpg", enabled: true, sortOrder: 2,
      rewards: [
        { id: "r1", type: "ton", weight: 28, minAmount: 0.02, maxAmount: 0.02, labelRu: "0.02 TON", labelEn: "0.02 TON" },
        { id: "r2", type: "ton", weight: 18, minAmount: 0.05, maxAmount: 0.05, labelRu: "0.05 TON", labelEn: "0.05 TON" },
        { id: "r3", type: "tonyx", weight: 35, minAmount: 100, maxAmount: 100, labelRu: "100 TONYX", labelEn: "100 TONYX" },
        { id: "r4", type: "tonyx", weight: 12, minAmount: 250, maxAmount: 250, labelRu: "250 TONYX", labelEn: "250 TONYX" },
        { id: "r5", type: "nft_fragment", weight: 7, nftId: "snoop_cigar" },
      ],
    },
  ];
  for (const c of bosses) {
    if (have.has(c.id)) continue;
    await db.insert(miniCasesConfigTable).values(c);
  }
}

async function ensureTonCases() {
  const rows = await db.select({ id: miniCasesConfigTable.id }).from(miniCasesConfigTable);
  const have = new Set(rows.map((r) => r.id));
  const extras = [
    {
      id: "ton_0_1", nameRu: "TON Starter", nameEn: "TON Starter", costType: "ton", costValue: "0.1",
      imageUrl: "/cases/ton_0_1.svg", enabled: true, sortOrder: 10,
      rewards: [
        { id: "r1", type: "ton", weight: 30, minAmount: 0.05, maxAmount: 0.05, labelRu: "0.05 TON", labelEn: "0.05 TON" },
        { id: "r2", type: "ton", weight: 25, minAmount: 0.08, maxAmount: 0.08, labelRu: "0.08 TON", labelEn: "0.08 TON" },
        { id: "r3", type: "ton", weight: 20, minAmount: 0.1, maxAmount: 0.1, labelRu: "0.1 TON", labelEn: "0.1 TON" },
        { id: "r4", type: "ton", weight: 12, minAmount: 0.15, maxAmount: 0.15, labelRu: "0.15 TON", labelEn: "0.15 TON" },
        { id: "r5", type: "ton", weight: 8, minAmount: 0.25, maxAmount: 0.25, labelRu: "0.25 TON", labelEn: "0.25 TON" },
        { id: "r6", type: "tonyx", weight: 3, minAmount: 50, maxAmount: 50, labelRu: "50 TONYX", labelEn: "50 TONYX" },
        { id: "r7", type: "nft_fragment", weight: 2, nftId: "hypno_lollipop" },
      ],
    },
  ];
  for (const c of extras) {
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
  try {
    const telegramId = getTelegramId(res);
    if (!telegramId) {
      res.status(401).json({ error: "Unauthorized" });
      return;
    }
    const caseRows = await loadCasesFromDb();
    res.json({ cases: caseRows, balances: { ton: 0, tonyx: 0 }, bossKeys: {}, nftInventory: {} });
  } catch (err) {
    console.error("[cases/list]", err);
    res.status(500).json({ error: "Internal server error" });
  }
});

router.post("/open", async (req: Request, res: Response) => {
  res.status(500).json({ error: "Case open temporarily simplified during restore" });
});

export default router;
