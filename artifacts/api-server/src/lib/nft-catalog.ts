/**
 * NFT catalog — free price sources:
 *   1) ssamy2 TelegramGiftsAssests (Portals/GetGems/TGMrkt) — precise decimals
 *   2) tggifts.com/data floors-daily (Fragment, CC BY 4.0) — ONLY for gifts missing from ssamy2
 *
 * Inventory / collections / sales:
 *   prefer unique = (model + symbol + backdrop) / 3.5 when attributes known
 *   else precise portal_price_ton (not integer Fragment floors)
 *
 * Stakes (arena/spin): always (model + symbol + backdrop) / 3.5
 * Never overwrite precise portal prices with rounded Fragment 8/9 TON.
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
    const urls = [
      `https://cdn.jsdelivr.net/gh/ssamy2/TelegramGiftsAssests@main/models/${id}/prices.json`,
      `https://fastly.jsdelivr.net/gh/ssamy2/TelegramGiftsAssests@main/models/${id}/prices.json`,
      `${PORTAL_BASE}/models/${id}/prices.json`,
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
        models = data.models && typeof data.models === "object" ? data.models : {};
        symbols = data.symbols && typeof data.symbols === "object" ? data.symbols : {};
        backdrops = data.backdrops && typeof data.backdrops === "object" ? data.backdrops : {};
        break;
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
 * Unique gift valuation (stakes + inventory + sales):
 *   (modelPrice + symbolPrice + backdropPrice) / 3.5
 * Precise to 4 decimals. Missing parts skipped.
 * If no parts → precise portal collection price (not integer Fragment floors).
 */
