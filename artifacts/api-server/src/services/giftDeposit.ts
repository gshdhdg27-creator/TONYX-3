import { db } from "@workspace/db";
import {
  usersTable,
  miniUserInventoryTable,
  systemSettingsTable,
} from "@workspace/db/schema";
import { eq, sql } from "drizzle-orm";
import {
  NFT_COLLECTIONS,
  getNftCollection,
  findNftCollection,
  resolveGiftValueTon,
  refreshNftCatalogFromPortal,
  slugGiftId,
} from "../lib/nft-catalog.js";

const NAME_ALIASES: Record<string, string> = {
  "hypno lollipop": "hypno_lollipop",
  hypnolollipop: "hypno_lollipop",
  "liberty figure": "liberty_figure",
  libertyfigure: "liberty_figure",
  "b-day candle": "bday_candle",
  "bday candle": "bday_candle",
  bdaycandle: "bday_candle",
  "moon pendant": "moon_pendant",
  moonpendant: "moon_pendant",
  "input key": "telegram_premium",
  inputkey: "telegram_premium",
  "telegram premium": "telegram_premium",
  "snoop cigar": "snoop_cigar",
  snoopcigar: "snoop_cigar",
  "royal dogg": "royal_dogg",
  royaldogg: "royal_dogg",
  "snoop dogg": "royal_dogg",
  "electric skull": "electric_skull",
  electricskull: "electric_skull",
  "neko helmet": "neko_helmet",
  nekohelmet: "neko_helmet",
  "heroic helmet": "heroic_helmet",
  heroichelmet: "heroic_helmet",
};

function norm(s: string): string {
  return s.toLowerCase().trim().replace(/[_\-]+/g, " ").replace(/\s+/g, " ");
}

/** RGB24 integer from Telegram → #rrggbb */
export function rgb24ToHex(n: unknown): string | null {
  if (typeof n !== "number" || !Number.isFinite(n)) return null;
  const v = Math.max(0, Math.min(0xffffff, Math.trunc(n))) >>> 0;
  return `#${v.toString(16).padStart(6, "0")}`;
}

function attrName(obj: Record<string, unknown> | null | undefined): string | null {
  if (!obj || typeof obj !== "object") return null;
  for (const k of ["name", "title", "emoji_name", "emojiName", "label"]) {
    const v = obj[k];
    if (typeof v === "string" && v.trim()) return v.trim();
  }
  return null;
}

