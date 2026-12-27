import { useLang } from "@/lib/LanguageContext";
import { tr } from "@/lib/tr";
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
  const { lang } = useLang();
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
  <button type="button" onClick={onClose} style={backBtn}>{tr(lang, '← Назад')}</button>
  <div style={{ width: 40, flexShrink: 0 }} aria-hidden />
  <div style={{ flex: 1, textAlign: "center" }}>
  <div style={{ fontWeight: 900, fontSize: 15 }}>Race</div>
  <div style={{ fontSize: 11, color: "#888" }}>
  {phase === "lobby" && tr(lang, 'Ожидание игроков')}
  {phase === "countdown" && `Старт через ${countdown}`}
  {phase === "racing" && `${finishedCount}/${TOTAL_BALLS}`}
  {phase === "finished" && tr(lang, 'Финиш')}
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
  <div style={{ fontSize: 11, color: "#94a3b8" }}>{tr(lang, 'Тотал')}</div>
  <div style={{ fontWeight: 900, display: "flex", alignItems: "center", gap: 4, justifyContent: "center" }}>
  {totalPot.toFixed(1)} <TonIcon size={14} />
  </div>
  </div>
  <div style={{ textAlign: "center" }}>
  <div style={{ fontSize: 11, color: "#94a3b8" }}>Шаров</div>
  <div style={{ fontWeight: 900 }}>{TOTAL_BALLS}</div>
  </div>
  <div style={{ textAlign: "center" }}>
  <div style={{ fontSize: 11, color: "#94a3b8" }}>{tr(lang, 'Игроки')}</div>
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
  {c} <TonIcon size={14} />
  </button>
  ))}
  </div>
  )}
  </div>
  )}

  {(phase === "racing" || phase === "finished") && (
  <div style={{ maxWidth: 380, margin: "0 auto", padding: "0 12px" }}>
  <canvas ref={canvasRef} width={TRACK_W} height={520}
  style={{ width: "100%", maxWidth: 380, display: "block", margin: "0 auto", background: "#e8eef2", borderRadius: 12 }} />
  <button type="button" onClick={() => { followLeader.current = !followLeader.current; }}
  style={{ display: "block", margin: "8px auto", background: "rgba(0,0,0,0.55)", color: "#fff", border: "none", borderRadius: 20, padding: "6px 12px", fontSize: 12, cursor: "pointer" }}>
  {followLeader.current ? tr(lang, '👁 За лидером') : tr(lang, '🖐 Вручную')}
  </button>
  </div>
  )}

  {phase === "finished" && winner && (
  <div style={{ textAlign: "center", marginTop: 16, paddingBottom: 40 }}>
  <div style={{ width: 72, height: 72, borderRadius: "50%", margin: "0 auto 8px", overflow: "hidden", background: winner.color }}>
  {avatarSrc(winner.photo, winner.name) ? (
  <img src={avatarSrc(winner.photo, winner.name)!} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
  ) : null}
  </div>
  <div style={{ fontSize: 18, fontWeight: 800 }}>{winner.name} выиграл!</div>
  <button type="button" onClick={() => {
  setPhase("lobby"); setPlayers([]); setJoined(false); setWinner(null); lobbyBallsRef.current = [];
  }} style={{ marginTop: 12, padding: "12px 24px", borderRadius: 12, border: "none", background: "#3b82f6", color: "#fff", fontWeight: 700, cursor: "pointer" }}>Ещё раз</button>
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

  // однотонный светлый фон как на видео
  ctx.fillStyle = "#e8eef2";
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = "rgba(120,140,160,0.18)";
  for (let y = Math.floor(viewY / 16) * 16; y < viewY + H + 20; y += 16) {
    for (let x = 8; x < W; x += 16) {
      ctx.beginPath();
      ctx.arc(x, y - viewY, 1.15, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.fillStyle = "#f4f7fa";
  ctx.fillRect(0, 0, 12, H);
  ctx.fillRect(W - 12, 0, 12, H);
  ctx.strokeStyle = "rgba(0,0,0,0.08)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(12, 0); ctx.lineTo(12, H);
  ctx.moveTo(W - 12, 0); ctx.lineTo(W - 12, H);
  ctx.stroke();

  for (const o of obstacles) {
  const sy = o.y - viewY;
  if (sy < -120 || sy > H + 120) continue;

  if (o.type === "boost") {
  const grd = ctx.createLinearGradient(o.x, sy, o.x, sy + o.h);
  grd.addColorStop(0, "rgba(74,222,128,0.15)");
  grd.addColorStop(1, "rgba(34,197,94,0.35)");
  ctx.fillStyle = grd;
  rr(ctx, o.x, sy, o.w, o.h, 8); ctx.fill();
  ctx.strokeStyle = "rgba(34,197,94,0.55)";
  ctx.lineWidth = 2;
  rr(ctx, o.x, sy, o.w, o.h, 8); ctx.stroke();
  ctx.fillStyle = "#22c55e";
  ctx.font = "bold 14px sans-serif"; ctx.textAlign = "center";
  ctx.fillText("↓", o.x + o.w / 2, sy + o.h / 2 + 5);
  ctx.textAlign = "start";
  } else if (o.type === "slow") {
  const grd = ctx.createLinearGradient(o.x, sy, o.x, sy + o.h);
  grd.addColorStop(0, "rgba(167,139,250,0.12)");
  grd.addColorStop(1, "rgba(139,92,246,0.28)");
  ctx.fillStyle = grd;
  rr(ctx, o.x, sy, o.w, o.h, 8); ctx.fill();
  ctx.strokeStyle = "rgba(139,92,246,0.45)";
  ctx.lineWidth = 2;
  rr(ctx, o.x, sy, o.w, o.h, 8); ctx.stroke();
  } else if (o.type === "gravity") {
  const g = o.gMult ?? 1;
  const col = g > 1.2 ? "251,146,60" : g < 0.8 ? "56,189,248" : "148,163,184";
  ctx.fillStyle = `rgba(${col},0.18)`;
  rr(ctx, o.x, sy, o.w, o.h, 6); ctx.fill();
  ctx.strokeStyle = `rgba(${col},0.4)`;
  ctx.lineWidth = 1.5;
  rr(ctx, o.x, sy, o.w, o.h, 6); ctx.stroke();
  } else if (o.type === "bumper") {
  const cx = o.x + o.w / 2;
  const top = sy - 1;
  const bot = sy + o.h + 3;
  ctx.fillStyle = "rgba(0,0,0,0.12)";
  ctx.beginPath();
  ctx.moveTo(cx + 1, top + 2);
  ctx.lineTo(o.x + o.w + 5, bot + 2);
  ctx.lineTo(o.x - 3, bot + 2);
  ctx.closePath(); ctx.fill();
  const gBump = ctx.createLinearGradient(cx, top, cx, bot);
  gBump.addColorStop(0, "#ffffff");
  gBump.addColorStop(1, "#dce3ea");
  ctx.fillStyle = gBump;
  ctx.beginPath();
  ctx.moveTo(cx, top);
  ctx.lineTo(o.x + o.w + 3, bot);
  ctx.lineTo(o.x - 3, bot);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = "rgba(0,0,0,0.12)";
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = "#f1f5f9";
  ctx.beginPath();
  ctx.arc(cx, sy + o.h * 0.55, Math.min(o.w, o.h) * 0.32, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "rgba(0,0,0,0.1)";
  ctx.lineWidth = 1;
  ctx.stroke();
  } else if (o.type === "platform") {
  const amp = 48;
  const px = o.x + Math.sin(time * (o.speed ?? 1) + (o.phase ?? 0)) * amp * (o.dir ?? 1);
  ctx.fillStyle = "rgba(0,0,0,0.1)";
  rr(ctx, px + 2, sy + 3, o.w, o.h + 2, 6); ctx.fill();
  const gPlat = ctx.createLinearGradient(px, sy, px, sy + o.h + 4);
  gPlat.addColorStop(0, "#94a3b8");
  gPlat.addColorStop(1, "#64748b");
  ctx.fillStyle = gPlat;
  rr(ctx, px, sy, o.w, o.h + 3, 6); ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,0.35)";
  rr(ctx, px + 3, sy + 2, o.w - 6, 4, 2); ctx.fill();
  } else if (o.type === "wall") {
  const ang = o.angle ?? 0;
  ctx.save(); ctx.translate(o.x, sy); ctx.rotate(ang);
  const gWall = ctx.createLinearGradient(0, -o.h / 2, 0, o.h / 2);
  gWall.addColorStop(0, "#f8fafc");
  gWall.addColorStop(1, "#cbd5e1");
  ctx.fillStyle = gWall;
  rr(ctx, -o.w / 2, -o.h / 2, o.w, o.h + 3, 5); ctx.fill();
  ctx.strokeStyle = "rgba(0,0,0,0.1)";
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.restore();
  } else if (o.type === "cannon") {
  const gCan = ctx.createLinearGradient(o.x, sy, o.x + o.w, sy);
  gCan.addColorStop(0, "#475569");
  gCan.addColorStop(1, "#1e293b");
  ctx.fillStyle = gCan;
  rr(ctx, o.x, sy, o.w, o.h, 5); ctx.fill();
  ctx.fillStyle = "#38bdf8";
  const nozzleX = o.side === "right" ? o.x - 10 : o.x + o.w;
  rr(ctx, nozzleX, sy + o.h * 0.22, 12, o.h * 0.56, 3); ctx.fill();
  } else if (o.type === "gate") {
  const period = o.period ?? 2;
  const openAmount = (Math.sin(time * ((Math.PI * 2) / period) + (o.phase ?? 0)) + 1) / 2;
  const gap = 28 + openAmount * (o.w ?? 56);
  const panelW = 90;
  const leftX = TRACK_W / 2 - gap / 2 - panelW;
  const rightX = TRACK_W / 2 + gap / 2;
  const drawPanel = (x: number) => {
    ctx.fillStyle = "rgba(0,0,0,0.15)";
    rr(ctx, x + 2, sy + 3, panelW, 22, 7); ctx.fill();
    const gGate = ctx.createLinearGradient(x, sy, x, sy + 22);
    gGate.addColorStop(0, "#f472b6");
    gGate.addColorStop(0.5, "#e8436a");
    gGate.addColorStop(1, "#db2777");
    ctx.fillStyle = gGate;
    rr(ctx, x, sy, panelW, 22, 7); ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,0.9)";
    rr(ctx, x + 14, sy + 8, panelW - 28, 6, 3); ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,0.25)";
    rr(ctx, x + 6, sy + 2, panelW - 12, 5, 3); ctx.fill();
  };
  drawPanel(leftX);
  drawPanel(rightX);
  } else if (o.type === "swing") {
  const ang = (o.angle ?? 0) + Math.sin(time * (o.speed ?? 1.4) + (o.phase ?? 0)) * 0.85;
  const hw = (o.w ?? 110) / 2;
  const isLeft = o.x < TRACK_W / 2;
  ctx.save(); ctx.translate(o.x, sy); ctx.rotate(ang);
  ctx.fillStyle = "rgba(0,0,0,0.12)";
  rr(ctx, -hw + 2, -6, hw * 2, 16, 5); ctx.fill();
  const gSw = ctx.createLinearGradient(0, -8, 0, 8);
  if (isLeft) {
    gSw.addColorStop(0, "#f87171");
    gSw.addColorStop(1, "#dc2626");
  } else {
    gSw.addColorStop(0, "#60a5fa");
    gSw.addColorStop(1, "#2563eb");
  }
  ctx.fillStyle = gSw;
  rr(ctx, -hw, -8, hw * 2, 16, 5); ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,0.3)";
  rr(ctx, -hw + 6, -6, hw * 2 - 12, 5, 3); ctx.fill();
  ctx.restore();
  } else if (o.type === "flipper") {
  const period = o.period ?? 2;
  const open = (Math.sin(time * ((Math.PI * 2) / period) + (o.phase ?? 0)) + 1) / 2;
  const armLen = 80;
  const gap = 16 + open * 72;
  const lx = TRACK_W / 2 - gap / 2 - armLen;
  const rx = TRACK_W / 2 + gap / 2;
  const drawArm = (x: number, tipOnRight: boolean) => {
    ctx.fillStyle = "rgba(0,0,0,0.12)";
    rr(ctx, x + 1, sy + 4, armLen - 14, 16, 7); ctx.fill();
    const gArm = ctx.createLinearGradient(x, sy, x, sy + 18);
    gArm.addColorStop(0, "#5eead4");
    gArm.addColorStop(0.5, "#2dd4bf");
    gArm.addColorStop(1, "#0d9488");
    ctx.fillStyle = gArm;
    rr(ctx, x, sy + 2, armLen - 14, 16, 7); ctx.fill();
    const tipX = tipOnRight ? x + armLen - 22 : x - 4;
    const gTip = ctx.createLinearGradient(tipX, sy, tipX, sy + 20);
    gTip.addColorStop(0, "#fde047");
    gTip.addColorStop(1, "#eab308");
    ctx.fillStyle = gTip;
    rr(ctx, tipX, sy, 22, 20, 6); ctx.fill();
    ctx.fillStyle = "#ca8a04";
    ctx.beginPath();
    ctx.arc(tipOnRight ? x + 8 : x + armLen - 22, sy + 10, 5, 0, Math.PI * 2);
    ctx.fill();
  };
  drawArm(lx, true);
  drawArm(rx + 14, false);
  }
  }

  const funnelTop = FINISH_Y - 120;
  const bowlBot = COLLECT_Y;
  const fy = (y: number) => y - viewY;

  ctx.fillStyle = "#c5d0d8";
  ctx.beginPath();
  ctx.moveTo(0, fy(funnelTop));
  ctx.lineTo(12, fy(funnelTop));
  ctx.lineTo(TRACK_W / 2 - 40, fy(FINISH_Y));
  ctx.lineTo(TRACK_W / 2 - 150, fy(bowlBot + 10));
  ctx.lineTo(0, fy(bowlBot + 10));
  ctx.closePath(); ctx.fill();
  ctx.beginPath();
  ctx.moveTo(W, fy(funnelTop));
  ctx.lineTo(W - 12, fy(funnelTop));
  ctx.lineTo(TRACK_W / 2 + 40, fy(FINISH_Y));
  ctx.lineTo(TRACK_W / 2 + 150, fy(bowlBot + 10));
  ctx.lineTo(W, fy(bowlBot + 10));
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = "rgba(0,0,0,0.12)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(12, fy(funnelTop));
  ctx.lineTo(TRACK_W / 2 - 40, fy(FINISH_Y));
  ctx.lineTo(TRACK_W / 2 - 150, fy(bowlBot + 10));
  ctx.moveTo(W - 12, fy(funnelTop));
  ctx.lineTo(TRACK_W / 2 + 40, fy(FINISH_Y));
  ctx.lineTo(TRACK_W / 2 + 150, fy(bowlBot + 10));
  ctx.stroke();

  const checkY = fy(FINISH_Y);
  if (checkY > -20 && checkY < H + 20) {
  for (let i = 0; i < 12; i++) {
  ctx.fillStyle = i % 2 === 0 ? C.checkLight : C.checkDark;
  ctx.fillRect(TRACK_W / 2 - 60 + i * 10, checkY - 6, 10, 12);
  }
  }

  const bowlY = fy(bowlBot);
  if (bowlY > -60 && bowlY < H + 120) {
  ctx.fillStyle = "#d0d8e0";
  ctx.beginPath();
  ctx.ellipse(TRACK_W / 2, bowlY, 140, 48, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#f5c542";
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.ellipse(TRACK_W / 2, bowlY - 4, 122, 38, 0, Math.PI * 0.08, Math.PI * 0.92);
  ctx.stroke();
  ctx.strokeStyle = "rgba(0,0,0,0.1)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(TRACK_W / 2, bowlY, 140, 48, 0, 0, Math.PI * 2);
  ctx.stroke();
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
  const url = avatarSrc(b.photo ?? p?.photo, p?.name);
  const img = getBallImg(url);
  if (img) {
  ctx.save();
  ctx.beginPath(); ctx.arc(sx, sy, b.r - 1.5, 0, Math.PI * 2); ctx.clip();
  ctx.drawImage(img, sx - b.r + 1.5, sy - b.r + 1.5, (b.r - 1.5) * 2, (b.r - 1.5) * 2);
  ctx.restore();
  } else if (p) {
  ctx.fillStyle = "rgba(255,255,255,0.95)";
  ctx.font = `bold ${Math.max(9, b.r * 0.95)}px sans-serif`;
  ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.fillText(initials(p.name), sx, sy + 0.5);
  ctx.textAlign = "start"; ctx.textBaseline = "alphabetic";
  }
  ctx.strokeStyle = b.color; ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.arc(sx, sy, b.r - 0.5, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = "rgba(0,0,0,0.3)"; ctx.lineWidth = 1;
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

const root: CSSProperties = { minHeight: "100%", background: C.bg, color: "#f1f5f9", fontFamily: "Inter, system-ui, sans-serif", paddingBottom: 120 };
const header: CSSProperties = { display: "flex", alignItems: "center", padding: "10px 12px", gap: 8 };
const backBtn: CSSProperties = {
  position: "fixed",
  top: 10,
  left: 10,
  zIndex: 210,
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
};
