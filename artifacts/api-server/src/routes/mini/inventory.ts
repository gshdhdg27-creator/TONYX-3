import { Router, type IRouter, type Request, type Response } from "express";
import { db } from "@workspace/db";
import {
  usersTable,
  miniNftInventoryTable,
  miniUserInventoryTable,
  systemSettingsTable,
  type NftCollections,
} from "@workspace/db/schema";
import { eq, and, desc } from "drizzle-orm";
import {
  getNftCollection,
  NFT_COLLECTIONS,
  emptyPieces,
  isCollectionComplete,
  resolveGiftValueTon,
  resolveUniqueGiftValueTon,
  findNftCollection,
  refreshNftCatalogFromPortal,
} from "../../lib/nft-catalog.js";

const router: IRouter = Router();

function getTelegramId(res: Response): string | null {
  return (res.locals as Record<string, unknown>)["verifiedTelegramId"] as string | null;
}

function isListedMeta(m: Record<string, unknown>): boolean {
  const v = m.listed;
  if (v === true || v === 1 || v === "1" || v === "true" || v === "yes") return true;
  if (m.listedAt && m.priceTon != null && Number(m.priceTon) > 0) return true;
  return false;
}

async function ensureNftRow(telegramId: string) {
  let row = await db
    .select()
    .from(miniNftInventoryTable)
    .where(eq(miniNftInventoryTable.telegramId, telegramId))
    .then((r) => r[0] ?? null);
  if (!row) {
    await db.insert(miniNftInventoryTable).values({
      telegramId,
      fragments: {},
      assembled: [],
      collections: {},
    });
    row = await db
      .select()
      .from(miniNftInventoryTable)
      .where(eq(miniNftInventoryTable.telegramId, telegramId))
      .then((r) => r[0]!);
  }
  return row;
}

function buildCollections(progress: NftCollections | null | undefined) {
  const map = progress ?? {};
  return NFT_COLLECTIONS.map((cat) => {
    const prog = map[cat.id] ?? { pieces: emptyPieces(cat.piecesCount || 9), claimed: 0 };
    let pieces = Array.isArray(prog.pieces) ? [...prog.pieces] : emptyPieces(9);
    while (pieces.length < 9) pieces.push(0);
    pieces = pieces.slice(0, 9).map((p) => (p >= 1 ? 1 : 0));
    const owned = pieces.filter((p) => p >= 1).length;
    const canClaim = isCollectionComplete(pieces);
    return {
      id: cat.id,
      nameRu: cat.nameRu,
      nameEn: cat.nameEn,
      valueTon: cat.valueTon,
      rarity: cat.rarity,
      imageUrl: cat.imageUrl ?? null,
      pieces,
      owned,
      total: 9,
      canClaim,
      claimedTimes: Number(prog.claimed) || 0,
    };
  });
}

