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
const COUNTDOWN_MAX = 20;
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
  const botStake = prev[0]?.stake || 0.5;
  const bot: PlayerInput = { id: "bot-1", name: "GreyGem", stake: botStake, color: playerColor(1), photo: null };
  const list = [...prev.map((p) => ({ id: p.id, name: p.name, stake: p.stake, color: p.color, photo: p.photo })), bot];
  const { counts } = allocateBalls(list);
  return list.map((p) => ({ ...p, balls: counts[p.id] ?? 0 }));
  });
  }, 1500);
  return () => clearTimeout(t);
  }, [phase, players.length]);

  useEffect(() => {
  if (phase === "lobby" && players.length >= LOBBY_NEED) {
  const sec = COUNTDOWN_MIN + Math.floor(Math.random() * (COUNTDOWN_MAX - COUNTDOWN_MIN + 1));
  setPhase("countdown");
  setCountdown(sec);
  }
  }, [phase, players.length]);

  useEffect(() => {
  if (phase !== "countdown") return;
  if (countdown <= 0) { startRace(); return; }
  const t = setTimeout(() => setCountdown((c) => c - 1), 1000);
  return () => clearTimeout(t);
  }, [phase, countdown]);

  // Lobby balls: gravity down, bounce walls, settle at bottom
  useEffect(() => {
  if (phase !== "lobby" && phase !== "countdown") return;
  const canvas = lobbyCanvasRef.current;
  if (!canvas) return;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const W = 280, H = 280, CX = 140, CY = 140, R = 118;
  canvas.width = W; canvas.height = H;

  // init / recolor lobby balls
  const needInit = lobbyBallsRef.current.length !== TOTAL_BALLS;
  if (needInit) {
  const lbs = [];
  for (let i = 0; i < TOTAL_BALLS; i++) {
  const a = (i / TOTAL_BALLS) * Math.PI * 2;
  lbs.push({
  x: CX + Math.cos(a) * 20 + (Math.random() - 0.5) * 30,
  y: CY + 30 + Math.random() * 40,
  vx: (Math.random() - 0.5) * 40,
  vy: Math.random() * 20,
  color: `hsl(${(i * 37) % 360} 70% 60%)`,
  r: 9.5,
  });
  }
  lobbyBallsRef.current = lbs;
  }

  // recolor by players
  if (players.length > 0) {
  const inputs = players.map((p) => ({ id: p.id, name: p.name, stake: p.stake, color: p.color, photo: p.photo }));
  const { counts, split } = allocateBalls(inputs);
  let idx = 0;
  const order: { color: string; color2?: string }[] = [];
  for (const p of players) {
  const n = counts[p.id] ?? 0;
  for (let i = 0; i < n; i++) order.push({ color: p.color });
  }
  if (split) {
  const ca = players.find((x) => x.id === split.a)?.color || "#888";
  const cb = players.find((x) => x.id === split.b)?.color || "#666";
  order.push({ color: ca, color2: cb });
  }
  while (order.length < TOTAL_BALLS) order.push({ color: players[0]?.color || "#888" });
  for (let i = 0; i < TOTAL_BALLS; i++) {
  lobbyBallsRef.current[i].color = order[i].color;
  lobbyBallsRef.current[i].color2 = order[i].color2;
  }
  }

  const tick = () => {
  const lbs = lobbyBallsRef.current;
  for (const b of lbs) {
  b.vy += 280 * 0.016;
  b.vx *= 0.992; b.vy *= 0.992;
  b.x += b.vx * 0.016; b.y += b.vy * 0.016;
  const dx = b.x - CX, dy = b.y - CY;
  const d = Math.hypot(dx, dy);
  if (d + b.r > R - 2) {
  const nx = dx / (d || 1), ny = dy / (d || 1);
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
  const g = ctx.createRadialGradient(CX, CY, 8, CX, CY, R);
  g.addColorStop(0, "#8a9aa6"); g.addColorStop(1, "#5a6a76");
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(CX, CY, R, 0, Math.PI * 2); ctx.fill();
  for (const b of lbs) {
  if (b.color2) {
  const grd = ctx.createLinearGradient(b.x - b.r, b.y, b.x + b.r, b.y);
  grd.addColorStop(0, b.color); grd.addColorStop(0.5, b.color);
  grd.addColorStop(0.5, b.color2); grd.addColorStop(1, b.color2);
  ctx.fillStyle = grd;
  } else ctx.fillStyle = b.color;
  ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,0.35)";
  ctx.beginPath(); ctx.ellipse(b.x - 2, b.y - 2.5, 2.2, 1.3, -0.4, 0, Math.PI * 2); ctx.fill();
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
  const s = seedRef.current || `race-${players.map((p) => `${p.id}:${p.stake}`).join("|")}-${Date.now().toString(36)}`;
  seedRef.current = s;
  for (const p of players) {
  const url = avatarSrc(p.photo, p.name);
  if (url) getBallImg(url);
  }
  trackRef.current = generateTrack(s);
  ballsRef.current = createBalls(players, s);
  setFinishedCount(0);
  timeRef.current = 0;
  accumRef.current = 0;
  cameraY.current = 0;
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
  let done = false;

  const tick = (now: number) => {
  const frameDt = Math.min(0.05, (now - last) / 1000);
  last = now;
  accumRef.current += frameDt;
  const track = trackRef.current;
  if (!track) return;

  while (accumRef.current >= FIXED_DT) {
  timeRef.current += FIXED_DT;
  const res = stepPhysics(ballsRef.current, track.obstacles, timeRef.current, FIXED_DT);
  ballsRef.current = res.balls;
  if (res.firstFinishId && res.firstBall && !done) {
  done = true;
  let w = players.find((p) => p.id === res.firstFinishId) || null;
  if (res.firstBall.isSplit && res.firstBall.owners.length >= 2) {
  const pick = pickSplitWinner(seedRef.current, res.firstBall.owners);
  w = players.find((p) => p.id === pick) || w;
  }
  setTimeout(() => { setWinner(w); setPhase("finished"); }, 900);
  }
  accumRef.current -= FIXED_DT;
  }

  setFinishedCount(ballsRef.current.filter((b) => b.finished).length);
  let bestY = -1, bestPid = "";
  for (const b of ballsRef.current) {
  if (b.y > bestY) { bestY = b.y; bestPid = b.playerId; }
  }
  leaderNameRef.current = players.find((p) => p.id === bestPid)?.name || "";
  if (followLeader.current) {
  cameraY.current += (Math.max(0, bestY - 220) - cameraY.current) * 0.14;
  }
  draw(ctx, track.obstacles, ballsRef.current, cameraY.current, timeRef.current, leaderNameRef.current, players);
  rafRef.current = requestAnimationFrame(tick);
  };
  rafRef.current = requestAnimationFrame(tick);
  return () => cancelAnimationFrame(rafRef.current);
  }, [phase, players]);

  const totalPot = players.reduce((s, p) => s + p.stake, 0);
  const canBet = !joined && phase === "lobby";

  return (
  <div style={root}>
  <style>{`@keyframes raceRingSpin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }`}</style>
  <div style={header}>
  <button type="button" onClick={onClose} style={backBtn}>←</button>
  <div style={{ flex: 1, textAlign: "center" }}>
  <div style={{ fontWeight: 900, fontSize: 15 }}>Race</div>
  <div style={{ fontSize: 11, color: "#888" }}>
  {phase === "lobby" && "Ожидание игроков"}
  {phase === "countdown" && `Старт через ${countdown}с`}
  {phase === "racing" && `${finishedCount}/${TOTAL_BALLS}`}
  {phase === "finished" && "Финиш"}
  </div>
  </div>
  <div style={{ width: 36 }} />
  </div>

  {(phase === "lobby" || phase === "countdown") && (
  <div style={{ display: "flex", flexDirection: "column", alignItems: "center", padding: "8px 12px" }}>
  <div style={{ position: "relative", width: 280, height: 280 }}>
  <div style={{
  position: "absolute", inset: 0, borderRadius: "50%",
  border: "10px solid #e8eef2",
  boxShadow: "0 0 0 3px #b0bec5, inset 0 0 20px rgba(0,0,0,0.15)",
  animation: "raceRingSpin 14s linear infinite",
  pointerEvents: "none",
  }}
  />
  <canvas ref={lobbyCanvasRef} width={280} height={280} style={{ borderRadius: "50%" }} />
  {phase === "countdown" && (
  <div style={{
  position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center",
  fontSize: 56, fontWeight: 900, color: "#fff", textShadow: "0 2px 12px #000",
  }}>{countdown}</div>
  )}
  </div>
  <div style={{ display: "flex", gap: 16, marginTop: 12, fontSize: 13, color: "#cbd5e1" }}>
  <span>Тотал: <b style={{ color: "#fff" }}>{totalPot.toFixed(2)}</b> TON</span>
  <span>Шаров: <b style={{ color: "#fff" }}>30</b></span>
  <span>Игроки: <b style={{ color: "#fff" }}>{players.length}</b></span>
  </div>
  <div style={{ width: "100%", maxWidth: 340, marginTop: 10 }}>
  {players.map((p) => {
  const src = avatarSrc(p.photo, p.name);
  return (
  <div key={p.id} style={{ display: "flex", alignItems: "center", gap: 10, padding: "8px 0", borderBottom: "1px solid #222" }}>
  <div style={{ width: 36, height: 36, borderRadius: "50%", background: p.color, overflow: "hidden", flexShrink: 0 }}>
  {src ? <img src={src} alt="" width={36} height={36} style={{ objectFit: "cover" }} onError={(e) => { (e.target as HTMLImageElement).style.display = "none"; }} /> : (
  <div style={{ width: 36, height: 36, display: "grid", placeItems: "center", fontWeight: 800, fontSize: 12 }}>{initials(p.name)}</div>
  )}
  </div>
  <div style={{ flex: 1 }}>
  <div style={{ fontWeight: 700 }}>{p.name}</div>
  <div style={{ fontSize: 12, color: "#94a3b8" }}>{p.stake} TON · Шаров: {p.balls}</div>
  </div>
  <div style={{ width: 10, height: 10, borderRadius: "50%", background: p.color }} />
  </div>
  );
  })}
  </div>
  </div>
  )}

  {(phase === "racing" || phase === "finished") && (
  <div style={{ position: "relative" }}>
  <canvas ref={canvasRef} width={TRACK_W} height={520} style={{ width: "100%", maxWidth: 360, display: "block", margin: "0 auto", background: C.trackGray }} />
  <button type="button" onClick={() => { followLeader.current = !followLeader.current; }}
  style={{ position: "absolute", right: 12, bottom: 12, background: "#1e293b", color: "#fff", border: "none", borderRadius: 8, padding: "6px 10px", fontSize: 12, cursor: "pointer" }}>
  За лидером
  </button>
  </div>
  )}

  {phase === "finished" && winner && (
  <div style={{ textAlign: "center", padding: 20 }}>
  <div style={{ fontSize: 22, fontWeight: 900 }}>Победитель</div>
  <div style={{ fontSize: 18, marginTop: 6 }}>{winner.name}</div>
  <div style={{ color: "#94a3b8", marginTop: 4 }}>+{totalPot.toFixed(2)} TON</div>
  <button type="button" onClick={() => { setPhase("lobby"); setPlayers([]); setJoined(false); setWinner(null); seedRef.current = ""; }}
  style={{ marginTop: 16, background: "#3b82f6", color: "#fff", border: "none", borderRadius: 12, padding: "12px 28px", fontWeight: 800, cursor: "pointer" }}>
  Ещё раз
  </button>
  </div>
  )}

  {canBet && (
  <div style={{ position: "fixed", left: 0, right: 0, bottom: 0, background: "#121214", borderTop: "1px solid #222", padding: "12px 14px 20px" }}>
  <div style={{ display: "flex", gap: 8, marginBottom: 10 }}>
  <button type="button" onClick={() => setBetMode("gift")} style={{ flex: 1, padding: 10, borderRadius: 10, border: "none", background: betMode === "gift" ? "#334155" : "#1e1e22", color: "#fff", fontWeight: 700 }}>🎁 Gift</button>
  <button type="button" onClick={() => setBetMode("ton")} style={{ flex: 1, padding: 10, borderRadius: 10, border: "none", background: betMode === "ton" ? "#334155" : "#1e1e22", color: "#fff", fontWeight: 700 }}>TON</button>
  </div>
  <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
  {chips.map((c) => (
  <button key={c} type="button" disabled={busy || c > tonBalance} onClick={() => placeBet(c)}
  style={{ flex: 1, minWidth: 70, padding: "12px 8px", borderRadius: 12, border: "none", background: "#1e293b", color: "#fff", fontWeight: 800, cursor: "pointer", opacity: c > tonBalance ? 0.4 : 1 }}>
  {c} <TonIcon size={14} />
  </button>
  ))}
  <button type="button" disabled={busy || tonBalance < MIN_STAKE} onClick={() => placeBet(Math.max(MIN_STAKE, Math.floor(tonBalance * 100) / 100))}
  style={{ flex: 1.2, padding: "12px 8px", borderRadius: 12, border: "none", background: "#7c3aed", color: "#fff", fontWeight: 900, cursor: "pointer" }}>
  Ва-банк
  </button>
  </div>
  </div>
  )}
  </div>
  );
}

function draw(
  ctx: CanvasRenderingContext2D,
  obstacles: Obstacle[],
  balls: Ball[],
  viewY: number,
  time: number,
  leaderName: string,
  players: Player[],
) {
  const W = TRACK_W, H = 520;
  ctx.clearRect(0, 0, W, H);

  // track background bands
  for (let y = 0; y < TRACK_H_SAFE; y += 120) {
  const sy = y - viewY;
  if (sy > H || sy + 120 < 0) continue;
  const t = (y / 1800);
  ctx.fillStyle = t < 0.35 ? C.trackGreen : t < 0.7 ? C.trackGray : C.trackTeal;
  ctx.fillRect(0, sy, W, 122);
  }
  // dots
  ctx.fillStyle = "rgba(255,255,255,0.12)";
  for (let y = 0; y < 1800; y += 28) {
  for (let x = 12; x < W; x += 28) {
  const sy = y - viewY;
  if (sy < -10 || sy > H + 10) continue;
  ctx.beginPath(); ctx.arc(x, sy, 1.4, 0, Math.PI * 2); ctx.fill();
  }
  }
  // walls
  ctx.fillStyle = C.wall;
  ctx.fillRect(0, 0 - viewY, 10, 1800);
  ctx.fillRect(W - 10, 0 - viewY, 10, 1800);

  for (const o of obstacles) {
  let ox = o.x;
  if (o.type === "platform") {
  const amp = 42;
  ox = o.x + Math.sin(time * (o.speed ?? 1) + (o.phase ?? 0)) * amp * (o.dir ?? 1);
  }
  const sy = o.y - viewY;
  if (sy < -80 || sy > H + 80) continue;

  if (o.type === "bumper") {
  ctx.fillStyle = C.bumper;
  ctx.beginPath();
  ctx.moveTo(ox, sy + o.h);
  ctx.lineTo(ox + o.w / 2, sy);
  ctx.lineTo(ox + o.w, sy + o.h);
  ctx.closePath(); ctx.fill();
  } else if (o.type === "gate") {
  const open = (Math.sin(time * (2 * Math.PI / (o.period ?? 2)) + (o.phase ?? 0)) + 1) / 2;
  const gap = 18 + open * 40;
  ctx.fillStyle = C.gate;
  rr(ctx, 10, sy, ox - gap / 2 - 10, o.h, 4); ctx.fill();
  rr(ctx, ox + gap / 2, sy, W - 10 - (ox + gap / 2), o.h, 4); ctx.fill();
  ctx.fillStyle = C.gateLine;
  ctx.fillRect(10, sy + o.h / 2 - 1.5, ox - gap / 2 - 10, 3);
  ctx.fillRect(ox + gap / 2, sy + o.h / 2 - 1.5, W - 10 - (ox + gap / 2), 3);
  } else if (o.type === "flipper") {
  const ang = Math.sin(time * (2 * Math.PI / (o.period ?? 2)) + (o.phase ?? 0)) * 0.55;
  ctx.save();
  ctx.translate(ox, sy + o.h / 2);
  ctx.rotate(ang);
  ctx.fillStyle = C.flipperHinge;
  ctx.beginPath(); ctx.arc(0, 0, 8, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = C.flipper;
  rr(ctx, -o.w / 2, -7, o.w / 2 - 4, 14, 5); ctx.fill();
  rr(ctx, 4, -7, o.w / 2 - 4, 14, 5); ctx.fill();
  ctx.fillStyle = C.flipperTip;
  ctx.fillRect(-o.w / 2, -7, 12, 14);
  ctx.fillRect(o.w / 2 - 12, -7, 12, 14);
  ctx.restore();
  } else if (o.type === "platform") {
  ctx.fillStyle = C.platform;
  rr(ctx, ox, sy, o.w, o.h, 4); ctx.fill();
  } else if (o.type === "boost") {
  ctx.fillStyle = "rgba(74,222,128,0.35)";
  rr(ctx, o.x, sy, o.w, o.h, 6); ctx.fill();
  ctx.fillStyle = C.boost; ctx.font = "bold 14px sans-serif"; ctx.textAlign = "center";
  ctx.fillText("▲", o.x + o.w / 2, sy + o.h / 2 + 5);
  } else if (o.type === "slow") {
  ctx.fillStyle = "rgba(248,113,113,0.3)";
  rr(ctx, o.x, sy, o.w, o.h, 6); ctx.fill();
  ctx.fillStyle = "#f87171"; ctx.font = "bold 14px sans-serif"; ctx.textAlign = "center";
  ctx.fillText("▼", o.x + o.w / 2, sy + o.h / 2 + 5);
  } else if (o.type === "gravity") {
  const col = (o.gMult ?? 1) > 1.2 ? "rgba(56,189,248,0.25)" : (o.gMult ?? 1) < 0.7 ? "rgba(167,139,250,0.25)" : "rgba(148,163,184,0.2)";
  ctx.fillStyle = col;
  rr(ctx, o.x, sy, o.w, o.h, 4); ctx.fill();
  } else if (o.type === "wall") {
  ctx.save();
  ctx.translate(o.x + o.w / 2, sy + o.h / 2);
  ctx.rotate(o.angle ?? 0);
  ctx.fillStyle = C.wall;
  rr(ctx, -o.w / 2, -o.h / 2, o.w, o.h, 3); ctx.fill();
  ctx.restore();
  } else if (o.type === "cannon") {
  ctx.fillStyle = "#475569";
  rr(ctx, o.x, sy, o.w, o.h, 3); ctx.fill();
  } else if (o.type === "swing") {
  const ang = (o.angle ?? 0) + Math.sin(time * (o.speed ?? 1) + (o.phase ?? 0)) * 0.4;
  ctx.save();
  ctx.translate(o.x, sy);
  ctx.rotate(ang);
  ctx.fillStyle = o.x < TRACK_W / 2 ? C.barrierRed : C.barrierBlue;
  rr(ctx, -o.w / 2, -o.h / 2, o.w, o.h, 4); ctx.fill();
  ctx.restore();
  }
  }

  // Funnel → tube → open bowl
  const funnelTop = FINISH_Y - 100;
  const tubeTop = FINISH_Y;
  const tubeBot = FINISH_Y + 80;
  const bowlBot = COLLECT_Y;
  const fy = (y: number) => y - viewY;

  ctx.fillStyle = "#2c3a4a";
  ctx.beginPath();
  ctx.moveTo(0, fy(funnelTop));
  ctx.lineTo(10, fy(funnelTop));
  ctx.lineTo(TRACK_W / 2 - 26, fy(tubeTop));
  ctx.lineTo(TRACK_W / 2 - 26, fy(tubeBot));
  ctx.lineTo(TRACK_W / 2 - 144, fy(bowlBot + 8));
  ctx.lineTo(0, fy(bowlBot + 8));
  ctx.closePath(); ctx.fill();
  ctx.beginPath();
  ctx.moveTo(W, fy(funnelTop));
  ctx.lineTo(W - 10, fy(funnelTop));
  ctx.lineTo(TRACK_W / 2 + 26, fy(tubeTop));
  ctx.lineTo(TRACK_W / 2 + 26, fy(tubeBot));
  ctx.lineTo(TRACK_W / 2 + 144, fy(bowlBot + 8));
  ctx.lineTo(W, fy(bowlBot + 8));
  ctx.closePath(); ctx.fill();

  ctx.strokeStyle = "rgba(255,255,255,0.18)";
  ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.moveTo(TRACK_W / 2 - 26, fy(tubeTop)); ctx.lineTo(TRACK_W / 2 - 26, fy(tubeBot)); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(TRACK_W / 2 + 26, fy(tubeTop)); ctx.lineTo(TRACK_W / 2 + 26, fy(tubeBot)); ctx.stroke();

  const checkY = fy(FINISH_Y);
  if (checkY > -20 && checkY < H + 20) {
  for (let i = 0; i < 10; i++) {
  ctx.fillStyle = i % 2 === 0 ? C.checkLight : C.checkDark;
  ctx.fillRect(TRACK_W / 2 - 55 + i * 11, checkY - 5, 11, 11);
  }
  }

  const bowlY = fy(bowlBot);
  if (bowlY > -50 && bowlY < H + 100) {
  ctx.fillStyle = "#1a2433";
  ctx.beginPath(); ctx.ellipse(TRACK_W / 2, bowlY, 130, 42, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = "rgba(255,255,255,0.14)"; ctx.lineWidth = 2; ctx.stroke();
  }

  let leaderBall: Ball | null = null;
  let bestY = -1;
  for (const b of balls) {
  if (b.y > bestY) { bestY = b.y; leaderBall = b; }
  }

  for (const b of balls) {
  const sx = b.x, sy = b.y - viewY;
  if (sy < -30 || sy > H + 30) continue;
  if (b.isSplit && b.color2) {
  const grd = ctx.createLinearGradient(sx - b.r, sy, sx + b.r, sy);
  grd.addColorStop(0, b.color); grd.addColorStop(0.5, b.color);
  grd.addColorStop(0.5, b.color2); grd.addColorStop(1, b.color2);
  ctx.fillStyle = grd;
  } else ctx.fillStyle = b.color;
  ctx.beginPath(); ctx.arc(sx, sy, b.r, 0, Math.PI * 2); ctx.fill();

  const p = players.find((pl) => pl.id === b.playerId);
  const url = avatarSrc(p?.photo, p?.name);
  const img = getBallImg(url);
  if (img) {
  ctx.save();
  ctx.beginPath(); ctx.arc(sx, sy, b.r - 1.2, 0, Math.PI * 2); ctx.clip();
  ctx.drawImage(img, sx - b.r + 1.2, sy - b.r + 1.2, (b.r - 1.2) * 2, (b.r - 1.2) * 2);
  ctx.restore();
  } else if (p) {
  ctx.fillStyle = "rgba(255,255,255,0.9)";
  ctx.font = `bold ${Math.max(8, b.r * 0.95)}px sans-serif`;
  ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.fillText(initials(p.name), sx, sy + 0.5);
  ctx.textAlign = "start"; ctx.textBaseline = "alphabetic";
  }
  ctx.strokeStyle = "rgba(0,0,0,0.25)"; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.arc(sx, sy, b.r, 0, Math.PI * 2); ctx.stroke();
  }

  if (leaderBall && leaderName) {
  const sx = leaderBall.x, sy = leaderBall.y - viewY;
  if (sy > 20 && sy < H - 20) {
  ctx.fillStyle = "#ef4444";
  ctx.font = "bold 14px sans-serif"; ctx.textAlign = "center";
  ctx.fillText("▼", sx - 8, sy - leaderBall.r - 10);
  ctx.fillText("▼", sx + 8, sy - leaderBall.r - 10);
  ctx.fillStyle = "#fff";
  ctx.font = "bold 12px sans-serif";
  ctx.fillText(leaderName, sx, sy - leaderBall.r - 22);
  ctx.textAlign = "start";
  }
  }
}

const TRACK_H_SAFE = 1800;
const root: CSSProperties = { minHeight: "100%", background: C.bg, color: "#f1f5f9", fontFamily: "Inter, system-ui, sans-serif", paddingBottom: 120 };
const header: CSSProperties = { display: "flex", alignItems: "center", padding: "10px 12px", gap: 8 };
const backBtn: CSSProperties = { background: "none", border: "none", color: "#fff", fontSize: 20, cursor: "pointer", width: 36 };
