import { tr } from "@/lib/tr";
import { useEffect, useMemo, useRef, useState } from "react";
import { useGameStore } from "../../store/gameStore";
import {
  inventoryApi,
  notifyInventoryUpdated,
  type InventoryCollection,
} from "@/lib/inventoryApi";
import { haptic, hapticNotify } from "@/lib/telegram";
import { useLang } from "@/lib/LanguageContext";
import { giftTitle, ui } from "@/lib/i18nExtra";
import {
  getInventoryCache,
  setInventoryCache,
  refreshInventoryInBackground,
  subscribeDataCache,
} from "@/lib/dataCache";

const TG_PHOTOS =
  "https://raw.githubusercontent.com/ssamy2/TG_Photos/main/webp/by_name/";

const PHOTO_ALIAS: Record<string, string> = {
  telegram_premium: "input_key",
  royal_dogg: "snoop_dogg",
};

function nftFallbacks(id: string, imageUrl?: string | null): string[] {
  const list: string[] = [];
  if (imageUrl && imageUrl.startsWith("http") && !imageUrl.includes("jsdelivr")) {
    list.push(imageUrl);
  }
  const short = PHOTO_ALIAS[id] ?? id;
  list.push(`${TG_PHOTOS}${short}.webp`);
  if (short !== id) list.push(`${TG_PHOTOS}${id}.webp`);
  list.push(`/nft/${id}.jpg`);
  return list;
}

const DESC: Record<string, string> = {
  hypno_lollipop: "Гипнотический леденец. Официальный Telegram Gift.",
  liberty_figure: "Статуя Свободы. Классический коллекционный подарок.",
  bday_candle: "Праздничный торт. Собери пазл и забери NFT.",
  moon_pendant: "Кулон луны и звезды. Стильный редкий дроп.",
  telegram_premium: "Кнопка клавиатуры Input Key. Официальный Telegram Gift.",
  snoop_cigar: "Легендарная сигара. Культовый Telegram Gift.",
  royal_dogg: "Королевский пёс TONYX. Эксклюзив проекта.",
  electric_skull: "Электрический череп. Эпический дроп.",
  neko_helmet: "Неко-шлем. Яркий и редкий коллекционный предмет.",
  heroic_helmet: "Героический шлем. Один из самых дорогих подарков.",
};

const PUZZLE_SIZE = 152;
const SEEN_KEY = "tonyx_collection_seen_v1";

type SeenMap = Record<string, number[]>;
/** Only: cheap / expensive / assembled (ready) */
type SortFilter = "cheap" | "expensive" | "ready";

function getCollectionFilters(u: ReturnType<typeof ui>): { key: SortFilter; label: string }[] {
  return [
    { key: "cheap", label: u.collection.filterCheap },
    { key: "expensive", label: u.collection.filterExpensive },
    { key: "ready", label: u.collection.filterReady },
  ];
}

