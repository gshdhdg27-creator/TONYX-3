import { useState, useEffect, useRef } from "react";
import { useQueryClient } from "@tanstack/react-query";
import ArenaGame from "@/components/ArenaGame";
import SpinGame, { JackpotWheel } from "@/components/SpinGame";
import CasesGame from "@/components/CasesGame";
import CrashGame from "@/components/CrashGame";
import MinesGame from "@/components/MinesGame";
import FairnessModal, { type FairData } from "@/components/FairnessModal";
import {
  useGetUserProfile,
  getGetUserProfileQueryKey,
} from "@workspace/api-client-react";
import { useTelegram, haptic, hapticNotify } from "@/lib/telegram";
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

const GAME_CARDS = [
  {
    id: "arena",
    titleRu: "PvP Арена",
    titleEn: "PvP Arena",
    descRu: "Сражайся в реальном времени",
    descEn: "Fight in real-time",
    ready: true,
    baseOnline: 34,
    primary: "#F59E0B",
    gradient: "linear-gradient(180deg,#D97706,#92400E)",
    glow: "rgba(245,158,11,0.7)",
    cardGlow: "rgba(245,158,11,0.15)",
    border: "#D97706",
    accentA: "#fbbf24",
    accentB: "#d97706",
  },
  {
    id: "spin",
    titleRu: "PvP Барабан",
    titleEn: "PvP Spin",
    descRu: "Крути барабан и забирай банк",
    descEn: "Spin the wheel and take the bank",
    ready: true,
    baseOnline: 28,
    primary: "#06B6D4",
    gradient: "linear-gradient(180deg,#0891B2,#164E63)",
    glow: "rgba(6,182,212,0.7)",
    cardGlow: "rgba(6,182,212,0.12)",
    border: "#0891B2",
    accentA: "#22d3ee",
    accentB: "#0891b2",
  },
  {
    id: "mines",
    titleRu: "Mines",
    titleEn: "Mines",
    descRu: "Ищи кристаллы и обходи мины",
    descEn: "Find crystals and avoid mines",
    ready: true,
    baseOnline: 19,
    primary: "#EF4444",
    gradient: "linear-gradient(180deg,#DC2626,#7F1D1D)",
    glow: "rgba(239,68,68,0.7)",
    cardGlow: "rgba(239,68,68,0.12)",
    border: "#DC2626",
    accentA: "#f87171",
    accentB: "#dc2626",
  },
  {
    id: "crash",
    titleRu: "Crash",
    titleEn: "Crash",
    descRu: "Успей вывести до краша",
    descEn: "Cash out before the crash",
    ready: true,
    baseOnline: 41,
    primary: "#F97316",
    gradient: "linear-gradient(180deg,#EA580C,#7C2D12)",
    glow: "rgba(249,115,22,0.7)",
    cardGlow: "rgba(249,115,22,0.14)",
    border: "#EA580C",
    accentA: "#fb923c",
    accentB: "#ea580c",
  },
  {
    id: "cases",
    titleRu: "Кейсы",
    titleEn: "Cases",
    descRu: "Ключи боссов и платные кейсы",
    descEn: "Boss keys and paid cases",
    ready: true,
    baseOnline: 22,
    primary: "#A855F7",
    gradient: "linear-gradient(180deg,#9333EA,#581C87)",
    glow: "rgba(168,85,247,0.7)",
    cardGlow: "rgba(168,85,247,0.15)",
    border: "#9333EA",
    accentA: "#c084fc",
    accentB: "#9333ea",
  },
] as const;

type ActiveGame = null | "arena" | "spin" | "mines" | "cases" | "crash";

function useGamesEnabled() {
  const [enabled, setEnabled] = useState<Record<string, boolean>>({ spin: true, mines: true, arena: true, crash: true, igro: true });
  useEffect(() => {
    fetch("/api/mini/admin/settings/games-enabled")
      .then(r => r.json())
      .then(d => setEnabled(d))
      .catch(() => {});
  }, []);
  return enabled;
}

function useOnlineCounts() {
  const [counts, setCounts] = useState<Record<string, number>>({});
  useEffect(() => {
    const t = setInterval(() => {
      setCounts(prev => {
        const next = { ...prev };
        for (const card of GAME_CARDS) {
          const base = prev[card.id] ?? card.baseOnline;
          next[card.id] = Math.max(5, base + Math.floor(Math.random() * 7) - 3);
        }
        return next;
      });
    }, 8000);
    return () => clearInterval(t);
  }, []);
  return counts;
}

