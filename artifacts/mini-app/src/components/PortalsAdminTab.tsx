import { useCallback, useEffect, useState, type CSSProperties } from "react";

function getAdminTelegramId(): string {
  try {
    const u = (window as unknown as { Telegram?: { WebApp?: { initDataUnsafe?: { user?: { id?: number } } } } })
      .Telegram?.WebApp?.initDataUnsafe?.user?.id;
    if (u) return String(u);
  } catch { /* */ }
  return "";
}

function adminHeaders(adminId: string): HeadersInit {
  const h: Record<string, string> = { "Content-Type": "application/json", "X-Admin-Id": adminId };
  try {
    const initData = (window as unknown as { Telegram?: { WebApp?: { initData?: string } } }).Telegram?.WebApp?.initData;
    if (initData) h["x-telegram-init-data"] = initData;
  } catch { /* */ }
  return h;
}

type SearchHit = {
  id: string;
  name: string | null;
  number: number | null;
  price: number | null;
  floor_price: number | null;
  status: string | null;
  model: string | null;
  symbol: string | null;
  backdrop: string | null;
  photo_url: string | null;
};

const card: CSSProperties = {
  background: "rgba(15,23,42,0.9)",
  border: "1px solid rgba(56,189,248,0.25)",
  borderRadius: 14,
  padding: 14,
  marginBottom: 12,
};
const input: CSSProperties = {
  width: "100%",
  boxSizing: "border-box",
  background: "rgba(30,45,69,0.7)",
  border: "1px solid rgba(56,189,248,0.35)",
  borderRadius: 10,
  padding: "10px 12px",
  color: "#f1f5f9",
  fontFamily: "inherit",
  fontSize: 14,
  outline: "none",
  marginBottom: 8,
};
const btn = (primary?: boolean): CSSProperties => ({
  padding: "10px 14px",
  borderRadius: 10,
  border: "none",
  background: primary ? "linear-gradient(135deg,#0ea5e9,#38bdf8)" : "rgba(30,45,69,0.9)",
  color: primary ? "#0f172a" : "#e2e8f0",
  fontWeight: 800,
  cursor: "pointer",
  fontFamily: "inherit",
  fontSize: 13,
});