export async function resolveUniqueGiftValueTon(
  itemId: string | null | undefined,
  meta?: Record<string, unknown> | null,
  opts?: { min?: number },
): Promise<number> {
  const m = meta ?? {};
  const col = findNftCollection({ itemId, meta: m });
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

  // Prefer precise model-based value; else portal floor. Do NOT inflate to Fragment integers.
  const raw = fromParts > 0 ? fromParts : floor;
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
  // Always prefer LIVE portal catalog floor — never freeze on deposit-time meta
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
  // Last resort only if gift not in portal catalog yet
  const fallback = Number(m.valueTon) || Number(m.estimatedTon) || Number(m.priceTon) || 0;
  const v = Number.isFinite(fallback) && fallback > 0 ? fallback : 0;
  return Math.max(opts?.min ?? 0, Math.round(v * 10000) / 10000);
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
 * Precise collection price from ssamy2.
 * Prefer portal_price_ton (matches Portals UI), then other markets.
 * Keep full decimals — do NOT round to whole TON.
 */
function pickPortalPrice(g: PortalGift): number {
  const ordered = [g.portal_price_ton, g.floor_price_ton, g.getgems_price_ton, g.tgmrkt_price_ton];
  for (const v of ordered) {
    if (typeof v === "number" && Number.isFinite(v) && v > 0) {
      return Math.round(v * 10000) / 10000; // 4 decimal places
    }
  }
  return 0;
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
  if (!opts?.force && lastPortalSyncAt > 0 && now - lastPortalSyncAt < 60_000 && !lastPortalError) {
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

    for (const g of data.upgraded) {
      const id = (g.short_name || "").trim().toLowerCase();
      if (!id) continue;
      const price = pickPortalPrice(g);
      if (!(price > 0)) continue;

      const existing = byId.get(id);
      if (existing) {
        if (Math.abs(existing.valueTon - price) > 1e-6) {
          existing.valueTon = price;
          updated++;
        }
        if (RARITY_OVERRIDE[id]) existing.rarity = RARITY_OVERRIDE[id];
        if (g.full_name) {
          existing.nameEn = g.full_name;
          existing.nameRu = g.full_name;
        }
        if (!existing.imageUrl) existing.imageUrl = img(id);
      } else {
        const name = titleCaseName(id, g.full_name);
        const rarity = RARITY_OVERRIDE[id] ?? rarityByPrice(price);
        byId.set(id, {
          id,
          nameRu: name,
          nameEn: name,
          valueTon: price,
          rarity,
          piecesCount: 9,
          imageUrl: img(id),
        });
        added++;
      }
    }

    // --- Free source #2: TG Gifts Fragment floors (CC BY 4.0) ---
    try {
      let tgData: { collections?: Record<string, { name?: string; days?: unknown[] }> } | null = null;
      for (const url of TG_GIFTS_FLOORS_URLS) {
        try {
          const res = await fetch(url, {
            cache: "no-store",
            headers: { Accept: "application/json", "User-Agent": "TONYX/1.0 (attribution: TG Gifts tggifts.com)" },
            signal: AbortSignal.timeout(12_000),
          });
          if (!res.ok) continue;
          tgData = (await res.json()) as { collections?: Record<string, { name?: string; days?: unknown[] }> };
          break;
        } catch { /* next url */ }
      }
      const cols = tgData?.collections;
      if (cols && typeof cols === "object") {
        // Index existing by normalized key for matching algorithmcup ↔ algorithm_cup
        const byNorm = new Map<string, NftCollection>();
        for (const c of byId.values()) {
          byNorm.set(normalizeGiftKey(c.id), c);
          byNorm.set(normalizeGiftKey(c.nameEn), c);
          byNorm.set(normalizeGiftKey(c.nameRu), c);
        }
        let tgUpdated = 0;
        let tgAdded = 0;
        for (const [slug, entry] of Object.entries(cols)) {
          const floor = latestTgGiftsFloor(entry);
          if (!(floor > 0)) continue;
          const name = (entry?.name || slug).trim();
          const norm = normalizeGiftKey(slug);
          const normName = normalizeGiftKey(name);
          let existing = byNorm.get(norm) || byNorm.get(normName) || byId.get(slug);
          if (!existing) {
            // try soft match against catalog ids
            for (const c of byId.values()) {
              if (normalizeGiftKey(c.id) === norm || normalizeGiftKey(c.nameEn) === normName) {
                existing = c;
                break;
              }
            }
          }
          if (existing) {
            // ONLY fill broken/missing prices. Never overwrite precise portal decimals
            // with integer Fragment floors (that made every gift ~8 TON).
            if (!(existing.valueTon > 0.5)) {
              existing.valueTon = floor;
              tgUpdated++;
            }
          } else {
            // Prefer singular snake id: "Myth Masks" → myth_mask (matches deposit itemId)
            const singular = singularGiftName(name);
            const id =
              slugGiftId(singular) ||
              slugGiftId(name) ||
              slugGiftId(slug) ||
              norm;
            if (!id) continue;
            // Avoid duplicate under different spelling (myth_mask vs mythmask)
            let dup: NftCollection | undefined;
            for (const c of byId.values()) {
              if (normalizeGiftKey(c.id) === normalizeGiftKey(id) || normalizeGiftKey(c.nameEn) === normName) {
                dup = c;
                break;
              }
            }
            if (dup) {
              if (!(dup.valueTon > 0.5)) {
                dup.valueTon = floor;
                tgUpdated++;
              }
              continue;
            }
            const displayName = singular || name;
            const rarity = rarityByPrice(floor);
            const row: NftCollection = {
              id,
              nameRu: displayName,
              nameEn: displayName,
              valueTon: floor,
              rarity,
              piecesCount: 9,
              imageUrl: img(id),
            };
            byId.set(id, row);
            byNorm.set(normalizeGiftKey(id), row);
            byNorm.set(norm, row);
            byNorm.set(normName, row);
            byNorm.set(normalizeGiftKey(displayName), row);
            tgAdded++;
            added++;
          }
        }
        if (tgUpdated || tgAdded) {
          console.log(`[nft-catalog] TG Gifts free floors: filled=${tgUpdated} added=${tgAdded} (Data: TG Gifts tggifts.com)`);
        }
      }
    } catch (e) {
      console.warn("[nft-catalog] TG Gifts floors merge failed:", e);
    }

    const next = Array.from(byId.values()).sort(
      (a, b) => a.valueTon - b.valueTon || a.id.localeCompare(b.id),
    );
    NFT_COLLECTIONS = next;
    NFT_COLLECTION_IDS = next.map((c) => c.id);
    lastPortalSyncAt = Date.now();
    lastPortalError = null;
    lastSyncUpdated = updated;
    lastSyncAdded = added;

    if (updated || added) {
      console.log(`[nft-catalog] portal sync: updated=${updated} added=${added} total=${next.length}`);
    }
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
