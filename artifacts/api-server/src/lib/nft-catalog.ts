/**
 * NFT catalog — prices ALWAYS from portal (Gifts_Details.json).
 * New gifts from portal are auto-added. Seed keeps rarity + photo aliases.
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
const PORTAL_URLS = [
  "https://cdn.jsdelivr.net/gh/ssamy2/TelegramGiftsAssests@main/Gifts_Details.json",
  "https://fastly.jsdelivr.net/gh/ssamy2/TelegramGiftsAssests@main/Gifts_Details.json",
  "https://raw.githubusercontent.com/ssamy2/TelegramGiftsAssests/main/Gifts_Details.json",
];

/** aliases: inventory id → photo file name in TG_Photos */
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

/** Seed: [id, name, valueTon, rarity] — fallback until portal loads; rarity is sticky */
const SEED: [string, string, number, NftRarity][] = [
  ["chill_flame", "Chill Flame", 4.5, "common"],
  ["bday_candle", "B-Day Candle", 4.53, "common"],
  ["instant_ramen", "Instant Ramen", 4.66, "common"],
  ["whip_cupcake", "Whip Cupcake", 4.69, "common"],
  ["vice_cream", "Vice Cream", 4.69, "common"],
  ["candy_cane", "Candy Cane", 4.7, "common"],
  ["lunar_snake", "Lunar Snake", 4.7, "common"],
  ["xmas_stocking", "Xmas Stocking", 4.7, "common"],
  ["jackinthebox", "Jack-in-the-Box", 4.71, "common"],
  ["ice_cream", "Ice Cream", 4.72, "common"],
  ["lol_pop", "Lol Pop", 4.75, "common"],
  ["snake_box", "Snake Box", 4.75, "common"],
  ["pool_float", "Pool Float", 4.78, "common"],
  ["pet_snake", "Pet Snake", 4.8, "common"],
  ["easter_egg", "Easter Egg", 4.85, "common"],
  ["big_year", "Big Year", 5.0, "common"],
  ["jester_hat", "Jester Hat", 5.0, "common"],
  ["mood_pack", "Mood Pack", 5.0, "common"],
  ["triple_meow", "Triple Meow", 5.0, "common"],
  ["white_gilded", "White Gilded", 5.0, "common"],
  ["the_creation", "The Creation", 5.0, "common"],
  ["fresh_socks", "Fresh Socks", 5.1, "common"],
  ["happy_brownie", "Happy Brownie", 5.1, "common"],
  ["victory_medal", "Victory Medal", 5.15, "common"],
  ["holiday_drink", "Holiday Drink", 5.2, "common"],
  ["hypno_lollipop", "Hypno Lollipop", 5.2, "common"],
  ["timeless_book", "Timeless Book", 5.2, "common"],
  ["spiced_wine", "Spiced Wine", 5.4, "common"],
  ["star_notepad", "Star Notepad", 5.4, "common"],
  ["ginger_cookie", "Ginger Cookie", 5.5, "common"],
  ["money_pot", "Money Pot", 5.5, "common"],
  ["stellar_rocket", "Stellar Rocket", 5.5, "common"],
  ["hex_pot", "Hex Pot", 5.6, "common"],
  ["mousse_cake", "Mousse Cake", 5.6, "common"],
  ["party_sparkler", "Party Sparkler", 5.7, "common"],
  ["pretty_posy", "Pretty Posy", 5.7, "common"],
  ["winter_wreath", "Winter Wreath", 5.7, "common"],
  ["clover_pin", "Clover Pin", 5.8, "common"],
  ["cookie_heart", "Cookie Heart", 5.8, "common"],
  ["homemade_cake", "Homemade Cake", 5.8, "common"],
  ["bow_tie", "Bow Tie", 5.9, "common"],
  ["tama_gadget", "Tama Gadget", 5.9, "common"],
  ["desk_calendar", "Desk Calendar", 6.2, "common"],
  ["spring_basket", "Spring Basket", 6.3, "common"],
  ["liberty_figure", "Liberty Figure", 6.4, "common"],
  ["faith_amulet", "Faith Amulet", 6.5, "common"],
  ["witch_hat", "Witch Hat", 6.5, "common"],
  ["moon_pendant", "Moon Pendant", 6.7, "common"],
  ["input_key", "Input Key", 6.8, "common"],
  ["light_sword", "Light Sword", 6.9, "common"],
  ["eternal_candle", "Eternal Candle", 7.0, "common"],
  ["snoop_dogg", "Snoop Dogg", 7.0, "common"],
  ["spy_agaric", "Spy Agaric", 7.1, "common"],
  ["surge_board", "Surge Board", 7.5, "common"],
  ["snow_globe", "Snow Globe", 7.9, "common"],
  ["santa_hat", "Santa Hat", 8.4, "common"],
  ["joyful_bundle", "Joyful Bundle", 8.8, "common"],
  ["snow_mittens", "Snow Mittens", 8.9, "common"],
  ["bunny_muffin", "Bunny Muffin", 9.0, "common"],
  ["evil_eye", "Evil Eye", 9.0, "common"],
  ["jolly_chimp", "Jolly Chimp", 9.3, "common"],
  ["berry_box", "Berry Box", 9.8, "common"],
  ["sleigh_bell", "Sleigh Bell", 10.1, "common"],
  ["jingle_bells", "Jingle Bells", 10.4, "common"],
  ["hanging_star", "Hanging Star", 10.5, "common"],
  ["top_hat", "Top Hat", 10.5, "common"],
  ["love_candle", "Love Candle", 13.0, "rare"],
  ["skull_flower", "Skull Flower", 13.0, "rare"],
  ["valentine_box", "Valentine Box", 14.0, "rare"],
  ["crystal_ball", "Crystal Ball", 14.0, "rare"],
  ["flying_broom", "Flying Broom", 14.0, "rare"],
  ["jelly_bunny", "Jelly Bunny", 14.0, "rare"],
  ["mad_pumpkin", "Mad Pumpkin", 14.0, "rare"],
  ["record_player", "Record Player", 14.0, "rare"],
  ["lush_bouquet", "Lush Bouquet", 15.0, "rare"],
  ["restless_jar", "Restless Jar", 15.0, "rare"],
  ["sand_castle", "Sand Castle", 15.0, "rare"],
  ["ionic_dryer", "Ionic Dryer", 17.0, "rare"],
  ["swag_bag", "Swag Bag", 18.0, "rare"],
  ["ufc_strike", "UFC Strike", 18.0, "rare"],
  ["snoop_cigar", "Snoop Cigar", 19.0, "rare"],
  ["trapped_heart", "Trapped Heart", 19.0, "rare"],
  ["love_potion", "Love Potion", 20.0, "rare"],
  ["rare_bird", "Rare Bird", 20.0, "rare"],
  ["cupid_charm", "Cupid Charm", 24.0, "rare"],
  ["sky_stilettos", "Sky Stilettos", 24.0, "rare"],
  ["vintage_cigar", "Vintage Cigar", 24.0, "rare"],
  ["khabibs_papakha", "Khabib's Papakha", 28.0, "rare"],
  ["bling_binky", "Bling Binky", 29.0, "rare"],
  ["electric_skull", "Electric Skull", 31.0, "rare"],
  ["eternal_rose", "Eternal Rose", 31.0, "rare"],
  ["may", "1 May", 32.0, "rare"],
  ["genie_lamp", "Genie Lamp", 38.0, "rare"],
  ["signet_ring", "Signet Ring", 38.0, "rare"],
  ["diamond_ring", "Diamond Ring", 39.0, "rare"],
  ["neko_helmet", "Neko Helmet", 40.0, "epic"],
  ["durovs_boots", "Durov's Boots", 40.0, "epic"],
  ["toy_bear", "Toy Bear", 41.0, "epic"],
  ["voodoo_doll", "Voodoo Doll", 43.0, "epic"],
  ["case", "Case", 43.0, "epic"],
  ["sakura_flower", "Sakura Flower", 45.0, "epic"],
  ["bonded_ring", "Bonded Ring", 48.0, "epic"],
  ["durovs_coat", "Durov's Coat", 50.0, "epic"],
  ["sharp_tongue", "Sharp Tongue", 53.0, "epic"],
  ["red_star", "Red Star", 53.0, "epic"],
  ["kissed_frog", "Kissed Frog", 56.0, "epic"],
  ["swiss_watch", "Swiss Watch", 65.0, "epic"],
  ["magic_potion", "Magic Potion", 66.0, "epic"],
  ["gem_signet", "Gem Signet", 71.0, "epic"],
  ["mini_oscar", "Mini Oscar", 73.0, "epic"],
  ["ion_gem", "Ion Gem", 77.0, "epic"],
  ["artisan_brick", "Artisan Brick", 79.0, "epic"],
  ["perfume_bottle", "Perfume Bottle", 86.0, "epic"],
  ["low_rider", "Low Rider", 93.0, "epic"],
  ["gravestone", "Gravestone", 99.0, "epic"],
  ["westside_sign", "Westside Sign", 125.0, "epic"],
  ["mighty_arm", "Mighty Arm", 130.0, "epic"],
  ["astral_shard", "Astral Shard", 133.0, "epic"],
  ["durovs_glasses", "Durov's Glasses", 133.0, "epic"],
  ["nail_bracelet", "Nail Bracelet", 138.0, "epic"],
  ["digital_rain", "Digital Rain", 140.0, "epic"],
  ["loot_bag", "Loot Bag", 147.0, "epic"],
  ["ghostface", "Ghostface", 150.0, "epic"],
  ["heroic_helmet", "Heroic Helmet", 189.0, "epic"],
  ["trojan_horse", "Trojan Horse", 210.0, "legendary"],
  ["coffin", "Coffin", 250.0, "legendary"],
  ["precious_peach", "Precious Peach", 274.0, "legendary"],
  ["scared_cat", "Scared Cat", 280.0, "legendary"],
  ["eight_roses", "Eight Roses", 280.0, "legendary"],
  ["durovs_cap", "Durov's Cap", 427.0, "legendary"],
  ["intelligence_cup", "Intelligence Cup", 1224.0, "legendary"],
  ["algorithm_cup", "Algorithm Cup", 1550.0, "legendary"],
  ["heart_locket", "Heart Locket", 1560.0, "legendary"],
  ["durovs_figurine", "Durov's Figurine", 3360.0, "legendary"],
  ["plush_pepe", "Plush Pepe", 6982.0, "legendary"],
  ["telegram_pin", "Telegram Pin", 8400.0, "legendary"],
];

