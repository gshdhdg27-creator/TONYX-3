import { useLang } from "@/lib/LanguageContext";
import { tr } from "@/lib/tr";
import { useEffect, useState, useCallback, type CSSProperties } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Switch, Route, Router as WouterRouter, useLocation } from "wouter";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { TonConnectUIProvider } from "@tonconnect/ui-react";
import BottomNav from "@/components/bottom-nav";
import Header from "@/components/Header";
import HomePage from "@/pages/home";
import MarketPage from "@/pages/market";
import NftMarketPage from "@/pages/nft-market";
import InventoryPage from "@/pages/inventory";
import GamesPage from "@/pages/games";
import CasesPage from "@/pages/cases";
import PvpPage from "@/pages/pvp";
import SoloPage from "@/pages/solo";
import TasksPage from "@/pages/tasks";
import ReferralsPage from "@/pages/referrals";
import ProfileWithTasksPage from "@/pages/profile-with-tasks";
import LeaderboardPage from "@/pages/leaderboard";
import AdminPage from "@/pages/admin";
import { initTelegram, useTelegram } from "@/lib/telegram";
import { getDeviceId } from "@/lib/deviceId";
import { LanguageProvider } from "@/lib/LanguageContext";
import { useRegisterUser, getGetUserProfileQueryKey } from "@workspace/api-client-react";
import { SplashScreen } from "@/components/SplashScreen";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";

// Comprehensive preload: models + images. Starts immediately on app entry.
// SplashScreen reads window.__preloadProgress (0-100) and window.__preloadReady.
const PRELOAD_ASSETS = [
  "/cases/boss_1.jpg",
  "/cases/boss_2.jpg",
  "/cases/boss_3.jpg",
  "/cases/boss_4.jpg",
  "/cases/boss_5.jpg",
  "/cases/ton_0_1.svg",
  "/cases/ton_1.svg",
  "/cases/ton_10.svg",
  "/cases/ton_2_5.svg",
  "/cases/ton_5.svg",
  "/game-cards/arena.svg",
  "/game-cards/coin.svg",
  "/game-cards/crash.svg",
  "/game-cards/mines.svg",
  "/game-cards/plinko.svg",
  "/game-cards/spin.svg",
  "/game-cards/upgrade.svg",
  "/hero-frame.jpg",
  "/mages/aethel-abyss-weaver.jpg",
  "/mages/aethel-abyss-weaver.svg",
  "/mages/aethel-thunderlord.jpg",
  "/mages/aethel-thunderlord.svg",
  "/mages/aether-scholar.jpg",
  "/mages/aether-scholar.svg",
  "/mages/elara-void-weaver.jpg",
  "/mages/elara-void-weaver.svg",
  "/mages/frost-weaver.jpg",
  "/mages/frost-weaver.svg",
  "/mages/kaeleda-void-dancer.jpg",
  "/mages/kaeleda-void-dancer.svg",
  "/mages/kalen-inferno-blaze.jpg",
  "/mages/kalen-inferno-blaze.svg",
  "/mages/korvin-thunderclap.jpg",
  "/mages/korvin-thunderclap.svg",
  "/mages/lyra-cosmic-weaver.jpg",
  "/mages/lyra-cosmic-weaver.svg",
  "/mages/lyra-emerald-chronomancer.jpg",
  "/mages/lyra-emerald-chronomancer.svg",
  "/mages/pyreclastic-arcanist.jpg",
  "/mages/pyreclastic-arcanist.svg",
  "/mages/silas-starsinger.jpg",
  "/mages/silas-starsinger.svg",
  "/mages/solaris-chronos-shaper.jpg",
  "/mages/solaris-chronos-shaper.svg",
  "/mages/storm-weaver.jpg",
  "/mages/storm-weaver.svg",
  "/mages/wind-whisperer.jpg",
  "/mages/wind-whisperer.svg",
  "/models/fire_mage.glb",
  "/models/hero_1.glb",
  "/models/hero_10.glb",
  "/models/hero_11.glb",
  "/models/hero_12.glb",
  "/models/hero_13.glb",
  "/models/hero_14.glb",
  "/models/hero_15.glb",
  "/models/hero_16.glb",
  "/models/hero_17.glb",
  "/models/hero_18.glb",
  "/models/hero_19.glb",
  "/models/hero_2.glb",
  "/models/hero_20.glb",
  "/models/hero_21.glb",
  "/models/hero_3.glb",
  "/models/hero_4.glb",
  "/models/hero_5.glb",
  "/models/hero_6.glb",
  "/models/hero_7.glb",
  "/models/hero_8.glb",
  "/models/hero_9.glb",
  "/nft/bday_candle.jpg",
  "/nft/electric_skull.jpg",
  "/nft/heroic_helmet.jpg",
  "/nft/hypno_lollipop.jpg",
  "/nft/liberty_figure.jpg",
  "/nft/moon_pendant.jpg",
  "/nft/neko_helmet.jpg",
  "/nft/royal_dogg.jpg",
  "/nft/snoop_cigar.jpg",
  "/nft/telegram_premium.jpg",
  "/toncoin.png",
  "/tonyx-logo.jpg"
];

