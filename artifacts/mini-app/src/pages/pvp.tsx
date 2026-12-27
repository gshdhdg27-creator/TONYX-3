import { useLang } from "@/lib/LanguageContext";
import { tr } from "@/lib/tr";
import { useState, type CSSProperties } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useGetUserProfile, getGetUserProfileQueryKey } from "@workspace/api-client-react";
import { useTelegram } from "@/lib/telegram";
import ArenaGame from "@/components/ArenaGame";
import SpinGame from "@/components/SpinGame";
import RaceGame from "@/components/RaceGame";
import { GameCard } from "@/components/GameCard";

type Tab = "pick" | "arena" | "spin" | "race";

export default function PvpPage() {
  const { lang } = useLang();
  const { telegramId } = useTelegram();
  const qc = useQueryClient();
  const id = telegramId ?? "";
  const { data: profile } = useGetUserProfile(id, {
    query: { enabled: !!id, refetchInterval: 10000 },
  } as Parameters<typeof useGetUserProfile>[1]);
  const tonBalance = Number((profile as { ton?: string | number } | undefined)?.ton ?? 0);
  const refresh = () => {
    qc.refetchQueries({ queryKey: getGetUserProfileQueryKey(id) });
  };
  const [tab, setTab] = useState<Tab>("pick");

  if (tab === "arena") {
    return (
      <ArenaGame
        telegramId={id}
        tonBalance={tonBalance}
        onBalanceChange={refresh}
        onClose={() => {
          setTab("pick");
          refresh();
        }}
        onOpenHistory={() => undefined}
      />
    );
  }

  if (tab === "spin") {
    return (
      <div style={{ minHeight: "100dvh", padding: "48px 0 110px", background: "#0a0612" }}>
        <button type="button" onClick={() => setTab("pick")} style={back}>
          ← Назад
        </button>
        <SpinGame
          telegramId={id}
          tonBalance={tonBalance}
          onBalanceChange={refresh}
          onOpenHistory={() => undefined}
        />
      </div>
    );
  }

  if (tab === "race") {
    return (
      <RaceGame
        telegramId={id}
        tonBalance={tonBalance}
        onBalanceChange={refresh}
        onClose={() => {
          setTab("pick");
          refresh();
        }}
      />
    );
  }

  return (
    <div style={page}>
      <div style={header}>
        <div style={title}>PvP</div>
        <div style={sub}>{tr(lang, 'Арена · Spin · Race · NFT + TON')}</div>
      </div>

      <div style={{ padding: "8px 16px 120px", display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14 }}>
        <GameCard
          name={tr(lang, 'АРЕНА')}
          scene="arena"
          badge="PvP"
          badgeColor="#a855f7"
          online={42}
          maxBet="50 TON"
          emoji="⚔️"
          gradient="linear-gradient(160deg, #1a0a2e 0%, #2e1065 45%, #0f172a 100%)"
          accent="rgba(168,85,247,0.55)"
          enterDelay={0}
          onClick={() => setTab("arena")}
        />
        <GameCard
          name="SPIN"
          scene="spin"
          badge="LIVE"
          badgeColor="#22d3ee"
          online={21}
          maxBet="25 TON"
          emoji="🎡"
          gradient="linear-gradient(160deg, #042f2e 0%, #0e7490 45%, #0f172a 100%)"
          accent="rgba(34,211,238,0.5)"
          enterDelay={80}
          onClick={() => setTab("spin")}
        />
        <GameCard
          name="RACE"
          scene="generic"
          badge="NEW"
          badgeColor="#f97316"
          online={12}
          maxBet="20 TON"
          emoji="🏁"
          gradient="linear-gradient(160deg, #1e3a5f 0%, #0ea5e9 45%, #0f172a 100%)"
          accent="rgba(14,165,233,0.55)"
          enterDelay={160}
          onClick={() => setTab("race")}
        />
      </div>
    </div>
  );
}

const page: CSSProperties = {
  minHeight: "100dvh",
  background: "radial-gradient(ellipse at 50% -5%, #3b1d6d 0%, #0a0612 55%)",
  color: "#e2e8f0",
  fontFamily: "Inter, system-ui, sans-serif",
};
const header: CSSProperties = {
  padding: "18px 16px 6px",
};
const title: CSSProperties = {
  fontSize: 22,
  fontWeight: 900,
  letterSpacing: "-0.03em",
};
const sub: CSSProperties = {
  fontSize: 12,
  color: "#94a3b8",
  marginTop: 2,
};
const back: CSSProperties = {
  position: "fixed",
  top: 10,
  left: 10,
  zIndex: 210,
  display: "inline-flex",
  alignItems: "center",
  gap: 5,
  padding: "7px 12px",
  borderRadius: 20,
  border: "1px solid rgba(255,255,255,0.18)",
  background: "#000",
  color: "#fff",
  fontSize: 13,
  fontWeight: 700,
  cursor: "pointer",
  fontFamily: "inherit",
  boxShadow: "0 2px 12px rgba(0,0,0,0.5)",
};
