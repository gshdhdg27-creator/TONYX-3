/**
 * WinFx — общие анимации выигрыша/проигрыша для соло-игр TONYX
 * Path: artifacts/mini-app/src/components/WinFx.tsx
 */
import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";

const STYLE_ID = "tonyx-winfx-css";

const KEYFRAMES = `
@keyframes wfx-floatUp {
  0%   { opacity: 1; transform: translate(-50%, 0) scale(1); }
  100% { opacity: 0; transform: translate(-50%, -36px) scale(1.08); }
}
@keyframes wfx-cellPop {
  0%   { transform: scale(1); }
  35%  { transform: scale(1.14); }
  100% { transform: scale(1); }
}
@keyframes wfx-cellBoom {
  0%   { transform: scale(1); filter: brightness(1); }
  30%  { transform: scale(1.2); filter: brightness(1.6); }
  100% { transform: scale(1); filter: brightness(1); }
}
@keyframes wfx-winFlash {
  0%   { box-shadow: 0 0 0 0 rgba(74,222,128,0); transform: scale(0.96); opacity: 0; }
  40%  { box-shadow: 0 0 28px 4px rgba(74,222,128,0.45); transform: scale(1.02); opacity: 1; }
  100% { box-shadow: 0 0 12px 0 rgba(74,222,128,0.2); transform: scale(1); opacity: 1; }
}
@keyframes wfx-loseFlash {
  0%   { box-shadow: 0 0 0 0 rgba(248,113,113,0); transform: scale(0.96); opacity: 0; }
  40%  { box-shadow: 0 0 24px 4px rgba(248,113,113,0.4); transform: scale(1.02); opacity: 1; }
  100% { box-shadow: 0 0 10px 0 rgba(248,113,113,0.18); transform: scale(1); opacity: 1; }
}
@keyframes wfx-shake {
  0%, 100% { transform: translateX(0); }
  20% { transform: translateX(-5px); }
  40% { transform: translateX(5px); }
  60% { transform: translateX(-3px); }
  80% { transform: translateX(3px); }
}
@keyframes wfx-multPulse {
  0%   { transform: scale(1); color: #e2e8f0; }
  40%  { transform: scale(1.18); color: #4ade80; text-shadow: 0 0 12px rgba(74,222,128,0.5); }
  100% { transform: scale(1); color: #4ade80; }
}
@keyframes wfx-confetti {
  0%   { opacity: 1; transform: translateY(0) rotate(0deg); }
  100% { opacity: 0; transform: translateY(70px) rotate(220deg); }
}
`;

export function ensureWinFxStyles() {
  if (typeof document === "undefined") return;
  if (document.getElementById(STYLE_ID)) return;
  const el = document.createElement("style");
  el.id = STYLE_ID;
  el.textContent = KEYFRAMES;
  document.head.appendChild(el);
}

export function WinFxStyles() {
  return <style>{KEYFRAMES}</style>;
}

export function useCountUp(target: number, active: boolean, ms = 380): number {
  const [v, setV] = useState(0);
  const fromRef = useRef(0);

  useEffect(() => {
    if (!active) {
      setV(target);
      fromRef.current = target;
      return;
    }
    const from = fromRef.current;
    const t0 = performance.now();
    let raf = 0;
    const tick = (now: number) => {
      const p = Math.min(1, (now - t0) / ms);
      const eased = 1 - Math.pow(1 - p, 3);
      setV(from + (target - from) * eased);
      if (p < 1) raf = requestAnimationFrame(tick);
      else fromRef.current = target;
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, active, ms]);

  return v;
}

export type FloatItem = {
  id: number;
  text: string;
  x: number;
  y: number;
  color?: string;
};

let floatSeq = 0;

export function nextFloatId() {
  floatSeq += 1;
  return floatSeq;
}

export function FloatLayer({ items }: { items: FloatItem[] }) {
  return (
    <div style={layer} aria-hidden>
      {items.map((f) => (
        <div
          key={f.id}
          style={{
            position: "absolute",
            left: `${f.x}%`,
            top: `${f.y}%`,
            transform: "translate(-50%, 0)",
            color: f.color ?? "#4ade80",
            fontWeight: 900,
            fontSize: 14,
            pointerEvents: "none",
            textShadow: "0 1px 4px rgba(0,0,0,0.8)",
            animation: "wfx-floatUp 0.9s ease-out forwards",
            whiteSpace: "nowrap",
            zIndex: 20,
          }}
        >
          {f.text}
        </div>
      ))}
    </div>
  );
}

export function ResultBanner({
  kind,
  title,
  subtitle,
}: {
  kind: "win" | "lose";
  title: string;
  subtitle?: string;
}) {
  return (
    <div
      style={{
        ...bannerBase,
        borderColor: kind === "win" ? "rgba(74,222,128,0.45)" : "rgba(248,113,113,0.45)",
        color: kind === "win" ? "#4ade80" : "#f87171",
        animation: kind === "win" ? "wfx-winFlash 0.45s ease-out both" : "wfx-loseFlash 0.45s ease-out both",
      }}
    >
      <div style={{ fontSize: 16, fontWeight: 900 }}>{title}</div>
      {subtitle ? (
        <div style={{ fontSize: 12, opacity: 0.85, marginTop: 2, fontWeight: 600 }}>{subtitle}</div>
      ) : null}
    </div>
  );
}

export function ShakeBox({
  active,
  children,
  style,
}: {
  active: boolean;
  children: ReactNode;
  style?: CSSProperties;
}) {
  return (
    <div
      style={{
        ...style,
        animation: active ? "wfx-shake 0.4s ease-out" : undefined,
      }}
    >
      {children}
    </div>
  );
}

export function tileAnimStyle(kind: "none" | "safe" | "boom", key?: string | number): CSSProperties {
  if (kind === "safe") {
    return { animation: "wfx-cellPop 0.28s ease-out" };
  }
  if (kind === "boom") {
    return { animation: "wfx-cellBoom 0.45s ease-out" };
  }
  return {};
}

export function multPulseStyle(pulse: boolean): CSSProperties {
  return pulse
    ? { animation: "wfx-multPulse 0.35s ease-out", display: "inline-block" }
    : {};
}

const CONFETTI_COLORS = ["#f472b6", "#fbbf24", "#60a5fa", "#4ade80", "#c084fc", "#fb923c"];

export function ConfettiBurst({ show, count = 18 }: { show: boolean; count?: number }) {
  if (!show) return null;
  return (
    <div style={layer} aria-hidden>
      {Array.from({ length: count }, (_, i) => (
        <span
          key={i}
          style={{
            position: "absolute",
            left: `${8 + ((i * 41) % 84)}%`,
            top: `${6 + ((i * 29) % 40)}%`,
            width: 5 + (i % 3) * 2,
            height: 5 + (i % 3) * 2,
            borderRadius: i % 2 === 0 ? "50%" : 2,
            background: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
            animation: `wfx-confetti ${0.7 + (i % 5) * 0.08}s ease-out forwards`,
            animationDelay: `${(i % 6) * 0.03}s`,
            opacity: 0.9,
          }}
        />
      ))}
    </div>
  );
}

const layer: CSSProperties = {
  position: "absolute",
  inset: 0,
  pointerEvents: "none",
  overflow: "hidden",
  zIndex: 15,
};

const bannerBase: CSSProperties = {
  textAlign: "center",
  padding: "12px 14px",
  borderRadius: 14,
  border: "1px solid",
  background: "rgba(15,23,42,0.95)",
  marginTop: 8,
  marginBottom: 4,
};
