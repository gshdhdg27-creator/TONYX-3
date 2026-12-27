import { useLang } from "@/lib/LanguageContext";
import { tr } from "@/lib/tr";
import { useState, useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import ArenaGame from "@/components/ArenaGame";
import SpinGame from "@/components/SpinGame";
import CasesGame from "@/components/CasesGame";
import CrashGame from "@/components/CrashGame";
import MinesGame from "@/components/MinesGame";
import PlinkoGame from "@/components/PlinkoGame";
import {
  useGetUserProfile,
  getGetUserProfileQueryKey,
} from "@workspace/api-client-react";
import { useTelegram, haptic } from "@/lib/telegram";
import { translations, type Lang } from "@/lib/i18n";

function Toast({ msg, type }: { msg: string; type: "success" | "error" | "info" }) {
  const bg =
    type === "success" ? "rgba(22,163,74,0.95)"
    : type === "error" ? "rgba(220,38,38,0.95)"
    : "rgba(30,64,175,0.95)";
  return (
    <div style={{
      position: "fixed", top: 16, left: "50%", transform: "translateX(-50%)",
      background: bg, color: "#fff", padding: "12px 20px", borderRadius: 12,
      fontSize: 14, fontWeight: 600, zIndex: 9999, maxWidth: "calc(100% - 32px)",
      boxShadow: "0 8px 28px rgba(0,0,0,0.5)",
    }}>{msg}</div>
  );
}

type ActiveGame = "arena" | "mines" | "crash" | "plinko" | "spin" | "cases" | null;

const GAME_CARDS = [
  { id: "arena" as const, titleRu: tr(lang, 'Арена'), titleEn: "Arena", emoji: "⚔️", badge: "PvP", gradient: "linear-gradient(135deg,#7c3aed,#4c1d95)" },
  { id: "mines" as const, titleRu: "Mines", titleEn: "Mines", emoji: "💎", badge: "Solo", gradient: "linear-gradient(135deg,#059669,#064e3b)" },
  { id: "crash" as const, titleRu: "Crash", titleEn: "Crash", emoji: "🚀", badge: "Live", gradient: "linear-gradient(135deg,#ea580c,#7c2d12)" },
  { id: "plinko" as const, titleRu: "Plinko", titleEn: "Plinko", emoji: "🟣", badge: "Solo", gradient: "linear-gradient(135deg,#7c3aed,#312e81)" },
  { id: "spin" as const, titleRu: "Spin", titleEn: "Spin", emoji: "🎰", gradient: "linear-gradient(135deg,#2563eb,#1e3a8a)" },
  { id: "cases" as const, titleRu: tr(lang, 'Кейсы'), titleEn: "Cases", emoji: "📦", gradient: "linear-gradient(135deg,#db2777,#831843)" },
];

function GameCard({
  card,
  lang,
  disabled,
  onSelect,
}: {
  card: (typeof GAME_CARDS)[number];
  lang: Lang;
  disabled?: boolean;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onSelect}
      style={{
        position: "relative",
        textAlign: "left",
        border: "1px solid rgba(51,65,85,0.8)",
        borderRadius: 18,
        padding: "18px 14px",
        background: card.gradient,
        color: "#fff",
        cursor: disabled ? "not-allowed" : "pointer",
        opacity: disabled ? 0.55 : 1,
        fontFamily: "inherit",
        minHeight: 110,
        boxShadow: "0 8px 28px rgba(0,0,0,0.35)",
      }}
    >
      <div style={{ fontSize: 28, marginBottom: 8 }}>{card.emoji}</div>
      <div style={{ fontSize: 16, fontWeight: 800 }}>
        {lang === "en" ? card.titleEn : card.titleRu}
      </div>
      {card.badge ? (
        <div style={{
          position: "absolute", top: 10, right: 10,
          fontSize: 10, fontWeight: 800, letterSpacing: "0.08em",
          background: "rgba(0,0,0,0.35)", borderRadius: 8, padding: "3px 8px",
        }}>{card.badge}</div>
      ) : null}
    </button>
  );
}