function GameCard({
  card, online, lang, onSelect, index, disabled,
}: {
  card: typeof GAME_CARDS[number];
  online: number;
  lang: Lang;
  onSelect: () => void;
  index: number;
  disabled?: boolean;
}) {
  const title = lang === "en" ? card.titleEn : card.titleRu;
  const desc = lang === "en" ? card.descEn : card.descRu;
  return (
    <button
      type="button"
      onClick={onSelect}
      disabled={disabled}
      style={{
        display: "flex", alignItems: "center", gap: 14,
        width: "100%", textAlign: "left",
        background: `linear-gradient(135deg, rgba(15,23,42,0.95), ${card.cardGlow})`,
        border: `1px solid ${card.border}55`,
        borderRadius: 18, padding: "14px 16px",
        cursor: disabled ? "not-allowed" : "pointer",
        opacity: disabled ? 0.45 : 1,
        boxShadow: `0 0 24px ${card.glow}22`,
        animation: `fadeSlide 0.35s ease ${index * 0.05}s both`,
        fontFamily: "inherit",
      }}
    >
      <div style={{
        width: 52, height: 52, borderRadius: 14,
        background: card.gradient,
        display: "flex", alignItems: "center", justifyContent: "center",
        fontSize: 24, boxShadow: `0 0 16px ${card.glow}`,
        flexShrink: 0,
      }}>
        {card.id === "arena" ? "⚔️" : card.id === "spin" ? "🎰" : card.id === "mines" ? "💣" : card.id === "crash" ? "🚀" : "📦"}
      </div>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontSize: 16, fontWeight: 800, color: "#F1F5F9" }}>{title}</div>
        <div style={{ fontSize: 12, color: "#94a3b8", marginTop: 2 }}>{desc}</div>
        <div style={{ fontSize: 11, color: card.accentA, marginTop: 4, fontWeight: 600 }}>
          ● {online} online
        </div>
      </div>
      <div style={{ color: card.accentA, fontSize: 20, fontWeight: 700 }}>›</div>
    </button>
  );
}

export default function GamesPage() {
  const { telegramId, lang: tgLang } = useTelegram();
  const lang = (tgLang === "en" ? "en" : "ru") as Lang;
  const qc = useQueryClient();
  const { data: profile } = useGetUserProfile(telegramId ?? "", {
    query: { enabled: !!telegramId, refetchInterval: 20_000 },
  } as any);
  const tonBalance = Number((profile as any)?.ton ?? 0);
  const refresh = () => {
    if (telegramId) void qc.invalidateQueries({ queryKey: getGetUserProfileQueryKey(telegramId) });
  };

  const [active, setActive] = useState<ActiveGame>(null);
  const [toast, setToast] = useState<{ msg: string; type: "success" | "error" | "info" } | null>(null);
  const gamesEnabled = useGamesEnabled();
  const online = useOnlineCounts();

  const handleSelect = (card: typeof GAME_CARDS[number]) => {
    if (gamesEnabled[card.id] === false) {
      setToast({ msg: lang === "en" ? "Temporarily disabled" : "Временно отключено", type: "info" });
      setTimeout(() => setToast(null), 2000);
      return;
    }
    haptic("medium");
    setActive(card.id as ActiveGame);
  };

  if (active) {
    const activeCard = GAME_CARDS.find(g => g.id === active);
    return (
      <div style={{ padding: "16px 0 32px", background: "#0B0F14", minHeight: "100vh" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 12, padding: "0 16px 12px" }}>
          <button
            type="button"
            onClick={() => setActive(null)}
            style={{
              background: "rgba(30,41,59,0.9)", border: "1px solid #334155",
              borderRadius: 12, padding: "8px 14px", color: "#e2e8f0",
              fontWeight: 700, cursor: "pointer", fontFamily: "inherit",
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
          <SpinGame
            telegramId={telegramId}
            tonBalance={tonBalance}
            onBalanceChange={refresh}
          />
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
      {toast && <Toast msg={toast.msg} type={toast.type} />}

      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 22 }}>
        <div>
          <div style={{ fontSize: 22, fontWeight: 800, color: "#F1F5F9", letterSpacing: "-0.03em" }}>{translations[lang].games.title}</div>
          <div style={{ fontSize: 13, color: "#6B7280", marginTop: 3 }}>{translations[lang].games.subtitle}</div>
        </div>
      </div>

      <div data-tour="games-section" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        {GAME_CARDS.map((card, i) => (
          <GameCard
            key={card.id}
            card={card}
            online={online[card.id] ?? card.baseOnline}
            lang={lang}
            onSelect={() => handleSelect(card)}
            index={i}
            disabled={gamesEnabled[card.id] === false}
          />
        ))}
      </div>
    </div>
  );
}