const SEED_RARITY = new Map<string, NftRarity>(SEED.map(([id, , , r]) => [id, r]));
const SEED_NAME = new Map<string, string>(SEED.map(([id, name]) => [id, name]));

function fromSeed(): NftCollection[] {
  return SEED.map(([id, name, valueTon, rarity]) => ({
    id,
    nameRu: name,
    nameEn: name,
    valueTon,
    rarity,
    piecesCount: 9,
    imageUrl: img(id),
  }));
}

/** Live mutable catalog — updated from portal */
export let NFT_COLLECTIONS: NftCollection[] = fromSeed();
export let NFT_COLLECTION_IDS = NFT_COLLECTIONS.map((c) => c.id);

let lastPortalSyncAt = 0;
let lastPortalError: string | null = null;
let syncInFlight: Promise<void> | null = null;
let lastSyncUpdated = 0;
let lastSyncAdded = 0;

export function getNftCollection(id: string): NftCollection | undefined {
  return NFT_COLLECTIONS.find((c) => c.id === id);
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
    source: lastPortalSyncAt > 0 ? "portal" : "seed",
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

function pickPortalPrice(g: PortalGift): number {
  const candidates = [
    g.portal_price_ton,
    g.floor_price_ton,
    g.getgems_price_ton,
    g.tgmrkt_price_ton,
  ].filter((v): v is number => typeof v === "number" && Number.isFinite(v) && v > 0);
  return candidates.length ? candidates[0] : 0;
}

function titleCaseName(short: string, full?: string): string {
  if (full && full.trim()) return full.trim();
  return short
    .split("_")
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
}

/**
 * Fetch portal prices and merge into NFT_COLLECTIONS.
 * - valueTon always from portal (portal_price_ton preferred)
 * - new short_name from portal → auto-added
 * - seed-only items (not on portal) keep previous valueTon
 */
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
    return { ok: !lastPortalError, updated: 0, added: 0, total: NFT_COLLECTIONS.length, error: lastPortalError ?? undefined };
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
        if (SEED_RARITY.has(id)) existing.rarity = SEED_RARITY.get(id)!;
        if (g.full_name) {
          existing.nameEn = g.full_name;
          existing.nameRu = g.full_name;
        }
        if (!existing.imageUrl) existing.imageUrl = img(id);
      } else {
        const name = titleCaseName(id, g.full_name);
        const rarity = SEED_RARITY.get(id) ?? rarityByPrice(price);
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

    for (const [id, name] of SEED_NAME) {
      if (!byId.has(id)) {
        const seed = SEED.find((s) => s[0] === id)!;
        byId.set(id, {
          id,
          nameRu: name,
          nameEn: name,
          valueTon: seed[2],
          rarity: seed[3],
          piecesCount: 9,
          imageUrl: img(id),
        });
      }
    }

    const next = Array.from(byId.values()).sort((a, b) => a.valueTon - b.valueTon || a.id.localeCompare(b.id));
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

/** Kick off background refresh (non-blocking). Safe to call many times. */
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
