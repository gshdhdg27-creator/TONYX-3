import { Router, type IRouter } from "express";
import { db } from "@workspace/db";
import { usersTable, miniSpinRoomsTable, miniUserInventoryTable } from "@workspace/db/schema";
import { eq, desc, or, inArray, and } from "drizzle-orm";
import { getNftCollection, resolveUniqueGiftValueTon, findNftCollection } from "../../lib/nft-catalog.js";
import {
  generateServerSeed,
  hashServerSeed,
  computeFairnessHash,
  pickWinnerByHash,
} from "../../lib/fairness.js";
import { isGameEnabled, GAME_DISABLED_MESSAGE } from "../../lib/game-config.js";

const router: IRouter = Router();

const MIN_STAKE = 0.1;
const TIMER_SECONDS = 20;
const COMMISSION_RATE = 0.20;

function computeStopFrac(hash: string | null | undefined): number {
  if (!hash || hash.length < 16) return 0.5;
  const n = parseInt(hash.slice(8, 16), 16);
  if (Number.isNaN(n)) return 0.5;
  return n / 0xffffffff;
}

type NftStake = {
  inventoryId: number;
  itemId: string;
  valueTon: number;
  nameRu?: string;
  imageUrl?: string | null;
  meta?: Record<string, unknown>;
};

type SpinPlayer = {
  telegramId: string;
  username: string | null;
  stake: number;
  chance: number;
  nftStakes?: NftStake[];
};

function pureTonOf(p: SpinPlayer): number {
  const nftSum = (p.nftStakes ?? []).reduce((s, n) => s + (Number(n.valueTon) || 0), 0);
  return Math.max(0, Math.round((p.stake - nftSum) * 1000) / 1000);
}

async function giftStakeValue(itemId: string, m: Record<string, unknown>): Promise<number> {
  const col = findNftCollection({ itemId, meta: m }) ?? getNftCollection(itemId);
  return Math.max(
    0.1,
    (await resolveUniqueGiftValueTon(itemId, m, { min: 0.1 })) || col?.valueTon || 1,
  );
}

/** NOTE: Full spin logic continues in games-spin_FULL_PORTAL.ts in artifacts.
 * This intermediate stub keeps imports compiling until full file is pushed.
 * DO NOT DEPLOY THIS STUB alone.
 */
export default router;
