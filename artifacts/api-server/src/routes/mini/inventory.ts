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

function isListableType(itemType: string): boolean {
  const t = (itemType || "").toLowerCase();
  return t === "nft_full" || t === "nft" || t === "gift" || t === "tg_gift" || t.includes("nft");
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


/** Rebuild changes.tg asset URLs from gift base + attr names (fixes old deposits). */
function giftAssetBase(m: Record<string, unknown>, colName?: string | null): string {
  const candidates = [
    m.tgBaseName,
    m.collectionName,
    typeof m.giftName === "string" ? String(m.giftName).replace(/\s*#\d+\s*$/, "").trim() : null,
    colName,
  ];
  for (const c of candidates) {
    if (typeof c === "string" && c.trim()) return c.trim();
  }
  return "";
}

function rebuildModelUrl(base: string, model: string | null | undefined): string | null {
  if (!base || !model) return null;
  return `https://api.changes.tg/model/${encodeURIComponent(base)}/${encodeURIComponent(model)}.png?size=256`;
}
function rebuildSymbolUrl(base: string, symbol: string | null | undefined): string | null {
  if (!base || !symbol) return null;
  return `https://api.changes.tg/symbol/${encodeURIComponent(base)}/${encodeURIComponent(symbol)}.png?size=128`;
}
function rebuildPatternUrl(base: string, symbol: string | null | undefined): string | null {
  if (!base || !symbol) return null;
  return `https://api.changes.tg/pattern/${encodeURIComponent(base)}/${encodeURIComponent(symbol)}.png?size=128`;
}

type BackdropColors = { center: string; edge: string };
const backdropColorCache = new Map<string, BackdropColors | null>();
const backdropFetchInflight = new Map<string, Promise<BackdropColors | null>>();

function rgbOrHexToCss(v: unknown): string | null {
  if (typeof v === "string" && /^#?[0-9a-fA-F]{6}$/.test(v.trim())) {
    return v.startsWith("#") ? v : `#${v}`;
  }
  if (typeof v === "number" && Number.isFinite(v)) {
    const n = Math.max(0, Math.min(0xffffff, Math.trunc(v))) >>> 0;
    return `#${n.toString(16).padStart(6, "0")}`;
  }
  return null;
}

function normAttr(s: string): string {
  return s.toLowerCase().replace(/[''`]/g, "").replace(/[^a-z0-9]+/g, " ").trim().replace(/\s+/g, " ");
}

/** Look up backdrop center/edge colors from changes.tg (cached). */
async function lookupBackdropColors(giftBase: string, backdropName: string): Promise<BackdropColors | null> {
  if (!giftBase || !backdropName) return null;
  const key = `${giftBase}::${backdropName}`.toLowerCase();
  if (backdropColorCache.has(key)) return backdropColorCache.get(key) ?? null;
  const existing = backdropFetchInflight.get(key);
  if (existing) return existing;

  const p = (async (): Promise<BackdropColors | null> => {
    const bases = Array.from(new Set([
      giftBase,
      giftBase.replace(/\s+/g, " ").trim(),
    ]));
    for (const b of bases) {
      const urls = [
        `https://api.changes.tg/backdrops/${encodeURIComponent(b)}?sorted`,
        `https://api.changes.tg/backdrops/${encodeURIComponent(b.toLowerCase().replace(/\s+/g, "_"))}?sorted`,
      ];
      for (const url of urls) {
        try {
          const res = await fetch(url, {
            headers: { Accept: "application/json", "User-Agent": "TONYX/1.0" },
            signal: AbortSignal.timeout(8_000),
          });
          if (!res.ok) continue;
          const rows = (await res.json()) as Array<Record<string, unknown>>;
          if (!Array.isArray(rows)) continue;
          const target = normAttr(backdropName);
          const hit = rows.find((r) => normAttr(String(r.name || "")) === target);
          if (!hit) continue;
          const hex = (hit.hex as Record<string, unknown> | undefined) ?? {};
          const center =
            rgbOrHexToCss(hex.centerColor) ||
            rgbOrHexToCss(hit.centerColor) ||
            rgbOrHexToCss(hit.center_color);
          const edge =
            rgbOrHexToCss(hex.edgeColor) ||
            rgbOrHexToCss(hit.edgeColor) ||
            rgbOrHexToCss(hit.edge_color);
          if (center && edge) {
            const out = { center, edge };
            backdropColorCache.set(key, out);
            return out;
          }
        } catch {
          /* try next */
        }
      }
    }
    backdropColorCache.set(key, null);
    return null;
  })();

  backdropFetchInflight.set(key, p);
  try {
    return await p;
  } finally {
    backdropFetchInflight.delete(key);
  }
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
  const base = giftAssetBase(m, collectionName);

  // Always rebuild image URLs from names — fixes broken/old deposit links
  const modelImageUrl = rebuildModelUrl(base, model) || (typeof m.modelImageUrl === "string" ? m.modelImageUrl : null);
  const symbolImageUrl = rebuildSymbolUrl(base, symbol) || (typeof m.symbolImageUrl === "string" ? m.symbolImageUrl : null);
  const patternImageUrl = rebuildPatternUrl(base, symbol) || (typeof m.patternImageUrl === "string" ? m.patternImageUrl : null);

  // Live catalog price only — never show frozen deposit-time meta.valueTon
  let v = resolveGiftValueTon(it.itemId, m);
  if (!(v > 0)) {
    // harder match by gift / collection name for very old rows
    v = resolveGiftValueTon(
      (m.tgBaseName as string) || (m.short_name as string) || (m.shortName as string) || it.itemId,
      m,
    );
  }
  if (v > 0) m.valueTon = v; // stamp so clients reading meta also see live price

  return {
    id: it.id,
    itemType: it.itemType,
    itemId: it.itemId,
    quantity: it.quantity,
    acquiredAt: it.acquiredAt,
    nameRu: (m.giftName as string) || col?.nameRu || it.itemId,
    nameEn: collectionName || col?.nameEn || it.itemId,
    valueTon: Number.isFinite(v) && v > 0 ? v : 0,
    imageUrl: modelImageUrl || (m.imageUrl as string) || col?.imageUrl || null,
    modelImageUrl,
    symbolImageUrl,
    patternImageUrl,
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
    // Ensure portal prices are loaded before collections/inventory values
    try { await refreshNftCatalogFromPortal({ force: true }); } catch { /* keep seed */ }
    const [user, nftRow, allItems] = await Promise.all([
      db.select().from(usersTable).where(eq(usersTable.telegramId, telegramId)).then((r) => r[0] ?? null),
      ensureNftRow(telegramId),
      db
        .select()
        .from(miniUserInventoryTable)
        .where(eq(miniUserInventoryTable.telegramId, telegramId))
        .orderBy(desc(miniUserInventoryTable.acquiredAt)),
    ]);

    // valueTon + stakeValueTon: (model+symbol+backdrop)/3.5, never below collection floor
    // Also repair old gifts: images + backdrop colors
    const mapped = [];
    for (const it of allItems) {
      const base = mapInvItem(it) as ReturnType<typeof mapInvItem> & { stakeValueTon?: number };
      const meta = { ...((it.meta ?? {}) as Record<string, unknown>) };
      const floor = resolveGiftValueTon(it.itemId, meta);

      // Fill missing backdrop colors from changes.tg for old deposits
      let colorsRepaired = false;
      const giftBase = giftAssetBase(meta, base.collectionName);
      const backdropName = typeof base.backdrop === "string" ? base.backdrop : "";
      if (giftBase && backdropName && (!base.backdropCenter || !base.backdropEdge)) {
        try {
          const colors = await lookupBackdropColors(giftBase, backdropName);
          if (colors) {
            base.backdropCenter = colors.center;
            base.backdropEdge = colors.edge;
            colorsRepaired = true;
          }
        } catch { /* keep defaults */ }
      }

      let live = floor;
      try {
        const byModel = await resolveUniqueGiftValueTon(it.itemId, meta, { min: 0.1 });
        if (byModel > 0) live = byModel;
      } catch {
        /* keep floor */
      }
      // Second chance: resolve by collection/gift name if itemId is weird/old
      if (!(live > 0)) {
        try {
          const altId =
            (meta.tgBaseName as string) ||
            (meta.collectionName as string) ||
            (meta.giftName as string) ||
            it.itemId;
          const alt = await resolveUniqueGiftValueTon(altId, meta, { min: 0.1 });
          if (alt > 0) live = alt;
        } catch { /* ignore */ }
      }
      if (live > 0) base.valueTon = live;
      base.stakeValueTon = live > 0 ? live : floor;

      // ALWAYS stamp live price into response meta (UI / games must not see old meta.valueTon)
      if (live > 0) {
        meta.valueTon = live;
        base.meta = meta;
      }

      // Persist repaired images/colors/price into DB (best-effort)
      const modelUrl = base.modelImageUrl;
      const symbolUrl = base.symbolImageUrl;
      const patternUrl = base.patternImageUrl;
      const oldMetaPrice = Number((it.meta as any)?.valueTon);
      const needPersist =
        colorsRepaired ||
        (live > 0 && oldMetaPrice !== live) ||
        (modelUrl && meta.modelImageUrl !== modelUrl) ||
        (symbolUrl && meta.symbolImageUrl !== symbolUrl) ||
        (patternUrl && meta.patternImageUrl !== patternUrl);
      if (needPersist) {
        if (live > 0) meta.valueTon = live;
        if (modelUrl) meta.modelImageUrl = modelUrl;
        if (symbolUrl) meta.symbolImageUrl = symbolUrl;
        if (patternUrl) meta.patternImageUrl = patternUrl;
        if (base.imageUrl) meta.imageUrl = base.imageUrl;
        if (base.backdropCenter) meta.backdropCenter = base.backdropCenter;
        if (base.backdropEdge) meta.backdropEdge = base.backdropEdge;
        meta.kind = "tg_gift";
        void db
          .update(miniUserInventoryTable)
          .set({ meta })
          .where(eq(miniUserInventoryTable.id, it.id))
          .catch(() => {});
      }

      mapped.push(base);
    }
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

router.get("/listings", async (_req: Request, res: Response) => {
  try {
    try {
      const srows = await db.select().from(systemSettingsTable);
      const s: Record<string, string> = {};
      for (const r of srows) s[r.key] = r.value;
      if ((s["nft_market_enabled"] ?? "1") === "0") {
        res.json({ listings: [], buyEnabled: false, enabled: false });
        return;
      }
    } catch {
      /* */
    }
    const rows = await db.select().from(miniUserInventoryTable).orderBy(desc(miniUserInventoryTable.acquiredAt));
    const listings = [];
    for (const it of rows) {
      const m = (it.meta ?? {}) as Record<string, unknown>;
      if (!isListedMeta(m)) continue;
      const col = findNftCollection({ itemId: it.itemId, meta: m }) ?? getNftCollection(it.itemId);
      // listed sale price stays as seller set; floor hint uses portal
      const priceTon = Number(m.priceTon) || resolveGiftValueTon(it.itemId, m) || 0;
      const collectionName =
        (typeof m.collectionName === "string" && m.collectionName) ||
        (typeof m.tgBaseName === "string" && m.tgBaseName) ||
        (typeof m.giftName === "string" ? String(m.giftName).replace(/\s*#\d+\s*$/, "").trim() : null) ||
        col?.nameEn ||
        col?.nameRu ||
        null;
      listings.push({
        id: it.id,
        inventoryId: it.id,
        sellerId: it.telegramId,
        nftId: it.itemId,
        nameRu: (m.giftName as string) || col?.nameRu || it.itemId,
        nameEn: collectionName || col?.nameEn || it.itemId,
        imageUrl: (m.modelImageUrl as string) || (m.imageUrl as string) || col?.imageUrl || null,
        modelImageUrl: (m.modelImageUrl as string) || null,
        symbolImageUrl: (m.symbolImageUrl as string) || null,
        patternImageUrl: (m.patternImageUrl as string) || null,
        rarity: col?.rarity ?? null,
        number: m.giftNumber != null ? Number(m.giftNumber) : m.number != null ? Number(m.number) : null,
        model: m.model ?? null,
        backdrop: m.backdrop ?? null,
        symbol: m.symbol ?? null,
        backdropCenter: (m.backdropCenter as string) || null,
        backdropEdge: (m.backdropEdge as string) || null,
        collectionName,
        kind: m.kind === "tg_gift" || Boolean(m.model && m.symbol && m.backdrop) ? "tg_gift" : null,
        ownedGiftId: (m.ownedGiftId as string) || null,
        realTgGift: Boolean(m.realTgGift),
        priceTon,
        listedAt: m.listedAt ?? it.acquiredAt,
      });
    }
    let buyEnabled = false;
    try {
      const srows = await db.select().from(systemSettingsTable);
      const s: Record<string, string> = {};
      for (const r of srows) s[r.key] = r.value;
      buyEnabled = (s["nft_market_buy_enabled"] ?? "0") === "1";
    } catch {
      /* */
    }
    res.json({ listings, buyEnabled, enabled: true, count: listings.length });
  } catch (err) {
    console.error("[inventory/listings]", err);
    res.status(500).json({ error: "Internal server error" });
  }
});

async function listItem(req: Request, res: Response) {
  try {
    const telegramId = getTelegramId(res);
    if (!telegramId) {
      res.status(401).json({ error: "Unauthorized" });
      return;
    }
    const inventoryId = Number(req.body?.inventoryId);
    const priceTon = Number(req.body?.priceTon);
    if (!inventoryId || Number.isNaN(inventoryId)) {
      res.status(400).json({ error: "inventoryId required" });
      return;
    }
    if (!Number.isFinite(priceTon) || priceTon <= 0) {
      res.status(400).json({ error: "priceTon must be > 0" });
      return;
    }
    const item = await db
      .select()
      .from(miniUserInventoryTable)
      .where(and(eq(miniUserInventoryTable.id, inventoryId), eq(miniUserInventoryTable.telegramId, telegramId)))
      .then((r) => r[0] ?? null);
    if (!item) {
      res.status(404).json({ error: "Item not found" });
      return;
    }
    if (!isListableType(item.itemType)) {
      res.status(400).json({ error: `Only NFT can be listed (got ${item.itemType})` });
      return;
    }
    const meta = { ...(item.meta ?? {}), listed: true, priceTon, listedAt: new Date().toISOString() };
    await db.update(miniUserInventoryTable).set({ meta }).where(eq(miniUserInventoryTable.id, item.id));
    res.json({ ok: true, inventoryId: item.id, priceTon, nftId: item.itemId, listed: true });
  } catch (err) {
    console.error("[inventory/list]", err);
    res.status(500).json({ error: "Internal server error" });
  }
}

router.post("/list", listItem);
router.post("/sell", listItem);

router.post("/unlist", async (req: Request, res: Response) => {
  try {
    const telegramId = getTelegramId(res);
    if (!telegramId) {
      res.status(401).json({ error: "Unauthorized" });
      return;
    }
    const inventoryId = Number(req.body?.inventoryId);
    const item = await db
      .select()
      .from(miniUserInventoryTable)
      .where(and(eq(miniUserInventoryTable.id, inventoryId), eq(miniUserInventoryTable.telegramId, telegramId)))
      .then((r) => r[0] ?? null);
    if (!item) {
      res.status(404).json({ error: "Item not found" });
      return;
    }
    const meta = { ...(item.meta ?? {}) } as Record<string, unknown>;
    delete meta.listed;
    delete meta.priceTon;
    delete meta.listedAt;
    await db.update(miniUserInventoryTable).set({ meta }).where(eq(miniUserInventoryTable.id, item.id));
    res.json({ ok: true });
  } catch (err) {
    console.error("[inventory/unlist]", err);
    res.status(500).json({ error: "Internal server error" });
  }
});

router.post("/buy", async (req: Request, res: Response) => {
  try {
    const telegramId = getTelegramId(res);
    if (!telegramId) {
      res.status(401).json({ error: "Unauthorized" });
      return;
    }
    try {
      const rows = await db.select().from(systemSettingsTable);
      const s: Record<string, string> = {};
      for (const r of rows) s[r.key] = r.value;
      if ((s["nft_market_enabled"] ?? "1") === "0") {
        res.status(403).json({ error: "NFT Market disabled by admin" });
        return;
      }
      if ((s["nft_market_buy_enabled"] ?? "0") !== "1") {
        res.status(403).json({ error: "NFT purchase disabled by admin" });
        return;
      }
    } catch {
      /* fail-open */
    }
    const inventoryId = Number(req.body?.inventoryId);
    if (!inventoryId || Number.isNaN(inventoryId)) {
      res.status(400).json({ error: "inventoryId required" });
      return;
    }
    const item = await db
      .select()
      .from(miniUserInventoryTable)
      .where(eq(miniUserInventoryTable.id, inventoryId))
      .then((r) => r[0] ?? null);
    if (!item) {
      res.status(404).json({ error: "Listing not found" });
      return;
    }
    const m = (item.meta ?? {}) as Record<string, unknown>;
    if (!isListedMeta(m)) {
      res.status(400).json({ error: "Item is not listed" });
      return;
    }
    if (item.telegramId === telegramId) {
      res.status(400).json({ error: "Cannot buy your own NFT" });
      return;
    }
    const priceTon = Number(m.priceTon);
    if (!Number.isFinite(priceTon) || priceTon <= 0) {
      res.status(400).json({ error: "Invalid price" });
      return;
    }
    const FEE = 0.01;
    const feeTon = Math.round(priceTon * FEE * 1e8) / 1e8;
    const sellerGets = Math.round((priceTon - feeTon) * 1e8) / 1e8;
    const buyer = await db.select().from(usersTable).where(eq(usersTable.telegramId, telegramId)).then((r) => r[0] ?? null);
    if (!buyer) {
      res.status(404).json({ error: "Buyer not found" });
      return;
    }
    const buyerTon = Number(buyer.ton);
    if (buyerTon < priceTon) {
      res.status(400).json({ error: "Not enough TON", need: priceTon, have: buyerTon });
      return;
    }
    const seller = await db
      .select()
      .from(usersTable)
      .where(eq(usersTable.telegramId, item.telegramId))
      .then((r) => r[0] ?? null);
    const newBuyerTon = Math.round((buyerTon - priceTon) * 1e8) / 1e8;
    const newSellerTon = seller ? Math.round((Number(seller.ton) + sellerGets) * 1e8) / 1e8 : null;
    const newMeta = {
      source: "p2p_buy",
      boughtAt: new Date().toISOString(),
      fromSeller: item.telegramId,
      paidTon: priceTon,
      feeTon,
      giftName: m.giftName,
      model: m.model,
      backdrop: m.backdrop,
      symbol: m.symbol,
      imageUrl: m.imageUrl,
      modelImageUrl: m.modelImageUrl,
      symbolImageUrl: m.symbolImageUrl,
      patternImageUrl: m.patternImageUrl,
      number: m.number,
      giftNumber: m.giftNumber,
      ownedGiftId: m.ownedGiftId,
      tgBaseName: m.tgBaseName,
      collectionName: m.collectionName,
      realTgGift: m.realTgGift,
      backdropCenter: m.backdropCenter,
      backdropEdge: m.backdropEdge,
      kind: m.kind,
      valueTon: m.valueTon || priceTon,
    };
    await Promise.all([
      db.update(miniUserInventoryTable).set({ telegramId, meta: newMeta, acquiredAt: new Date() }).where(eq(miniUserInventoryTable.id, item.id)),
      db.update(usersTable).set({ ton: String(newBuyerTon), updatedAt: new Date() }).where(eq(usersTable.telegramId, telegramId)),
      seller && newSellerTon != null
        ? db.update(usersTable).set({ ton: String(newSellerTon), updatedAt: new Date() }).where(eq(usersTable.telegramId, item.telegramId))
        : Promise.resolve(),
    ]);
    res.json({
      ok: true,
      nftId: item.itemId,
      paidTon: priceTon,
      feeTon,
      sellerReceived: sellerGets,
      balances: { ton: newBuyerTon, tonyx: buyer.tonyxCoins },
    });
  } catch (err) {
    console.error("[inventory/buy]", err);
    res.status(500).json({ error: "Internal server error" });
  }
});

export default router;