function loadSeen(): SeenMap {
  try {
    const raw = localStorage.getItem(SEEN_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as SeenMap;
  } catch {
    return {};
  }
}

function saveSeen(map: SeenMap) {
  try {
    localStorage.setItem(SEEN_KEY, JSON.stringify(map));
  } catch {
    /* ignore */
  }
}

function useNftSrc(id: string, imageUrl?: string | null) {
  const short = PHOTO_ALIAS[id] ?? id;
  const [src, setSrc] = useState(() => `${TG_PHOTOS}${short}.webp`);
  useEffect(() => {
    const list = nftFallbacks(id, imageUrl);
    let cancelled = false;
    let i = 0;
    const tryNext = () => {
      if (cancelled || i >= list.length) return;
      const url = list[i++];
      const img = new Image();
      img.onload = () => {
        if (!cancelled) setSrc(url);
      };
      img.onerror = () => tryNext();
      img.src = url;
    };
    tryNext();
    return () => {
      cancelled = true;
    };
  }, [id, imageUrl]);
  return src;
}

function PuzzleBoard({
  nftId,
  imageUrl,
  pieces,
  animateIdx,
}: {
  nftId: string;
  imageUrl?: string | null;
  pieces: number[];
  animateIdx: Set<number>;
}) {
  const src = useNftSrc(nftId, imageUrl);

  return (
    <div
      style={{
        width: PUZZLE_SIZE,
        height: PUZZLE_SIZE,
        minWidth: PUZZLE_SIZE,
        display: "grid",
        gridTemplateColumns: "repeat(3, 1fr)",
        gridTemplateRows: "repeat(3, 1fr)",
        gap: 2,
        borderRadius: 18,
        overflow: "hidden",
        background: "#0b1220",
        border: "1px solid rgba(148,163,184,0.22)",
        boxShadow: "inset 0 0 0 1px rgba(0,0,0,0.35), 0 10px 28px rgba(0,0,0,0.35)",
        position: "relative",
      }}
    >
      {Array.from({ length: 9 }).map((_, i) => {
        const row = Math.floor(i / 3);
        const col = i % 3;
        const lit = (pieces[i] ?? 0) >= 1;
        const isNew = animateIdx.has(i);
        const posX = col * 50;
        const posY = row * 50;

        return (
          <div
            key={i}
            style={{
              position: "relative",
              overflow: "hidden",
              borderRadius: 3,
              background: "#111827",
              animation: isNew
                ? `pieceInsert 0.65s cubic-bezier(0.22,1,0.36,1) ${i * 0.05}s both`
                : undefined,
            }}
          >
            <div
              style={{
                position: "absolute",
                inset: 0,
                backgroundImage: src ? `url("${src}")` : "none",
                backgroundSize: "300% 300%",
                backgroundPosition: `${posX}% ${posY}%`,
                backgroundRepeat: "no-repeat",
                filter: lit
                  ? "none"
                  : "grayscale(0.9) brightness(0.5) saturate(0.35)",
                opacity: lit ? 1 : 0.75,
                transition: "filter 0.45s ease, opacity 0.45s ease",
              }}
            />
            {!lit && (
              <div
                style={{
                  position: "absolute",
                  inset: 0,
                  background: "rgba(15,23,42,0.32)",
                  pointerEvents: "none",
                }}
              />
            )}
            {isNew && (
              <div
                style={{
                  position: "absolute",
                  inset: -2,
                  borderRadius: 4,
                  boxShadow: "0 0 14px 3px rgba(168,85,247,0.65)",
                  animation: "pieceGlow 1.1s ease-out both",
                  pointerEvents: "none",
                }}
              />
            )}
          </div>
        );
      })}
      {animateIdx.size > 0 && (
        <>
          <div className="puzzle-side-fx left" />
          <div className="puzzle-side-fx right" />
        </>
      )}
    </div>
  );
}

function sortCollections(list: InventoryCollection[], filter: SortFilter): InventoryCollection[] {
  let items = [...list];

  if (filter === "ready") {
    // Собранные = есть хотя бы 1 фрагмент NFT (даже 1/9)
    items = items.filter((c) => (c.owned ?? 0) >= 1);
    items.sort((a, b) => (b.owned ?? 0) - (a.owned ?? 0) || (b.valueTon ?? 0) - (a.valueTon ?? 0));
  } else if (filter === "expensive") {
    items.sort((a, b) => (b.valueTon ?? 0) - (a.valueTon ?? 0));
  } else {
    // cheap — от дешёвых к дорогим
    items.sort((a, b) => (a.valueTon ?? 0) - (b.valueTon ?? 0));
  }

  return items;
}

export default function CollectionScreen() {
  const { lang } = useLang();
  const u = ui(lang);
  const FILTERS = getCollectionFilters(u);
  const setView = useGameStore((s) => s.setView);
  const cached = getInventoryCache();
  const [list, setList] = useState<InventoryCollection[]>(() => cached?.collections ?? []);
  const [loading, setLoading] = useState(!cached?.collections?.length);
  const [claimingId, setClaimingId] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [animMap, setAnimMap] = useState<Record<string, number[]>>({});
  const [filter, setFilter] = useState<SortFilter>("cheap");
  const seenRef = useRef<SeenMap>(loadSeen());

  async function load() {
    try {
      const d = await inventoryApi.get();
      setInventoryCache(d);
      const cols = d.collections ?? [];
      setList(cols);

      const nextSeen: SeenMap = { ...seenRef.current };
      const nextAnim: Record<string, number[]> = {};
      for (const c of cols) {
        const prev = seenRef.current[c.id] ?? Array(9).fill(0);
        const fresh: number[] = [];
        for (let i = 0; i < 9; i++) {
          const now = (c.pieces[i] ?? 0) >= 1 ? 1 : 0;
          const was = (prev[i] ?? 0) >= 1 ? 1 : 0;
          if (now && !was) fresh.push(i);
        }
        if (fresh.length) nextAnim[c.id] = fresh;
        nextSeen[c.id] = (c.pieces ?? []).map((p) => ((p ?? 0) >= 1 ? 1 : 0));
        while (nextSeen[c.id].length < 9) nextSeen[c.id].push(0);
      }
      seenRef.current = nextSeen;
      saveSeen(nextSeen);
      setAnimMap(nextAnim);

      if (Object.keys(nextAnim).length) {
        setTimeout(() => setAnimMap({}), 1600);
      }
    } catch {
      setMsg(u.collection.loadError);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    const hit = getInventoryCache();
    if (hit?.collections?.length) {
      setList(hit.collections);
      setLoading(false);
      void refreshInventoryInBackground().then(() => {
        const next = getInventoryCache();
        if (next?.collections) setList(next.collections);
      });
    } else {
      void load();
    }
    const unsub = subscribeDataCache(() => {
      const next = getInventoryCache();
      if (next?.collections) setList(next.collections);
    });
    return unsub;
  }, []);

  async function onClaim(nftId: string) {
    if (claimingId) return;
    setClaimingId(nftId);
    setMsg(null);
    try {
      const r = await inventoryApi.claim(nftId);
      hapticNotify("success");
      setMsg(`✨ ${r.nameRu} добавлен в инвентарь`);
      if (r.inventory || r.collections) {
        const prev = getInventoryCache();
        setInventoryCache({
          balances: prev?.balances ?? { ton: 0, tonyx: 0 },
          collections: r.collections ?? prev?.collections ?? [],
          inventory: r.inventory ?? prev?.inventory ?? [],
          listed: prev?.listed ?? [],
        });
      }
      notifyInventoryUpdated();
      await load();
      notifyInventoryUpdated();
    } catch (e) {
      hapticNotify("error");
      setMsg(e instanceof Error ? e.message : tr(lang, 'Ошибка'));
    } finally {
      setClaimingId(null);
    }
  }

  const visible = useMemo(() => sortCollections(list, filter), [list, filter]);

  const styles = useMemo(
    () => `
      @keyframes nftPulse {
        0%, 100% { box-shadow: 0 0 0 0 rgba(34,197,94,0.35); }
        50% { box-shadow: 0 0 0 6px rgba(34,197,94,0); }
      }
      @keyframes pieceInsert {
        0% { transform: scale(0.55) translateY(10px); opacity: 0; filter: brightness(2); }
        55% { transform: scale(1.06) translateY(-2px); opacity: 1; filter: brightness(1.25); }
        100% { transform: scale(1) translateY(0); opacity: 1; filter: brightness(1); }
      }
      @keyframes pieceShine {
        0% { transform: translateX(-120%); opacity: 0; }
        30% { opacity: 1; }
        100% { transform: translateX(120%); opacity: 0; }
      }
      @keyframes pieceGlow {
        0% { opacity: 1; }
        100% { opacity: 0; }
      }
      @keyframes sideSpark {
        0% { opacity: 0; transform: scaleY(0.3); }
        40% { opacity: 1; transform: scaleY(1); }
        100% { opacity: 0; transform: scaleY(0.6); }
      }
      .puzzle-side-fx {
        position: absolute; top: 8%; bottom: 8%; width: 3px; border-radius: 4px;
        pointer-events: none;
        background: linear-gradient(180deg, transparent, rgba(168,85,247,0.9), rgba(251,191,36,0.85), rgba(168,85,247,0.9), transparent);
        box-shadow: 0 0 12px rgba(168,85,247,0.7);
        animation: sideSpark 1s ease-out both;
      }
      .puzzle-side-fx.left { left: -6px; }
      .puzzle-side-fx.right { right: -6px; animation-delay: 0.08s; }
      .collection-filters::-webkit-scrollbar { display: none; }
    `,
    [],
  );

  return (
    <div
      className="collection-screen"
      style={{
        position: "fixed", inset: 0, zIndex: 40, background: "#08080f",
        display: "flex",
        flexDirection: "column",
        overflow: "hidden",
      }}
    >
      <style>{styles}</style>

      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          padding: "12px 16px 8px",
          flexShrink: 0,
          background: "rgba(11,15,20,0.96)",
        }}
      >
        <span style={{ fontWeight: 800, fontSize: 17, color: "#f1f5f9" }}>
          🏆 NFT Collection
        </span>
        <span style={{ fontSize: 12, fontWeight: 700, color: "#94a3b8" }}>
          {list.length} {tr(lang, "подарков")}
        </span>
      </div>

      <div
        className="collection-filters"
        style={{
          display: "flex",
          gap: 6,
          padding: "8px 12px 10px",
          flexShrink: 0,
          background: "rgba(11,15,20,0.96)",
          overflowX: "auto",
          WebkitOverflowScrolling: "touch",
          scrollbarWidth: "none",
        }}
      >
        {FILTERS.map((f) => {
          const active = filter === f.key;
          return (
            <button
              key={f.key}
              type="button"
              onClick={() => {
                haptic("light");
                setFilter(f.key);
              }}
              style={{
                flexShrink: 0,
                padding: "7px 12px",
                borderRadius: 10,
                border: active
                  ? "1px solid rgba(168,85,247,0.55)"
                  : "1px solid rgba(255,255,255,0.07)",
                background: active
                  ? "linear-gradient(135deg,#7c3aed,#a855f7)"
                  : "rgba(255,255,255,0.03)",
                color: active ? "#fff" : "#8b8ba8",
                fontSize: 11,
                fontWeight: 800,
                cursor: "pointer",
                letterSpacing: 0.3,
                transition: "all 0.15s",
                whiteSpace: "nowrap",
                fontFamily: "inherit",
              }}
            >
              {f.label}
            </button>
          );
        })}
      </div>

      {msg && (
        <div
          style={{
            margin: "0 14px 8px",
            padding: "10px 14px",
            borderRadius: 14,
            background: "rgba(34,197,94,0.16)",
            color: "#4ade80",
            fontSize: 13,
            fontWeight: 700,
            flexShrink: 0,
          }}
        >
          {msg}
        </div>
      )}

      <div
        style={{
          flex: 1,
          overflowY: "auto",
          WebkitOverflowScrolling: "touch",
          touchAction: "pan-y",
          padding: "4px 14px",
          paddingBottom: "calc(120px + env(safe-area-inset-bottom, 0px))",
          display: "flex",
          flexDirection: "column",
          gap: 16,
        }}
      >
        {loading && list.length === 0 ? (
          <div style={{ textAlign: "center", paddingTop: 48, color: "#64748b", fontWeight: 700 }}>
            {u.collection.loading}
          </div>
        ) : visible.length === 0 ? (
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              justifyContent: "center",
              paddingTop: 48,
              gap: 10,
            }}
          >
            <div style={{ fontSize: 36 }}>🧩</div>
            <div style={{ fontSize: 14, color: "#64748b", fontWeight: 700, textAlign: "center" }}>
              {filter === "ready"
                ? u.collection.emptyReady
                : u.collection.empty}
            </div>
            {filter === "ready" && (
              <button
                type="button"
                onClick={() => setFilter("cheap")}
                style={{
                  marginTop: 4,
                  padding: "9px 18px",
                  borderRadius: 12,
                  border: "none",
                  background: "linear-gradient(135deg,#7c3aed,#a855f7)",
                  color: "#fff",
                  fontSize: 13,
                  fontWeight: 800,
                  cursor: "pointer",
                  fontFamily: "inherit",
                }}
              >
                {u.collection.showAll}
              </button>
            )}
          </div>
        ) : (
          visible.map((c) => {
            const can = c.canClaim;
            const busy = claimingId === c.id;
            const progress = Math.round((c.owned / 9) * 100);
            const animIdx = new Set(animMap[c.id] ?? []);

            return (
              <div
                key={c.id}
                style={{
                  display: "flex",
                  gap: 14,
                  background: "linear-gradient(145deg, rgba(17,24,39,0.98), rgba(15,23,42,0.95))",
                  border: can
                    ? "1px solid rgba(34,197,94,0.55)"
                    : "1px solid rgba(168,85,247,0.28)",
                  borderRadius: 22,
                  padding: 14,
                  minHeight: 172,
                  boxShadow: can
                    ? "0 0 24px rgba(34,197,94,0.12)"
                    : "0 8px 24px rgba(0,0,0,0.25)",
                }}
              >
                <PuzzleBoard
                  nftId={c.id}
                  imageUrl={c.imageUrl}
                  pieces={c.pieces ?? []}
                  animateIdx={animIdx}
                />

                <div
                  style={{
                    flex: 1,
                    minWidth: 0,
                    display: "flex",
                    flexDirection: "column",
                    justifyContent: "space-between",
                  }}
                >
                  <div>
                    <div
                      style={{
                        fontSize: 15,
                        fontWeight: 800,
                        color: "#f8fafc",
                        marginBottom: 4,
                        lineHeight: 1.25,
                      }}
                    >
                      {giftTitle(lang, c)}
                    </div>
                    <div style={{ fontSize: 12, color: "#94a3b8", marginBottom: 8 }}>
                      {DESC[c.id] ?? u.collection.defaultDesc}
                    </div>
                    <div style={{ fontSize: 12, color: "#a78bfa", fontWeight: 700 }}>
                      {c.owned}/9 · {c.valueTon ?? 0} TON
                    </div>
                    <div
                      style={{
                        marginTop: 8,
                        height: 6,
                        borderRadius: 99,
                        background: "rgba(255,255,255,0.06)",
                        overflow: "hidden",
                      }}
                    >
                      <div
                        style={{
                          width: `${progress}%`,
                          height: "100%",
                          background: can
                            ? "linear-gradient(90deg,#22c55e,#4ade80)"
                            : "linear-gradient(90deg,#7c3aed,#a855f7)",
                          borderRadius: 99,
                        }}
                      />
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={!can || busy}
                    onClick={() => onClaim(c.id)}
                    style={{
                      marginTop: 10,
                      padding: "10px 12px",
                      borderRadius: 12,
                      border: "none",
                      background: can
                        ? "linear-gradient(135deg,#16a34a,#22c55e)"
                        : "rgba(255,255,255,0.06)",
                      color: can ? "#fff" : "#64748b",
                      fontSize: 13,
                      fontWeight: 800,
                      cursor: can && !busy ? "pointer" : "default",
                      fontFamily: "inherit",
                      opacity: busy ? 0.7 : 1,
                    }}
                  >
                    {busy ? "..." : can ? u.collection.claimNft : `${c.owned} из 9`}
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