export function matchGiftToCatalog(opts: {
  baseName?: string | null;
  name?: string | null;
  giftId?: string | null;
}): { id: string; nameRu: string; nameEn: string; valueTon: number; rarity: string; imageUrl: string | null } | null {
  const candidates = [opts.baseName, opts.name, opts.giftId].filter(Boolean) as string[];
  for (const raw of candidates) {
    const stripped = raw.replace(/\s*#\d+\s*$/, "").trim();
    const n = norm(stripped);
    const compact = n.replace(/\s+/g, "");
    const snake = n.replace(/\s+/g, "_");
    const aliasId = NAME_ALIASES[n] ?? NAME_ALIASES[compact];
    if (aliasId) {
      const c = getNftCollection(aliasId);
      if (c) return { id: c.id, nameRu: c.nameRu, nameEn: c.nameEn, valueTon: c.valueTon, rarity: c.rarity, imageUrl: c.imageUrl ?? null };
    }
    const byId = NFT_COLLECTIONS.find((c) => c.id === snake || c.id === compact || c.id === slugGiftId(stripped));
    if (byId) return { id: byId.id, nameRu: byId.nameRu, nameEn: byId.nameEn, valueTon: byId.valueTon, rarity: byId.rarity, imageUrl: byId.imageUrl ?? null };
    const byName = NFT_COLLECTIONS.find(
      (c) => norm(c.nameEn) === n || norm(c.nameRu) === n || norm(c.nameEn).replace(/\s+/g, "") === compact,
    );
    if (byName) return { id: byName.id, nameRu: byName.nameRu, nameEn: byName.nameEn, valueTon: byName.valueTon, rarity: byName.rarity, imageUrl: byName.imageUrl ?? null };
  }
  return null;
}

async function ensureUser(telegramId: string) {
  const existing = await db.select().from(usersTable).where(eq(usersTable.telegramId, telegramId)).limit(1);
  if (existing.length) return;
  await db.insert(usersTable).values({ telegramId }).onConflictDoNothing();
}

async function alreadyCredited(ownedGiftId: string | null | undefined): Promise<boolean> {
  if (!ownedGiftId) return false;
  try {
    const rows = await db.execute(sql`SELECT id FROM mini_user_inventory WHERE meta->>'ownedGiftId' = ${ownedGiftId} LIMIT 1`);
    const arr = (rows as unknown as { rows?: unknown[] }).rows ?? (rows as unknown as unknown[]);
    return Array.isArray(arr) && arr.length > 0;
  } catch {
    return false;
  }
}

export type GiftDepositResult =
  | { ok: true; nftId: string; nameRu: string; inventoryId: number; telegramId: string }
  | { ok: false; reason: string };

export async function creditGiftToInventory(params: {
  creditToTelegramId: string;
  baseName?: string | null;
  name?: string | null;
  giftId?: string | null;
  number?: number | null;
  model?: string | null;
  backdrop?: string | null;
  symbol?: string | null;
  backdropCenter?: string | null;
  backdropEdge?: string | null;
  ownedGiftId?: string | null;
  senderId?: string | null;
  source: "business_profile" | "bot_chat" | "scan";
}): Promise<GiftDepositResult> {
  // Ensure portal prices are loaded before matching
  try {
    await refreshNftCatalogFromPortal({ force: false });
  } catch {
    /* keep whatever catalog we have */
  }

  const matched = matchGiftToCatalog({
    baseName: params.baseName,
    name: params.name,
    giftId: params.giftId,
  });

  const giftBase =
    params.baseName ||
    params.name?.replace(/\s*#\d+\s*$/, "").trim() ||
    matched?.nameEn ||
    params.giftId ||
    null;

  if (!giftBase && !matched) {
    return { ok: false, reason: `Gift not identifiable: ${params.baseName ?? params.name ?? params.giftId ?? "?"}` };
  }

  if (await alreadyCredited(params.ownedGiftId)) {
    return { ok: false, reason: "Already credited" };
  }

  await ensureUser(params.creditToTelegramId);

  const displayName = matched?.nameEn || matched?.nameRu || String(giftBase);
  // Prefer portal short_name as itemId so inventory price resolution always hits catalog
  const itemId = matched?.id || slugGiftId(String(giftBase));
  const baseForAssets = params.baseName || matched?.nameEn || String(giftBase);
  const model = (params.model || "").trim() || null;
  const symbol = (params.symbol || "").trim() || null;
  const backdrop = (params.backdrop || "").trim() || null;

  const modelImageUrl =
    model && baseForAssets
      ? `https://api.changes.tg/model/${encodeURIComponent(String(baseForAssets))}/${encodeURIComponent(model)}.png?size=256`
      : null;
  const symbolImageUrl =
    symbol && baseForAssets
      ? `https://api.changes.tg/symbol/${encodeURIComponent(String(baseForAssets))}/${encodeURIComponent(symbol)}.png?size=128`
      : null;
  const patternImageUrl =
    symbol && baseForAssets
      ? `https://api.changes.tg/pattern/${encodeURIComponent(String(baseForAssets))}/${encodeURIComponent(symbol)}.png?size=128`
      : null;
  const coverUrl = `https://api.changes.tg/original/${encodeURIComponent(String(baseForAssets))}.png?size=256`;

  // Portal floor price — always store live value so inventory is correct even before next catalog refresh
  const portalFloor =
    (matched && matched.valueTon > 0 ? matched.valueTon : 0) ||
    resolveGiftValueTon(itemId, {
      tgBaseName: params.baseName ?? baseForAssets,
      giftName: displayName,
      collectionName: displayName,
      shortName: itemId,
    });

  const meta: Record<string, unknown> = {
    source: params.source,
    giftName: displayName,
    collectionName: displayName,
    shortName: itemId,
    short: itemId,
    imageUrl: modelImageUrl || matched?.imageUrl || coverUrl,
    modelImageUrl,
    symbolImageUrl,
    patternImageUrl,
    number: params.number ?? null,
    giftNumber: params.number ?? null,
    model,
    backdrop,
    symbol,
    backdropCenter: params.backdropCenter ?? null,
    backdropEdge: params.backdropEdge ?? null,
    ownedGiftId: params.ownedGiftId ?? null,
    tgBaseName: params.baseName ?? baseForAssets,
    tgName: params.name ?? null,
    senderId: params.senderId ?? null,
    depositedAt: new Date().toISOString(),
    realTgGift: true,
    kind: "tg_gift",
    valueTon: portalFloor > 0 ? portalFloor : 0,
  };

  const [row] = await db
    .insert(miniUserInventoryTable)
    .values({
      telegramId: params.creditToTelegramId,
      itemType: "nft_full",
      itemId,
      quantity: 1,
      meta,
    })
    .returning();

  console.log(
    `[giftDeposit] ${params.creditToTelegramId} ← ${itemId} (#${params.number ?? "?"}) ` +
      `model=${model ?? "-"} symbol=${symbol ?? "-"} backdrop=${backdrop ?? "-"} ` +
      `valueTon=${meta.valueTon} via ${params.source}`,
  );

  return { ok: true, nftId: itemId, nameRu: displayName, inventoryId: row.id, telegramId: params.creditToTelegramId };
}

const BC_KEY = "tg_business_connection_id";
const BC_OWNER_KEY = "tg_business_owner_id";

export async function saveBusinessConnection(connectionId: string, ownerTelegramId: string) {
  const upsert = async (key: string, value: string) => {
    const existing = await db.select().from(systemSettingsTable).where(eq(systemSettingsTable.key, key));
    if (existing.length) {
      await db.update(systemSettingsTable).set({ value, updatedAt: new Date() }).where(eq(systemSettingsTable.key, key));
    } else {
      await db.insert(systemSettingsTable).values({ key, value });
    }
  };
  await Promise.all([upsert(BC_KEY, connectionId), upsert(BC_OWNER_KEY, ownerTelegramId)]);
}

export async function getBusinessConnection(): Promise<{ connectionId: string | null; ownerId: string | null }> {
  const rows = await db.select().from(systemSettingsTable);
  const s: Record<string, string> = {};
  for (const r of rows) s[r.key] = r.value;
  return { connectionId: s[BC_KEY] ?? null, ownerId: s[BC_OWNER_KEY] ?? null };
}

export function parseUniqueGiftPayload(msg: Record<string, unknown>): {
  baseName?: string;
  name?: string;
  number?: number;
  model?: string;
  backdrop?: string;
  symbol?: string;
  backdropCenter?: string;
  backdropEdge?: string;
  ownedGiftId?: string;
  senderId?: string;
} | null {
  const ug =
    (msg.unique_gift as Record<string, unknown> | undefined) ??
    (msg.uniqueGift as Record<string, unknown> | undefined);
  if (!ug) return null;

  // Telegram: UniqueGiftInfo.gift = UniqueGift; some payloads put attrs on ug itself
  const gift = (ug.gift as Record<string, unknown>) ?? ug;

  const modelObj = (gift.model as Record<string, unknown> | undefined) ?? (ug.model as Record<string, unknown> | undefined);
  const symbolObj = (gift.symbol as Record<string, unknown> | undefined) ?? (ug.symbol as Record<string, unknown> | undefined);
  const backdropObj =
    (gift.backdrop as Record<string, unknown> | undefined) ?? (ug.backdrop as Record<string, unknown> | undefined);

  // UniqueGiftBackdrop.colors: { center_color, edge_color, symbol_color, text_color } as RGB24 ints
  const colors =
    (backdropObj?.colors as Record<string, unknown> | undefined) ??
    (typeof backdropObj?.center_color === "number" ? backdropObj : undefined);
  const center =
    rgb24ToHex(colors?.center_color) ||
    rgb24ToHex(colors?.centerColor) ||
    rgb24ToHex(backdropObj?.center_color) ||
    rgb24ToHex(backdropObj?.centerColor);
  const edge =
    rgb24ToHex(colors?.edge_color) ||
    rgb24ToHex(colors?.edgeColor) ||
    rgb24ToHex(backdropObj?.edge_color) ||
    rgb24ToHex(backdropObj?.edgeColor);

  const sender =
    (ug.sender_user as { id?: number } | undefined) ??
    (ug.senderUser as { id?: number } | undefined) ??
    (msg.from as { id?: number } | undefined);

  return {
    baseName: (gift.base_name as string) ?? (gift.baseName as string) ?? undefined,
    name: (gift.name as string) ?? undefined,
    number: typeof gift.number === "number" ? gift.number : undefined,
    model: attrName(modelObj) ?? undefined,
    symbol: attrName(symbolObj) ?? undefined,
    backdrop: attrName(backdropObj) ?? undefined,
    backdropCenter: center ?? undefined,
    backdropEdge: edge ?? undefined,
    ownedGiftId: (ug.owned_gift_id as string) ?? (ug.ownedGiftId as string) ?? undefined,
    senderId: sender?.id != null ? String(sender.id) : undefined,
  };
}

export async function scanBusinessGifts(): Promise<{
  ok: boolean;
  credited: number;
  skipped: number;
  unknown: string[];
  error?: string;
  ownerId?: string | null;
}> {
  const BOT_TOKEN = process.env.TELEGRAM_BOT_TOKEN;
  const { connectionId, ownerId } = await getBusinessConnection();
  if (!connectionId || !ownerId) {
    return { ok: false, credited: 0, skipped: 0, unknown: [], error: "No business connection — reconnect bot in Telegram Business" };
  }
  if (!BOT_TOKEN) {
    return { ok: false, credited: 0, skipped: 0, unknown: [], error: "TELEGRAM_BOT_TOKEN missing" };
  }

  try {
    await refreshNftCatalogFromPortal({ force: false });
  } catch { /* */ }

  const tgRes = await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/getBusinessAccountGifts`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ business_connection_id: connectionId, exclude_unsaved: false, limit: 100 }),
  });
  const data = (await tgRes.json()) as { ok?: boolean; result?: { gifts?: Array<Record<string, unknown>> }; description?: string };
  if (!data.ok) {
    return { ok: false, credited: 0, skipped: 0, unknown: [], error: data.description ?? "getBusinessAccountGifts failed", ownerId };
  }

  let credited = 0;
  let skipped = 0;
  const unknown: string[] = [];

  for (const g of data.result?.gifts ?? []) {
    if ((g.type as string) !== "unique") {
      skipped++;
      continue;
    }
    const gift = (g.gift as Record<string, unknown>) ?? {};
    const model = gift.model as Record<string, unknown> | undefined;
    const backdrop = gift.backdrop as Record<string, unknown> | undefined;
    const symbol = gift.symbol as Record<string, unknown> | undefined;
    const colors = (backdrop?.colors as Record<string, unknown> | undefined) ?? undefined;
    const sender = g.sender_user as { id?: number } | undefined;
    const baseName = (gift.base_name as string) ?? null;
    const name = (gift.name as string) ?? null;

    const result = await creditGiftToInventory({
      creditToTelegramId: ownerId,
      baseName,
      name,
      number: typeof gift.number === "number" ? gift.number : null,
      model: attrName(model),
      backdrop: attrName(backdrop),
      symbol: attrName(symbol),
      backdropCenter: rgb24ToHex(colors?.center_color) || rgb24ToHex(backdrop?.center_color),
      backdropEdge: rgb24ToHex(colors?.edge_color) || rgb24ToHex(backdrop?.edge_color),
      ownedGiftId: (g.owned_gift_id as string) ?? null,
      senderId: sender?.id != null ? String(sender.id) : null,
      source: "scan",
    });

    if (result.ok) credited++;
    else if (result.reason.startsWith("Gift not identifiable")) {
      unknown.push(baseName ?? name ?? "?");
      skipped++;
    } else skipped++;
  }

  return { ok: true, credited, skipped, unknown, ownerId };
}
