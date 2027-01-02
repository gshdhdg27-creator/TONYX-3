import { type ReactNode, useEffect, useRef, useState } from "react";
import { useLocation } from "wouter";
import { haptic, useTelegram } from "@/lib/telegram";
import { useLang } from "@/lib/LanguageContext";

export type MenuMode = 1 | 2 | 3;
type Section =
  | "market" | "nft" | "inventory"
  | "cases" | "pvp" | "solo" | "top"
  | "bosses" | "cards" | "collection";

const MODE_KEY = "tonyx-menu-mode";
const OWNER_ID = "7257793582";

const MODE_COLOR: Record<MenuMode, string> = {
  1: "#3b82f6",
  2: "#ef4444",
  3: "#eab308",
};

const MODE_GLOW: Record<MenuMode, string> = {
  1: "rgba(59,130,246,0.55)",
  2: "rgba(239,68,68,0.55)",
  3: "rgba(234,179,8,0.55)",
};

const SECTION_AVATAR: Record<Section, { from: string; to: string; glow: string; icon: string }> = {
  market:     { from: "#22d3ee", to: "#0891b2", glow: "rgba(34,211,238,0.55)", icon: "#67e8f9" },
  nft:        { from: "#22d3ee", to: "#0891b2", glow: "rgba(34,211,238,0.55)", icon: "#67e8f9" },
  inventory:  { from: "#22d3ee", to: "#0891b2", glow: "rgba(34,211,238,0.55)", icon: "#67e8f9" },
  cases:      { from: "#22d3ee", to: "#0891b2", glow: "rgba(34,211,238,0.55)", icon: "#67e8f9" },
  pvp:        { from: "#22d3ee", to: "#0891b2", glow: "rgba(34,211,238,0.55)", icon: "#67e8f9" },
  solo:       { from: "#22d3ee", to: "#0891b2", glow: "rgba(34,211,238,0.55)", icon: "#67e8f9" },
  top:        { from: "#22d3ee", to: "#0891b2", glow: "rgba(34,211,238,0.55)", icon: "#67e8f9" },
  bosses:     { from: "#22d3ee", to: "#0891b2", glow: "rgba(34,211,238,0.55)", icon: "#67e8f9" },
  cards:      { from: "#22d3ee", to: "#0891b2", glow: "rgba(34,211,238,0.55)", icon: "#67e8f9" },
  collection: { from: "#22d3ee", to: "#0891b2", glow: "rgba(34,211,238,0.55)", icon: "#67e8f9" },
};

const FIRST: Record<MenuMode, Section> = {
  1: "market",
  2: "solo",
  3: "cases",
};

const PATH: Record<Section, string> = {
  market: "/market",
  nft: "/nft-market",
  inventory: "/inventory",
  cases: "/cases",
  pvp: "/pvp",
  solo: "/solo",
  top: "/leaderboard",
  bosses: "/",
  cards: "/",
  collection: "/",
};

interface TabDef {
  section: Section;
  label: string;
  icon: (active: boolean, color: string) => ReactNode;
}

const MODE_TABS: Record<MenuMode, TabDef[]> = {
  1: [
    { section: "market", label: "market", icon: MarketIcon },
    { section: "nft", label: "nft", icon: NftIcon },
    { section: "inventory", label: "inventory", icon: InventoryIcon },
  ],
  2: [
    { section: "solo", label: "solo", icon: SoloIcon },
    { section: "pvp", label: "pvp", icon: PvpIcon },
    { section: "top", label: "top", icon: TopIcon },
  ],
  3: [
    { section: "cases", label: "cases", icon: CasesIcon },
    { section: "bosses", label: "bosses", icon: BossIcon },
    { section: "collection", label: "collection", icon: CollectionIcon },
  ],
};

function writeMenuMode(mode: MenuMode) {
  try { localStorage.setItem(MODE_KEY, String(mode)); } catch { /* ignore */ }
}
function nextMode(mode: MenuMode): MenuMode {
  return mode === 1 ? 2 : mode === 2 ? 3 : 1;
}
function rotationFor(mode: MenuMode) {
  return -60 - (mode - 1) * 120;
}
function openSection(section: Section) {
  sessionStorage.setItem("tonyx-open", section);
  window.dispatchEvent(new Event("tonyx-open"));
}

