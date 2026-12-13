import { Router, type IRouter } from "express";
import { db } from "@workspace/db";
import { usersTable, miniSpinRoomsTable, miniUserInventoryTable } from "@workspace/db/schema";
import { eq, desc, or, inArray, and } from "drizzle-orm";
import { getNftCollection, resolveGiftValueTon, findNftCollection } from "../../lib/nft-catalog.js";
import {
  generateServerSeed,
  hashServerSeed,
  computeFairnessHash,
  pickWinnerByHash,
} from "../../lib/fairness.js";
import { isGameEnabled, GAME_DISABLED_MESSAGE } from "../../lib/game-config.js";

// Full file is in artifacts/games-spin_FULL_PORTAL.ts — restore required.
// This temporary file will be replaced immediately with full content.
const router: IRouter = Router();
export default router;
