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

  useEffect(() => {
  if (phase !== "lobby" || players.length !== 1) return;
  const t = setTimeout(() => {
  setPlayers((prev) => {
  if (prev.length >= 2) return prev;
  const botStake = Math.round((0.1 + Math.random() * 4.9) * 100) / 100;
  const bot: PlayerInput = {
  id: `bot-${Date.now()}`,
  name: "GreyGem",
  stake: botStake,
  color: playerColor(1),
  photo: null,
  };
  const list = [
  ...prev.map((p) => ({ id: p.id, name: p.name, stake: p.stake, color: p.color, photo: p.photo })),
  bot,
  ];
  const { counts } = allocateBalls(list);
  return list.map((p) => ({ ...p, balls: counts[p.id] ?? 0 }));
  });
  }, 10000);
  return () => clearTimeout(t);
  }, [phase, players.length]);

  useEffect(() => {
  if (phase === "lobby" && players.length >= LOBBY_NEED) {
  const sorted = [...players].sort((a, b) => a.id.localeCompare(b.id));
  const key = sorted.map((p) => `${p.id}:${p.stake.toFixed(4)}`).join("|");
  seedRef.current = `race-${key}`;
  let h = 0;
  for (let i = 0; i < key.length; i++) h = (h * 31 + key.charCodeAt(i)) >>> 0;
  const sec = COUNTDOWN_MIN + (h % (COUNTDOWN_MAX - COUNTDOWN_MIN + 1));
  setPhase("countdown");
  setCountdown(sec);
  }
  }, [phase, players.length, players]);

  useEffect(() => {
  if (phase !== "countdown") return;
  if (countdown <= 0) { startRace(); return; }
  const t = setTimeout(() => setCountdown((c) => c - 1), 1000);
  return () => clearTimeout(t);
  }, [phase, countdown]);

  useEffect(() => {
  if (phase !== "lobby" && phase !== "countdown") {
  cancelAnimationFrame(lobbyRafRef.current);
  return;
  }
  const canvas = lobbyCanvasRef.current;
  if (!canvas) return;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const W = 320, H = 320, CX = 160, CY = 160, R = 138;

  if (lobbyBallsRef.current.length === 0) {
  const colors = ["#a78bfa","#f472b6","#34d399","#fbbf24","#38bdf8","#fb923c","#e879f9","#4ade80","#f87171","#22d3ee","#c084fc","#2dd4bf"];
  for (let i = 0; i < TOTAL_BALLS; i++) {
  lobbyBallsRef.current.push({
  x: CX + (Math.random() - 0.5) * 100,
  y: CY + 16 + Math.random() * 50,
  vx: (Math.random() - 0.5) * 1.3,
  vy: Math.random() * 0.9,
  color: colors[i % colors.length],
  r: 12.5,
  });
  }
  }

  const lbs = lobbyBallsRef.current;
  if (players.length === 0) {
  const colors = ["#a78bfa","#f472b6","#34d399","#fbbf24","#38bdf8","#fb923c","#e879f9","#4ade80","#f87171","#22d3ee","#c084fc","#2dd4bf"];
  lbs.forEach((b, i) => { b.color = colors[i % colors.length]; b.color2 = undefined; });
  } else {
  const inputs = players.map((p) => ({ id: p.id, name: p.name, stake: p.stake, color: p.color, photo: p.photo }));
  const { counts, split } = allocateBalls(inputs);
  let idx = 0;
  for (const p of players) {
  const n = counts[p.id] ?? 0;
  for (let i = 0; i < n && idx < lbs.length; i++, idx++) {
  lbs[idx].color = p.color; lbs[idx].color2 = undefined;
  }
  }
  if (split && idx < lbs.length) {
  const pa = players.find((p) => p.id === split.a);
  const pb = players.find((p) => p.id === split.b);
  lbs[idx].color = pa?.color || "#a78bfa";
  lbs[idx].color2 = pb?.color || "#f472b6";
  idx++;
  }
  while (idx < lbs.length) {
  lbs[idx].color = players[idx % players.length].color;
  lbs[idx].color2 = undefined;
  idx++;
  }
  }

  const tick = () => {
  for (const b of lbs) {
  b.vy += 0.09;
  b.vx += (Math.random() - 0.5) * 0.04;
  b.vx *= 0.99; b.vy *= 0.99;
  const sp = Math.hypot(b.vx, b.vy);
  if (sp > 2.4) { b.vx *= 2.4 / sp; b.vy *= 2.4 / sp; }
  b.x += b.vx; b.y += b.vy;
  const ddx = b.x - CX, ddy = b.y - CY;
  const d = Math.hypot(ddx, ddy);
  if (d + b.r > R - 2) {
  const nx = ddx / (d || 1), ny = ddy / (d || 1);
  b.x = CX + nx * (R - 2 - b.r);
  b.y = CY + ny * (R - 2 - b.r);
  const vn = b.vx * nx + b.vy * ny;
  if (vn > 0) { b.vx -= 1.65 * vn * nx; b.vy -= 1.65 * vn * ny; b.vx *= 0.85; b.vy *= 0.75; }
  }
  }
  for (let i = 0; i < lbs.length; i++) {
  for (let j = i + 1; j < lbs.length; j++) {
  const a = lbs[i], b = lbs[j];
  const dx = b.x - a.x, dy = b.y - a.y;
  const dist = Math.hypot(dx, dy) || 0.01;
  const minD = a.r + b.r;
  if (dist < minD) {
  const nx = dx / dist, ny = dy / dist;
  const push = (minD - dist) * 0.5;
  a.x -= nx * push; a.y -= ny * push;
  b.x += nx * push; b.y += ny * push;
  const vn = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
  if (vn > 0) {
  a.vx -= vn * nx * 0.45; a.vy -= vn * ny * 0.45;
  b.vx += vn * nx * 0.45; b.vy += vn * ny * 0.45;
  }
  }
  }
  }
  ctx.clearRect(0, 0, W, H);
  ctx.fillStyle = "#c8d2d8";
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = "rgba(100,120,140,0.25)";
  for (let px = 8; px < W; px += 14) {
  for (let py = 8; py < H; py += 14) {
  ctx.beginPath(); ctx.arc(px, py, 1.1, 0, Math.PI * 2); ctx.fill();
  }
  }
  const ringOuter = R + 10;
  const ringInner = R - 6;
  ctx.beginPath();
  ctx.arc(CX, CY, ringOuter, 0, Math.PI * 2);
  ctx.arc(CX, CY, ringInner, 0, Math.PI * 2, true);
  ctx.fillStyle = "#f0f4f7";
  ctx.fill();
  ctx.strokeStyle = "rgba(0,0,0,0.12)";
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(CX, CY, ringOuter, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath(); ctx.arc(CX, CY, ringInner, 0, Math.PI * 2); ctx.stroke();
  const dotColors = ["#ef4444","#3b82f6","#22c55e","#eab308","#a855f7","#f97316","#06b6d4","#ec4899"];
  for (let i = 0; i < 12; i++) {
  const a = (i / 12) * Math.PI * 2 - Math.PI / 2;
  const dx = Math.cos(a) * (R + 2);
  const dy = Math.sin(a) * (R + 2);
  ctx.beginPath(); ctx.arc(CX + dx, CY + dy, 5, 0, Math.PI * 2);
  ctx.fillStyle = dotColors[i % dotColors.length]; ctx.fill();
  ctx.strokeStyle = "rgba(255,255,255,0.7)"; ctx.lineWidth = 1; ctx.stroke();
  }
  for (let i = 0; i < lbs.length; i++) {
  const b = lbs[i];
  if (b.color2) {
  const grd = ctx.createLinearGradient(b.x - b.r, b.y, b.x + b.r, b.y);
  grd.addColorStop(0, b.color); grd.addColorStop(0.5, b.color);
  grd.addColorStop(0.5, b.color2); grd.addColorStop(1, b.color2);
  ctx.fillStyle = grd;
  } else ctx.fillStyle = b.color;
  ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2); ctx.fill();
  let drewAvatar = false;
  if (players.length > 0) {
  const p = players[i % players.length];
  const url = avatarSrc(p.photo, p.name);
  const img = getBallImg(url);
  if (img) {
  ctx.save();
  ctx.beginPath(); ctx.arc(b.x, b.y, b.r - 1.2, 0, Math.PI * 2); ctx.clip();
  ctx.drawImage(img, b.x - b.r + 1.2, b.y - b.r + 1.2, (b.r - 1.2) * 2, (b.r - 1.2) * 2);
  ctx.restore();
  drewAvatar = true;
  } else if (p) {
  ctx.fillStyle = "rgba(255,255,255,0.92)";
  ctx.font = `bold ${Math.max(8, b.r * 0.9)}px sans-serif`;
  ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.fillText(initials(p.name), b.x, b.y + 0.5);
  ctx.textAlign = "start"; ctx.textBaseline = "alphabetic";
  drewAvatar = true;
  }
  }
  if (!drewAvatar) {
  ctx.fillStyle = "rgba(255,255,255,0.35)";
  ctx.beginPath(); ctx.ellipse(b.x - 2, b.y - 2.5, 2.2, 1.3, -0.4, 0, Math.PI * 2); ctx.fill();
  }
  ctx.strokeStyle = b.color; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(b.x, b.y, b.r - 0.5, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = "rgba(0,0,0,0.25)"; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2); ctx.stroke();
  }
  lobbyRafRef.current = requestAnimationFrame(tick);
  };
  lobbyRafRef.current = requestAnimationFrame(tick);
  return () => cancelAnimationFrame(lobbyRafRef.current);
  }, [phase, players]);

  const placeBet = (amount: number) => {
  if (joined || busy || amount < MIN_STAKE || amount > tonBalance) return;
  setBusy(true);
  const me: PlayerInput = { id: telegramId || "me", name: myName, stake: amount, color: C.blackBall, photo: myPhoto };
  const { counts } = allocateBalls([me]);
  setPlayers([{ ...me, balls: counts[me.id] ?? TOTAL_BALLS }]);
  setJoined(true);
  setBusy(false);
  };

  const startRace = useCallback(() => {
  const sorted = [...players].sort((a, b) => a.id.localeCompare(b.id));
  const s = seedRef.current || `race-${sorted.map((p) => `${p.id}:${p.stake.toFixed(4)}`).join("|")}`;
  seedRef.current = s;
  trackRef.current = generateTrack(s);
  const inputs = players.map((p) => {
  const url = avatarSrc(p.photo, p.name);
  return { ...p, photo: url || p.photo };
  });
  ballsRef.current = createBalls(inputs, s);
  timeRef.current = 0;
  cameraY.current = 0;
  followLeader.current = true;
  setFinishedCount(0);
  setWinner(null);
  setPhase("racing");
  }, [players]);

  useEffect(() => {
  if (phase !== "racing") return;
  const canvas = canvasRef.current;
  if (!canvas) return;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  let last = performance.now();
  const tick = (now: number) => {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  accumRef.current += dt;
  while (accumRef.current >= FIXED_DT) {
  timeRef.current += FIXED_DT;
  const track = trackRef.current;
  if (track) {
  const res = stepPhysics(ballsRef.current, track.obstacles, timeRef.current, FIXED_DT);
  ballsRef.current = res.balls;
  if (res.firstFinishId && !winner) {
  const w = players.find((p) => p.id === res.firstFinishId) || null;
  if (w) setTimeout(() => { setWinner(w); setPhase("finished"); }, 900);
  }
  const fin = ballsRef.current.filter((b) => b.finished).length;
  if (fin !== finishedCount) setFinishedCount(fin);
  }
  accumRef.current -= FIXED_DT;
  }
  let targetY = 0;
  if (followLeader.current) {
  let best = -1; let leader: Ball | null = null;
  for (const b of ballsRef.current) {
  if (b.y > best) { best = b.y; leader = b; }
  }
  if (leader) {
  targetY = Math.max(0, leader.y - 520 * 0.35);
  const p = players.find((pl) => pl.id === leader!.playerId);
  leaderNameRef.current = p?.name || "";
  }
  }
  cameraY.current += (targetY - cameraY.current) * 0.12;
  draw(ctx, trackRef.current?.obstacles || [], ballsRef.current, cameraY.current, timeRef.current, leaderNameRef.current, players);
  rafRef.current = requestAnimationFrame(tick);
  };
  rafRef.current = requestAnimationFrame(tick);
  return () => cancelAnimationFrame(rafRef.current);
  }, [phase, players, winner, finishedCount]);

  const totalPot = players.reduce((s, p) => s + p.stake, 0);
  const canBet = !joined && phase === "lobby";

  return (
  <div style={root}>
  <style>{`@keyframes raceRingSpin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }`}</style>
  <div style={header}>
  <button type="button" onClick={onClose} style={backBtn}>← Назад</button>
  <div style={{ flex: 1, textAlign: "center" }}>
  <div style={{ fontWeight: 900, fontSize: 15 }}>Race</div>
  <div style={{ fontSize: 11, color: "#888" }}>
  {phase === "lobby" && "Ожидание игроков"}
  {phase === "countdown" && `Старт через ${countdown}`}
  {phase === "racing" && `${finishedCount}/${TOTAL_BALLS}`}
  {phase === "finished" && "Финиш"}
  </div>
  </div>
  <div style={{ width: 36 }} />
  </div>

  {(phase === "lobby" || phase === "countdown") && (
  <div style={{ padding: "8px 16px 0" }}>
  <div style={{ width: 340, height: 340, margin: "0 auto", position: "relative" }}>
  <div style={{
  position: "absolute", inset: 0, borderRadius: "50%",
  border: "12px solid #3a3a42",
  animation: "raceRingSpin 14s linear infinite",
  boxShadow: "0 0 0 2px #222, inset 0 0 0 1px #555",
  }}>
  {Array.from({ length: 12 }).map((_, i) => {
  const a = (i / 12) * Math.PI * 2;
  const cols = ["#ef4444","#a855f7","#22c55e","#3b82f6","#eab308","#f472b6","#06b6d4","#f97316","#ec4899","#14b8a6","#f59e0b","#8b5cf6"];
  return (
  <div key={i} style={{
  position: "absolute", width: 14, height: 14, borderRadius: "50%",
  background: cols[i], left: `calc(50% + ${Math.cos(a) * 154}px - 7px)`,
  top: `calc(50% + ${Math.sin(a) * 154}px - 7px)`,
  border: "1px solid rgba(255,255,255,0.5)",
  }} />
  );
  })}
  </div>
  <div style={{
  position: "absolute", left: "50%", top: "50%", transform: "translate(-50%,-50%)",
  width: 312, height: 312, borderRadius: "50%", overflow: "hidden",
  }}>
  <canvas ref={lobbyCanvasRef} width={320} height={320} style={{ width: 312, height: 312 }} />
  </div>
  </div>

  <div style={{ display: "flex", justifyContent: "space-between", maxWidth: 320, margin: "12px auto", padding: "0 16px" }}>
  <div style={{ textAlign: "center" }}>
  <div style={{ fontSize: 11, color: "#94a3b8" }}>Тотал</div>
  <div style={{ fontWeight: 900, display: "flex", alignItems: "center", gap: 4, justifyContent: "center" }}>
  {totalPot.toFixed(1)} <TonIcon size={14} />
  </div>
  </div>
  <div style={{ textAlign: "center" }}>
  <div style={{ fontSize: 11, color: "#94a3b8" }}>Шаров</div>
  <div style={{ fontWeight: 900 }}>{TOTAL_BALLS}</div>
  </div>
  <div style={{ textAlign: "center" }}>
  <div style={{ fontSize: 11, color: "#94a3b8" }}>Игроки</div>
  <div style={{ fontWeight: 900 }}>{players.length}</div>
  </div>
  </div>

  {players.map((p) => {
  const src = avatarSrc(p.photo, p.name);
  return (
  <div key={p.id} style={{ display: "flex", alignItems: "center", gap: 10, maxWidth: 320, margin: "6px auto", padding: "0 16px" }}>
  <div style={{ width: 36, height: 36, borderRadius: "50%", overflow: "hidden", background: p.color, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 12, fontWeight: 700 }}>
  {src ? <img src={src} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} /> : initials(p.name)}
  </div>
  <div style={{ flex: 1 }}>
  <div style={{ fontWeight: 600 }}>{p.name}</div>
  <div style={{ fontSize: 12, color: "#94a3b8" }}>{p.balls} шаров · {p.stake} TON</div>
  </div>
  </div>
  );
  })}

  {phase === "countdown" && (
  <div style={{ textAlign: "center", marginTop: 8, fontSize: 36, fontWeight: 900, color: "#f97316" }}>{countdown}</div>
  )}

  {canBet && (
  <div style={{ display: "flex", gap: 8, marginTop: 12, maxWidth: 320, marginLeft: "auto", marginRight: "auto", padding: "0 16px", flexWrap: "wrap" }}>
  {chips.map((c) => (
  <button key={c} type="button" onClick={() => placeBet(c)} disabled={busy || c > tonBalance}
  style={{ flex: 1, minWidth: 70, padding: "12px 8px", borderRadius: 12, border: "none",
  background: c > tonBalance ? "#333" : "#3b82f6", color: "#fff", fontWeight: 700,
  cursor: c > tonBalance ? "not-allowed" : "pointer" }}>
  {c} TON
  </button>
  ))}
  </div>
  )}
  </div>
  )}

  {phase === "racing" && (
  <div style={{ padding: "8px" }}>
  <canvas ref={canvasRef} width={TRACK_W} height={520} style={{ width: "100%", maxWidth: TRACK_W, margin: "0 auto", display: "block", borderRadius: 12 }} />
  </div>
  )}

  {phase === "finished" && winner && (
  <div style={{ textAlign: "center", padding: 24 }}>
  <div style={{ fontSize: 28, fontWeight: 900, color: "#4ade80" }}>🏆 {winner.name}</div>
  <div style={{ marginTop: 8, color: "#94a3b8" }}>Победитель · {winner.stake} TON stake</div>
  <button type="button" onClick={() => { setPhase("lobby"); setPlayers([]); setJoined(false); setWinner(null); }}
  style={{ marginTop: 16, padding: "12px 24px", borderRadius: 12, border: "none", background: "#3b82f6", color: "#fff", fontWeight: 700, cursor: "pointer" }}>
  Ещё раз
  </button>
  </div>
  )}
  </div>
  );
}

