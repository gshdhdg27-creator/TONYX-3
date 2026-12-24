/**
 * Race — 30 balls, ordered obstacles, funnel→tube→bowl, avatars, deterministic seed.
 */
import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import { useTelegram } from "@/lib/telegram";
import {
  TRACK_W, FINISH_Y, COLLECT_Y, TOTAL_BALLS, FIXED_DT,
  generateTrack, createBalls, allocateBalls, stepPhysics, playerColor, pickSplitWinner,
  type Ball, type Obstacle, type Track, type PlayerInput,
} from "./racePhysics";

type Player = PlayerInput & { balls: number };
type Phase = "lobby" | "countdown" | "racing" | "finished";
type Props = { telegramId: string; tonBalance: number; onBalanceChange?: () => void; onClose?: () => void; onOpenHistory?: () => void };

const LOBBY_NEED = 2;
const COUNTDOWN_MIN = 10;
const COUNTDOWN_MAX = 30;
const DEFAULT_CHIPS = [0.5, 1, 2];
const MIN_STAKE = 0.1;

const C = {
  bg: "#0e0e10", trackGray: "#c5d0d6", trackGreen: "#5f9f6e", trackTeal: "#4a8f9a",
  wall: "#e8eef2", wallEdge: "#b0bec5", gate: "#e8436a", gateLine: "#fff",
  flipper: "#2eb0c0", flipperTip: "#f5c542", flipperHinge: "#e8a820",
  barrierRed: "#e74c5c", barrierBlue: "#3aa0d8", boost: "#4ade80",
  bumper: "#f1f5f9", checkLight: "#f8fafc", checkDark: "#1a1a1a",
  blackBall: "#1f2937", platform: "#64748b",
};

function TonIcon({ size = 18 }: { size?: number }) {
  return (
  <img src="/toncoin.png" alt="TON" width={size} height={size}
  style={{ display: "inline-block", verticalAlign: "middle", borderRadius: "50%" }}
  draggable={false}
  onError={(e) => { (e.target as HTMLImageElement).style.display = "none"; }} />
  );
}

function initials(name: string) {
  return (name || "?").replace(/^@/, "").slice(0, 2).toUpperCase() || "?";
}

function avatarSrc(photo?: string | null, username?: string | null): string | null {
  if (photo && String(photo).startsWith("http")) return photo;
  const u = (username || "").replace(/^@/, "").trim();
  if (u) return `https://t.me/i/userpic/320/${encodeURIComponent(u)}.jpg`;
  return null;
}

const imgCache = new Map<string, HTMLImageElement>();
function getBallImg(url: string | null | undefined): HTMLImageElement | null {
  if (!url) return null;
  let img = imgCache.get(url);
  if (!img) {
  img = new Image();
  img.crossOrigin = "anonymous";
  img.src = url;
  imgCache.set(url, img);
  }
  return img.complete && img.naturalWidth > 0 ? img : null;
}

function rr(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

export default function RaceGame({ telegramId, tonBalance, onClose }: Props) {
  const { username, firstName, photoUrl } = useTelegram();
  const myName = (firstName || username || "You").replace(/^@/, "");
  const myPhoto = photoUrl ?? null;

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const lobbyCanvasRef = useRef<HTMLCanvasElement>(null);
  const ballsRef = useRef<Ball[]>([]);
  const trackRef = useRef<Track | null>(null);
  const timeRef = useRef(0);
  const rafRef = useRef(0);
  const lobbyRafRef = useRef(0);
  const cameraY = useRef(0);
  const followLeader = useRef(true);
  const leaderNameRef = useRef("");
  const lobbyBallsRef = useRef<{ x: number; y: number; vx: number; vy: number; color: string; color2?: string; r: number }[]>([]);
  const accumRef = useRef(0);
  const seedRef = useRef("");

  const [phase, setPhase] = useState<Phase>("lobby");
  const [players, setPlayers] = useState<Player[]>([]);
  const [countdown, setCountdown] = useState(15);
  const [chips] = useState<number[]>(DEFAULT_CHIPS);
  const [betMode, setBetMode] = useState<"ton" | "gift">("ton");
  const [joined, setJoined] = useState(false);
  const [winner, setWinner] = useState<Player | null>(null);
  const [finishedCount, setFinishedCount] = useState(0);
  const [busy, setBusy] = useState(false);

  // PLACEHOLDER_REST_OF_FILE - will fix
  return <div style={{padding:20,color:"#fff"}}><button type="button" onClick={onClose} style={{background:"#000",color:"#fff",padding:"7px 12px",borderRadius:20,border:"1px solid rgba(255,255,255,0.18)"}}>← Назад</button><div>Race loading…</div></div>;
}
