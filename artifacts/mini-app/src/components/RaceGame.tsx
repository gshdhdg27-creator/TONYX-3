/**
 * Race — Portals-style marble race
 * 30 balls by stake %, ordered obstacles, funnel finish, avatars on balls.
 * See full local artifacts/RaceGame.tsx - loading compact build.
 */
import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import { useTelegram } from "@/lib/telegram";
import {
  TRACK_W, FINISH_Y, COLLECT_Y, TOTAL_BALLS, FIXED_DT,
  generateTrack, createBalls, allocateBalls, stepPhysics, playerColor,
  type Ball, type Obstacle, type Track, type PlayerInput,
} from "./racePhysics";

type Player = PlayerInput & { balls: number };
type Phase = "lobby" | "countdown" | "racing" | "finished";

type Props = {
  telegramId: string;
  tonBalance: number;
  onBalanceChange?: () => void;
  onClose?: () => void;
  onOpenHistory?: () => void;
};

const LOBBY_NEED = 2;
const COUNTDOWN_MIN = 10;
const COUNTDOWN_MAX = 20;
const DEFAULT_CHIPS = [0.5, 1, 2];
const MIN_STAKE = 0.1;

const C = {
  bg: "#0e0e10", trackGray: "#c5d0d6", trackGreen: "#5f9f6e",
  wall: "#e8eef2", wallEdge: "#b0bec5", gate: "#e8436a", gateLine: "#ffffff",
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
  const ringAngleRef = useRef(0);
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
        const list = [
          ...prev.map((p) => ({ id: p.id, name: p.name, stake: p.stake, color: p.color, photo: p.photo })),
          bot,
        ];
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

  // Lobby balls settle at bottom
  useEffect(() => {
    if (phase !== "lobby" && phase !== "countdown") {
      cancelAnimationFrame(lobbyRafRef.current);
      return;
    }
    const canvas = lobbyCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const W = 200, H = 200, CX = 100, CY = 100, R = 82;

    if (lobbyBallsRef.current.length === 0) {
      const colors = ["#a78bfa", "#f472b6", "#34d399", "#fbbf24", "#38bdf8", "#fb923c", "#e879f9", "#4ade80", "#f87171", "#22d3ee", "#c084fc", "#2dd4bf"];
      for (let i = 0; i < TOTAL_BALLS; i++) {
        const ang = Math.random() * Math.PI * 2;
        const rr = Math.random() * 40;
        lobbyBallsRef.current.push({
          x: CX + Math.cos(ang) * rr, y: CY + Math.sin(ang) * rr * 0.5 + 20,
          vx: (Math.random() - 0.5) * 1.2, vy: (Math.random() - 0.5) * 1.2,
          color: colors[i % colors.length], r: 7.5,
        });
      }
    }

    if (players.length > 0) {
      const inputs = players.map((p) => ({ id: p.id, name: p.name, stake: p.stake, color: p.color, photo: p.photo }));
      const { counts, split } = allocateBalls(inputs);
      let idx = 0;
      for (const p of players) {
        const n = counts[p.id] ?? 0;
        for (let i = 0; i < n && idx < lobbyBallsRef.current.length; i++, idx++) {
          lobbyBallsRef.current[idx].color = p.color;
          lobbyBallsRef.current[idx].color2 = undefined;
        }
      }
      if (split && idx < lobbyBallsRef.current.length) {
        lobbyBallsRef.current[idx].color = players.find((p) => p.id === split.a)?.color || "#fff";
        lobbyBallsRef.current[idx].color2 = players.find((p) => p.id === split.b)?.color || "#000";
      }
    }

    const tick = () => {
      ringAngleRef.current += 0.008;
      const g = 0.12;
      const balls = lobbyBallsRef.current;
      for (const b of balls) {
        b.vy += g; b.x += b.vx; b.y += b.vy;
        const dx = b.x - CX, dy = b.y - CY;
        const dist = Math.hypot(dx, dy) || 0.01;
        const maxR = R - b.r - 2;
        if (dist > maxR) {
          const nx = dx / dist, ny = dy / dist;
          b.x = CX + nx * maxR; b.y = CY + ny * maxR;
          const dot = b.vx * nx + b.vy * ny;
          if (dot > 0) { b.vx -= 1.6 * dot * nx; b.vy -= 1.6 * dot * ny; }
          b.vx *= 0.92; b.vy *= 0.92;
        }
        b.vx *= 0.995; b.vy *= 0.995;
      }
      for (let i = 0; i < balls.length; i++) {
        for (let j = i + 1; j < balls.length; j++) {
          const a = balls[i], b = balls[j];
          const dx = b.x - a.x, dy = b.y - a.y;
          const dist = Math.hypot(dx, dy) || 0.01;
          const minD = a.r + b.r;
          if (dist < minD) {
            const nx = dx / dist, ny = dy / dist;
            const o = (minD - dist) / 2;
            a.x -= nx * o; a.y -= ny * o;
            b.x += nx * o; b.y += ny * o;
          }
        }
      }
      ctx.clearRect(0, 0, W, H);
      ctx.save();
      ctx.translate(CX, CY);
      ctx.rotate(ringAngleRef.current);
      ctx.beginPath(); ctx.arc(0, 0, R + 10, 0, Math.PI * 2);
      ctx.strokeStyle = "rgba(255,255,255,0.18)"; ctx.lineWidth = 8; ctx.stroke();
      const cols = ["#ef4444", "#a855f7", "#22c55e", "#3b82f6", "#eab308", "#f472b6", "#06b6d4", "#f97316"];
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        ctx.beginPath(); ctx.arc(Math.cos(a) * (R + 10), Math.sin(a) * (R + 10), 5, 0, Math.PI * 2);
        ctx.fillStyle = cols[i]; ctx.fill();
      }
      ctx.restore();
      ctx.beginPath(); ctx.arc(CX, CY, R, 0, Math.PI * 2);
      ctx.fillStyle = "#1a1a22"; ctx.fill();
      ctx.strokeStyle = "rgba(255,255,255,0.12)"; ctx.lineWidth = 2; ctx.stroke();
      for (const b of balls) {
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
    const me: PlayerInput = {
      id: telegramId || "me", name: myName, stake: amount,
      color: C.blackBall, photo: myPhoto,
    };
    const { counts } = allocateBalls([me]);
    setPlayers([{ ...me, balls: counts[me.id] ?? TOTAL_BALLS }]);
    setJoined(true);
    setBusy(false);
  };

  const startRace = useCallback(() => {
    const s = seedRef.current || `race-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
    seedRef.current = s;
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
          if (res.firstBall.isSplit && res.firstBall.owners.length === 2) {
            const pick = Math.random() < 0.5 ? res.firstBall.owners[0].playerId : res.firstBall.owners[1].playerId;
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
      if (followLeader.current) cameraY.current += (Math.max(0, bestY - 220) - cameraY.current) * 0.14;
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
      <div style={header}>
        <button type="button" onClick={onClose} style={backBtn}>←</button>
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
          <div style={{ width: 220, height: 220, margin: "0 auto", position: "relative", display: "flex", alignItems: "center", justifyContent: "center" }}>
            <canvas ref={lobbyCanvasRef} width={200} height={200} style={{ width: 200, height: 200 }} />
          </div>
          <div style={statsRow}>
            <div><div style={statLabel}>Тотал</div><div style={statVal}>{totalPot.toFixed(2)}</div></div>
            <div style={{ textAlign: "center" }}><div style={statLabel}>Шаров</div><div style={statVal}>{TOTAL_BALLS}</div></div>
            <div style={{ textAlign: "right" }}><div style={statLabel}>Игроки</div><div style={statVal}>{players.length}</div></div>
          </div>
          {phase === "countdown" && <div style={countdownBig}>{countdown}</div>}
          <div style={{ marginTop: 6 }}>
            {players.map((p) => {
              const pct = totalPot > 0 ? Math.round((p.stake / totalPot) * 100) : 0;
              return (
                <div key={p.id} style={playerRow}>
                  <div style={{ width: 36, height: 36, borderRadius: "50%", flexShrink: 0, background: p.color, display: "flex", alignItems: "center", justifyContent: "center", border: "2px solid rgba(255,255,255,0.15)", overflow: "hidden" }}>
                    {avatarSrc(p.photo, p.name) ? (
                      <img src={avatarSrc(p.photo, p.name)!} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                    ) : (
                      <span style={{ fontSize: 12, fontWeight: 800, color: "#fff" }}>{initials(p.name)}</span>
                    )}
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontWeight: 800, fontSize: 14 }}>{p.name}</div>
                    <div style={{ fontSize: 11, color: "#888" }}>{pct}% · Шаров: {p.balls}</div>
                  </div>
                  <div style={{ fontWeight: 900, fontSize: 14, display: "flex", alignItems: "center", gap: 4 }}>
                    {p.stake} <TonIcon size={15} />
                  </div>
                </div>
              );
            })}
          </div>
          {joined && phase === "lobby" && (
            <div style={{ textAlign: "center", marginTop: 12, color: "#888", fontSize: 13 }}>Ждём соперника…</div>
          )}
        </div>
      )}

      {(phase === "racing" || phase === "finished") && (
        <div style={{ padding: "0 6px" }}>
          <div style={{ maxWidth: 340, margin: "0 auto", borderRadius: 18, overflow: "hidden", border: "3px solid #d0d8de", boxShadow: "0 8px 32px rgba(0,0,0,0.45)", background: C.trackGray }}>
            <canvas ref={canvasRef} width={TRACK_W} height={580} style={{ width: "100%", display: "block" }} />
          </div>
          <div style={raceHud}>
            <button type="button" style={hudBtn} onClick={() => { followLeader.current = !followLeader.current; }}>👁 За лидером</button>
            <div style={{ display: "flex", gap: 6 }}>
              {players.map((p) => (
                <div key={p.id} style={{ display: "flex", alignItems: "center", gap: 5, padding: "3px 9px", borderRadius: 20, border: `1.5px solid ${p.color}`, background: "rgba(255,255,255,0.04)" }}>
                  <div style={{ width: 16, height: 16, borderRadius: "50%", background: p.color, overflow: "hidden", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 8, fontWeight: 800, color: "#fff" }}>
                    {avatarSrc(p.photo) ? <img src={avatarSrc(p.photo)!} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} /> : initials(p.name)}
                  </div>
                  <span style={{ fontWeight: 700, fontSize: 11 }}>{p.balls}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {phase === "finished" && winner && (
        <div style={winnerOverlay}>
          <div style={winnerCard}>
            <div style={{ width: 64, height: 64, borderRadius: "50%", margin: "0 auto", background: winner.color, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 22, fontWeight: 900, color: "#fff", border: "3px solid rgba(255,255,255,0.2)", overflow: "hidden" }}>
              {avatarSrc(winner.photo) ? <img src={avatarSrc(winner.photo)!} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} /> : initials(winner.name)}
            </div>
            <div style={{ fontSize: 13, color: "#888", marginTop: 10 }}>Победитель</div>
            <div style={{ fontSize: 22, fontWeight: 900 }}>{winner.name}</div>
            <div style={{ fontSize: 26, fontWeight: 900, color: "#4ade80", marginTop: 6, display: "flex", alignItems: "center", justifyContent: "center", gap: 6 }}>
              +{totalPot.toFixed(2)} <TonIcon size={22} />
            </div>
            <button type="button" style={againBtn} onClick={() => {
              lobbyBallsRef.current = []; seedRef.current = "";
              setPhase("lobby"); setPlayers([]); setJoined(false); setWinner(null);
            }}>Ещё раз</button>
          </div>
        </div>
      )}

      {phase === "lobby" && !joined && (
        <div style={betBar}>
          <div style={{ display: "flex", justifyContent: "flex-start", marginBottom: 8 }}>
            <div style={{ display: "inline-flex", alignItems: "center", gap: 2, padding: 3, borderRadius: 999, background: "rgba(255,255,255,0.08)", border: "1px solid rgba(255,255,255,0.12)" }}>
              <button type="button" disabled={busy || !canBet} onClick={() => setBetMode("gift")} style={{ width: 40, height: 30, borderRadius: 999, border: "none", cursor: canBet && !busy ? "pointer" : "default", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 16, background: betMode === "gift" ? "#3b82f6" : "transparent", color: betMode === "gift" ? "#fff" : "rgba(255,255,255,0.55)", opacity: canBet && !busy ? 1 : 0.5 }}>🎁</button>
              <button type="button" disabled={busy || !canBet} onClick={() => setBetMode("ton")} style={{ width: 40, height: 30, borderRadius: 999, border: "none", cursor: canBet && !busy ? "pointer" : "default", display: "flex", alignItems: "center", justifyContent: "center", background: betMode === "ton" ? "#3b82f6" : "transparent", opacity: canBet && !busy ? 1 : 0.5 }}><TonIcon size={22} /></button>
            </div>
          </div>
          {betMode === "ton" ? (
            <>
              <div style={{ display: "flex", gap: 8, alignItems: "center", width: "100%" }}>
                {chips.map((v, i) => (
                  <button key={i} type="button" disabled={busy || !canBet || v > tonBalance} onClick={() => placeBet(v)}
                    style={{ flex: "1 1 0", minWidth: 0, height: 52, opacity: busy || !canBet || v > tonBalance ? 0.45 : 1, cursor: busy || !canBet ? "not-allowed" : "pointer", display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 6, padding: "0 6px", borderRadius: 16, fontWeight: 900, fontSize: 17, background: "#12121a", border: "1px solid rgba(255,255,255,0.12)", color: "#f1f5f9", fontFamily: "inherit" }}>
                    <span>{v}</span><TonIcon size={18} />
                  </button>
                ))}
                <button type="button" disabled={busy || !canBet || tonBalance < MIN_STAKE} onClick={() => placeBet(Math.floor(tonBalance * 1000) / 1000)}
                  style={{ flex: "1.15 1 0", minWidth: 0, height: 52, opacity: busy || !canBet || tonBalance < MIN_STAKE ? 0.45 : 1, cursor: busy || !canBet ? "not-allowed" : "pointer", padding: "0 8px", borderRadius: 16, fontWeight: 900, fontSize: 14, background: "#12121a", border: "1px solid rgba(255,255,255,0.12)", color: "#f1f5f9", whiteSpace: "nowrap", fontFamily: "inherit" }}>Ва-банк</button>
              </div>
              <div style={{ textAlign: "center", marginTop: 4, fontSize: 11, color: "#94a3b8", fontWeight: 600 }}>
                Баланс: <span style={{ color: "#4ade80", fontWeight: 800 }}>{tonBalance.toFixed(2)} TON</span>
              </div>
            </>
          ) : (
            <button type="button" disabled={!canBet || busy} style={{ width: "100%", padding: "12px 16px", borderRadius: 999, border: "none", background: "#f1f5f9", color: "#0f172a", fontWeight: 800, fontSize: 14, cursor: canBet && !busy ? "pointer" : "not-allowed", opacity: canBet && !busy ? 1 : 0.5 }}>Выбрать гифт</button>
          )}
        </div>
      )}
    </div>
  );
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

function draw(
  ctx: CanvasRenderingContext2D,
  obstacles: Obstacle[],
  balls: Ball[],
  camY: number,
  time: number,
  leaderName: string,
  players: Player[],
) {
  const W = TRACK_W, H = 580, viewY = camY;
  ctx.fillStyle = C.trackGray; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = "rgba(0,0,0,0.08)";
  for (let y = Math.floor(viewY / 14) * 14; y < viewY + H; y += 14) {
    for (let x = 16; x < W - 16; x += 12) {
      ctx.beginPath(); ctx.arc(x, y - viewY, 1.1, 0, Math.PI * 2); ctx.fill();
    }
  }
  ctx.fillStyle = C.wall; ctx.fillRect(0, 0, 10, H); ctx.fillRect(W - 10, 0, 10, H);
  ctx.fillStyle = C.wallEdge; ctx.fillRect(10, 0, 2, H); ctx.fillRect(W - 12, 0, 2, H);

  for (const o of obstacles) {
    const sy = o.y - viewY;
    if (sy < -120 || sy > H + 120) continue;
    if (o.type === "boost") {
      ctx.fillStyle = "rgba(74,222,128,0.4)"; rr(ctx, o.x, sy, o.w, o.h, 6); ctx.fill();
      ctx.fillStyle = C.boost; ctx.font = "bold 16px Inter,sans-serif"; ctx.textAlign = "center";
      ctx.fillText("▼", o.x + o.w / 2, sy + o.h / 2 + 5); ctx.textAlign = "start";
    } else if (o.type === "slow") {
      ctx.fillStyle = "rgba(192,132,252,0.35)"; rr(ctx, o.x, sy, o.w, o.h, 6); ctx.fill();
    } else if (o.type === "gravity") {
      const g = o.gMult ?? 1;
      ctx.fillStyle = g > 1.2 ? "rgba(251,146,60,0.22)" : g < 0.8 ? "rgba(56,189,248,0.22)" : "rgba(0,0,0,0.06)";
      rr(ctx, o.x, sy, o.w, o.h, 4); ctx.fill();
      ctx.fillStyle = "rgba(255,255,255,0.5)"; ctx.font = "bold 11px Inter,sans-serif"; ctx.textAlign = "center";
      ctx.fillText(g > 1.2 ? "FAST" : g < 0.8 ? "SLOW" : "NORMAL", o.x + o.w / 2, sy + o.h / 2 + 4); ctx.textAlign = "start";
    } else if (o.type === "bumper") {
      ctx.fillStyle = C.bumper;
      ctx.beginPath(); ctx.moveTo(o.x + o.w / 2, sy); ctx.lineTo(o.x + o.w + 2, sy + o.h); ctx.lineTo(o.x - 2, sy + o.h); ctx.closePath(); ctx.fill();
    } else if (o.type === "platform") {
      const px = o.x + Math.sin(time * (o.speed ?? 1) + (o.phase ?? 0)) * 40 * (o.dir ?? 1);
      ctx.fillStyle = C.platform; rr(ctx, px, sy, o.w, o.h, 5); ctx.fill();
    } else if (o.type === "wall") {
      ctx.save(); ctx.translate(o.x, sy); ctx.rotate(o.angle ?? 0);
      ctx.fillStyle = "#94a3b8"; rr(ctx, -o.w / 2, -o.h / 2, o.w, o.h, 4); ctx.fill(); ctx.restore();
    } else if (o.type === "cannon") {
      ctx.fillStyle = "#0ea5e9"; rr(ctx, o.x, sy, o.w, o.h, 4); ctx.fill();
    } else if (o.type === "gate") {
      const period = o.period ?? 2;
      const openAmount = (Math.sin(time * ((Math.PI * 2) / period) + (o.phase ?? 0)) + 1) / 2;
      const gap = 26 + openAmount * (o.w ?? 48);
      const leftX = TRACK_W / 2 - gap / 2 - 78;
      const rightX = TRACK_W / 2 + gap / 2;
      ctx.fillStyle = C.gate; rr(ctx, leftX, sy, 78, 16, 5); ctx.fill(); rr(ctx, rightX, sy, 78, 16, 5); ctx.fill();
      ctx.fillStyle = C.gateLine; ctx.fillRect(leftX + 12, sy + 6, 54, 5); ctx.fillRect(rightX + 12, sy + 6, 54, 5);
    } else if (o.type === "swing") {
      const ang = (o.angle ?? 0) + Math.sin(time * (o.speed ?? 1.4) + (o.phase ?? 0)) * 0.85;
      const hw = (o.w ?? 100) / 2;
      ctx.save(); ctx.translate(o.x, sy); ctx.rotate(ang);
      ctx.fillStyle = o.x < TRACK_W / 2 ? C.barrierRed : C.barrierBlue;
      rr(ctx, -hw, -6, hw * 2, 12, 4); ctx.fill(); ctx.restore();
    } else if (o.type === "flipper") {
      const period = o.period ?? 2;
      const open = (Math.sin(time * ((Math.PI * 2) / period) + (o.phase ?? 0)) + 1) / 2;
      const armLen = 68;
      const gap = 14 + open * 62;
      const lx = TRACK_W / 2 - gap / 2 - armLen;
      const rx = TRACK_W / 2 + gap / 2;
      ctx.fillStyle = C.flipper; rr(ctx, lx, sy + 2, armLen - 14, 14, 6); ctx.fill();
      ctx.fillStyle = C.flipperTip;
      ctx.beginPath(); ctx.moveTo(lx + armLen - 18, sy); ctx.lineTo(lx + armLen + 2, sy); ctx.lineTo(lx + armLen + 2, sy + 26); ctx.lineTo(lx + armLen - 8, sy + 26); ctx.lineTo(lx + armLen - 8, sy + 14); ctx.lineTo(lx + armLen - 18, sy + 14); ctx.closePath(); ctx.fill();
      ctx.fillStyle = C.flipper; rr(ctx, rx + 14, sy + 2, armLen - 14, 14, 6); ctx.fill();
      ctx.fillStyle = C.flipperTip;
      ctx.beginPath(); ctx.moveTo(rx + 16, sy); ctx.lineTo(rx - 4, sy); ctx.lineTo(rx - 4, sy + 26); ctx.lineTo(rx + 6, sy + 26); ctx.lineTo(rx + 6, sy + 14); ctx.lineTo(rx + 16, sy + 14); ctx.closePath(); ctx.fill();
      ctx.fillStyle = C.flipperHinge;
      const cx = TRACK_W / 2, cy = sy + 10;
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (Math.PI / 3) * i - Math.PI / 6;
        const px = cx + Math.cos(a) * 13, py = cy + Math.sin(a) * 13;
        if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.closePath(); ctx.fill();
    }
  }

  // Funnel + tube + bowl
  const fy = (y: number) => y - viewY;
  ctx.fillStyle = "#334155";
  ctx.beginPath();
  ctx.moveTo(10, fy(FINISH_Y - 80)); ctx.lineTo(TRACK_W / 2 - 28, fy(FINISH_Y));
  ctx.lineTo(TRACK_W / 2 - 28, fy(FINISH_Y + 70)); ctx.lineTo(10, fy(COLLECT_Y));
  ctx.lineTo(0, fy(COLLECT_Y)); ctx.lineTo(0, fy(FINISH_Y - 80)); ctx.closePath(); ctx.fill();
  ctx.beginPath();
  ctx.moveTo(W - 10, fy(FINISH_Y - 80)); ctx.lineTo(TRACK_W / 2 + 28, fy(FINISH_Y));
  ctx.lineTo(TRACK_W / 2 + 28, fy(FINISH_Y + 70)); ctx.lineTo(W - 10, fy(COLLECT_Y));
  ctx.lineTo(W, fy(COLLECT_Y)); ctx.lineTo(W, fy(FINISH_Y - 80)); ctx.closePath(); ctx.fill();

  const checkY = fy(FINISH_Y);
  if (checkY > -20 && checkY < H + 20) {
    for (let i = 0; i < 8; i++) {
      ctx.fillStyle = i % 2 === 0 ? C.checkLight : C.checkDark;
      ctx.fillRect(TRACK_W / 2 - 48 + i * 12, checkY - 6, 12, 12);
    }
  }
  const bowlY = fy(COLLECT_Y);
  if (bowlY > -40 && bowlY < H + 80) {
    ctx.fillStyle = "#1e293b";
    ctx.beginPath(); ctx.ellipse(TRACK_W / 2, bowlY, 120, 36, 0, 0, Math.PI * 2); ctx.fill();
  }

  let leaderBall: Ball | null = null, bestY = -1;
  for (const b of balls) { if (b.y > bestY) { bestY = b.y; leaderBall = b; } }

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
    const img = getBallImg(p?.photo);
    if (img) {
      ctx.save(); ctx.beginPath(); ctx.arc(sx, sy, b.r - 1.5, 0, Math.PI * 2); ctx.clip();
      ctx.drawImage(img, sx - b.r + 1.5, sy - b.r + 1.5, (b.r - 1.5) * 2, (b.r - 1.5) * 2);
      ctx.restore();
    } else if (p) {
      ctx.fillStyle = "rgba(255,255,255,0.85)";
      ctx.font = `bold ${Math.max(8, b.r * 0.9)}px Inter,sans-serif`;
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
      ctx.fillStyle = "#ef4444"; ctx.font = "bold 14px Inter,sans-serif"; ctx.textAlign = "center";
      ctx.fillText("▼", sx - 8, sy - leaderBall.r - 10);
      ctx.fillText("▼", sx + 8, sy - leaderBall.r - 10);
      ctx.fillStyle = "#fff"; ctx.font = "bold 12px Inter,sans-serif";
      ctx.fillText(leaderName, sx, sy - leaderBall.r - 22);
      ctx.textAlign = "start";
    }
  }
}

const root: CSSProperties = { minHeight: "100%", background: C.bg, color: "#f1f5f9", fontFamily: "Inter, system-ui, sans-serif", paddingBottom: 120 };
const header: CSSProperties = { display: "flex", alignItems: "center", padding: "10px 12px", gap: 8 };
const backBtn: CSSProperties = { width: 36, height: 36, borderRadius: 12, border: "none", background: "rgba(255,255,255,0.08)", color: "#fff", fontSize: 18, cursor: "pointer" };
const statsRow: CSSProperties = { display: "flex", justifyContent: "space-between", padding: "10px 8px", marginTop: 4 };
const statLabel: CSSProperties = { fontSize: 11, color: "#888", fontWeight: 600 };
const statVal: CSSProperties = { fontSize: 16, fontWeight: 900 };
const countdownBig: CSSProperties = { textAlign: "center", fontSize: 48, fontWeight: 900, color: "#a855f7", margin: "8px 0" };
const playerRow: CSSProperties = { display: "flex", alignItems: "center", gap: 10, padding: "8px 4px", borderBottom: "1px solid rgba(255,255,255,0.06)" };
const raceHud: CSSProperties = { display: "flex", justifyContent: "space-between", alignItems: "center", padding: "8px 4px", maxWidth: 340, margin: "0 auto" };
const hudBtn: CSSProperties = { padding: "6px 12px", borderRadius: 12, border: "1px solid rgba(255,255,255,0.12)", background: "rgba(255,255,255,0.06)", color: "#fff", fontWeight: 700, fontSize: 12, cursor: "pointer" };
const winnerOverlay: CSSProperties = { position: "fixed", inset: 0, background: "rgba(0,0,0,0.7)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 50 };
const winnerCard: CSSProperties = { background: "#1a1a22", borderRadius: 20, padding: "28px 32px", textAlign: "center", minWidth: 240, border: "1px solid rgba(255,255,255,0.1)" };
const againBtn: CSSProperties = { marginTop: 16, padding: "12px 28px", borderRadius: 14, border: "none", background: "#a855f7", color: "#fff", fontWeight: 800, fontSize: 15, cursor: "pointer" };
const betBar: CSSProperties = { position: "fixed", left: 0, right: 0, bottom: 0, padding: "12px 16px 24px", background: "linear-gradient(to top, #0e0e10 70%, transparent)", zIndex: 20 };
