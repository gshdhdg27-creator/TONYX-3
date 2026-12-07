import { useCallback, useEffect, useState } from "react";
import { haptic } from "@/lib/telegram";
import { translations, type Lang } from "@/lib/i18n";
import { useTelegramId } from "@/hooks/useTelegramId";
import ArenaGame from "@/components/ArenaGame";
import MinesGame from "@/components/MinesGame";
import CrashGame from "@/components/CrashGame";
import SpinGame from "@/components/SpinGame";
import CasesGame from "@/components/CasesGame";

type ActiveGame = "arena" | "mines" | "crash" | "spin" | "cases" | null;

type GameCard = {
  id: string;
  titleRu: string;
  titleEn: string;
  emoji: string;
  badge?: string;
  gradient: string;
};

const GAME_CARDS: GameCard[] = [
  {
    id: "arena",
    titleRu: "Арена",
    titleEn: "Arena",
    emoji: "⚔️",
    badge: "PvP",
    gradient: "linear-gradient(135deg,#7c3aed,#4c1d95)",
  },
  {
    id: "mines",
    titleRu: "Mines",
    titleEn: "Mines",
    emoji: "💎",
    badge: "Solo",
    gradient: "linear-gradient(135deg,#059669,#064e3b)",
  },
  {
    id: "crash",
    titleRu: "Crash",
    titleEn: "Crash",
    emoji: "🚀",
    badge: "Live",
    gradient: "linear-gradient(135deg,#ea580c,#7c2d12)",
  },
  {
    id: "spin",
    titleRu: "Spin",
    titleEn: "Spin",
    emoji: "🎰",
    gradient: "linear-gradient(135deg,#2563eb,#1e3a8a)",
  },
  {
    id: "cases",
    titleRu: "Кейсы",
    titleEn: "Cases",
    emoji: "📦",
    gradient: "linear-gradient(135deg,#db2777,#831843)",
  },
];

export default function GamesPage() {
  const telegramId = useTelegramId();
  const [lang] = useState<Lang>("ru");
  const [active, setActive] = useState<ActiveGame>(null);
  const [tonBalance, setTonBalance] = useState(0);
  const [toast, setToast] = useState<{ msg: string; type: string } | null>(null);
  const [gamesEnabled, setGamesEnabled] = useState<Record<string, boolean>>({});

  const refresh = useCallback(async () => {
    if (!telegramId) return;
    try {
      const r = await fetch(`/api/mini/wallet/balance?telegramId=${encodeURIComponent(telegramId)}`);
      const d = await r.json().catch(() => ({}));
      if (r.ok && d?.ton != null) setTonBalance(Number(d.ton) || 0);
    } catch {
      /* */
    }
  }, [telegramId]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  useEffect(() => {
    (async () => {
      try {
        const r = await fetch("/api/mini/games/enabled");
        const d = await r.json().catch(() => ({}));
        if (r.ok && d && typeof d === "object") setGamesEnabled(d);
      } catch {
        /* */
      }
    })();
  }, []);

  const handleSelect = (card: GameCard) => {
    if (gamesEnabled[card.id] === false) {
      setToast({ msg: lang === "en" ? "Temporarily disabled" : "Временно отключено", type: "info" });
      setTimeout(() => setToast(null), 2000);
      return;
    }
    haptic("medium");
    setActive(card.id as ActiveGame);
  };

  if (active) {
    const activeCard = GAME_CARDS.find((g) => g.id === active);
    return (
      <div style={{ padding: "16px 0 32px", background: "#0B0F14", minHeight: "100vh" }}>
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
        ) : active === "spin" ? (
          <SpinGame telegramId={telegramId} tonBalance={tonBalance} onBalanceChange={refresh} />
        ) : active === "cases" ? (
          <CasesGame lang={lang} onBalanceChange={refresh} />
        ) : null}
      </div>
    );
  }

  return (
    <div style={{ padding: "72px 16px 32px", background: "#0B0F14", minHeight: "100vh" }}>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800;900&display=swap');
        * { font-family: 'Inter', system-ui, -apple-system, sans-serif; }
        @keyframes pulse-dot { 0%,100%{opacity:1;transform:scale(1)} 50%{opacity:0.6;transform:scale(0.85)} }
        @keyframes fadeSlide { from{opacity:0;transform:translateY(10px)} to{opacity:1;transform:translateY(0)} }
        @keyframes float { 0%,100%{transform:translateY(0)} 50%{transform:translateY(-5px)} }
      `}</style>

      {toast && (
        <div
          style={{
            position: "fixed",
            top: 16,
            left: "50%",
            transform: "translateX(-50%)",
            zIndex: 50,
            background: "rgba(30,64,175,0.95)",
            color: "#fff",
            padding: "10px 16px",
            borderRadius: 12,
            fontWeight: 700,
            fontSize: 13,
          }}
        >
          {toast.msg}
        </div>
      )}

      <div style={{ marginBottom: 20 }}>
        <div style={{ fontSize: 22, fontWeight: 900, color: "#f1f5f9" }}>
          {translations[lang].games.title}
        </div>
        <div style={{ fontSize: 13, color: "#64748b", marginTop: 4 }}>
          {translations[lang].games.subtitle}
        </div>
      </div>

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(2, 1fr)",
          gap: 12,
        }}
      >
        {GAME_CARDS.map((card) => {
          const off = gamesEnabled[card.id] === false;
          return (
            <button
              key={card.id}
              type="button"
              onClick={() => handleSelect(card)}
              style={{
                position: "relative",
                textAlign: "left",
                border: "1px solid rgba(51,65,85,0.8)",
                borderRadius: 18,
                padding: "18px 14px",
                background: card.gradient,
                color: "#fff",
                cursor: off ? "not-allowed" : "pointer",
                opacity: off ? 0.55 : 1,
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
                <div
                  style={{
                    position: "absolute",
                    top: 10,
                    right: 10,
                    fontSize: 10,
                    fontWeight: 800,
                    letterSpacing: "0.08em",
                    background: "rgba(0,0,0,0.35)",
                    borderRadius: 8,
                    padding: "3px 8px",
                  }}
                >
                  {card.badge}
                </div>
              ) : null}
            </button>
          );
        })}
      </div>
    </div>
  );
}
