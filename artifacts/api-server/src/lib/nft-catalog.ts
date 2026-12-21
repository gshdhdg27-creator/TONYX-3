/**
 * NFT catalog — live floors:
 *   0) Portals PUBLIC API https://portal-market.com/api/collections/floors (no auth) — PRIMARY
 *   1) Portals Partners API (env PORTALS_PARTNER_TOKEN) — when subscription active
 *   2) GiftsWatch / Atlannn / tggifts — fill gaps only
 *   3) ssamy2 Gifts_Details — names/images only (prices often STALE)
 *
 * Collections / inventory floor: Portals floor.
 * Stakes / unique: (model + symbol + backdrop) / 3.5, never below collection floor.
 */

export type NftRarity = "common" | "rare" | "epic" | "legendary";

export interface NftCollection {
  id: string;
  nameRu: string;
  nameEn: string;
  valueTon: number;
  rarity: NftRarity;
  piecesCount: number;
  imageUrl?: string | null;
  pieceImages?: (string | null)[];
}

const TG = "https://raw.githubusercontent.com/ssamy2/TG_Photos/main/webp/by_name/";
const PORTAL_BASE = "https://raw.githubusercontent.com/ssamy2/TelegramGiftsAssests/main";
const PORTAL_URLS = [
  "https://cdn.jsdelivr.net/gh/ssamy2/TelegramGiftsAssests@main/Gifts_Details.json",
  "https://fastly.jsdelivr.net/gh/ssamy2/TelegramGiftsAssests@main/Gifts_Details.json",
  `${PORTAL_BASE}/Gifts_Details.json`,
];

/** Free Fragment floors (CC BY 4.0 — Data: TG Gifts tggifts.com) */
const TG_GIFTS_FLOORS_URLS = [
  "https://tggifts.com/data/floors-daily.json",
];

/** Free daily Fragment floors (Atlannn open dataset) */
const ATLANNN_FLOORS_URLS = [
  "https://atlannn.github.io/telegram-gifts-floor-price/api/v1/latest.json",
  "https://raw.githubusercontent.com/Atlannn/telegram-gifts-floor-price/main/docs/api/v1/latest.json",
];

/** GiftsWatch floor tracker — Getgems decimals (live-ish HTML) */
const GIFTSWATCH_TRACKER_URL = "https://giftswatchdata.com/telegram-gift-floor-tracker";

/** Portals PUBLIC floors — no partner key required, real marketplace floors */
const PORTALS_PUBLIC_FLOORS_URL = "https://portal-market.com/api/collections/floors";

/** Portals Partners API — set PORTALS_PARTNER_TOKEN in Vercel env (never commit the key). */
const PORTALS_API_BASE = "https://portal-market.com/partners";
function portalsAuthHeader(): string | null {
  const tok = (process.env.PORTALS_PARTNER_TOKEN || process.env.PORTALS_API_KEY || "").trim();
  if (!tok) return null;
  // accept raw key or already-prefixed
  if (/^partners\s+/i.test(tok)) return tok;
  return `partners ${tok}`;
}


const PHOTO_SHORT: Record<string, string> = {
  durov_cap: "durovs_cap",
  snow_mitten: "snow_mittens",
  golden_star: "hanging_star",
  luxury_watch: "swiss_watch",
  royal_dogg: "snoop_dogg",
  snoopy_dogg: "snoop_dogg",
  telegram_premium: "input_key",
};

function img(id: string) {
  return `${TG}${PHOTO_SHORT[id] ?? id}.webp`;
}

function rarityByPrice(ton: number): NftRarity {
  if (ton >= 200) return "legendary";
  if (ton >= 40) return "epic";
  if (ton >= 12) return "rare";
  return "common";
}

const RARITY_OVERRIDE: Record<string, NftRarity> = {
  plush_pepe: "legendary",
  telegram_pin: "legendary",
  heart_locket: "legendary",
  algorithm_cup: "legendary",
  intelligence_cup: "legendary",
  durovs_cap: "legendary",
  durovs_figurine: "legendary",
};

export let NFT_COLLECTIONS: NftCollection[] = [];
export let NFT_COLLECTION_IDS: string[] = [];

let lastPortalSyncAt = 0;
let lastPortalError: string | null = null;
let syncInFlight: Promise<void> | null = null;
let lastSyncUpdated = 0;
let lastSyncAdded = 0;

/** Per-collection component prices from models/{id}/prices.json */
type ComponentPrices = {
  models: Record<string, number>;
  symbols: Record<string, number>;
  backdrops: Record<string, number>;
  fetchedAt: number;
};
const componentCache = new Map<string, ComponentPrices>();
const componentInFlight = new Map<string, Promise<ComponentPrices>>();

/** Cached Portals attribute floors (models/symbols/backdrops) by collection short name */
let portalsAttrCache: {
  fetchedAt: number;
  byCollection: Map<string, ComponentPrices>;
} | null = null;