export function PortalsAdminTab({ adminId: propAdminId }: { adminId?: string }) {
  const adminId = propAdminId || getAdminTelegramId();
  const [status, setStatus] = useState<string>("…");
  const [statusOk, setStatusOk] = useState(false);
  const [query, setQuery] = useState("");
  const [onlyListed, setOnlyListed] = useState(true);
  const [results, setResults] = useState<SearchHit[]>([]);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [msgErr, setMsgErr] = useState(false);
  const [offerPrice, setOfferPrice] = useState<Record<string, string>>({});
  const [expDays, setExpDays] = useState<1 | 7 | 0>(1);
  const [placed, setPlaced] = useState<any[]>([]);

  const flash = (text: string, err = false) => {
    setMsg(text);
    setMsgErr(err);
  };

  const loadStatus = useCallback(async () => {
    try {
      const r = await fetch("/api/mini/admin/portals/status", { headers: adminHeaders(adminId) });
      const d = await r.json();
      setStatusOk(!!d.ok);
      setStatus(d.message || (d.ok ? "OK" : "недоступно"));
    } catch {
      setStatusOk(false);
      setStatus("сеть / API недоступны");
    }
  }, [adminId]);

  useEffect(() => {
    void loadStatus();
  }, [loadStatus]);

  const search = async () => {
    setBusy(true);
    setMsg(null);
    try {
      const q = new URLSearchParams();
      if (query.trim()) q.set("search", query.trim());
      q.set("limit", "20");
      if (onlyListed) q.set("status", "listed");
      q.set("sort_by", "price asc");
      const r = await fetch(`/api/mini/admin/portals/search?${q}`, { headers: adminHeaders(adminId) });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error || `HTTP ${r.status}`);
      setResults(Array.isArray(d.results) ? d.results : []);
      if (!d.results?.length) flash("Ничего не найдено", false);
    } catch (e) {
      flash(e instanceof Error ? e.message : String(e), true);
      setResults([]);
    } finally {
      setBusy(false);
    }
  };

  const placeOffer = async (nftId: string) => {
    const price = (offerPrice[nftId] || "").trim();
    if (!price || Number(price) <= 0) {
      flash("Укажи цену оффера", true);
      return;
    }
    setBusy(true);
    setMsg(null);
    try {
      const body: Record<string, unknown> = { nft_id: nftId, offer_price: price };
      if (expDays === 1 || expDays === 7) body.expiration_days = expDays;
      const r = await fetch("/api/mini/admin/portals/offers", {
        method: "POST",
        headers: adminHeaders(adminId),
        body: JSON.stringify(body),
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error || `HTTP ${r.status}`);
      flash(d.message || "Оффер создан");
      void loadPlaced();
    } catch (e) {
      flash(e instanceof Error ? e.message : String(e), true);
    } finally {
      setBusy(false);
    }
  };

  const loadPlaced = async () => {
    try {
      const r = await fetch("/api/mini/admin/portals/offers/placed?limit=30", {
        headers: adminHeaders(adminId),
      });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error || `HTTP ${r.status}`);
      const list = d.offers || d.results || d.items || (Array.isArray(d) ? d : []);
      setPlaced(Array.isArray(list) ? list : []);
    } catch (e) {
      flash(e instanceof Error ? e.message : String(e), true);
    }
  };

  const cancelOffer = async (offerId: string) => {
    setBusy(true);
    try {
      const r = await fetch(`/api/mini/admin/portals/offers/${encodeURIComponent(offerId)}/cancel`, {
        method: "POST",
        headers: adminHeaders(adminId),
        body: "{}",
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error || `HTTP ${r.status}`);
      flash(d.message || "Отменён");
      void loadPlaced();
    } catch (e) {
      flash(e instanceof Error ? e.message : String(e), true);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div style={{ padding: "4px 0 24px" }}>
      <div style={card}>
        <div style={{ fontSize: 15, fontWeight: 800, color: "#38bdf8", marginBottom: 6 }}>Portals · офферы</div>
        <div style={{ fontSize: 12, color: statusOk ? "#4ade80" : "#fbbf24", marginBottom: 8 }}>
          API: {status}
        </div>
        <div style={{ fontSize: 11, color: "#64748b", lineHeight: 1.45 }}>
          Ищет лоты на portal-market.com и ставит <b>оффер на покупку</b> от твоего Partner-ключа.
          Нужны: env <code>PORTALS_PARTNER_TOKEN</code>, активная подписка и write access (+24ч).
          Комиссия Portals за оффер: 0.01 GRAM. Сумма замораживается на балансе Portals.
        </div>
        <button type="button" style={{ ...btn(false), marginTop: 10 }} onClick={() => void loadStatus()} disabled={busy}>
          Проверить API
        </button>
      </div>

      <div style={card}>
        <div style={{ fontSize: 13, fontWeight: 700, color: "#e2e8f0", marginBottom: 8 }}>Поиск подарка</div>
        <input
          style={input}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Название, например Plush Pepe / Lol Pop"
          onKeyDown={(e) => { if (e.key === "Enter") void search(); }}
        />
        <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12, color: "#94a3b8", marginBottom: 10 }}>
          <input type="checkbox" checked={onlyListed} onChange={(e) => setOnlyListed(e.target.checked)} />
          Только listed (в продаже)
        </label>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 10 }}>
          <span style={{ fontSize: 12, color: "#94a3b8", alignSelf: "center" }}>Срок оффера:</span>
          {([0, 1, 7] as const).map((d) => (
            <button
              key={d}
              type="button"
              style={btn(expDays === d)}
              onClick={() => setExpDays(d)}
            >
              {d === 0 ? "без срока" : `${d} дн.`}
            </button>
          ))}
        </div>
        <button type="button" style={btn(true)} onClick={() => void search()} disabled={busy}>
          {busy ? "…" : "Найти"}
        </button>
      </div>

      {msg && (
        <div
          style={{
            ...card,
            borderColor: msgErr ? "rgba(248,113,113,0.4)" : "rgba(74,222,128,0.35)",
            color: msgErr ? "#fca5a5" : "#86efac",
            fontSize: 13,
          }}
        >
          {msg}
        </div>
      )}

      {results.map((g) => (
        <div key={g.id} style={card}>
          <div style={{ display: "flex", gap: 12 }}>
            {g.photo_url ? (
              <img src={g.photo_url} alt="" style={{ width: 56, height: 56, borderRadius: 12, objectFit: "cover" }} />
            ) : (
              <div style={{ width: 56, height: 56, borderRadius: 12, background: "#1e293b" }} />
            )}
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontWeight: 800, color: "#f1f5f9", fontSize: 14 }}>
                {g.name || "Gift"}{g.number != null ? ` #${g.number}` : ""}
              </div>
              <div style={{ fontSize: 11, color: "#94a3b8", marginTop: 2 }}>
                {[g.model, g.backdrop, g.symbol].filter(Boolean).join(" · ") || "—"}
              </div>
              <div style={{ fontSize: 12, color: "#38bdf8", marginTop: 4 }}>
                {g.price != null ? `Лот ${g.price} TON` : "не listed"}
                {g.floor_price != null ? ` · floor ${g.floor_price}` : ""}
                {g.status ? ` · ${g.status}` : ""}
              </div>
            </div>
          </div>
          <div style={{ display: "flex", gap: 8, marginTop: 10, alignItems: "center" }}>
            <input
              style={{ ...input, marginBottom: 0, flex: 1 }}
              placeholder="Цена оффера TON"
              inputMode="decimal"
              value={offerPrice[g.id] || ""}
              onChange={(e) => setOfferPrice((prev) => ({ ...prev, [g.id]: e.target.value }))}
            />
            <button type="button" style={btn(true)} disabled={busy} onClick={() => void placeOffer(g.id)}>
              Оффер
            </button>
          </div>
          <div style={{ fontSize: 10, color: "#475569", marginTop: 6, wordBreak: "break-all" }}>id: {g.id}</div>
        </div>
      ))}

      <div style={card}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
          <div style={{ fontSize: 13, fontWeight: 700, color: "#e2e8f0" }}>Мои офферы</div>
          <button type="button" style={btn(false)} onClick={() => void loadPlaced()} disabled={busy}>
            Обновить
          </button>
        </div>
        {!placed.length && (
          <div style={{ fontSize: 12, color: "#64748b" }}>Пока пусто — нажми «Обновить» после создания.</div>
        )}
        {placed.map((o: any, i: number) => {
          const id = String(o.id || o.offer_id || i);
          const price = o.offer_price ?? o.price ?? o.amount;
          const nft = o.nft?.name || o.nft_name || o.nft_id || "";
          return (
            <div
              key={id}
              style={{
                borderTop: "1px solid rgba(51,65,85,0.6)",
                padding: "10px 0",
                display: "flex",
                justifyContent: "space-between",
                gap: 8,
                alignItems: "center",
              }}
            >
              <div style={{ fontSize: 12, color: "#cbd5e1" }}>
                <div>{nft || id}</div>
                <div style={{ color: "#38bdf8" }}>{price != null ? `${price} TON` : "—"}</div>
              </div>
              <button type="button" style={btn(false)} disabled={busy} onClick={() => void cancelOffer(id)}>
                Отмена
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export default PortalsAdminTab;
