import { type ReactNode, useEffect, useRef, useState } from "react";
import { useLocation } from "wouter";
import { haptic, useTelegram } from "@/lib/telegram";
import { useLang } from "@/lib/LanguageContext";

export type MenuMode = 1 | 2 | 3;
type Section =
  | "market" | "nft" | "inventory"
  | "cases" | "pvp" | "solo"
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
  market:     { from: "#3b82f6", to: "#1d4ed8", glow: "rgba(59,130,246,0.55)", icon: "#dbeafe" },
  nft:        { from: "#a855f7", to: "#7c3aed", glow: "rgba(168,85,247,0.55)", icon: "#f3e8ff" },
  inventory:  { from: "#06b6d4", to: "#0891b2", glow: "rgba(6,182,212,0.5)",  icon: "#cffafe" },
  cases:      { from: "#f59e0b", to: "#d97706", glow: "rgba(245,158,11,0.55)", icon: "#fef3c7" },
  pvp:        { from: "#ef4444", to: "#b91c1c", glow: "rgba(239,68,68,0.55)",  icon: "#fee2e2" },
  solo:       { from: "#22c55e", to: "#15803d", glow: "rgba(34,197,94,0.5)",   icon: "#dcfce7" },
  bosses:     { from: "#eab308", to: "#ca8a04", glow: "rgba(234,179,8,0.55)",  icon: "#fef9c3" },
  cards:      { from: "#ec4899", to: "#be185d", glow: "rgba(236,72,153,0.5)",  icon: "#fce7f3" },
  collection: { from: "#8b5cf6", to: "#6d28d9", glow: "rgba(139,92,246,0.55)", icon: "#ede9fe" },
};

const FIRST: Record<MenuMode, Section> = {
  1: "market",
  2: "cases",
  3: "bosses",
};

const PATH: Record<Section, string> = {
  market: "/market",
  nft: "/nft-market",
  inventory: "/inventory",
  cases: "/cases",
  pvp: "/pvp",
  solo: "/solo",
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
    { section: "cases", label: "cases", icon: CasesIcon },
    { section: "pvp", label: "pvp", icon: PvpIcon },
    { section: "solo", label: "solo", icon: SoloIcon },
  ],
  3: [
    { section: "bosses", label: "bosses", icon: BossIcon },
    { section: "cards", label: "cards", icon: CardsIcon },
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
  if (location === "/" || location === "") {
    const open = sessionStorage.getItem("tonyx-open");
    if (open === "cards" || open === "collection" || open === "bosses") return open as Section;
    return "bosses";
  }
  return null;
}

function modeForSection(section: Section): MenuMode {
  if (["market", "nft", "inventory"].includes(section)) return 1;
  if (["cases", "pvp", "solo"].includes(section)) return 2;
  return 3;
}

export default function BottomNav() {
  const [location, setLocation] = useLocation();
  const { telegramId } = useTelegram();
  const { t } = useLang();
  const profileTaps = useRef(0);
  const profileTapAt = useRef(0);
  const [mode, setMode] = useState<MenuMode>(3);
  const [rotation, setRotation] = useState(() => rotationFor(3));
  const [busy, setBusy] = useState(false);
  const [activeSection, setActiveSection] = useState<Section>("bosses");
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
      sessionStorage.setItem("tonyx-open", "bosses");
    } catch { /* ignore */ }
    setMode(3);
    setRotation(rotationFor(3));
    setActiveSection("bosses");
    openSection("bosses");
    if (location !== "/" && location !== "/profile" && !location.startsWith("/profile/")) {
      setLocation("/");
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

  // Sync highlight when boss/cards/collection switch without URL change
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
            ? "2px solid #e2e8f0"
            : "2px solid rgba(255,255,255,0.12)",
          padding: 0,
          background: profileActive
            ? "linear-gradient(145deg, #f1f5f9, #cbd5e1)"
            : "linear-gradient(145deg, rgba(18,22,36,0.96), rgba(10,12,22,0.98))",
          backdropFilter: "blur(18px)",
          WebkitBackdropFilter: "blur(18px)",
          boxShadow: profileActive
            ? "0 8px 28px rgba(0,0,0,0.4), 0 0 20px rgba(226,232,240,0.35)"
            : "0 8px 28px rgba(0,0,0,0.45), 0 0 0 1px rgba(255,255,255,0.04)",
          cursor: "pointer",
          zIndex: 110,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          transition: "all 0.28s cubic-bezier(0.34,1.15,0.64,1)",
        }}
      >
        <ProfileIcon active={profileActive} />
      </button>
    </>
  );
}