export function getNftCollection(id: string): NftCollection | undefined {
  if (!id) return undefined;
  const key = String(id).trim().toLowerCase();
  const compact = normalizeGiftKey(key);
  return (
    NFT_COLLECTIONS.find((c) => c.id === key) ??
    NFT_COLLECTIONS.find((c) => c.id === id) ??
    NFT_COLLECTIONS.find((c) => normalizeGiftKey(c.id) === compact) ??
    NFT_COLLECTIONS.find((c) => normalizeGiftKey(c.nameEn) === compact || normalizeGiftKey(c.nameRu) === compact)
  );
}

export function slugGiftId(raw: string): string {
  return String(raw || "")
    .toLowerCase()
    .trim()
    .replace(/['']/g, "")
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_|_$/g, "")
    .slice(0, 64);
}

/** "Myth Masks" → "Myth Mask", "Lol Pops" → "Lol Pop" */
function singularGiftName(name: string): string {
  const s = String(name || "").trim();
  if (!s) return s;
  // common English plurals used by TG Gifts ("Myth Masks", "Mirage Lamps")
  if (/ies$/i.test(s)) return s.replace(/ies$/i, "y");
  if (/ses$/i.test(s)) return s.replace(/es$/i, "");
  if (/s$/i.test(s) && !/ss$/i.test(s)) return s.replace(/s$/i, "");
  return s;
}