(function startPreload() {
  const total = PRELOAD_ASSETS.length;
  let loaded = 0;
  (window as any).__preloadProgress = 0;
  (window as any).__preloadReady = false;
  (window as any).__modelsReady = false;

  const mark = () => {
    loaded++;
    const pct = Math.min(100, Math.round((loaded / total) * 100));
    (window as any).__preloadProgress = pct;
    if (loaded >= total) {
      (window as any).__preloadReady = true;
      (window as any).__modelsReady = true;
    }
  };

  const gltfLoader = new GLTFLoader();

  PRELOAD_ASSETS.forEach((url) => {
    if (url.endsWith(".glb")) {
      gltfLoader.load(url, mark, undefined, mark);
    } else {
      const img = new Image();
      img.onload = mark;
      img.onerror = mark;
      img.src = url;
    }
  });
})();
import { useGameStore } from "@/store/gameStore";
import { prefetchAllSectionData } from "@/lib/dataCache";

const MANIFEST_URL = typeof window !== "undefined"
  ? `${window.location.origin}/tonconnect-manifest.json`
  : "/tonconnect-manifest.json";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      refetchOnWindowFocus: false,
      staleTime: 60_000,
      gcTime: 10 * 60_000,
    },
  },
});

function BannedScreen({ reason }: { reason: string | null }) {
  return (
    <div style={{
      height: "100dvh", display: "flex", flexDirection: "column", alignItems: "center",
      justifyContent: "center", background: "hsl(240 16% 4%)", color: "#f1f5f9",
      fontFamily: "'Space Grotesk','Inter',system-ui,sans-serif", padding: "0 32px", textAlign: "center", gap: 0,
    }}>
      <div style={{ fontSize: 64, marginBottom: 24 }}>⛔</div>
      <div style={{ fontSize: 22, fontWeight: 900, color: "#f87171", marginBottom: 12 }}>{tr(lang, 'Аккаунт заблокирован')}</div>
      <div style={{ fontSize: 14, color: "#64748b", lineHeight: 1.6, maxWidth: 300 }}>
        {reason || tr(lang, 'Нарушение правил платформы.')}<br /><br />
        Если это ошибка — обратитесь в поддержку.
      </div>
    </div>
  );
}

function SoftDeletedScreen() {
  return (
    <div style={{
      height: "100dvh", display: "flex", flexDirection: "column", alignItems: "center",
      justifyContent: "center", background: "hsl(240 16% 4%)", color: "#f1f5f9",
      fontFamily: "'Space Grotesk','Inter',system-ui,sans-serif", padding: "0 32px", textAlign: "center", gap: 0,
    }}>
      <div style={{ fontSize: 64, marginBottom: 24 }}>🗑</div>
      <div style={{ fontSize: 22, fontWeight: 900, color: "#94a3b8", marginBottom: 12 }}>{tr(lang, 'Аккаунт деактивирован')}</div>
      <div style={{ fontSize: 14, color: "#64748b", lineHeight: 1.6, maxWidth: 300 }}>
        Ваш аккаунт был деактивирован администратором.<br /><br />
        Обратитесь в поддержку для восстановления.
      </div>
    </div>
  );
}

function panelStyle(active: boolean): CSSProperties {
  return active
    ? { display: "block", height: "100%", minHeight: 0 }
    : { display: "none" };
}