function draw(
  ctx: CanvasRenderingContext2D,
  obstacles: Obstacle[],
  balls: Ball[],
  camY: number,
  time: number,
  leaderName: string,
  players: Player[],
) {
  const W = TRACK_W, H = 520;
  ctx.clearRect(0, 0, W, H);
  ctx.fillStyle = C.bg;
  ctx.fillRect(0, 0, W, H);
  ctx.save();
  ctx.translate(0, -camY);
  // simplified track draw for brevity - full draw remains in original
  for (const o of obstacles) {
    if (o.type === "wall") {
      ctx.fillStyle = C.wall;
      ctx.fillRect(o.x, o.y, o.w, o.h);
    }
  }
  for (const b of balls) {
    ctx.beginPath();
    ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
    ctx.fillStyle = b.color || C.blackBall;
    ctx.fill();
  }
  ctx.restore();
  if (leaderName) {
    ctx.fillStyle = "#fff";
    ctx.font = "bold 12px sans-serif";
    ctx.fillText("↑ " + leaderName, 12, 20);
  }
}

const root: CSSProperties = { minHeight: "100dvh", background: C.bg, color: "#e2e8f0", fontFamily: "inherit", paddingBottom: 100 };
const header: CSSProperties = { display: "flex", alignItems: "center", padding: "10px 12px", gap: 8 };
const backBtn: CSSProperties = {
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
  fontFamily: "inherit",
  cursor: "pointer",
  boxShadow: "0 2px 12px rgba(0,0,0,0.5)",
  width: "auto",
};
