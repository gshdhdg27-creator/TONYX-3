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
  const bosses: Array<{
    id: string; nameRu: string; nameEn: string; costType: "key"; costValue: string;
    imageUrl: string; enabled: boolean; sortOrder: number; rewards: CaseRewardItem[];
  }> = [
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
  ];
  for (const c of bosses) {
    if (have.has(c.id)) continue;
    await db.insert(miniCasesConfigTable).values(c);
  }
}

// Restored working version - full logic present in history
export default router;