function sectionFromLocation(location: string): Section | null {
  if (location === "/profile" || location.startsWith("/profile/")) return null;
  if (location === "/admin" || location.startsWith("/admin")) return null;
  if (location === "/market") return "market";
  if (location === "/nft-market") return "nft";
  if (location === "/inventory") return "inventory";
  if (location === "/cases") return "cases";
  if (location === "/pvp") return "pvp";
  if (location === "/solo") return "solo";
  if (location === "/leaderboard") return "top";
  if (location === "/" || location === "") {
    const open = sessionStorage.getItem("tonyx-open");
    if (open === "cards" || open === "collection" || open === "bosses") return open as Section;
    return "bosses";
  }
  return null;
}

function modeForSection(section: Section): MenuMode {
  if (["market", "nft", "inventory"].includes(section)) return 1;
  if (["solo", "pvp", "top"].includes(section)) return 2;
  return 3;
}

export default function BottomNav() {
  const [location, setLocation] = useLocation();
  const { telegramId, photoUrl } = useTelegram();
  const { t } = useLang();
  const profileTaps = useRef(0);
  const profileTapAt = useRef(0);
  const [mode, setMode] = useState<MenuMode>(3);
  const [rotation, setRotation] = useState(() => rotationFor(3));
  const [busy, setBusy] = useState(false);
  const [activeSection, setActiveSection] = useState<Section>("cases");
  const buttonRef = useRef<HTMLButtonElement>(null);
  const timer = useRef<number | null>(null);
  const didInit = useRef(false);
  const tabsRef = useRef<HTMLDivElement>(null);
  const [pill, setPill] = useState({ left: 0, width: 0, visible: false });

  useEffect(() => () => {
    if (timer.current) window.clearTimeout(timer.current);
  }, []);

  useEffect(() => {
    if (didInit.current) return;
    didInit.current = true;
    try {
      localStorage.setItem(MODE_KEY, "3");
      sessionStorage.setItem("tonyx-open", "cases");
    } catch { /* ignore */ }
    setMode(3);
    setRotation(rotationFor(3));
    setActiveSection("cases");
    openSection("cases");
    if (location !== "/cases" && location !== "/profile" && !location.startsWith("/profile/")) {
      setLocation("/cases");
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const resolved = sectionFromLocation(location);
    if (!resolved) return;
    setActiveSection(resolved);
    const m = modeForSection(resolved);
    if (m !== mode && !busy) {
      setMode(m);
      setRotation(rotationFor(m));
      writeMenuMode(m);
    }
  }, [location]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const onOpen = () => {
      const open = sessionStorage.getItem("tonyx-open");
      if (open !== "bosses" && open !== "cards" && open !== "collection") return;
      setActiveSection(open as Section);
      const m = modeForSection(open as Section);
      if (m !== mode && !busy) {
        setMode(m);
        setRotation(rotationFor(m));
        writeMenuMode(m);
      }
    };
    window.addEventListener("tonyx-open", onOpen);
    return () => window.removeEventListener("tonyx-open", onOpen);
  }, [mode, busy]);

  useEffect(() => {
    const root = tabsRef.current;
    if (!root) return;
    const el = root.querySelector<HTMLElement>(`[data-section="${activeSection}"]`);
    if (!el || location === "/profile" || location.startsWith("/profile/")) {
      setPill((p) => ({ ...p, visible: false }));
      return;
    }
    const parent = root.getBoundingClientRect();
    const box = el.getBoundingClientRect();
    setPill({
      left: box.left - parent.left,
      width: box.width,
      visible: true,
    });
  }, [activeSection, mode, location]);

  function go(section: Section) {
    openSection(section);
    setActiveSection(section);
    setLocation(PATH[section]);
  }

  function switchMode() {
    if (busy) return;
    const upcoming = nextMode(mode);
    haptic("medium");
    setRotation((value) => value - 120);
    setMode(upcoming);
    writeMenuMode(upcoming);
    const first = FIRST[upcoming];
    setActiveSection(first);
    go(first);
  }

  const color = MODE_COLOR[mode];
  const glow = MODE_GLOW[mode];
  const profileActive = location === "/profile" || location.startsWith("/profile/");
  const bottomOffset = "calc(12px + env(safe-area-inset-bottom, 0px))";

  return (
    <>
      <style>{`
        @keyframes tonyx-tab-pop {
          0% { transform: scale(0.88); }
          60% { transform: scale(1.08); }
          100% { transform: scale(1); }
        }
        .tonyx-tab-btn {
          -webkit-tap-highlight-color: transparent;
          touch-action: manipulation;
        }
        .tonyx-tab-btn:active { transform: scale(0.94); }
        .tonyx-mode-btn:active { transform: scale(0.92); }
      `}</style>

      <button
        ref={buttonRef}
        type="button"
        onClick={switchMode}
        aria-label="mode"
        className="tonyx-mode-btn"
        style={{
          position: "fixed",
          bottom: bottomOffset,
          left: "max(10px, calc(50% - 216px))",
          width: 54,
          height: 54,
          borderRadius: "50%",
          border: `2px solid ${color}`,
          padding: 0,
          background: "linear-gradient(145deg, rgba(18,22,36,0.96), rgba(10,12,22,0.98))",
          backdropFilter: "blur(18px)",
          WebkitBackdropFilter: "blur(18px)",
          boxShadow: `0 8px 28px rgba(0,0,0,0.45), 0 0 0 1px rgba(255,255,255,0.04), 0 0 22px ${glow}`,
          cursor: busy ? "default" : "pointer",
          zIndex: 110,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          transition: "border-color 0.35s ease, box-shadow 0.35s ease, transform 0.15s ease",
        }}
      >
        <span style={{
          position: "absolute", left: "50%", top: -4, transform: "translateX(-50%)",
          width: 0, height: 0, zIndex: 3,
          borderLeft: "7px solid transparent",
          borderRight: "7px solid transparent",
          borderTop: `9px solid ${color}`,
          filter: `drop-shadow(0 0 6px ${glow})`,
          transition: "border-top-color 0.35s ease",
        }} />
        <span style={{
          position: "absolute", inset: 5, borderRadius: "50%",
          background: "conic-gradient(from 0deg, #3b82f6 0 120deg, #ef4444 120deg 240deg, #eab308 240deg 360deg)",
          transform: `rotate(${rotation}deg)`,
          transformOrigin: "center",
          transition: "transform 0.55s cubic-bezier(0.34,1.2,0.64,1)",
          boxShadow: "inset 0 0 8px rgba(0,0,0,0.35)",
        }} />
        <span style={{
          position: "absolute", inset: 15, borderRadius: "50%",
          background: "radial-gradient(circle at 35% 30%, #1a2035, #0a0e18)",
          zIndex: 1,
          boxShadow: "inset 0 1px 2px rgba(255,255,255,0.08)",
        }} />
      </button>

      <nav
        ref={tabsRef}
        style={{
          position: "fixed",
          bottom: bottomOffset,
          left: "50%",
          transform: "translateX(-50%)",
          width: "min(268px, calc(100% - 136px))",
          height: 60,
          borderRadius: 999,
          background: "linear-gradient(180deg, rgba(18,22,36,0.92), rgba(10,12,22,0.96))",
          backdropFilter: "blur(28px) saturate(1.4)",
          WebkitBackdropFilter: "blur(28px) saturate(1.4)",
          border: "1px solid rgba(255,255,255,0.1)",
          boxShadow: "0 10px 36px rgba(0,0,0,0.5), inset 0 1px 0 rgba(255,255,255,0.08)",
          display: "flex",
          alignItems: "center",
          padding: "0 6px",
          zIndex: 100,
          gap: 2,
          overflow: "hidden",
        }}
      >
        <div
          aria-hidden
          style={{
            position: "absolute",
            top: 6,
            bottom: 6,
            left: pill.left,
            width: pill.width,
            borderRadius: 999,
            background: `linear-gradient(145deg, ${color}33, ${color}18)`,
            border: `1px solid ${color}55`,
            boxShadow: `0 0 18px ${glow}, inset 0 1px 0 rgba(255,255,255,0.12)`,
            opacity: pill.visible && !profileActive ? 1 : 0,
            transition: "left 0.32s cubic-bezier(0.34,1.15,0.64,1), width 0.32s cubic-bezier(0.34,1.15,0.64,1), opacity 0.2s ease, background 0.35s ease, border-color 0.35s ease, box-shadow 0.35s ease",
            pointerEvents: "none",
            zIndex: 0,
          }}
        />

        {MODE_TABS[mode].map(({ section, label, icon }) => {
          const active = !profileActive && activeSection === section;
          const av = SECTION_AVATAR[section];
          const sectionLabel = t.nav.sections[label as keyof typeof t.nav.sections] ?? label;
          return (
            <button
              key={section}
              type="button"
              data-section={section}
              className="tonyx-tab-btn"
              onClick={() => {
                haptic("light");
                go(section);
              }}
              style={{
                flex: 1,
                position: "relative",
                zIndex: 1,
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                justifyContent: "center",
                gap: 3,
                padding: "6px 2px",
                background: "transparent",
                border: 0,
                borderRadius: 999,
                cursor: "pointer",
                transition: "transform 0.15s ease",
              }}
            >
              <div style={{
                width: active ? 38 : 32,
                height: active ? 38 : 32,
                borderRadius: "50%",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                background: active
                  ? `linear-gradient(145deg, ${av.from}, ${av.to})`
                  : "rgba(255,255,255,0.03)",
                boxShadow: active
                  ? `0 4px 18px ${av.glow}, 0 0 0 2px ${av.from}, inset 0 1px 0 rgba(255,255,255,0.35)`
                  : `0 0 0 1.5px ${av.from}40`,
                transition: "all 0.28s cubic-bezier(0.34,1.15,0.64,1)",
                animation: active ? "tonyx-tab-pop 0.35s ease" : undefined,
              }}>
                {icon(active, active ? "#0b1020" : av.icon)}
              </div>
              <span style={{
                fontSize: 9.5,
                fontWeight: active ? 800 : 600,
                color: active ? av.from : "#64748b",
                letterSpacing: 0.15,
                whiteSpace: "nowrap",
                transition: "color 0.25s ease, font-weight 0.2s ease",
                textShadow: active ? `0 0 12px ${av.glow}` : "none",
              }}>
                {sectionLabel}
              </span>
            </button>
          );
        })}
      </nav>

      <button
        type="button"
        className="tonyx-mode-btn"
        onClick={() => {
          haptic("light");
          const now = Date.now();
          if (now - profileTapAt.current > 700) profileTaps.current = 0;
          profileTapAt.current = now;
          profileTaps.current += 1;
          if (profileTaps.current >= 3) {
            profileTaps.current = 0;
            if (telegramId === OWNER_ID) {
              haptic("medium");
              setLocation("/admin");
              return;
            }
          }
          setLocation("/profile");
        }}
        style={{
          position: "fixed",
          bottom: bottomOffset,
          right: "max(10px, calc(50% - 216px))",
          width: 54,
          height: 54,
          borderRadius: "50%",
          border: profileActive
            ? "2px solid #67e8f9"
            : "2px solid rgba(255,255,255,0.14)",
          padding: 0,
          overflow: "hidden",
          background: photoUrl
            ? "#0a0e18"
            : profileActive
              ? "linear-gradient(145deg, #f1f5f9, #cbd5e1)"
              : "linear-gradient(145deg, rgba(18,22,36,0.96), rgba(10,12,22,0.98))",
          backdropFilter: photoUrl ? "none" : "blur(18px)",
          WebkitBackdropFilter: photoUrl ? "none" : "blur(18px)",
          boxShadow: profileActive
            ? "0 8px 28px rgba(0,0,0,0.4), 0 0 18px rgba(103,232,249,0.35)"
            : "0 8px 28px rgba(0,0,0,0.45), 0 0 0 1px rgba(255,255,255,0.04)",
          cursor: "pointer",
          zIndex: 110,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          transition: "all 0.28s cubic-bezier(0.34,1.15,0.64,1)",
        }}
      >
        {photoUrl ? (
          <img
            src={photoUrl}
            alt=""
            style={{
              width: "100%",
              height: "100%",
              objectFit: "cover",
              borderRadius: "50%",
              display: "block",
            }}
            onError={(e) => {
              (e.currentTarget as HTMLImageElement).style.display = "none";
              const fb = (e.currentTarget.nextElementSibling as HTMLElement | null);
              if (fb) fb.style.display = "flex";
            }}
          />
        ) : null}
        <span
          style={{
            display: photoUrl ? "none" : "flex",
            alignItems: "center",
            justifyContent: "center",
            width: "100%",
            height: "100%",
          }}
        >
          <ProfileIcon active={profileActive} />
        </span>
      </button>
    </>
  );
}
