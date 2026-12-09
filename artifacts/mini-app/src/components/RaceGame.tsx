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

  // Бот подключается только если за 10 сек никто не присоединился. Ставка бота 0.1–5 TON.
  useEffect(() => {
  if (phase !== "lobby" || players.length !== 1) return;
  const t = setTimeout(() => {
  setPlayers((prev) => {
  if (prev.length >= 2) return prev;
  const botStake = Math.round((0.1 + Math.random() * 4.9) * 100) / 100; // 0.1 … 5.0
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
  }, 10000); // 10 секунд ждать реального игрока
  return () => clearTimeout(t);
  }, [phase, players.length]);

  useEffect(() => {
  if (phase === "lobby" && players.length >= LOBBY_NEED) {
  // Deterministic countdown from player ids so all clients get same value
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

  // Lobby balls: gravity to bottom, bounce walls, always moving
  useEffect(() => {
  if (phase !== "lobby" && phase !== "countdown") {
  cancelAnimationFrame(lobbyRafRef.current);
  return;
  }
  const canvas = lobbyCanvasRef.current;
  if (!canvas) return;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const W = 240, H = 240, CX = 120, CY = 120, R = 100;

  if (lobbyBallsRef.current.length === 0) {
  const colors = ["#a78bfa","#f472b6","#34d399","#fbbf24","#38bdf8","#fb923c","#e879f9","#4ade80","#f87171","#22d3ee","#c084fc","#2dd4bf"];
  for (let i = 0; i < TOTAL_BALLS; i++) {
  lobbyBallsRef.current.push({
  x: CX + (Math.random() - 0.5) * 80,
  y: CY + 10 + Math.random() * 40,
  vx: (Math.random() - 0.5) * 1.2,
  vy: Math.random() * 0.8,
  color: colors[i % colors.length],
  r: 9.5,
  });
  }
  }

  // color by stakes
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

  // фон как на видео — светло-серый с точками
  ctx.fillStyle = "#c8d2d8";
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = "rgba(100,120,140,0.25)";
  for (let px = 8; px < W; px += 14) {
  for (let py = 8; py < H; py += 14) {
  ctx.beginPath();
  ctx.arc(px, py, 1.1, 0, Math.PI * 2);
  ctx.fill();
  }
  }

  // белое кольцо (толстое, как на видео)
  const ringOuter = R + 10;
  const ringInner = R - 6;
  ctx.beginPath();
  ctx.arc(CX, CY, ringOuter, 0, Math.PI * 2);
  ctx.arc(CX, CY, ringInner, 0, Math.PI * 2, true);
  ctx.fillStyle = "#f0f4f7";
  ctx.fill();
  // лёгкая тень/обводка кольца
  ctx.strokeStyle = "rgba(0,0,0,0.12)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(CX, CY, ringOuter, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(CX, CY, ringInner, 0, Math.PI * 2);
  ctx.stroke();

  // цветные точки по ободу (как на видео)
  const dotColors = ["#ef4444","#3b82f6","#22c55e","#eab308","#a855f7","#f97316","#06b6d4","#ec4899"];
  for (let i = 0; i < 12; i++) {
  const a = (i / 12) * Math.PI * 2 - Math.PI / 2;
  const dx = Math.cos(a) * (R + 2);
  const dy = Math.sin(a) * (R + 2);
  ctx.beginPath();
  ctx.arc(CX + dx, CY + dy, 4.5, 0, Math.PI * 2);
  ctx.fillStyle = dotColors[i % dotColors.length];
  ctx.fill();
  ctx.strokeStyle = "rgba(255,255,255,0.7)";
  ctx.lineWidth = 1;
  ctx.stroke();
  }

  // шары (с аватарками если есть)
  for (let i = 0; i < lbs.length; i++) {
  const b = lbs[i];
  // цветной диск
  if (b.color2) {
  const grd = ctx.createLinearGradient(b.x - b.r, b.y, b.x + b.r, b.y);
  grd.addColorStop(0, b.color); grd.addColorStop(0.5, b.color);
  grd.addColorStop(0.5, b.color2); grd.addColorStop(1, b.color2);
  ctx.fillStyle = grd;
  } else ctx.fillStyle = b.color;
  ctx.beginPath();
  ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
  ctx.fill();

  // аватар игрока (если уже есть ставка)
  let drewAvatar = false;
  if (players.length > 0) {
  const p = players[i % players.length];
  const url = avatarSrc(p.photo, p.name);
  const img = getBallImg(url);
  if (img) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(b.x, b.y, b.r - 1.2, 0, Math.PI * 2);
  ctx.clip();
  ctx.drawImage(img, b.x - b.r + 1.2, b.y - b.r + 1.2, (b.r - 1.2) * 2, (b.r - 1.2) * 2);
  ctx.restore();
  drewAvatar = true;
  } else if (p) {
  ctx.fillStyle = "rgba(255,255,255,0.92)";
  ctx.font = `bold ${Math.max(8, b.r * 0.9)}px sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(initials(p.name), b.x, b.y + 0.5);
  ctx.textAlign = "start";
  ctx.textBaseline = "alphabetic";
  drewAvatar = true;
  }
  }
  if (!drewAvatar) {
  // блик если нет аватара
  ctx.fillStyle = "rgba(255,255,255,0.35)";
  ctx.beginPath();
  ctx.ellipse(b.x - 2, b.y - 2.5, 2.2, 1.3, -0.4, 0, Math.PI * 2);
  ctx.fill();
  }

  // цветное кольцо
  ctx.strokeStyle = b.color;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(b.x, b.y, b.r - 0.5, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = "rgba(0,0,0,0.25)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
  ctx.stroke();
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
  const H = 420;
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
  if (w) {
  setTimeout(() => { setWinner(w); setPhase("finished"); }, 900);
  }
  }
  const fin = ballsRef.current.filter((b) => b.finished).length;
  if (fin !== finishedCount) setFinishedCount(fin);
  }
  accumRef.current -= FIXED_DT;
  }
  // camera follow
  let targetY = 0;
  if (followLeader.current) {
  let best = -1;
  let leader: Ball | null = null;
  for (const b of ballsRef.current) {
  if (b.y > best) { best = b.y; leader = b; }
  }
  if (leader) {
  targetY = Math.max(0, leader.y - H * 0.35);
  const p = players.find((pl) => pl.id === leader!.playerId);
  leaderNameRef.current = p?.name || "";
  }
  }
  cameraY.current += (targetY - cameraY.current) * 0.12;
  draw(ctx, canvas.width / (window.devicePixelRatio || 1), H, ballsRef.current, trackRef.current, cameraY.current, players, leaderNameRef.current, followLeader.current);
  rafRef.current = requestAnimationFrame(tick);
  };
  rafRef.current = requestAnimationFrame(tick);
  return () => cancelAnimationFrame(rafRef.current);
  }, [phase, players, winner, finishedCount]);

  const canBet = !joined && phase === "lobby";

  return (
  <div style={root}>
  <div style={header}>
  <button type="button" onClick={onClose} style={backBtn}>←</button>
  <div style={{ flex: 1, fontWeight: 700, fontSize: 16 }}>Ball Race</div>
  </div>

  <div style={{ textAlign: "center", margin: "8px 0", fontSize: 14, color: "#94a3b8" }}>
  {phase === "lobby" && "Ожидание игроков"}
  {phase === "countdown" && `Старт через ${countdown}`}
  {phase === "racing" && "Гонка!"}
  {phase === "finished" && winner && `Победитель: ${winner.name}`}
  </div>

  {(phase === "lobby" || phase === "countdown") && (
  <div style={{ display: "flex", justifyContent: "center", margin: "12px 0" }}>
  <div style={{ width: 240, height: 240, borderRadius: 16, overflow: "hidden", background: "#1a1a1e" }}>
  <canvas ref={lobbyCanvasRef} width={240} height={240} style={{ width: 236, height: 236 }} />
  </div>
  </div>
  )}

  {phase === "racing" || phase === "finished" ? (
  <div style={{ position: "relative", margin: "0 auto", width: 300, height: 420, borderRadius: 12, overflow: "hidden", background: "#0e0e10" }}>
  <canvas ref={canvasRef} width={300 * (typeof window !== "undefined" ? window.devicePixelRatio || 1 : 1)} height={420 * (typeof window !== "undefined" ? window.devicePixelRatio || 1 : 1)} style={{ width: 300, height: 420 }} />
  <button type="button" onClick={() => { followLeader.current = !followLeader.current; }} style={{ position: "absolute", left: 8, bottom: 8, background: "rgba(0,0,0,0.55)", color: "#fff", border: "none", borderRadius: 20, padding: "6px 12px", fontSize: 12, cursor: "pointer" }}>
  {followLeader.current ? "👁 За лидером" : "🖐 Вручную"}
  </button>
  </div>
  ) : null}

  <div style={{ padding: "12px 16px" }}>
  <div style={{ fontSize: 13, color: "#94a3b8", marginBottom: 8 }}>Игроки · {players.length}</div>
  {players.map((p) => {
  const src = avatarSrc(p.photo, p.name);
  return (
  <div key={p.id} style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 8 }}>
  <div style={{ width: 32, height: 32, borderRadius: "50%", overflow: "hidden", background: p.color, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 11, fontWeight: 700 }}>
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
  <div style={{ textAlign: "center", marginTop: 12, fontSize: 28, fontWeight: 900, color: "#f97316" }}>{countdown}</div>
  )}

  {canBet && (
  <div style={{ display: "flex", gap: 8, marginTop: 12, flexWrap: "wrap" }}>
  {chips.map((c) => (
  <button key={c} type="button" onClick={() => placeBet(c)} disabled={busy || c > tonBalance} style={{ flex: 1, minWidth: 70, padding: "12px 8px", borderRadius: 12, border: "none", background: c > tonBalance ? "#333" : "#3b82f6", color: "#fff", fontWeight: 700, cursor: c > tonBalance ? "not-allowed" : "pointer" }}>
  {c} <TonIcon size={14} />
  </button>
  ))}
  </div>
  )}

  {phase === "finished" && winner && (
  <div style={{ textAlign: "center", marginTop: 16 }}>
  <div style={{ width: 64, height: 64, borderRadius: "50%", margin: "0 auto 8px", overflow: "hidden", background: winner.color }}>
  {avatarSrc(winner.photo, winner.name) ? (
  <img src={avatarSrc(winner.photo, winner.name)!} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
  ) : null}
  </div>
  <div style={{ fontSize: 18, fontWeight: 800 }}>{winner.name} выиграл!</div>
  <button type="button" onClick={() => { setPhase("lobby"); setPlayers([]); setJoined(false); setWinner(null); lobbyBallsRef.current = []; }} style={{ marginTop: 12, padding: "12px 24px", borderRadius: 12, border: "none", background: "#3b82f6", color: "#fff", fontWeight: 700, cursor: "pointer" }}>Ещё раз</button>
  </div>
  )}
  </div>
  </div>
  );
}

function draw(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  balls: Ball[],
  track: Track | null,
  viewY: number,
  players: Player[],
  leaderName: string,
  following: boolean,
) {
  ctx.save();
  const dpr = typeof window !== "undefined" ? window.devicePixelRatio || 1 : 1;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, W, H);

  // track background
  ctx.fillStyle = "#c5d0d6";
  ctx.fillRect(0, 0, W, H);
  // dotted pattern
  ctx.fillStyle = "rgba(80,100,120,0.18)";
  for (let y = Math.floor(viewY / 14) * 14; y < viewY + H + 20; y += 14) {
  for (let x = 6; x < W; x += 14) {
  ctx.beginPath();
  ctx.arc(x, y - viewY, 1.1, 0, Math.PI * 2);
  ctx.fill();
  }
  }

  // side walls
  ctx.fillStyle = "#e8eef2";
  ctx.fillRect(0, 0, 10, H);
  ctx.fillRect(W - 10, 0, 10, H);

  if (track) {
  for (const o of track.obstacles) {
  const sy = o.y - viewY;
  if (sy < -40 || sy > H + 40) continue;
  if (o.type === "bumper") {
  ctx.fillStyle = "#f1f5f9";
  ctx.beginPath();
  ctx.ellipse(o.x + o.w / 2, sy + o.h / 2, o.w / 2, o.h / 2, 0, 0, Math.PI * 2);
  ctx.fill();
  } else if (o.type === "boost") {
  ctx.fillStyle = "#4ade80";
  rr(ctx, o.x, sy, o.w, o.h, 6);
  ctx.fill();
  } else if (o.type === "slow") {
  ctx.fillStyle = "#94a3b8";
  rr(ctx, o.x, sy, o.w, o.h, 6);
  ctx.fill();
  } else if (o.type === "platform") {
  const amp = 42;
  const ox = o.x + Math.sin((performance.now() / 1000) * (o.speed ?? 1) + (o.phase ?? 0)) * amp * (o.dir ?? 1);
  ctx.fillStyle = "#64748b";
  rr(ctx, ox, sy, o.w, o.h, 4);
  ctx.fill();
  } else if (o.type === "gate") {
  ctx.fillStyle = "#e8436a";
  ctx.fillRect(o.x - o.w / 2 - 40, sy, 40, o.h);
  ctx.fillRect(o.x + o.w / 2, sy, 40, o.h);
  } else if (o.type === "flipper") {
  ctx.fillStyle = "#2eb0c0";
  ctx.fillRect(o.x - 50, sy, 40, 12);
  ctx.fillRect(o.x + 10, sy, 40, 12);
  ctx.fillStyle = "#f5c542";
  ctx.beginPath();
  ctx.arc(o.x - 50, sy + 6, 6, 0, Math.PI * 2);
  ctx.arc(o.x + 50, sy + 6, 6, 0, Math.PI * 2);
  ctx.fill();
  } else if (o.type === "cannon") {
  ctx.fillStyle = "#475569";
  ctx.fillRect(o.x, sy, o.w, o.h);
  } else if (o.type === "wall" || o.type === "swing") {
  ctx.save();
  ctx.translate(o.x, sy);
  ctx.rotate(o.angle ?? 0);
  ctx.fillStyle = o.type === "swing" ? "#e74c5c" : "#e8eef2";
  ctx.fillRect(-o.w / 2, -o.h / 2, o.w, o.h);
  ctx.restore();
  } else if (o.type === "gravity") {
  ctx.fillStyle = "rgba(56,189,248,0.15)";
  ctx.fillRect(o.x, sy, o.w, o.h);
  }
  }
  }

  // finish / bowl
  const finY = FINISH_Y - viewY;
  if (finY > -20 && finY < H + 40) {
  // checkered
  const cw = 12;
  for (let i = 0; i < TRACK_W / cw; i++) {
  ctx.fillStyle = i % 2 === 0 ? "#f8fafc" : "#1a1a1a";
  ctx.fillRect(i * cw, finY - 4, cw, 8);
  }
  }
  const bowlY = COLLECT_Y - viewY;
  if (bowlY > -60 && bowlY < H + 80) {
  ctx.strokeStyle = "#f5c542";
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.ellipse(TRACK_W / 2, bowlY - 4, 120, 36, 0, Math.PI * 0.1, Math.PI * 0.9);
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
  // base color (ring under avatar)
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
  // initials fallback when photo not loaded
  ctx.fillStyle = "rgba(255,255,255,0.95)";
  ctx.font = `bold ${Math.max(9, b.r * 0.95)}px sans-serif`;
  ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.fillText(initials(p.name), sx, sy + 0.5);
  ctx.textAlign = "start"; ctx.textBaseline = "alphabetic";
  }
  // colored ring = player territory
  ctx.strokeStyle = b.color;
  ctx.lineWidth = 2.5;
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
  ctx.restore();
}

const root: CSSProperties = { minHeight: "100%", background: C.bg, color: "#f1f5f9", fontFamily: "Inter, system-ui, sans-serif", paddingBottom: 120 };
const header: CSSProperties = { display: "flex", alignItems: "center", padding: "10px 12px", gap: 8 };
const backBtn: CSSProperties = { background: "none", border: "none", color: "#fff", fontSize: 20, cursor: "pointer", width: 36 };