/** Keep main sections mounted so switching tabs is instant (data + DOM already warm). */
function KeepAliveMain() {
  const [loc] = useLocation();
  const path = loc.split("?")[0] || "/";
  return (
    <main style={{ flex: 1, minHeight: 0, overflowY: "auto", overflowX: "hidden", WebkitOverflowScrolling: "touch", paddingBottom: 90 }}>
      <div style={panelStyle(path === "/" || path === "")}><HomePage /></div>
      <div style={panelStyle(path === "/market")}><MarketPage /></div>
      <div style={panelStyle(path === "/nft-market")}><NftMarketPage /></div>
      <div style={panelStyle(path === "/inventory")}><InventoryPage /></div>
      <div style={panelStyle(path === "/games")}><GamesPage /></div>
      <div style={panelStyle(path === "/cases")}><CasesPage /></div>
      <div style={panelStyle(path === "/pvp")}><PvpPage /></div>
      <div style={panelStyle(path === "/solo")}><SoloPage /></div>
      <div style={panelStyle(path === "/tasks")}><TasksPage /></div>
      <div style={panelStyle(path === "/referrals")}><ReferralsPage /></div>
      <div style={panelStyle(path === "/profile")}><ProfileWithTasksPage /></div>
      <div style={panelStyle(path === "/leaderboard")}><LeaderboardPage /></div>
      <div style={panelStyle(path === "/admin")}><AdminPage /></div>
    </main>
  );
}

function AppShell() {
  const { telegramId, username, firstName, lastName, photoUrl, startParam } = useTelegram();
  const register = useRegisterUser();
  const qc = useQueryClient();
  const [blockStatus, setBlockStatus] = useState<"loading"|"ok"|"banned"|"soft_deleted">("loading");
  const [bannedReason, setBannedReason] = useState<string|null>(null);

  useEffect(() => {
    initTelegram();
  }, []);

  useEffect(() => {
    if (!telegramId) return;
    register.mutate(
      {
        data: {
          telegramId,
          username:   username   ?? undefined,
          firstName:  firstName  ?? undefined,
          lastName:   lastName   ?? undefined,
          photoUrl:   photoUrl   ?? undefined,
          referredBy: startParam ?? undefined,
          deviceId:   getDeviceId() || undefined,
        },
      },
      {
        onSuccess: (data) => {
          qc.setQueryData(getGetUserProfileQueryKey(telegramId), data);
        },
      },
    );
  }, [telegramId]);

  useEffect(() => {
    if (!telegramId) {
      setBlockStatus("ok");
      return;
    }
    fetch(`/api/mini/admin/user-status?telegramId=${telegramId}`)
      .then(r => r.json())
      .then((d: { status: string; bannedReason: string | null }) => {
        setBannedReason(d.bannedReason);
        if (d.status === "banned") setBlockStatus("banned");
        else if (d.status === "soft_deleted") setBlockStatus("soft_deleted");
        else setBlockStatus("ok");
      })
      .catch(() => setBlockStatus("ok"));
  }, [telegramId]);

  if (blockStatus === "banned") return <BannedScreen reason={bannedReason} />;
  if (blockStatus === "soft_deleted") return <SoftDeletedScreen />;

  return (
    <div style={{
      height: "100dvh",
      display: "flex",
      flexDirection: "column",
      background: "radial-gradient(circle at 50% -10%, rgba(37,99,235,0.18), transparent 55%), hsl(240 16% 4%)",
      color: "hsl(210 40% 96%)",
      fontFamily: "'Space Grotesk', 'Inter', system-ui, sans-serif",
      position: "relative",
      maxWidth: 480,
      margin: "0 auto",
      overflow: "hidden",
    }}>
      <Header />
      <KeepAliveMain />
      <BottomNav />
    </div>
  );
}

type AppStage = "splash" | "app";

function App() {
  const [stage, setStage] = useState<AppStage>("splash");

  useEffect(() => {
    const t = setTimeout(() => {
      useGameStore.getState().init();
      void prefetchAllSectionData();
    }, 200);
    return () => clearTimeout(t);
  }, []);

  const handleSplashDone = useCallback(() => {
    setStage("app");
  }, []);

  return (
    <TonConnectUIProvider manifestUrl={MANIFEST_URL}>
      <QueryClientProvider client={queryClient}>
        <LanguageProvider>
          <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, "")}>
            {stage === "splash" && <SplashScreen onDone={handleSplashDone} />}
            {stage === "app" && <AppShell />}
          </WouterRouter>
        </LanguageProvider>
      </QueryClientProvider>
    </TonConnectUIProvider>
  );
}

export default App;
