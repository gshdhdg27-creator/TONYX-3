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
  return 3; // cases, bosses, collection, cards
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

function MarketIcon(active: boolean, _c: string) {
  const s = active ? "#0b1020" : "#f1f5f9";
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
      <path d="M12 3L5 21h3.1l1.2-3.3h5.4L15.9 21H19L12 3zm0 4.6l1.7 4.6h-3.4L12 7.6z" fill={s}/>
    </svg>
  );
}
function NftIcon(active: boolean, _c: string) {
  const s = active ? "#0b1020" : "#f1f5f9";
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
      <path d="M12 2.2l8.5 5.2v9.2L12 21.8 3.5 16.6V7.4L12 2.2z" fill={s}/>
    </svg>
  );
}
function InventoryIcon(active: boolean, _c: string) {
  const s = active ? "#0b1020" : "#f1f5f9";
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
      <path d="M5.5 8h13l-1 12.2c0 .9-.7 1.6-1.6 1.6H8.1c-.9 0-1.6-.7-1.6-1.6L5.5 8z" fill={s}/>
      <path d="M9 8V6.2A3 3 0 0112 3.2 3 3 0 0115 6.2V8" stroke={s} strokeWidth="2.2" strokeLinecap="round"/>
    </svg>
  );
}
function CasesIcon(active: boolean, _c: string) {
  const s = active ? "#0b1020" : "#f1f5f9";
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
      <rect x="3" y="10" width="18" height="11" rx="1.5" fill={s}/>
      <rect x="2.2" y="6.5" width="19.6" height="3.8" rx="1" fill={s}/>
      <path d="M12 6.5c-1.4-2.6-4.2-3.2-5.4-1.7C5.4 6.3 6.4 8 8.4 8.6L12 6.5z" fill={s}/>
      <path d="M12 6.5c1.4-2.6 4.2-3.2 5.4-1.7 1.2 1.5.2 3.2-1.8 3.8L12 6.5z" fill={s}/>
      <rect x="10.8" y="10" width="2.4" height="11" fill={active ? "rgba(11,16,32,0.25)" : "rgba(10,14,24,0.35)"}/>
    </svg>
  );
}
function PvpIcon(active: boolean, _c: string) {
  const s = active ? "#0b1020" : "#f1f5f9";
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
      <path d="M4.2 3.5l1.8-.5 8.2 8.2-2.2 2.2L4.2 3.5z" fill={s}/>
      <path d="M11.2 12.2l-6.5 6.5 2.1 2.1 6.5-6.5-2.1-2.1z" fill={s}/>
      <path d="M3.2 18.2h3.2v2.6H3.2z" fill={s}/>
      <path d="M19.8 3.5l-1.8-.5-8.2 8.2 2.2 2.2 7.8-9.9z" fill={s}/>
      <path d="M12.8 12.2l6.5 6.5-2.1 2.1-6.5-6.5 2.1-2.1z" fill={s}/>
      <path d="M17.6 18.2h3.2v2.6h-3.2z" fill={s}/>
    </svg>
  );
}
function SoloIcon(active: boolean, _c: string) {
  const s = active ? "#0b1020" : "#f1f5f9";
  const d = active ? "rgba(11,16,32,0.35)" : "rgba(10,14,24,0.4)";
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
      <path d="M6.5 7h11A5 5 0 0122.5 12c0 3.4-2.2 6.2-5.6 6.2h-.8l-1.6-1.8H9.5L7.9 18.2h-.8C3.7 18.2 1.5 15.4 1.5 12A5 5 0 016.5 7z" fill={s}/>
      <path d="M7.8 12h3.4M9.5 10.3v3.4" stroke={d} strokeWidth="2" strokeLinecap="round"/>
      <circle cx="15.2" cy="11" r="1.15" fill={d}/>
      <circle cx="17.3" cy="13.1" r="1.15" fill={d}/>
    </svg>
  );
}
function TopIcon(active: boolean, _c: string) {
  const s = active ? "#0b1020" : "#f1f5f9";
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
      <path d="M7 4h10v3.2c0 2.8-2.2 5-5 5s-5-2.2-5-5V4z" fill={s} />
      <path d="M9.2 12.2h5.6v1.8H9.2z" fill={s} />
      <path d="M8 14.5h8v1.8H8z" fill={s} />
      <path d="M10 16.6h4v3.2h-4z" fill={s} />
      <path d="M5.5 5.5h2.2v2.2H5.5z" fill={s} />
      <path d="M16.3 5.5h2.2v2.2h-2.2z" fill={s} />
    </svg>
  );
}


function BossIcon(active: boolean, _c: string) {
  const s = active ? "#0b1020" : "#f1f5f9";
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
      <path d="M3 9l3.5 3L12 4.5 17.5 12 21 9v10.5H3V9z" fill={s}/>
      <path d="M3 16.8h18V20H3z" fill={s}/>
    </svg>
  );
}
function CardsIcon(active: boolean, _c: string) {
  const s = active ? "#0b1020" : "#f1f5f9";
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
      <rect x="3.5" y="5" width="11.5" height="15" rx="1.8" fill={s} opacity="0.5" transform="rotate(-10 9.25 12.5)"/>
      <rect x="7" y="3.8" width="12" height="16.2" rx="1.8" fill={s}/>
    </svg>
  );
}
function CollectionIcon(active: boolean, _c: string) {
  const s = active ? "#0b1020" : "#f1f5f9";
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
      <rect x="2.8" y="2.8" width="8" height="8" rx="1.8" fill={s}/>
      <rect x="13.2" y="2.8" width="8" height="8" rx="1.8" fill={s}/>
      <rect x="2.8" y="13.2" width="8" height="8" rx="1.8" fill={s}/>
      <rect x="13.2" y="13.2" width="8" height="8" rx="1.8" fill={s}/>
    </svg>
  );
}
function ProfileIcon({ active }: { active: boolean }) {
  const s = active ? "#0f172a" : "#f1f5f9";
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
      <circle cx="12" cy="8" r="4.4" fill={s}/>
      <path d="M3.5 20.5c0-4 3.5-6.6 8.5-6.6s8.5 2.6 8.5 6.6" fill={s}/>
    </svg>
  );
}