export function findNftCollection(opts: {
  itemId?: string | null;
  meta?: Record<string, unknown> | null;
  name?: string | null;
}): NftCollection | undefined {
  const m = opts.meta ?? {};
  const candidates = [
    opts.itemId,
    opts.name,
    m.itemId,
    m.tgBaseName,
    m.collectionName,
    m.giftName,
    m.nameRu,
    m.nameEn,
    m.short,
    m.shortName,
    m.short_name,
  ]
    .filter((x) => typeof x === "string" && String(x).trim())
    .map((x) => String(x).replace(/\s*#\d+\s*$/, "").trim());

  for (const raw of candidates) {
    const byId =
      getNftCollection(raw) ||
      getNftCollection(slugGiftId(raw)) ||
      getNftCollection(slugGiftId(singularGiftName(raw)));
    if (byId) return byId;
    const compact = normalizeGiftKey(raw);
    const compactSing = normalizeGiftKey(singularGiftName(raw));
    const hit = NFT_COLLECTIONS.find((c) => {
      const cid = normalizeGiftKey(c.id);
      const cen = normalizeGiftKey(c.nameEn);
      const cru = normalizeGiftKey(c.nameRu);
      return (
        cid === compact ||
        cid === compactSing ||
        cen === compact ||
        cen === compactSing ||
        cru === compact ||
        cru === compactSing
      );
    });
    if (hit) return hit;
  }
  return undefined;
}

function normName(s: string): string {
  return s
    .toLowerCase()
    .trim()
    .replace(/['']/g, "")
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ");
}

/** Fuzzy lookup in a name→price map */
function lookupComponentPrice(map: Record<string, number>, name: string | null | undefined): number | null {
  if (!name || !map || !Object.keys(map).length) return null;
  const raw = String(name).trim();
  if (!raw) return null;
  // exact
  if (typeof map[raw] === "number" && map[raw] > 0) return map[raw];
  const n = normName(raw);
  for (const [k, v] of Object.entries(map)) {
    if (typeof v !== "number" || !(v > 0)) continue;
    if (normName(k) === n) return v;
  }
  // contains / starts-with
  for (const [k, v] of Object.entries(map)) {
    if (typeof v !== "number" || !(v > 0)) continue;
    const nk = normName(k);
    if (nk.includes(n) || n.includes(nk)) return v;
  }
  return null;
}

async function loadComponentPrices(collectionId: string): Promise<ComponentPrices> {
  const id = slugGiftId(collectionId);
  const cached = componentCache.get(id);
  if (cached && Date.now() - cached.fetchedAt < 15 * 60 * 1000) return cached;
  const inflight = componentInFlight.get(id);
  if (inflight) return inflight;

  const p = (async (): Promise<ComponentPrices> => {
    // Prefer Portals attribute floors if we already synced them
    if (portalsAttrCache && Date.now() - portalsAttrCache.fetchedAt < 20 * 60 * 1000) {
      const hit =
        portalsAttrCache.byCollection.get(normalizeGiftKey(id)) ||
        portalsAttrCache.byCollection.get(id) ||
        portalsAttrCache.byCollection.get(normalizeGiftKey(collectionId));
      if (hit && (Object.keys(hit.models).length || Object.keys(hit.symbols).length || Object.keys(hit.backdrops).length)) {
        componentCache.set(id, hit);
        return hit;
      }
    }

    // Main path + quarantine (myth_mask / mirage_lamp / etc. live only under quarantine/)
    const urls = [
      `https://cdn.jsdelivr.net/gh/ssamy2/TelegramGiftsAssests@main/models/${id}/prices.json`,
      `https://fastly.jsdelivr.net/gh/ssamy2/TelegramGiftsAssests@main/models/${id}/prices.json`,
      `${PORTAL_BASE}/models/${id}/prices.json`,
      `https://cdn.jsdelivr.net/gh/ssamy2/TelegramGiftsAssests@main/quarantine/resolved_orphans/models_${id}/${id}/prices.json`,
      `https://fastly.jsdelivr.net/gh/ssamy2/TelegramGiftsAssests@main/quarantine/resolved_orphans/models_${id}/${id}/prices.json`,
      `${PORTAL_BASE}/quarantine/resolved_orphans/models_${id}/${id}/prices.json`,
      `https://cdn.jsdelivr.net/gh/ssamy2/TelegramGiftsAssests@main/quarantine/resolved_orphans/models_${id}/prices.json`,
      `https://fastly.jsdelivr.net/gh/ssamy2/TelegramGiftsAssests@main/quarantine/resolved_orphans/models_${id}/prices.json`,
      `${PORTAL_BASE}/quarantine/resolved_orphans/models_${id}/prices.json`,
    ];
    let models: Record<string, number> = {};
    let symbols: Record<string, number> = {};
    let backdrops: Record<string, number> = {};
    for (const url of urls) {
      try {
        const res = await fetch(url, {
          cache: "no-store",
          headers: { Accept: "application/json" },
          signal: AbortSignal.timeout(10_000),
        });
        if (!res.ok) continue;
        const data = (await res.json()) as {
          models?: Record<string, number>;
          symbols?: Record<string, number>;
          backdrops?: Record<string, number>;
        };
        const m = data.models && typeof data.models === "object" ? data.models : {};
        const s = data.symbols && typeof data.symbols === "object" ? data.symbols : {};
        const b = data.backdrops && typeof data.backdrops === "object" ? data.backdrops : {};
        // Accept only if we actually got model prices (empty quarantine junk skipped)
        if (Object.keys(m).length > 0 || Object.keys(s).length > 0 || Object.keys(b).length > 0) {
          models = m;
          symbols = s;
          backdrops = b;
          break;
        }
      } catch {
        /* try next */
      }
    }
    const out: ComponentPrices = { models, symbols, backdrops, fetchedAt: Date.now() };
    componentCache.set(id, out);
    return out;
  })();

  componentInFlight.set(id, p);
  try {
    return await p;
  } finally {
    componentInFlight.delete(id);
  }
}

/**
 * Unique gift valuation (inventory + stakes + sales + admin):
 *   (modelPrice + symbolPrice + backdropPrice) / 3.5
 * Exact to 4 decimals — no whole-number rounding.
 * Expensive models raise the gift above collection floor.
 * If no component prices → live collection floor.
 */
export async function resolveUniqueGiftValueTon(
  itemId: string | null | undefined,
  meta?: Record<string, unknown> | null,
  opts?: { min?: number },
): Promise<number> {
  const m = meta ?? {};
  const col =
    findNftCollection({ itemId, meta: m }) ||
    findNftCollection({
      itemId: (m.tgBaseName as string) || (m.short_name as string) || itemId,
      meta: m,
      name: (m.collectionName as string) || (m.giftName as string) || null,
    });
  const collectionId = col?.id || slugGiftId(String(itemId || m.tgBaseName || m.collectionName || ""));
  const floor = col && col.valueTon > 0 ? col.valueTon : 0;
  const modelName = (m.model as string) || (m.modelName as string) || null;
  const symbolName = (m.symbol as string) || (m.symbolName as string) || null;
  const backdropName = (m.backdrop as string) || (m.backdropName as string) || null;
  const hasParts = Boolean(modelName || symbolName || backdropName);

  let fromParts = 0;
  if (collectionId && hasParts) {
    try {
      const parts = await loadComponentPrices(collectionId);
      const prices: number[] = [];
      const mp = lookupComponentPrice(parts.models, modelName);
      const sp = lookupComponentPrice(parts.symbols, symbolName);
      const bp = lookupComponentPrice(parts.backdrops, backdropName);
      if (mp != null) prices.push(mp);
      if (sp != null) prices.push(sp);
      if (bp != null) prices.push(bp);
      if (prices.length > 0) {
        // Always divide by 3.5 even if only 1–2 parts found (same rule as stakes)
        fromParts = prices.reduce((a, b) => a + b, 0) / 3.5;
      }
    } catch (e) {
      console.warn("[nft-catalog] component prices failed:", collectionId, e);
    }
  }

  // Model formula for rarity spread; never below live collection floor (market ≥ ~7.5 now).
  const raw = fromParts > 0 ? Math.max(fromParts, floor) : floor;
  if (raw > 0) {
    return Math.max(opts?.min ?? 0, Math.round(raw * 10000) / 10000);
  }

  // Last resort: meta (deposit-time estimate)
  const fallback = Number(m.valueTon) || Number(m.estimatedTon) || Number(m.priceTon) || 0;
  const v = Number.isFinite(fallback) && fallback > 0 ? fallback : 0;
  return Math.max(opts?.min ?? 0, Math.round(v * 10000) / 10000);
}

/**
 * Sync version for places that cannot await (uses catalog floor + meta only).
 * Prefer resolveUniqueGiftValueTon when possible.
 */
export function resolveGiftValueTon(
  itemId: string | null | undefined,
  meta?: Record<string, unknown> | null,
  opts?: { min?: number },
): number {
  const m = meta ?? {};
  // LIVE catalog floor only — deposit-time meta.valueTon must NOT freeze old inventory
  const col =
    findNftCollection({ itemId, meta: m }) ||
    findNftCollection({
      itemId: (m.tgBaseName as string) || (m.shortName as string) || (m.short_name as string) || itemId,
      meta: m,
      name: (m.collectionName as string) || (m.giftName as string) || (m.nameEn as string) || null,
    });
  if (col && col.valueTon > 0) {
    return Math.max(opts?.min ?? 0, Math.round(col.valueTon * 10000) / 10000);
  }
  // Meta fallback ONLY when catalog is empty (sync failed). Never prefer stale deposit price.
  if (NFT_COLLECTIONS.length === 0) {
    const fallback = Number(m.valueTon) || Number(m.estimatedTon) || Number(m.priceTon) || 0;
    const v = Number.isFinite(fallback) && fallback > 0 ? fallback : 0;
    return Math.max(opts?.min ?? 0, Math.round(v * 10000) / 10000);
  }
  return Math.max(opts?.min ?? 0, 0);
}

export function emptyPieces(count = 9): number[] {
  return Array.from({ length: count }, () => 0);
}

export function isCollectionComplete(pieces: number[]): boolean {
  return pieces.length >= 9 && pieces.every((p) => p >= 1);
}

export function getCatalogSyncMeta() {
  return {
    count: NFT_COLLECTIONS.length,
    lastPortalSyncAt,
    lastPortalError,
    source: lastPortalSyncAt > 0 ? "portal" : "empty",
  };
}

type PortalGift = {
  full_name?: string;
  short_name?: string;
  floor_price_ton?: number;
  portal_price_ton?: number;
  getgems_price_ton?: number;
  tgmrkt_price_ton?: number;
};

/**
 * ssamy2 pack price (may lag live markets by a lot).
 * Prefer getgems/tgmrkt/floor then portal. Keep decimals.
 */
function pickPortalPrice(g: PortalGift): number {
  const ordered = [g.getgems_price_ton, g.tgmrkt_price_ton, g.floor_price_ton, g.portal_price_ton];
  for (const v of ordered) {
    if (typeof v === "number" && Number.isFinite(v) && v > 0) {
      return Math.round(v * 10000) / 10000;
    }
  }
  return 0;
}

/** Apply live floor into catalog (precise decimals). */
function applyLiveFloor(
  byId: Map<string, NftCollection>,
  byNorm: Map<string, NftCollection>,
  slug: string,
  name: string,
  floor: number,
): { updated: boolean; added: boolean } {
  if (!(floor > 0)) return { updated: false, added: false };
  const norm = normalizeGiftKey(slug);
  const normName = normalizeGiftKey(name || slug);
  let existing =
    byNorm.get(norm) ||
    byNorm.get(normName) ||
    byId.get(slug) ||
    byId.get(slugGiftId(singularGiftName(name || slug)));
  if (!existing) {
    for (const c of byId.values()) {
      if (
        normalizeGiftKey(c.id) === norm ||
        normalizeGiftKey(c.nameEn) === normName ||
        normalizeGiftKey(c.id) === normalizeGiftKey(singularGiftName(name || slug))
      ) {
        existing = c;
        break;
      }
    }
  }
  if (existing) {
    // Live market wins whenever it is higher (fixes stale ssamy2 3–5 TON)
    if (floor > 0 && floor >= existing.valueTon) {
      if (Math.abs(existing.valueTon - floor) > 1e-6) {
        existing.valueTon = Math.round(floor * 10000) / 10000;
        return { updated: true, added: false };
      }
    } else if (!(existing.valueTon > 0.5) && floor > 0) {
      existing.valueTon = Math.round(floor * 10000) / 10000;
      return { updated: true, added: false };
    }
    return { updated: false, added: false };
  }
  const singular = singularGiftName(name || slug);
  const id = slugGiftId(singular) || slugGiftId(slug) || norm;
  if (!id) return { updated: false, added: false };
  for (const c of byId.values()) {
    if (normalizeGiftKey(c.id) === normalizeGiftKey(id)) {
      if (!(c.valueTon > 0.5) || floor > c.valueTon) {
        c.valueTon = Math.round(floor * 10000) / 10000;
        return { updated: true, added: false };
      }
      return { updated: false, added: false };
    }
  }
  const displayName = singular || name || id;
  const row: NftCollection = {
    id,
    nameRu: displayName,
    nameEn: displayName,
    valueTon: Math.round(floor * 10000) / 10000,
    rarity: rarityByPrice(floor),
    piecesCount: 9,
    imageUrl: img(id),
  };
  byId.set(id, row);
  byNorm.set(normalizeGiftKey(id), row);
  byNorm.set(norm, row);
  byNorm.set(normName, row);
  return { updated: false, added: true };
}

function titleCaseName(short: string, full?: string): string {
  if (full && full.trim()) return full.trim();
  return short
    .split("_")
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
}


function normalizeGiftKey(s: string): string {
  return String(s || "")
    .toLowerCase()
    .trim()
    .replace(/['']/g, "")
    .replace(/[^a-z0-9]+/g, "")
    .replace(/^_+|_+$/g, "");
}

/** Latest floor from TG Gifts daily history: days = [date, floor_gram, sales] */
function latestTgGiftsFloor(entry: { days?: unknown[] } | null | undefined): number {
  const days = entry?.days;
  if (!Array.isArray(days) || !days.length) return 0;
  for (let i = days.length - 1; i >= 0; i--) {
    const row = days[i];
    if (!Array.isArray(row) || row.length < 2) continue;
    const floor = Number(row[1]);
    if (Number.isFinite(floor) && floor > 0) return floor;
  }
  return 0;
}

export async function refreshNftCatalogFromPortal(opts?: { force?: boolean }): Promise<{
  ok: boolean;
  updated: number;
  added: number;
  total: number;
  error?: string;
}> {
  const now = Date.now();
  if (!opts?.force && lastPortalSyncAt > 0 && now - lastPortalSyncAt < 30_000 && !lastPortalError) {
    return { ok: true, updated: 0, added: 0, total: NFT_COLLECTIONS.length };
  }
  if (syncInFlight) {
    await syncInFlight;
    return {
      ok: !lastPortalError,
      updated: 0,
      added: 0,
      total: NFT_COLLECTIONS.length,
      error: lastPortalError ?? undefined,
    };
  }

  syncInFlight = (async () => {
    let data: { upgraded?: PortalGift[] } | null = null;
    let lastErr = "";
    for (const url of PORTAL_URLS) {
      try {
        const res = await fetch(url, {
          cache: "no-store",
          headers: { Accept: "application/json" },
          signal: AbortSignal.timeout(12_000),
        });
        if (!res.ok) {
          lastErr = `HTTP ${res.status} ${url}`;
          continue;
        }
        data = (await res.json()) as { upgraded?: PortalGift[] };
        break;
      } catch (e) {
        lastErr = e instanceof Error ? e.message : String(e);
      }
    }

    if (!data?.upgraded || !Array.isArray(data.upgraded)) {
      lastPortalError = lastErr || "empty portal response";
      return;
    }

    const byId = new Map<string, NftCollection>();
    for (const c of NFT_COLLECTIONS) byId.set(c.id, { ...c });

    let updated = 0;
    let added = 0;

    // ssamy2: names/images. Price often STALE (3–5 TON) — live sources overwrite below.
    for (const g of data.upgraded) {
      const id = (g.short_name || "").trim().toLowerCase();
      if (!id) continue;
      const price = pickPortalPrice(g);
      const name = titleCaseName(id, g.full_name);
      const existing = byId.get(id);
      if (existing) {
        if (RARITY_OVERRIDE[id]) existing.rarity = RARITY_OVERRIDE[id];
        if (g.full_name) {
          existing.nameEn = g.full_name;
          existing.nameRu = g.full_name;
        }
        if (!existing.imageUrl) existing.imageUrl = img(id);
        // ssamy2 prices are often STALE (4–5 TON). Only fill EMPTY slots.
        // Live sources (Atlannn / TG Gifts / GiftsWatch) overwrite below.
        if (price > 0 && !(existing.valueTon > 0.5)) {
          existing.valueTon = price;
          updated++;
        }
        // NEVER raise from ssamy2 alone — live market may be higher or lower than pack
      } else {
        const rarity = RARITY_OVERRIDE[id] ?? rarityByPrice(price > 0 ? price : 8);
        byId.set(id, {
          id,
          nameRu: name,
          nameEn: name,
          valueTon: price > 0 ? price : 0,
          rarity,
          piecesCount: 9,
          imageUrl: img(id),
        });
        added++;
      }
    }

    // Build norm index early so Portals can match plushpepe ↔ plush_pepe
    const byNormEarly = new Map<string, NftCollection>();
    for (const c of byId.values()) {
      byNormEarly.set(normalizeGiftKey(c.id), c);
      byNormEarly.set(normalizeGiftKey(c.nameEn), c);
      byNormEarly.set(normalizeGiftKey(c.nameRu), c);
    }

    // --- 0) Portals PUBLIC floors (no auth) — PRIMARY source for collection prices ---
    try {
      const res = await fetch(PORTALS_PUBLIC_FLOORS_URL, {
        cache: "no-store",
        headers: {
          Accept: "application/json",
          "User-Agent": "TONYX/1.0 (price-sync)",
        },
        signal: AbortSignal.timeout(15_000),
      });
      if (res.ok) {
        const data = (await res.json()) as { floorPrices?: Record<string, string | number> };
        const raw = data.floorPrices || (data as unknown as Record<string, string | number>);
        let n = 0;
        if (raw && typeof raw === "object") {
          for (const [slug, val] of Object.entries(raw)) {
            if (slug === "updated_at" || slug === "updatedAt") continue;
            const floor = typeof val === "number" ? val : Number(val);
            if (!(floor > 0) || !Number.isFinite(floor)) continue;
            // Portals is authoritative — always overwrite collection floor
            const norm = normalizeGiftKey(slug);
            let existing =
              byNormEarly.get(norm) ||
              byId.get(slug) ||
              byId.get(slugGiftId(slug));
            if (!existing) {
              for (const c of byId.values()) {
                if (normalizeGiftKey(c.id) === norm || normalizeGiftKey(c.nameEn) === norm) {
                  existing = c;
                  break;
                }
              }
            }
            if (existing) {
              if (Math.abs(existing.valueTon - floor) > 1e-6) {
                existing.valueTon = Math.round(floor * 10000) / 10000;
                n++;
                updated++;
              }
            } else {
              const id = slugGiftId(slug) || norm;
              if (!id) continue;
              const display = titleCaseName(id);
              const row: NftCollection = {
                id,
                nameRu: display,
                nameEn: display,
                valueTon: Math.round(floor * 10000) / 10000,
                rarity: rarityByPrice(floor),
                piecesCount: 9,
                imageUrl: img(id),
              };
              byId.set(id, row);
              byNormEarly.set(norm, row);
              byNormEarly.set(normalizeGiftKey(id), row);
              n++;
              added++;
            }
          }
        }
        if (n) console.log(`[nft-catalog] Portals PUBLIC floors applied: ${n}`);
      } else {
        console.warn("[nft-catalog] Portals PUBLIC floors HTTP", res.status);
      }
    } catch (e) {
      console.warn("[nft-catalog] Portals PUBLIC floors failed:", e);
    }

    // --- 0b) Portals Partners API (when token + subscription active) ---

    try {
      const auth = portalsAuthHeader();
      if (auth) {
        const res = await fetch(`${PORTALS_API_BASE}/collections/floors`, {
          cache: "no-store",
          headers: {
            Accept: "application/json",
            Authorization: auth,
            "User-Agent": "TONYX/1.0",
          },
          signal: AbortSignal.timeout(15_000),
        });
        if (res.status === 403) {
          const body = await res.text().catch(() => "");
          console.warn("[nft-catalog] Portals floors 403 (subscription/key not ready yet):", body.slice(0, 200));
        } else if (res.ok) {
          const data = (await res.json()) as Record<string, unknown>;
          // Response shapes vary: { floorPrices: { plush_pepe: "8870" } } or { floors: {...} } or flat map
          const raw =
            (data.floorPrices as Record<string, unknown>) ||
            (data.floor_prices as Record<string, unknown>) ||
            (data.floors as Record<string, unknown>) ||
            data;
          let n = 0;
          if (raw && typeof raw === "object") {
            for (const [slug, val] of Object.entries(raw)) {
              if (slug === "updated_at" || slug === "updatedAt") continue;
              let floor = 0;
              if (typeof val === "number") floor = val;
              else if (typeof val === "string") floor = Number(val);
              else if (val && typeof val === "object") {
                const o = val as Record<string, unknown>;
                floor = Number(o.floor_price ?? o.floor ?? o.price ?? o.gram ?? 0);
              }
              if (!(floor > 0)) continue;
              const r = applyLiveFloor(byId, byNorm, slug, slug, floor);
              if (r.updated || r.added) {
                n++;
                if (r.updated) updated++;
                if (r.added) added++;
              }
            }
          }
          if (n) console.log(`[nft-catalog] Portals floors applied: ${n}`);

          // Free tier 1 req/s — wait before attribute-floors
          await new Promise((r) => setTimeout(r, 1100));
          try {
            const ar = await fetch(`${PORTALS_API_BASE}/collections/attribute-floors`, {
              cache: "no-store",
              headers: {
                Accept: "application/json",
                Authorization: auth,
                "User-Agent": "TONYX/1.0",
              },
              signal: AbortSignal.timeout(20_000),
            });
            if (ar.ok) {
              const ad = (await ar.json()) as {
                attribute_floors?: Record<
                  string,
                  {
                    models?: Record<string, string | number>;
                    symbols?: Record<string, string | number>;
                    backdrops?: Record<string, string | number>;
                    backgrounds?: Record<string, string | number>;
                  }
                >;
              };
              const attr = ad.attribute_floors || (ad as unknown as Record<string, unknown>);
              const byCollection = new Map<string, ComponentPrices>();
              const toNumMap = (src?: Record<string, string | number>) => {
                const out: Record<string, number> = {};
                if (!src || typeof src !== "object") return out;
                for (const [k, v] of Object.entries(src)) {
                  const n = typeof v === "number" ? v : Number(v);
                  if (Number.isFinite(n) && n > 0) out[k] = n;
                }
                return out;
              };
              if (attr && typeof attr === "object") {
                for (const [coll, row] of Object.entries(attr as Record<string, any>)) {
                  if (!row || typeof row !== "object") continue;
                  if (coll === "updated_at" || coll === "models") continue;
                  const models = toNumMap(row.models);
                  const symbols = toNumMap(row.symbols);
                  const backdrops = toNumMap(row.backdrops || row.backgrounds);
                  byCollection.set(normalizeGiftKey(coll), {
                    models,
                    symbols,
                    backdrops,
                    fetchedAt: Date.now(),
                  });
                  // also by slug id form
                  byCollection.set(slugGiftId(coll), {
                    models,
                    symbols,
                    backdrops,
                    fetchedAt: Date.now(),
                  });
                }
              }
              if (byCollection.size) {
                portalsAttrCache = { fetchedAt: Date.now(), byCollection };
                console.log(`[nft-catalog] Portals attribute-floors cached: ${byCollection.size} collections`);
              }
            } else {
              console.warn("[nft-catalog] Portals attribute-floors HTTP", ar.status);
            }
          } catch (e) {
            console.warn("[nft-catalog] Portals attribute-floors failed:", e);
          }
        } else {
          console.warn("[nft-catalog] Portals floors HTTP", res.status);
        }
      } else {
        console.log("[nft-catalog] PORTALS_PARTNER_TOKEN not set — skipping Portals API");
      }
    } catch (e) {
      console.warn("[nft-catalog] Portals floors failed:", e);
    }

    // --- Live floors (primary): GiftsWatch Getgems + Atlannn Fragment + TG Gifts ---
    const byNorm = new Map<string, NftCollection>();
    for (const c of byId.values()) {
      byNorm.set(normalizeGiftKey(c.id), c);
      byNorm.set(normalizeGiftKey(c.nameEn), c);
      byNorm.set(normalizeGiftKey(c.nameRu), c);
    }

    // 1) GiftsWatch tracker — precise Getgems floors (7.39, 7.46, ...)
    try {
      const res = await fetch(GIFTSWATCH_TRACKER_URL, {
        cache: "no-store",
        headers: {
          Accept: "text/html",
          "User-Agent": "TONYX/1.0 (price-sync; +https://github.com/gshdhdg27-creator/TONYX-3)",
        },
        signal: AbortSignal.timeout(15_000),
      });
      if (res.ok) {
        const html = await res.text();
        const re =
          /\/gifts\/([a-z0-9]+)[\s\S]{0,900}?gift-floor-price[^>]*>\s*<strong[^>]*>\s*(\d+(?:\.\d+)?)\s*TON/gi;
        let m: RegExpExecArray | null;
        let gwN = 0;
        const seen = new Set<string>();
        while ((m = re.exec(html))) {
          const slug = m[1].toLowerCase();
          if (seen.has(slug)) continue;
          seen.add(slug);
          const floor = Number(m[2]);
          if (!(floor > 0)) continue;
          const r = applyLiveFloor(byId, byNorm, slug, slug, floor);
          if (r.updated) {
            updated++;
            gwN++;
          }
          if (r.added) {
            added++;
            gwN++;
          }
        }
        if (gwN) console.log(`[nft-catalog] GiftsWatch floors applied: ${gwN}`);
      }
    } catch (e) {
      console.warn("[nft-catalog] GiftsWatch fetch failed:", e);
    }

    // 2) Atlannn Fragment daily JSON
    try {
      let atl: { floors?: Record<string, { floor_gram?: number; floor_fixed_gram?: number }> } | null = null;
      for (const url of ATLANNN_FLOORS_URLS) {
        try {
          const res = await fetch(url, {
            cache: "no-store",
            headers: { Accept: "application/json" },
            signal: AbortSignal.timeout(12_000),
          });
          if (!res.ok) continue;
          atl = (await res.json()) as typeof atl;
          if (atl?.floors) break;
        } catch {
          /* next */
        }
      }
      if (atl?.floors) {
        let n = 0;
        for (const [slug, row] of Object.entries(atl.floors)) {
          const floor = Number(row?.floor_fixed_gram ?? row?.floor_gram ?? 0);
          if (!(floor > 0)) continue;
          const r = applyLiveFloor(byId, byNorm, slug, slug, floor);
          if (r.updated || r.added) {
            n++;
            if (r.updated) updated++;
            if (r.added) added++;
          }
        }
        if (n) console.log(`[nft-catalog] Atlannn Fragment floors applied: ${n}`);
      }
    } catch (e) {
      console.warn("[nft-catalog] Atlannn floors failed:", e);
    }

    // 3) TG Gifts Fragment floors (CC BY 4.0) — fill gaps / confirm
    try {
      let tgData: { collections?: Record<string, { name?: string; days?: unknown[] }> } | null = null;
      for (const url of TG_GIFTS_FLOORS_URLS) {
        try {
          const res = await fetch(url, {
            cache: "no-store",
            headers: {
              Accept: "application/json",
              "User-Agent": "TONYX/1.0 (attribution: TG Gifts tggifts.com)",
            },
            signal: AbortSignal.timeout(12_000),
          });
          if (!res.ok) continue;
          tgData = (await res.json()) as typeof tgData;
          break;
        } catch {
          /* next url */
        }
      }
      const cols = tgData?.collections;
      if (cols && typeof cols === "object") {
        let tgN = 0;
        for (const [slug, entry] of Object.entries(cols)) {
          const floor = latestTgGiftsFloor(entry);
          if (!(floor > 0)) continue;
          const name = (entry?.name || slug).trim();
          const r = applyLiveFloor(byId, byNorm, slug, name, floor);
          if (r.updated || r.added) {
            tgN++;
            if (r.updated) updated++;
            if (r.added) added++;
          }
        }
        if (tgN) {
          console.log(`[nft-catalog] TG Gifts floors applied: ${tgN} (Data: TG Gifts tggifts.com)`);
        }
      }
    } catch (e) {
      console.warn("[nft-catalog] TG Gifts floors failed:", e);
    }

    // --- Final pass: for every collection, take MAX with Atlannn+TG again by normalized key ---
    // Fixes cases where first applyLiveFloor missed due to slug mismatch timing.
    try {
      const liveMax = new Map<string, number>();
      const put = (key: string, floor: number) => {
        if (!(floor > 0) || !key) return;
        const n = normalizeGiftKey(key);
        if (!n) return;
        const prev = liveMax.get(n) || 0;
        if (floor > prev) liveMax.set(n, floor);
      };
      // Atlannn
      for (const url of ATLANNN_FLOORS_URLS) {
        try {
          const res = await fetch(url, {
            cache: "no-store",
            headers: { Accept: "application/json", "User-Agent": "TONYX/1.0" },
            signal: AbortSignal.timeout(12_000),
          });
          if (!res.ok) continue;
          const atl = (await res.json()) as { floors?: Record<string, { floor_gram?: number; floor_fixed_gram?: number }> };
          if (!atl?.floors) continue;
          for (const [slug, row] of Object.entries(atl.floors)) {
            put(slug, Number(row?.floor_fixed_gram ?? row?.floor_gram ?? 0));
          }
          break;
        } catch { /* next */ }
      }
      // TG Gifts
      for (const url of TG_GIFTS_FLOORS_URLS) {
        try {
          const res = await fetch(url, {
            cache: "no-store",
            headers: {
              Accept: "application/json",
              "User-Agent": "TONYX/1.0 (attribution: TG Gifts tggifts.com)",
            },
            signal: AbortSignal.timeout(12_000),
          });
          if (!res.ok) continue;
          const tgData = (await res.json()) as { collections?: Record<string, { name?: string; days?: unknown[] }> };
          const cols = tgData?.collections;
          if (!cols) continue;
          for (const [slug, entry] of Object.entries(cols)) {
            put(slug, latestTgGiftsFloor(entry));
            if (entry?.name) put(entry.name, latestTgGiftsFloor(entry));
          }
          break;
        } catch { /* next */ }
      }

      let forced = 0;
      for (const c of byId.values()) {
        const n1 = normalizeGiftKey(c.id);
        const n2 = normalizeGiftKey(c.nameEn);
        const live = Math.max(liveMax.get(n1) || 0, liveMax.get(n2) || 0);
        if (live > 0 && live > c.valueTon) {
          c.valueTon = Math.round(live * 10000) / 10000;
          forced++;
          updated++;
        }
      }
      if (forced) console.log(`[nft-catalog] final live-max pass raised ${forced} collections`);
    } catch (e) {
      console.warn("[nft-catalog] final live-max pass failed:", e);
    }

    // CRITICAL: commit byId into the exported catalog (was missing — prices never applied!)
    const next = Array.from(byId.values()).sort((a, b) => a.id.localeCompare(b.id));
    NFT_COLLECTIONS = next;
    NFT_COLLECTION_IDS = next.map((c) => c.id);

    lastPortalSyncAt = Date.now();
    lastPortalError = null;
    lastSyncUpdated = updated;
    lastSyncAdded = added;

    const sample = next.filter((c) =>
      ["chill_flame", "lol_pop", "jolly_chimp", "bday_candle"].includes(c.id),
    );
    console.log(
      `[nft-catalog] portal sync: updated=${updated} added=${added} total=${next.length}` +
        (sample.length
          ? ` sample=${sample.map((c) => c.id + "=" + c.valueTon).join(",")}`
          : ""),
    );
  })();

  try {
    await syncInFlight;
  } finally {
    syncInFlight = null;
  }

  return {
    ok: !lastPortalError,
    updated: lastSyncUpdated,
    added: lastSyncAdded,
    total: NFT_COLLECTIONS.length,
    error: lastPortalError ?? undefined,
  };
}

export function startNftCatalogAutoRefresh(intervalMs = 15 * 60 * 1000): void {
  void refreshNftCatalogFromPortal({ force: true }).catch((e) => {
    console.warn("[nft-catalog] initial portal refresh failed:", e);
  });
  const t = setInterval(() => {
    void refreshNftCatalogFromPortal().catch((e) => {
      console.warn("[nft-catalog] portal refresh failed:", e);
    });
  }, intervalMs);
  if (typeof (t as NodeJS.Timeout).unref === "function") (t as NodeJS.Timeout).unref();
}

let autoStarted = false;
export function ensureNftCatalogRefreshStarted(): void {
  if (autoStarted) return;
  autoStarted = true;
  startNftCatalogAutoRefresh();
}
ensureNftCatalogRefreshStarted();
