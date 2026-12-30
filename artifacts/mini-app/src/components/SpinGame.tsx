import { useLang } from "@/lib/LanguageContext";
import { tr } from "@/lib/tr";
import { useEffect, useRef, useState, useCallback, useMemo } from "react";
import WinnerModal from "./WinnerModal";
import FairnessModal, { type FairData } from "@/components/FairnessModal";
import SpinHistoryModal from "@/components/SpinHistoryModal";
import { haptic, hapticNotify } from "@/lib/telegram";

const AVATAR_MIN_SHARE = 0.05;
const WHEEL_SIZE = 280;
const COLORS = [
  "#a78bfa", "#f472b6", "#60a5fa", "#34d399", "#fbbf24",
  "#f87171", "#22d3ee", "#c084fc", "#fb923c", "#4ade80",
];

type NftStakeInfo = {
  inventoryId: number;
  itemId: string;
  valueTon: number;
  nameRu?: string;
  imageUrl?: string | null;
};

type Player = {
  telegramId: string;
  username: string | null;
  stake: number;
  chance: number;
  photoUrl?: string | null;
  nftStakes?: NftStakeInfo[];
};

type Round = {
  id: number;
  status: "waiting" | "starting" | "finished" | string;
  totalPool: number;
  players: Player[];
  winnerId: string | null;
  winnerUsername?: string | null;
  startAt: string | null;
  finishedAt: string | null;
  stopFrac: number | null;
  fair?: FairData | null;
};

function useCountdown(startAt: string | null): number | null {
  const [secs, setSecs] = useState<number | null>(null);
  useEffect(() => {
    if (!startAt) {
      setSecs(null);
      return;
    }
    const update = () =>
      setSecs(Math.max(0, Math.ceil((new Date(startAt).getTime() - Date.now()) / 1000)));
    update();
    const iv = setInterval(update, 200);
    return () => clearInterval(iv);
  }, [startAt]);
  return secs;
}

type Sector = Player & { share: number; start: number; end: number; color: string; startDeg: number; endDeg: number };

function buildSectors(players: Player[]): Sector[] {
  const total = players.reduce((s, p) => s + (p.stake || 0), 0) || 1;
  let acc = 0;
  return players.map((p, i) => {
    const share = (p.stake || 0) / total;
    const start = acc;
    acc += share;
    return {
      ...p,
      share,
      start,
      end: acc,
      color: COLORS[i % COLORS.length],
      startDeg: start * 360,
      endDeg: acc * 360,
    };
  });
}

export function JackpotWheel({
  players,
  rotateDeg,
  spinning,
  centerLabel,
  centerGreen,
}: {
  players: Player[];
  rotateDeg: number;
  spinning: boolean;
  winnerId?: string | null;
  stopFrac?: number;
  spinKey?: number;
  centerLabel?: string;
  centerGreen?: boolean;
}) {
  const { lang } = useLang();
  const sectors = useMemo(() => buildSectors(players), [players]);
  const gradient = sectors.length
    ? `conic-gradient(${sectors
        .map((s) => `${s.color} ${s.startDeg}deg ${s.endDeg}deg`)
        .join(", ")})`
    : "radial-gradient(circle at 40% 35%, #2a1845, #12081f)";

  return (
    <div style={{ position: "relative", width: WHEEL_SIZE, height: WHEEL_SIZE, margin: "0 auto" }}>
      <div
        style={{
          position: "absolute",
          top: -8,
          left: "50%",
          transform: "translateX(-50%)",
          width: 0,
          height: 0,
          borderLeft: "10px solid transparent",
          borderRight: "10px solid transparent",
          borderTop: "16px solid #fbbf24",
          zIndex: 6,
        }}
      />

      <div
        style={{
          position: "absolute",
          inset: 0,
          borderRadius: "50%",
          background: gradient,
          border: "3px solid rgba(167,139,250,0.45)",
          boxShadow: spinning
            ? "0 0 50px rgba(167,139,250,0.55), 0 0 80px rgba(251,191,36,0.2)"
            : "0 0 40px rgba(167,139,250,0.25)",
          transition: spinning
            ? "transform 5.2s cubic-bezier(0.08, 0.65, 0.12, 1)"
            : "box-shadow 0.3s ease",
          transform: `rotate(${rotateDeg}deg)`,
          willChange: "transform",
          overflow: "hidden",
        }}
      >
        {sectors.map((s) => {
          if (s.share < AVATAR_MIN_SHARE) return null;
          const mid = (s.start + s.end) / 2;
          const rad = ((mid * 360 - 90) * Math.PI) / 180;
          const r = WHEEL_SIZE * 0.32;
          const x = WHEEL_SIZE / 2 + Math.cos(rad) * r;
          const y = WHEEL_SIZE / 2 + Math.sin(rad) * r;
          return (
            <div
              key={s.telegramId}
              style={{
                position: "absolute",
                left: x,
                top: y,
                width: 28,
                height: 28,
                marginLeft: -14,
                marginTop: -14,
                borderRadius: "50%",
                overflow: "hidden",
                border: "2px solid rgba(255,255,255,0.55)",
                background: "#1e1b2e",
                transform: `rotate(${-rotateDeg}deg)`,
                transition: spinning ? "none" : "left 0.55s ease, top 0.55s ease",
                zIndex: 4,
              }}
            >
              {s.photoUrl ? (
                <img src={s.photoUrl} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
              ) : (
                <div
                  style={{
                    width: "100%",
                    height: "100%",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    fontSize: 11,
                    fontWeight: 800,
                    color: "#e2e8f0",
                  }}
                >
                  {(s.username || "?")[0].toUpperCase()}
                </div>
              )}
            </div>
          );
        })}
      </div>

      <div
        style={{
          position: "absolute",
          inset: "30%",
          borderRadius: "50%",
          background: centerGreen
            ? "radial-gradient(circle at 40% 35%, #166534, #0f172a)"
            : "radial-gradient(circle at 40% 35%, #2a1845, #0f0818)",
          border: centerGreen
            ? "2px solid rgba(74,222,128,0.55)"
            : "2px solid rgba(255,255,255,0.12)",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          color: centerGreen ? "#4ade80" : "#f1f5f9",
          fontWeight: 900,
          fontSize: centerLabel && centerLabel.length <= 2 ? 28 : 15,
          zIndex: 5,
          transition: "background 0.3s ease, color 0.3s ease, border 0.3s ease",
          textAlign: "center",
          lineHeight: 1.1,
          padding: 4,
        }}
      >
        {centerLabel || "PvP"}
      </div>
    </div>
  );
}