export default function GamesPage() {
  const { lang } = useLang();
  const { user } = useTelegram();
  const telegramId = user?.id ? String(user.id) : "";
  const queryClient = useQueryClient();
  const { data: profile } = useGetUserProfile(
    telegramId ? { telegramId } : undefined,
    { query: { enabled: !!telegramId, refetchInterval: 8000 } },
  );
  const [lang] = useState<Lang>((profile as any)?.lang === "en" ? "en" : "ru");
  const [active, setActive] = useState<ActiveGame>(null);
  const [toast, setToast] = useState<{ msg: string; type: "success" | "error" | "info" } | null>(null);
  const [gamesEnabled, setGamesEnabled] = useState<Record<string, boolean>>({});
  const tonBalance = Number((profile as any)?.ton ?? 0);

  const refresh = () => {
    if (!telegramId) return;
    void queryClient.invalidateQueries({ queryKey: getGetUserProfileQueryKey({ telegramId }) });
  };

  useEffect(() => {
    (async () => {
      try {
        const r = await fetch("/api/mini/games/enabled");
        const d = await r.json().catch(() => ({}));
        if (r.ok && d && typeof d === "object") setGamesEnabled(d);
      } catch { /* */ }
    })();
  }, []);

  const handleSelect = (card: (typeof GAME_CARDS)[number]) => {
    if (gamesEnabled[card.id] === false) {
      setToast({ msg: lang === "en" ? "Temporarily disabled" : "Временно отключено", type: "info" });
      setTimeout(() => setToast(null), 2000);
      return;
    }
    haptic("medium");
    setActive(card.id);
  };

  if (active) {
    const activeCard = GAME_CARDS.find((g) => g.id === active);
    return (
      <div style={{ padding: "16px 0 32px", background: "#0B0F14", minHeight: "100vh" }}>
        {toast ? <Toast msg={toast.msg} type={toast.type} /> : null}
        <div style={{ display: "flex", alignItems: "center", gap: 12, padding: "0 16px 12px" }}>
          <button
            type="button"
            onClick={() => setActive(null)}
            style={{
              background: "#0a0a0c",
              border: "1px solid rgba(167,139,250,0.45)",
              borderRadius: 12,
              padding: "8px 14px",
              color: "#e9d5ff",
              fontWeight: 700,
              cursor: "pointer",
              fontFamily: "inherit",
              boxShadow: "0 0 12px rgba(139,92,246,0.15)",
            }}
          >
            ← {translations[lang].games.back}
          </button>
          <div style={{ fontSize: 15, fontWeight: 700, color: "#E5E7EB" }}>
            {activeCard && (lang === "en" ? activeCard.titleEn : activeCard.titleRu)}
          </div>
        </div>

        {!telegramId ? (
          <div style={{ textAlign: "center", padding: 40, color: "#64748b" }}>
            <div style={{ fontSize: 40, marginBottom: 8 }}>🎮</div>
            <div style={{ fontSize: 14 }}>{translations[lang].games.openInTelegram}</div>
          </div>
        ) : active === "arena" ? (
          <ArenaGame telegramId={telegramId} tonBalance={tonBalance} onBalanceChange={refresh} />
        ) : active === "mines" ? (
          <div style={{ padding: "0 16px" }}>
            <MinesGame telegramId={telegramId} balance={tonBalance} lang={lang} onBalanceChange={refresh} />
          </div>
        ) : active === "crash" ? (
          <div style={{ padding: "0 16px" }}>
            <CrashGame telegramId={telegramId} balance={tonBalance} onBalanceChange={refresh} />
          </div>
        ) : active === "plinko" ? (
          <div style={{ padding: "0 16px" }}>
            <PlinkoGame telegramId={telegramId} balance={tonBalance} onBalanceChange={refresh} />
          </div>
        ) : active === "spin" ? (
          <SpinGame telegramId={telegramId} tonBalance={tonBalance} onBalanceChange={refresh} />
        ) : active === "cases" ? (
          <CasesGame lang={lang} onBalances={() => refresh()} />
        ) : null}
      </div>
    );
  }

  return (
    <div style={{ padding: "72px 16px 32px", background: "#0B0F14", minHeight: "100vh" }}>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800;900&display=swap');
        * { font-family: 'Inter', system-ui, -apple-system, sans-serif; }
      `}</style>
      {toast ? <Toast msg={toast.msg} type={toast.type} /> : null}

      <div style={{ marginBottom: 20 }}>
        <div style={{ fontSize: 22, fontWeight: 900, color: "#f1f5f9" }}>
          {translations[lang].games.title}
        </div>
        <div style={{ fontSize: 13, color: "#64748b", marginTop: 4 }}>
          {translations[lang].games.subtitle}
        </div>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(2, 1fr)", gap: 12 }}>
        {GAME_CARDS.map((card) => (
          <GameCard
            key={card.id}
            card={card}
            lang={lang}
            disabled={gamesEnabled[card.id] === false}
            onSelect={() => handleSelect(card)}
          />
        ))}
      </div>
    </div>
  );
}
