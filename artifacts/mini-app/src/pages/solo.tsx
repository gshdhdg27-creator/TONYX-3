import { tr } from "@/lib/tr";
import { useState, useEffect, type CSSProperties } from "react";
import { useTelegram } from "@/lib/telegram";
import { useLang } from "@/lib/LanguageContext";
import MinesGame from "@/components/MinesGame";
import CoinFlipGame from "@/components/CoinFlipGame";
import CrashGame from "@/components/CrashGame";
import PlinkoGame from "@/components/PlinkoGame";
import UpgradeGame from "@/components/UpgradeGame";
import PickaxeGame from "@/components/PickaxeGame";
import { GameCard } from "@/components/GameCard";
import { useGetUserProfile, getGetUserProfileQueryKey } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";

type Tab = "pick" | "mines" | "coin" | "crash" | "plinko" | "upgrade" | "pickaxe";

export default function SoloPage() {
  const { telegramId } = useTelegram();
  const { lang } = useLang();
  const [tab, setTab] = useState<Tab>("pick");
  const queryClient = useQueryClient();

  const { data: profile, refetch } = useGetUserProfile(telegramId ?? "", {
    query: {
      enabled: !!telegramId,
      refetchOnWindowFocus: true,
    },
  } as Parameters<typeof useGetUserProfile>[1]);

  const tonBalance = profile ? Number((profile as { ton?: string | number }).ton ?? 0) : 0;

  const refreshBalance = async () => {
    if (!telegramId) return;
    await refetch();
    void queryClient.invalidateQueries({ queryKey: getGetUserProfileQueryKey(telegramId) });
  };

  useEffect(() => {
    if (telegramId) void refetch();
  }, [telegramId]);

  if (tab === "mines") {
    return (
      <div style={{ minHeight: "100dvh", padding: "48px 12px 110px", background: "#0a0612" }}>
        <button type="button" onClick={() => setTab("pick")} style={back}>{tr(lang, '← Назад')}</button>
        <MinesGame telegramId={telegramId ?? ""} balance={tonBalance} lang={lang} onBalanceChange={refreshBalance} />
      </div>
    );
  }
  if (tab === "coin") {
    return (
      <div style={{ minHeight: "100dvh", padding: "48px 12px 110px", background: "#0a0612" }}>
        <button type="button" onClick={() => setTab("pick")} style={back}>{tr(lang, '← Назад')}</button>
        <CoinFlipGame telegramId={telegramId ?? ""} balance={tonBalance} onBalanceChange={refreshBalance} />
      </div>
    );
  }
  if (tab === "crash") {
    return (
      <div style={{ minHeight: "100dvh", padding: "48px 12px 110px", background: "#0a0612" }}>
        <button type="button" onClick={() => setTab("pick")} style={back}>{tr(lang, '← Назад')}</button>
        <CrashGame telegramId={telegramId ?? ""} balance={tonBalance} onBalanceChange={refreshBalance} />
      </div>
    );
  }
  if (tab === "plinko") {
    return (
      <div style={{ minHeight: "100dvh", padding: "48px 12px 110px", background: "#0a0612" }}>
        <button type="button" onClick={() => setTab("pick")} style={back}>{tr(lang, '← Назад')}</button>
        <PlinkoGame telegramId={telegramId ?? ""} balance={tonBalance} onBalanceChange={refreshBalance} />
      </div>
    );
  }
  if (tab === "upgrade") {
    return (
      <div style={{ minHeight: "100dvh", padding: "48px 12px 110px", background: "#0a0612" }}>
        <button type="button" onClick={() => setTab("pick")} style={back}>{tr(lang, '← Назад')}</button>
        <UpgradeGame telegramId={telegramId ?? ""} balance={tonBalance} onBalanceChange={refreshBalance} />
      </div>
    );
  }
  if (tab === "pickaxe") {
    return (
      <div style={{ minHeight: "100dvh", padding: "48px 12px 110px", background: "#0a0612" }}>
        <button type="button" onClick={() => setTab("pick")} style={back}>{tr(lang, '← Назад')}</button>
        <PickaxeGame telegramId={telegramId ?? ""} balance={tonBalance} onBalanceChange={refreshBalance} />
      </div>
    );
  }

  return (
    <div style={page}>
      <div style={header}>
        <div style={title}>Solo</div>
        <div style={subtitle}>{tr(lang, 'Выбери игру')}</div>
      </div>

      <div style={grid}>
        <GameCard
          scene="pickaxe"
          name={tr(lang, 'Кирка')}
          online={9}
          maxBet="500 TON"
          gradient="linear-gradient(145deg, #0ea5e9 0%, #6366f1 45%, #a855f7 100%)"
          accent="rgba(56,189,248,0.45)"
          enterDelay={0}
          onClick={() => setTab("pickaxe")}
        />
        <GameCard
          scene="upgrade"
          name="Upgrade"
          online={13}
          maxBet="20 TON"
          gradient="linear-gradient(145deg, #1e1b4b 0%, #4c1d95 50%, #7c3aed 100%)"
          accent="rgba(167,139,250,0.45)"
          badge="HOT"
          enterDelay={40}
          onClick={() => setTab("upgrade")}
        />
        <GameCard
          scene="plinko"
          name="Plinko"
          online={6}
          maxBet="15 TON"
          gradient="linear-gradient(145deg, #312e81 0%, #7c3aed 55%, #c026d3 100%)"
          accent="rgba(192,38,211,0.4)"
          badge="NEW"
          enterDelay={80}
          onClick={() => setTab("plinko")}
        />
        {/* Mines: blue card, bomb+diamond art, без НОВИНКА / без онлайн */}
        <GameCard
          scene="mines"
          name="Mines"
          maxBet="10 TON"
          gradient="linear-gradient(160deg, #1e3a8a 0%, #1d4ed8 45%, #2563eb 75%, #1e40af 100%)"
          accent="rgba(59,130,246,0.55)"
          enterDelay={100}
          onClick={() => setTab("mines")}
        />
        <GameCard
          scene="crash"
          name="Crash"
          online={7}
          maxBet="25 TON"
          gradient="linear-gradient(145deg, #1d4ed8 0%, #7c3aed 40%, #ea580c 100%)"
          accent="rgba(249,115,22,0.45)"
          enterDelay={120}
          onClick={() => setTab("crash")}
        />
        <GameCard
          scene="coin"
          name="Coinflip"
          online={6}
          maxBet="100 TON"
          gradient="linear-gradient(145deg, #fde047 0%, #38bdf8 55%, #0ea5e9 100%)"
          accent="rgba(56,189,248,0.4)"
          enterDelay={160}
          onClick={() => setTab("coin")}
        />
      </div>
    </div>
  );
}

const page: CSSProperties = {
  minHeight: "100dvh",
  padding: "16px 14px 120px",
  color: "#fff",
  background: "#0b0b0f",
};
const header: CSSProperties = { marginBottom: 16 };
const title: CSSProperties = { fontSize: 22, fontWeight: 900, color: "#f8fafc" };
const subtitle: CSSProperties = { fontSize: 13, color: "#64748b", marginTop: 4 };
const grid: CSSProperties = {
  display: "grid",
  gridTemplateColumns: "repeat(2, 1fr)",
  gap: 12,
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
  fontWeight: 700,
  fontSize: 13,
  cursor: "pointer",
  fontFamily: "inherit",
  boxShadow: "0 2px 12px rgba(0,0,0,0.5)",
};