function MarketIcon(active: boolean, _c: string) {
  const s = active ? "#0b1020" : "#93c5fd";
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
      <path d="M4 10.5h16v8.2A1.8 1.8 0 0118.2 20.5H5.8A1.8 1.8 0 014 18.7v-8.2z" fill={s} opacity="0.92"/>
      <path d="M3.2 10.5L5.6 5.8A1.6 1.6 0 017.05 5h9.9a1.6 1.6 0 011.45.8L20.8 10.5H3.2z" fill={s} opacity="0.55"/>
      <path d="M9.2 15.2h5.6" stroke={active ? "#1e3a8a" : "#1e40af"} strokeWidth="1.7" strokeLinecap="round"/>
      <circle cx="12" cy="7.6" r="1.15" fill={active ? "#1e3a8a" : "#1e40af"}/>
    </svg>
  );
}
function NftIcon(active: boolean, _c: string) {
  const s = active ? "#0b1020" : "#d8b4fe";
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
      <path d="M12 3.2l7.8 4.5v8.6L12 20.8 4.2 16.3V7.7L12 3.2z" fill={s} opacity="0.9"/>
      <path d="M12 8.2l3.6 2.1v4.2L12 16.6l-3.6-2.1V10.3L12 8.2z" fill={active ? "#5b21b6" : "#6b21a8"} opacity="0.95"/>
      <circle cx="12" cy="12.2" r="1.2" fill={s}/>
    </svg>
  );
}
function InventoryIcon(active: boolean, _c: string) {
  const s = active ? "#0b1020" : "#67e8f9";
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
      <path d="M5 8.2h14v10.3A1.8 1.8 0 0117.2 20.3H6.8A1.8 1.8 0 015 18.5V8.2z" fill={s} opacity="0.92"/>
      <path d="M8.2 8.2V6.6A3.8 3.8 0 0112 2.8a3.8 3.8 0 013.8 3.8v1.6" stroke={s} strokeWidth="1.8" strokeLinecap="round"/>
      <circle cx="12" cy="14.4" r="2" fill={active ? "#0e7490" : "#155e75"}/>
      <circle cx="12" cy="14.4" r="0.7" fill={s}/>
    </svg>
  );
}
function CasesIcon(active: boolean, _c: string) {
  const s = active ? "#0b1020" : "#fcd34d";
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
      <path d="M3.8 9h16.4v10.2A1.8 1.8 0 0118.4 21H5.6A1.8 1.8 0 013.8 19.2V9z" fill={s} opacity="0.92"/>
      <path d="M8.2 9V6.6A2.4 2.4 0 0110.6 4.2h2.8A2.4 2.4 0 0115.8 6.6V9" stroke={s} strokeWidth="1.8" strokeLinecap="round"/>
      <path d="M3.8 12.6h16.4" stroke={active ? "#92400e" : "#a16207"} strokeWidth="1.5"/>
      <rect x="10.4" y="14.4" width="3.2" height="3.2" rx="0.7" fill={active ? "#92400e" : "#a16207"}/>
    </svg>
  );
}
function PvpIcon(active: boolean, _c: string) {
  const s = active ? "#0b1020" : "#fca5a5";
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
      <path d="M8.2 4.2L5 7.4l6.6 6.6 1.6-1.6L8.2 4.2z" fill={s} opacity="0.95"/>
      <path d="M15.8 4.2L19 7.4l-6.6 6.6-1.6-1.6L15.8 4.2z" fill={s} opacity="0.75"/>
      <path d="M9.2 16.8l-3.4 3M14.8 16.8l3.4 3" stroke={s} strokeWidth="1.7" strokeLinecap="round"/>
      <circle cx="12" cy="12.2" r="2.1" fill={active ? "#7f1d1d" : "#991b1b"}/>
      <circle cx="12" cy="12.2" r="0.75" fill={s}/>
    </svg>
  );
}
function SoloIcon(active: boolean, _c: string) {
  const s = active ? "#0b1020" : "#86efac";
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
      <rect x="2.6" y="7.2" width="18.8" height="10.6" rx="3.4" fill={s} opacity="0.92"/>
      <circle cx="8.2" cy="12.5" r="1.7" fill={active ? "#14532d" : "#166534"}/>
      <path d="M14.8 10.6h3.2M16.4 9v3.2" stroke={active ? "#14532d" : "#166534"} strokeWidth="1.7" strokeLinecap="round"/>
      <path d="M6.2 7.2V5.6M17.8 7.2V5.6" stroke={s} strokeWidth="1.5" strokeLinecap="round" opacity="0.7"/>
    </svg>
  );
}
function BossIcon(active: boolean, _c: string) {
  const s = active ? "#0b1020" : "#fde047";
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
      <path d="M5.2 9.2L7 5.5l2.6 1.6L12 4.2l2.4 2.9 2.6-1.6 1.8 3.7-1.4 1.2.6 4.2-3.4-.4L12 16.2l-2.6-1.8-3.4.4.6-4.2-1.4-1.2z" fill={s} opacity="0.92"/>
      <circle cx="12" cy="10.6" r="2.3" fill={active ? "#854d0e" : "#a16207"}/>
      <circle cx="12" cy="10.6" r="0.85" fill={s}/>
      <path d="M9.6 18.8h4.8" stroke={s} strokeWidth="1.7" strokeLinecap="round"/>
    </svg>
  );
}
function CardsIcon(active: boolean, _c: string) {
  const s = active ? "#0b1020" : "#f9a8d4";
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
      <rect x="5.2" y="4" width="10.2" height="14.2" rx="1.6" fill={s} opacity="0.55" transform="rotate(-14 10.3 11.1)"/>
      <rect x="7.2" y="4.6" width="10.2" height="14.2" rx="1.6" fill={s} opacity="0.95"/>
      <path d="M10 9.2h4.6M10 12h3.4" stroke={active ? "#9d174d" : "#9f1239"} strokeWidth="1.5" strokeLinecap="round"/>
      <circle cx="12.4" cy="15.6" r="1.15" fill={active ? "#9d174d" : "#9f1239"}/>
    </svg>
  );
}
function CollectionIcon(active: boolean, _c: string) {
  const s = active ? "#0b1020" : "#c4b5fd";
  const d = active ? "#5b21b6" : "#6d28d9";
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
      <rect x="3.4" y="3.4" width="7.4" height="7.4" rx="1.6" fill={s} opacity="0.95"/>
      <rect x="13.2" y="3.4" width="7.4" height="7.4" rx="1.6" fill={s} opacity="0.7"/>
      <rect x="3.4" y="13.2" width="7.4" height="7.4" rx="1.6" fill={s} opacity="0.7"/>
      <rect x="13.2" y="13.2" width="7.4" height="7.4" rx="1.6" fill={s} opacity="0.95"/>
      <circle cx="7.1" cy="7.1" r="1.1" fill={d}/>
      <circle cx="16.9" cy="16.9" r="1.1" fill={d}/>
    </svg>
  );
}
function ProfileIcon({ active }: { active: boolean }) {
  const s = active ? "#0f172a" : "#94a3b8";
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
      <circle cx="12" cy="8.2" r="3.4" fill={s}/>
      <path d="M5.2 19.6c0-3.3 2.9-5.4 6.8-5.4s6.8 2.1 6.8 5.4" fill={s} opacity="0.9"/>
      <circle cx="12" cy="8.2" r="1.15" fill={active ? "#e2e8f0" : "#1e293b"} opacity={active ? 0.9 : 0.35}/>
    </svg>
  );
}