function mapInvItem(it: {
  id: number;
  itemType: string;
  itemId: string;
  quantity: number;
  acquiredAt: Date | string;
  meta: unknown;
}) {
  const m = (it.meta ?? {}) as Record<string, unknown>;
  const col = findNftCollection({ itemId: it.itemId, meta: m }) ?? getNftCollection(it.itemId);
  const listed = isListedMeta(m);
  const collectionName =
    (typeof m.collectionName === "string" && m.collectionName) ||
    (typeof m.tgBaseName === "string" && m.tgBaseName) ||
    (typeof m.giftName === "string" ? String(m.giftName).replace(/\s*#\d+\s*$/, "").trim() : null) ||
    col?.nameEn ||
    col?.nameRu ||
    null;
  const model = typeof m.model === "string" && m.model.trim() ? m.model.trim() : null;
  const symbol = typeof m.symbol === "string" && m.symbol.trim() ? m.symbol.trim() : null;
  const backdrop = typeof m.backdrop === "string" && m.backdrop.trim() ? m.backdrop.trim() : null;
  let v = resolveGiftValueTon(it.itemId, m);
  if (!(v > 0)) {
    v = resolveGiftValueTon(
      (m.tgBaseName as string) || (m.short_name as string) || (m.shortName as string) || it.itemId,
      m,
    );
  }
  if (v > 0) m.valueTon = v;
  return {
    id: it.id,
    itemType: it.itemType,
    itemId: it.itemId,
    quantity: it.quantity,
    acquiredAt: it.acquiredAt,
    nameRu: (m.giftName as string) || col?.nameRu || it.itemId,
    nameEn: collectionName || col?.nameEn || it.itemId,
    valueTon: Number.isFinite(v) && v > 0 ? v : 0,
    imageUrl: (m.modelImageUrl as string) || (m.imageUrl as string) || col?.imageUrl || null,
    modelImageUrl: (m.modelImageUrl as string) || null,
    symbolImageUrl: (m.symbolImageUrl as string) || null,
    patternImageUrl: (m.patternImageUrl as string) || null,
    rarity: col?.rarity ?? null,
    number: m.giftNumber != null ? Number(m.giftNumber) : m.number != null ? Number(m.number) : null,
    model,
    backdrop,
    symbol,
    backdropCenter: (m.backdropCenter as string) || null,
    backdropEdge: (m.backdropEdge as string) || null,
    collectionName,
    kind: m.kind === "tg_gift" || Boolean(model && symbol && backdrop) ? "tg_gift" : null,
    ownedGiftId: (m.ownedGiftId as string) || null,
    realTgGift: Boolean(m.realTgGift),
    listed,
    listPriceTon: listed && m.priceTon != null ? Number(m.priceTon) : null,
    meta: m,
  };
}

router.get("/", async (_req: Request, res: Response) => {
  try {
    const telegramId = getTelegramId(res);
    if (!telegramId) {
      res.status(401).json({ error: "Unauthorized" });
      return;
    }
    // Catalog starts empty until portal sync. Await only when empty; otherwise bg refresh.
    if (NFT_COLLECTIONS.length === 0) {
      try { await refreshNftCatalogFromPortal({ force: true }); } catch { /* keep empty */ }
    } else {
      void refreshNftCatalogFromPortal().catch(() => {});
    }
    const [user, nftRow, allItems] = await Promise.all([
      db.select().from(usersTable).where(eq(usersTable.telegramId, telegramId)).then((r) => r[0] ?? null),
      ensureNftRow(telegramId),
      db
        .select()
        .from(miniUserInventoryTable)
        .where(eq(miniUserInventoryTable.telegramId, telegramId))
        .orderBy(desc(miniUserInventoryTable.acquiredAt)),
    ]);

    // Fast path: map items without sequential await (no backdrop network per item)
    const mapped = allItems.map((it) => {
      const base = mapInvItem(it) as ReturnType<typeof mapInvItem> & { stakeValueTon?: number };
      const floor = resolveGiftValueTon(it.itemId, (it.meta ?? {}) as Record<string, unknown>);
      base.stakeValueTon = base.valueTon > 0 ? base.valueTon : floor;
      return base;
    });
    const inventory = mapped.filter((x) => !x.listed);
    const listed = mapped.filter((x) => x.listed);
    const collections = buildCollections(nftRow.collections as NftCollections);

    res.json({
      balances: { ton: Number(user?.ton ?? 0), tonyx: Number(user?.tonyxCoins ?? 0) },
      inventory,
      listed,
      collections,
    });
  } catch (err) {
    console.error("[inventory]", err);
    res.status(500).json({ error: "Internal server error" });
  }
});

router.post("/claim", async (req: Request, res: Response) => {
  try {
    const telegramId = getTelegramId(res);
    if (!telegramId) {
      res.status(401).json({ error: "Unauthorized" });
      return;
    }
    const nftId = String(req.body?.nftId ?? "").trim();
    if (!nftId) {
      res.status(400).json({ error: "nftId required" });
      return;
    }
    const cat = getNftCollection(nftId);
    if (!cat) {
      res.status(400).json({ error: "Unknown NFT collection" });
      return;
    }
    const nftRow = await ensureNftRow(telegramId);
    const collections: NftCollections = { ...((nftRow.collections as NftCollections) ?? {}) };
    const prog = collections[nftId] ?? { pieces: emptyPieces(9), claimed: 0 };
    let pieces = Array.isArray(prog.pieces) ? [...prog.pieces] : emptyPieces(9);
    while (pieces.length < 9) pieces.push(0);
    pieces = pieces.slice(0, 9);
    if (!isCollectionComplete(pieces)) {
      const owned = pieces.filter((p) => p >= 1).length;
      res.status(400).json({ error: "Collection incomplete", owned, total: 9 });
      return;
    }
    const [inserted] = await db
      .insert(miniUserInventoryTable)
      .values({
        telegramId,
        itemType: "nft_full",
        itemId: nftId,
        quantity: 1,
        meta: {
          source: "collection_claim",
          claimedAt: new Date().toISOString(),
          giftName: cat.nameRu,
          imageUrl: cat.imageUrl ?? null,
        },
      })
      .returning();
    const claimedTimes = (Number(prog.claimed) || 0) + 1;
    collections[nftId] = { pieces: emptyPieces(9), claimed: claimedTimes };
    const fragments = { ...(nftRow.fragments as Record<string, number>) };
    fragments[nftId] = 0;
    let assembled = Array.isArray(nftRow.assembled) ? [...nftRow.assembled] : [];
    if (!assembled.includes(nftId)) assembled.push(nftId);
    await db
      .update(miniNftInventoryTable)
      .set({ collections, fragments, assembled, updatedAt: new Date() })
      .where(eq(miniNftInventoryTable.telegramId, telegramId));
    const user = await db.select().from(usersTable).where(eq(usersTable.telegramId, telegramId)).then((r) => r[0] ?? null);
    const allItems = await db
      .select()
      .from(miniUserInventoryTable)
      .where(eq(miniUserInventoryTable.telegramId, telegramId))
      .orderBy(desc(miniUserInventoryTable.acquiredAt));
    const mapped = allItems.map(mapInvItem);
    res.json({
      ok: true,
      nftId,
      valueTon: cat.valueTon,
      nameRu: cat.nameRu,
      item: inserted
        ? {
            id: inserted.id,
            itemType: inserted.itemType,
            itemId: inserted.itemId,
            quantity: inserted.quantity,
            acquiredAt: inserted.acquiredAt,
            nameRu: cat.nameRu,
            nameEn: cat.nameEn,
            valueTon: cat.valueTon,
            imageUrl: cat.imageUrl ?? null,
            rarity: cat.rarity,
          }
        : null,
      inventory: mapped.filter((x) => !x.listed),
      collections: buildCollections(collections),
      balances: { ton: Number(user?.ton ?? 0), tonyx: Number(user?.tonyxCoins ?? 0) },
    });
  } catch (err) {
    console.error("[inventory/claim]", err);
    res.status(500).json({ error: "Internal server error" });
  }
});

export default router;
