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
  market:     { from: "#22d3ee", to: "#0891b2", glow: "rgba(34,211,238,0.55)", icon: "#67e8f9" },
  nft:        { from: "#22d3ee", to: "#0891b2", glow: "rgba(34,211,238,0.55)", icon: "#67e8f9" },
  inventory:  { from: "#22d3ee", to: "#0891b2", glow: "rgba(34,211,238,0.55)", icon: "#67e8f9" },
  cases:      { from: "#22d3ee", to: "#0891b2", glow: "rgba(34,211,238,0.55)", icon: "#67e8f9" },
  pvp:        { from: "#22d3ee", to: "#0891b2", glow: "rgba(34,211,238,0.55)", icon: "#67e8f9" },
  solo:       { from: "#22d3ee", to: "#0891b2", glow: "rgba(34,211,238,0.55)", icon: "#67e8f9" },
  bosses:     { from: "#22d3ee", to: "#0891b2", glow: "rgba(34,211,238,0.55)", icon: "#67e8f9" },
  cards:      { from: "#22d3ee", to: "#0891b2", glow: "rgba(34,211,238,0.55)", icon: "#67e8f9" },
  collection: { from: "#22d3ee", to: "#0891b2", glow: "rgba(34,211,238,0.55)", icon: "#67e8f9" },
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
  const { telegramId, photoUrl } = useTelegram();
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

function MarketIcon(active: boolean, _c: string) {
  const s = active ? "#0b1020" : "#e2e8f0";
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
      <path d="M4 9h16l-1.2 11H5.2L4 9z" fill={s} opacity="0.95"/>
      <path d="M7 9V7a5 5 0 0110 0v2" stroke={s} strokeWidth="1.8" strokeLinecap="round"/>
      <path d="M9 13h6" stroke={active ? "#67e8f9" : "#0b1020"} strokeWidth="1.6" strokeLinecap="round" opacity="0.55"/>
    </svg>
  );
}
function NftIcon(active: boolean, _c: string) {
  const s = active ? "#0b1020" : "#e2e8f0";
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
      <path d="M12 2.8l8 4.6v9.2l-8 4.6-8-4.6V7.4L12 2.8z" fill={s}/>
      <path d="M12 8v8M8.5 10.2l7 4M8.5 14.2l7-4" stroke={active ? "#67e8f9" : "#0b1020"} strokeWidth="1.4" opacity="0.5"/>
    </svg>
  );
}
function InventoryIcon(active: boolean, _c: string) {
  const s = active ? "#0b1020" : "#e2e8f0";
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
      <rect x="4" y="7" width="16" height="13" rx="2" fill={s}/>
      <path d="M8 7V5.8A4 4 0 0112 2a4 4 0 014 3.8V7" stroke={s} strokeWidth="1.8"/>
      <rect x="10.4" y="12.2" width="3.2" height="3.6" rx="0.6" fill={active ? "#67e8f9" : "#0b1020"} opacity="0.55"/>
    </svg>
  );
}
function CasesIcon(active: boolean, _c: string) {
  const s = active ? "#0b1020" : "#e2e8f0";
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
      <path d="M3.5 9h17v11H3.5z" fill={s} rx="1"/>
      <path d="M8 9V6.5A2.5 2.5 0 0110.5 4h3A2.5 2.5 0 0116 6.5V9" stroke={s} strokeWidth="1.8"/>
      <path d="M3.5 13h17" stroke={active ? "#67e8f9" : "#0b1020"} strokeWidth="1.5" opacity="0.45"/>
      <rect x="10.5" y="14.5" width="3" height="3" rx="0.5" fill={active ? "#67e8f9" : "#0b1020"} opacity="0.55"/>
    </svg>
  );
}
function PvpIcon(active: boolean, _c: string) {
  const s = active ? "#0b1020" : "#e2e8f0";
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
      <path d="M5 4l6 6-2.2 2.2L5.5 9.8 4 11.2l3.2 3.2L5.8 16H3.5v-2.2L5 12.3 3.2 10.5 5 4z" fill={s}/>
      <path d="M19 4l-6 6 2.2 2.2 3.3-2.4L20 11.2l-3.2 3.2L18.2 16H20.5v-2.2L19 12.3l1.8-1.8L19 4z" fill={s}/>
      <circle cx="12" cy="13.5" r="1.4" fill={active ? "#67e8f9" : "#0b1020"} opacity="0.7"/>
    </svg>
  );
}
function SoloIcon(active: boolean, _c: string) {
  const s = active ? "#0b1020" : "#e2e8f0";
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
      <rect x="3" y="7" width="18" height="11" rx="3" fill={s}/>
      <circle cx="8.2" cy="12.5" r="2" fill={active ? "#67e8f9" : "#0b1020"} opacity="0.55"/>
      <path d="M15.2 11h2.8M16.6 9.6v2.8" stroke={active ? "#67e8f9" : "#0b1020"} strokeWidth="1.5" strokeLinecap="round" opacity="0.55"/>
      <path d="M8 7V5.5M16 7V5.5" stroke={s} strokeWidth="1.6" strokeLinecap="round"/>
    </svg>
  );
}
function BossIcon(active: boolean, _c: string) {
  const s = active ? "#0b1020" : "#e2e8f0";
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
      <path d="M4 9l2.5-3.5L9.5 8 12 4l2.5 4 3-2.5L20 9l-1 9H5L4 9z" fill={s}/>
      <circle cx="12" cy="12.5" r="1.4" fill={active ? "#67e8f9" : "#0b1020"} opacity="0.55"/>
    </svg>
  );
}
function CardsIcon(active: boolean, _c: string) {
  const s = active ? "#0b1020" : "#e2e8f0";
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
      <rect x="5" y="4" width="10" height="14" rx="1.5" fill={s} opacity="0.45" transform="rotate(-14 10 11)"/>
      <rect x="7" y="5" width="11" height="15" rx="1.5" fill={s}/>
      <path d="M10 9.5h5M10 12.5h3.5" stroke={active ? "#67e8f9" : "#0b1020"} strokeWidth="1.4" strokeLinecap="round" opacity="0.5"/>
    </svg>
  );
}
function CollectionIcon(active: boolean, _c: string) {
  const s = active ? "#0b1020" : "#e2e8f0";
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
      <rect x="3" y="3" width="8" height="8" rx="1.5" fill={s}/>
      <rect x="13" y="3" width="8" height="8" rx="1.5" fill={s} opacity="0.75"/>
      <rect x="3" y="13" width="8" height="8" rx="1.5" fill={s} opacity="0.75"/>
      <rect x="13" y="13" width="8" height="8" rx="1.5" fill={s}/>
    </svg>
  );
}
function ProfileIcon({ active }: { active: boolean }) {
  const s = active ? "#0f172a" : "#e2e8f0";
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
      <circle cx="12" cy="8" r="4" fill={s}/>
      <path d="M4 20c0-3.5 3.2-6 8-6s8 2.5 8 6" fill={s}/>
    </svg>
  );
}
