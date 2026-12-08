/**
 * Race — funnel finish, solid collisions, countdown 10-20, avatars, spinning wheel
 */
import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import { useTelegram } from "@/lib/telegram";
import {
  TRACK_W, FINISH_Y, TOTAL_BALLS, FUNNEL_START, generateTrack, createBalls, allocateBalls, stepPhysics,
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
const COUNTDOWN_SEC = 15;
const DEFAULT_CHIPS = [0.5, 1, 2];
const MIN_STAKE = 0.1;

const C = {
  bg: "#0e0e10", trackGray: "#c5d0d6", trackGreen: "#5f9f6e", trackTeal: "#4a8f9a",
  wall: "#e8eef2", wallEdge: "#b0bec5", gate: "#e8436a", gateLine: "#fff",
  flipper: "#2eb0c0", flipperTip: "#f5c542", flipperHinge: "#e8a820",
  barrierRed: "#e74c5c", barrierBlue: "#3aa0d8", boost: "#4ade80", slow: "#c084fc",
  bumper: "#f1f5f9", checkLight: "#f8fafc", checkDark: "#1a1a1a",
  purple: "#a855f7", purpleDark: "#7c3aed", blackBall: "#1f2937",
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
  const avatarImgsRef = useRef<Record<string, HTMLImageElement>>({});

  const [phase, setPhase] = useState<Phase>("lobby");
  const [players, setPlayers] = useState<Player[]>([]);
  const [countdown, setCountdown] = useState(COUNTDOWN_SEC);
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
        const bot: PlayerInput = {
          id: "bot-1", name: "Grey Gem", stake: botStake, color: C.purple, photo: null,
        };
        const list = [
          ...prev.map((p) => ({ id: p.id, name: p.name, stake: p.stake, color: p.color, photo: p.photo })),
          bot,
        ];
        const { counts } = allocateBalls(list);
        return list.map((p) => ({ ...p, balls: counts[p.id] ?? 0 }));
      });
    }, 1200);
    return () => clearTimeout(t);
  }, [phase, players.length]);

  useEffect(() => {
    if (phase === "lobby" && players.length >= LOBBY_NEED) {
      setPhase("countdown");
      setCountdown(10 + Math.floor(Math.random() * 11));
    }
  }, [phase, players.length]);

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

    const W = 240, H = 240, CX = 120, CY = 120, R = 100;
    const BR = 9.5;

    if (lobbyBallsRef.current.length === 0) {
      const colors = ["#a78bfa", "#f472b6", "#34d399", "#fbbf24", "#38bdf8", "#fb923c", "#e879f9", "#4ade80", "#f87171", "#22d3ee", "#c084fc", "#2dd4bf"];
      for (let i = 0; i < TOTAL_BALLS; i++) {
        const ang = Math.PI * 0.15 + Math.random() * Math.PI * 0.7;
        const rr = 20 + Math.random() * 55;
        lobbyBallsRef.current.push({
          x: CX + Math.cos(ang) * rr * 0.5,
          y: CY + 20 + Math.sin(ang) * rr * 0.4,
          vx: (Math.random() - 0.5) * 0.8,
          vy: Math.random() * 0.5,
          color: colors[i % colors.length],
          r: BR,
        });
      }
    }

    const lbs = lobbyBallsRef.current;
    if (players.length === 0) {
      const colors = ["#a78bfa", "#f472b6", "#34d399", "#fbbf24", "#38bdf8", "#fb923c", "#e879f9", "#4ade80", "#f87171", "#22d3ee", "#c084fc", "#2dd4bf"];
      lbs.forEach((b, i) => { b.color = colors[i % colors.length]; b.color2 = undefined; });
    } else {
      const inputs = players.map((p) => ({ id: p.id, name: p.name, stake: p.stake, color: p.color, photo: p.photo }));
      const { counts, split } = allocateBalls(inputs);
      let idx = 0;
      for (const p of players) {
        const n = counts[p.id] ?? 0;
        for (let i = 0; i < n && idx < lbs.length; i++, idx++) {
          lbs[idx].color = p.color;
          lbs[idx].color2 = undefined;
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
        b.vy += 0.08;
        b.vx += (Math.random() - 0.5) * 0.03;
        b.vx *= 0.992;
        b.vy *= 0.992;
        const sp = Math.hypot(b.vx, b.vy);
        if (sp > 2.2) { b.vx *= 2.2 / sp; b.vy *= 2.2 / sp; }
        b.x += b.vx;
        b.y += b.vy;
        const ddx = b.x - CX, ddy = b.y - CY;
        const d = Math.hypot(ddx, ddy);
        if (d + b.r > R - 2) {
          const nx = ddx / (d || 1), ny = ddy / (d || 1);
          b.x = CX + nx * (R - 2 - b.r);
          b.y = CY + ny * (R - 2 - b.r);
          const vn = b.vx * nx + b.vy * ny;
          if (vn > 0) {
            b.vx -= 1.7 * vn * nx;
            b.vy -= 1.7 * vn * ny;
            b.vx *= 0.85;
            b.vy *= 0.75;
          }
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
      g.addColorStop(0, "#8a9aa6");
      g.addColorStop(1, "#5a6a76");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(CX, CY, R, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "rgba(0,0,0,0.07)";
      for (let y = 20; y < 220; y += 11) {
        for (let x = 20; x < 220; x += 11) {
          if ((x - CX) ** 2 + (y - CY) ** 2 < (R - 6) ** 2) {
            ctx.beginPath();
            ctx.arc(x, y, 1.1, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }
      for (const b of lbs) {
        const grd = ctx.createRadialGradient(b.x - 2.5, b.y - 2.5, 1, b.x, b.y, b.r);
        if (b.color2) {
          grd.addColorStop(0, "#fff");
          grd.addColorStop(0.45, b.color);
          grd.addColorStop(0.55, b.color2);
          grd.addColorStop(1, "#222");
        } else {
          grd.addColorStop(0, "#ffffffcc");
          grd.addColorStop(0.35, b.color);
          grd.addColorStop(1, "#1a1a1a");
        }
        ctx.fillStyle = grd;
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "rgba(255,255,255,0.45)";
        ctx.beginPath();
        ctx.ellipse(b.x - 2.5, b.y - 3, 3, 1.8, -0.4, 0, Math.PI * 2);
        ctx.fill();
      }
      lobbyRafRef.current = requestAnimationFrame(tick);
    };
    lobbyRafRef.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(lobbyRafRef.current);
  }, [phase, players]);

  useEffect(() => {
    for (const p of players) {
      const src = avatarSrc(p.photo, p.name);
      if (!src || avatarImgsRef.current[p.id]) continue;
      const img = new Image();
      img.crossOrigin = "anonymous";
      img.onload = () => { avatarImgsRef.current[p.id] = img; };
      img.src = src;
    }
  }, [players]);

  const placeBet = (amount: number) => {
    if (joined || busy || amount < MIN_STAKE || amount > tonBalance) return;
    setBusy(true);
    const me: PlayerInput = {
      id: telegramId || "me",
      name: myName,
      stake: amount,
      color: C.blackBall,
      photo: myPhoto,
    };
    const { counts } = allocateBalls([me]);
    setPlayers([{ ...me, balls: counts[me.id] ?? TOTAL_BALLS }]);
    setJoined(true);
    setBusy(false);
  };

  const startRace = useCallback(() => {
    const s = `race-${Date.now().toString(36)}`;
    trackRef.current = generateTrack(s);
    ballsRef.current = createBalls(players, s);
    setFinishedCount(0);
    timeRef.current = 0;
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
      const dt = Math.min(0.033, (now - last) / 1000);
      last = now;
      timeRef.current += dt;
      const track = trackRef.current;
      if (!track) return;
      const res = stepPhysics(ballsRef.current, track, dt, timeRef.current);
      ballsRef.current = res.balls;
      const finishedThis = res.finished || [];
      const firstBall = finishedThis[0] || null;
      const firstFinishId = firstBall ? firstBall.playerId : null;
      setFinishedCount(res.balls.filter((b) => b.finished).length);
      let bestY = -1, bestPid = "";
      for (const b of res.balls) {
        if (!b.finished && b.y > bestY) { bestY = b.y; bestPid = b.playerId; }
      }
      leaderNameRef.current = players.find((p) => p.id === bestPid)?.name || "";
      if (firstFinishId && firstBall && !done) {
        done = true;
        let w = players.find((p) => p.id === firstFinishId) || null;
        if (firstBall.isSplit && firstBall.owners.length === 2) {
          const pick = Math.random() < 0.5 ? firstBall.owners[0].playerId : firstBall.owners[1].playerId;
          w = players.find((p) => p.id === pick) || w;
        }
        setTimeout(() => { setWinner(w); setPhase("finished"); }, 700);
      }
      if (followLeader.current) {
        cameraY.current += (Math.max(0, bestY - 200) - cameraY.current) * 0.15;
      }
      draw(ctx, track.obstacles, res.balls, cameraY.current, timeRef.current, leaderNameRef.current, players, avatarImgsRef.current);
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
            {phase === "lobby" && `Ожидание ${players.length}/${LOBBY_NEED}`}
            {phase === "countdown" && `Старт через ${countdown}с`}
            {phase === "racing" && `${finishedCount}/${TOTAL_BALLS}`}
            {phase === "finished" && "Финиш"}
          </div>
        </div>
        <div style={{ width: 36 }} />
      </div>

      {(phase === "lobby" || phase === "countdown") && (
        <div style={{ padding: "8px 0 20px" }}>
          <div style={{ display: "flex", justifyContent: "center", marginBottom: 14 }}>
            <div style={ringOuterFixed}>
              <div style={ringOuter}>
                {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((i) => {
                  const ang = (i / 12) * Math.PI * 2 - Math.PI / 2;
                  const cols = ["#ef4444","#a855f7","#22c55e","#3b82f6","#eab308","#f472b6","#06b6d4","#f97316","#ec4899","#14b8a6","#f59e0b","#8b5cf6"];
                  return (
                    <div key={i} style={{
                      position: "absolute", width: 11, height: 11, borderRadius: "50%", background: cols[i],
                      left: `calc(50% + ${Math.cos(ang) * 134}px - 5.5px)`,
                      top: `calc(50% + ${Math.sin(ang) * 134}px - 5.5px)`,
                      boxShadow: "0 0 6px rgba(0,0,0,0.4)",
                      border: "1.5px solid rgba(255,255,255,0.5)",
                    }} />
                  );
                })}
              </div>
              <div style={{
                position: "absolute", left: "50%", top: "50%",
                transform: "translate(-50%, -50%)",
                width: 236, height: 236, borderRadius: "50%",
                overflow: "hidden",
                boxShadow: "inset 0 0 20px rgba(0,0,0,0.25)",
              }}>
                <canvas ref={lobbyCanvasRef} width={240} height={240}
                  style={{ width: 236, height: 236, borderRadius: "50%", display: "block" }} />
              </div>
            </div>
          </div>

          <div style={{
            display: "flex", justifyContent: "space-between", alignItems: "center",
            maxWidth: 320, margin: "0 auto 14px", padding: "0 20px",
          }}>
            <div style={{ textAlign: "center" }}>
              <div style={{ fontSize: 11, color: "#94a3b8", fontWeight: 600 }}>Тотал</div>
              <div style={{ fontSize: 18, fontWeight: 900, display: "flex", alignItems: "center", gap: 4, justifyContent: "center" }}>
                {totalPot.toFixed(1)} <TonIcon size={14} />
              </div>
            </div>
            <div style={{ textAlign: "center" }}>
              <div style={{ fontSize: 11, color: "#94a3b8", fontWeight: 600 }}>Шаров</div>
              <div style={{ fontSize: 18, fontWeight: 900 }}>{TOTAL_BALLS}</div>
            </div>
            <div style={{ textAlign: "center" }}>
              <div style={{ fontSize: 11, color: "#94a3b8", fontWeight: 600 }}>Игроки</div>
              <div style={{ fontSize: 18, fontWeight: 900 }}>{players.length}</div>
            </div>
          </div>

          <div style={{ padding: "0 16px", maxWidth: 380, margin: "0 auto" }}>
            {players.map((p) => {
              const pct = totalPot > 0 ? Math.round((p.stake / totalPot) * 100) : 0;
              const src = avatarSrc(p.photo, p.name);
              return (
                <div key={p.id} style={playerRow}>
                  <div style={{
                    width: 44, height: 44, borderRadius: "50%", background: p.color,
                    display: "flex", alignItems: "center", justifyContent: "center",
                    color: "#fff", fontWeight: 800, fontSize: 14, overflow: "hidden", flexShrink: 0,
                    border: "2px solid rgba(255,255,255,0.15)",
                  }}>
                    {src ? (
                      <img src={src} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }}
                        onError={(e) => { (e.target as HTMLImageElement).style.display = "none"; }} />
                    ) : initials(p.name)}
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontWeight: 700, fontSize: 14 }}>{p.name}</div>
                    <div style={{ fontSize: 11, color: "#94a3b8" }}>{pct}% · Шаров: {p.balls}</div>
                  </div>
                  <div style={{ fontWeight: 800, fontSize: 14, display: "flex", alignItems: "center", gap: 4 }}>
                    {p.stake} <TonIcon size={14} />
                  </div>
                </div>
              );
            })}
          </div>

          {phase === "countdown" && (
            <div style={{ textAlign: "center", marginTop: 16, fontSize: 28, fontWeight: 900, color: "#f97316" }}>
              {countdown}
            </div>
          )}
        </div>
      )}

      {(phase === "racing" || phase === "finished") && (
        <div style={{ position: "relative", flex: 1, display: "flex", justifyContent: "center" }}>
          <canvas ref={canvasRef} width={TRACK_W} height={520}
            style={{ width: "100%", maxWidth: 360, background: C.bg, borderRadius: 12 }} />
          <button type="button" onClick={() => { followLeader.current = !followLeader.current; }} style={followBtn}>
            👁 За лидером
          </button>
        </div>
      )}

      {canBet && (
        <div style={betBar}>
          <div style={{ display: "flex", gap: 8, marginBottom: 8, justifyContent: "center" }}>
            <button type="button" onClick={() => setBetMode("gift")} style={{
              ...modeBtn, background: betMode === "gift" ? "rgba(168,85,247,0.25)" : "rgba(255,255,255,0.06)",
            }}>🎁</button>
            <button type="button" onClick={() => setBetMode("ton")} style={{
              ...modeBtn, background: betMode === "ton" ? "rgba(34,211,238,0.2)" : "rgba(255,255,255,0.06)",
            }}><TonIcon size={16} /> TON</button>
          </div>
          <div style={{ display: "flex", gap: 8, justifyContent: "center", flexWrap: "wrap" }}>
            {chips.map((c) => (
              <button key={c} type="button" disabled={busy || c > tonBalance} onClick={() => placeBet(c)}
                style={{ ...chipBtn, opacity: c > tonBalance ? 0.4 : 1 }}>{c}</button>
            ))}
            <button type="button" disabled={busy || tonBalance < MIN_STAKE}
              onClick={() => placeBet(Math.max(MIN_STAKE, Math.floor(tonBalance * 10) / 10))}
              style={{ ...chipBtn, background: "linear-gradient(135deg,#7c3aed,#a855f7)", color: "#fff", border: "none" }}>
              Ва-банк
            </button>
          </div>
        </div>
      )}

      {phase === "finished" && winner && (
        <div style={winnerOverlay}>
          <div style={winnerCard}>
            <div style={{ fontSize: 13, color: "#94a3b8", marginBottom: 6 }}>Победитель</div>
            <div style={{
              width: 56, height: 56, borderRadius: "50%", margin: "0 auto 10px", background: winner.color,
              display: "flex", alignItems: "center", justifyContent: "center", color: "#fff", fontWeight: 900, fontSize: 18,
              overflow: "hidden",
            }}>
              {avatarSrc(winner.photo, winner.name) ? (
                <img src={avatarSrc(winner.photo, winner.name)!} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
              ) : initials(winner.name)}
            </div>
            <div style={{ fontWeight: 900, fontSize: 18 }}>{winner.name}</div>
            <div style={{ marginTop: 8, fontSize: 15, color: "#a855f7", fontWeight: 700 }}>+{totalPot.toFixed(2)} TON</div>
            <button type="button" style={againBtn} onClick={() => {
              lobbyBallsRef.current = [];
              setPhase("lobby"); setPlayers([]); setJoined(false); setWinner(null); setFinishedCount(0);
            }}>Ещё раз</button>
          </div>
        </div>
      )}
    </div>
  );
}

function draw(
  ctx: CanvasRenderingContext2D, obstacles: Obstacle[], balls: Ball[],
  camY: number, time: number, leaderName: string, players: Player[],
  avatarImgs: Record<string, HTMLImageElement> = {},
) {
  const W = TRACK_W, H = 520;
  ctx.clearRect(0, 0, W, H);
  const sections = [
    { y0: 0, y1: 160, c: C.trackGreen }, { y0: 160, y1: 700, c: C.trackGray },
    { y0: 700, y1: 1100, c: C.trackTeal }, { y0: 1100, y1: 1800, c: C.trackGray },
  ];
  for (const s of sections) {
    const y1 = s.y0 - camY, y2 = s.y1 - camY;
    if (y2 < 0 || y1 > H) continue;
    ctx.fillStyle = s.c;
    ctx.fillRect(0, Math.max(0, y1), W, Math.min(H, y2) - Math.max(0, y1));
  }
  ctx.fillStyle = "rgba(0,0,0,0.06)";
  for (let y = 0; y < H; y += 14)
    for (let x = 16; x < W - 16; x += 14) {
      ctx.beginPath(); ctx.arc(x, y, 1.2, 0, Math.PI * 2); ctx.fill();
    }
  ctx.fillStyle = C.wall; ctx.fillRect(0, 0, 14, H); ctx.fillRect(W - 14, 0, 14, H);

  const fy = FINISH_Y - camY;
  if (fy > -40 && fy < H + 40)
    for (let i = 0; i < 12; i++) {
      ctx.fillStyle = i % 2 === 0 ? C.checkLight : C.checkDark;
      ctx.fillRect(14 + i * ((W - 28) / 12), fy - 9, (W - 28) / 12, 18);
    }

  for (const o of obstacles) {
    const ox = o.x, oy = o.y - camY;
    if (oy < -80 || oy > H + 80) continue;
    if (o.type === "bumper") {
      ctx.fillStyle = "#f8fafc";
      ctx.beginPath();
      ctx.moveTo(ox, oy - o.h / 2 - 2);
      ctx.lineTo(ox + o.w / 2 + 2, oy + o.h / 2);
      ctx.lineTo(ox - o.w / 2 - 2, oy + o.h / 2);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = "rgba(0,0,0,0.15)"; ctx.lineWidth = 1; ctx.stroke();
    } else if (o.type === "gate") {
      const openAmt = (Math.sin(time * (o.period || 2) + (o.phase || 0)) + 1) / 2;
      const gap = 6 + openAmt * 28;
      const half = o.w / 2;
      ctx.fillStyle = C.gate;
      ctx.fillRect(ox - half, oy - o.h / 2, half - gap / 2, o.h);
      ctx.fillRect(ox + gap / 2, oy - o.h / 2, half - gap / 2, o.h);
      ctx.fillStyle = "rgba(255,255,255,0.85)";
      ctx.fillRect(ox - half, oy - 2, half - gap / 2, 4);
      ctx.fillRect(ox + gap / 2, oy - 2, half - gap / 2, 4);
    } else if (o.type === "flipper") {
      const ang = Math.sin(time * (o.period || 2) + (o.phase || 0)) * 0.5;
      ctx.save(); ctx.translate(ox, oy); ctx.rotate(-ang);
      ctx.fillStyle = C.flipper;
      ctx.beginPath();
      ctx.moveTo(-8, -7); ctx.lineTo(-58, -8); ctx.lineTo(-58, 8); ctx.lineTo(-8, 7);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = C.flipperTip;
      ctx.beginPath(); ctx.moveTo(-58, -9); ctx.lineTo(-72, 0); ctx.lineTo(-58, 9); ctx.closePath(); ctx.fill();
      ctx.restore();
      ctx.save(); ctx.translate(ox, oy); ctx.rotate(ang);
      ctx.fillStyle = C.flipper;
      ctx.beginPath();
      ctx.moveTo(8, -7); ctx.lineTo(58, -8); ctx.lineTo(58, 8); ctx.lineTo(8, 7);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = C.flipperTip;
      ctx.beginPath(); ctx.moveTo(58, -9); ctx.lineTo(72, 0); ctx.lineTo(58, 9); ctx.closePath(); ctx.fill();
      ctx.restore();
      ctx.fillStyle = C.flipperHinge;
      ctx.beginPath();
      ctx.moveTo(ox, oy - 14); ctx.lineTo(ox + 14, oy); ctx.lineTo(ox, oy + 14); ctx.lineTo(ox - 14, oy);
      ctx.closePath(); ctx.fill();
    } else if (o.type === "boost") {
      ctx.fillStyle = C.boost;
      ctx.beginPath();
      ctx.moveTo(ox, oy - 10); ctx.lineTo(ox + 10, oy + 6); ctx.lineTo(ox - 10, oy + 6);
      ctx.closePath(); ctx.fill();
    } else if (o.type === "slow") {
      ctx.fillStyle = C.slow; ctx.fillRect(ox - o.w / 2, oy - o.h / 2, o.w, o.h);
    } else if (o.type === "gravity") {
      ctx.fillStyle = o.gMult && o.gMult > 1 ? "rgba(74,222,128,0.25)" : o.gMult && o.gMult < 1 ? "rgba(192,132,252,0.25)" : "rgba(148,163,184,0.2)";
      ctx.fillRect(ox - o.w / 2, oy - o.h / 2, o.w, o.h);
    } else if (o.type === "swing") {
      const isLeft = o.side === "left" || o.x < TRACK_W / 2;
      const ang = (o.angle ?? 0.35) + Math.sin(time * 1.1 + (isLeft ? 0 : 1)) * 0.08;
      ctx.save();
      ctx.translate(ox, oy);
      ctx.rotate(isLeft ? ang : -ang);
      ctx.fillStyle = isLeft ? C.barrierRed : C.barrierBlue;
      ctx.fillRect(-6, -50, 12, 100);
      ctx.fillStyle = "rgba(255,255,255,0.25)";
      ctx.fillRect(-4, -50, 4, 100);
      ctx.restore();
    } else if (o.type === "wall") {
      ctx.save();
      ctx.translate(ox, oy);
      ctx.rotate(o.angle || 0);
      ctx.fillStyle = "#94a3b8";
      ctx.fillRect(-o.w / 2, -o.h / 2, o.w, o.h);
      ctx.fillStyle = "rgba(255,255,255,0.25)";
      ctx.fillRect(-o.w / 2, -o.h / 2, o.w, 3);
      ctx.restore();
    }
  }

  // funnel overlay
  {
    const fy0 = FUNNEL_START - camY;
    const fy1 = FINISH_Y - camY;
    if (fy1 > -20 && fy0 < H + 20) {
      for (let i = 0; i < 12; i++) {
        const t0 = i / 12, t1 = (i + 1) / 12;
        const y0 = FUNNEL_START + t0 * (FINISH_Y - FUNNEL_START) - camY;
        const y1 = FUNNEL_START + t1 * (FINISH_Y - FUNNEL_START) - camY;
        const half0 = 90 - t0 * 58;
        const half1 = 90 - t1 * 58;
        ctx.fillStyle = "rgba(15,15,20,0.55)";
        ctx.beginPath();
        ctx.moveTo(0, y0); ctx.lineTo(TRACK_W / 2 - half0, y0);
        ctx.lineTo(TRACK_W / 2 - half1, y1); ctx.lineTo(0, y1);
        ctx.closePath(); ctx.fill();
        ctx.beginPath();
        ctx.moveTo(TRACK_W, y0); ctx.lineTo(TRACK_W / 2 + half0, y0);
        ctx.lineTo(TRACK_W / 2 + half1, y1); ctx.lineTo(TRACK_W, y1);
        ctx.closePath(); ctx.fill();
      }
    }
  }

  for (const b of balls) {
    const bx = b.x, by = b.y - camY;
    if (by < -30 || by > H + 30) continue;
    ctx.fillStyle = "rgba(0,0,0,0.2)";
    ctx.beginPath(); ctx.ellipse(bx + 2, by + 3, b.r * 0.9, b.r * 0.5, 0, 0, Math.PI * 2); ctx.fill();
    const grd = ctx.createRadialGradient(bx - 3, by - 4, 1, bx, by, b.r);
    if (b.isSplit && b.color2) {
      grd.addColorStop(0, "#e9d5ff"); grd.addColorStop(0.5, b.color); grd.addColorStop(1, b.color2);
    } else if (b.color === C.blackBall || b.color === "#1f2937") {
      grd.addColorStop(0, "#4b5563"); grd.addColorStop(0.6, "#1f2937"); grd.addColorStop(1, "#7f1d1d");
    } else {
      grd.addColorStop(0, "#e9d5ff"); grd.addColorStop(0.55, b.color); grd.addColorStop(1, C.purpleDark);
    }
    ctx.fillStyle = grd;
    ctx.beginPath(); ctx.arc(bx, by, b.r, 0, Math.PI * 2); ctx.fill();
    const p = players.find((pl) => pl.id === b.playerId);
    const av = avatarImgs[b.playerId];
    if (av && av.complete) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(bx, by, b.r - 1.5, 0, Math.PI * 2);
      ctx.clip();
      ctx.drawImage(av, bx - b.r + 1.5, by - b.r + 1.5, (b.r - 1.5) * 2, (b.r - 1.5) * 2);
      ctx.restore();
      ctx.strokeStyle = "rgba(255,255,255,0.45)";
      ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(bx, by, b.r - 0.5, 0, Math.PI * 2); ctx.stroke();
    } else {
      ctx.fillStyle = "rgba(255,255,255,0.35)";
      ctx.beginPath(); ctx.ellipse(bx - 3, by - 4, 3.5, 2.2, -0.4, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#fff"; ctx.font = "bold 9px Inter, system-ui, sans-serif";
      ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.fillText(initials(p?.name || b.playerId).slice(0, 2), bx, by + 0.5);
    }
    if (leaderName && p?.name === leaderName && !b.finished) {
      ctx.fillStyle = "#ef4444"; ctx.font = "bold 11px Inter, system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("▼▼", bx, by - b.r - 14);
      ctx.fillStyle = "#fff"; ctx.font = "bold 10px Inter, system-ui, sans-serif";
      ctx.fillText(leaderName, bx, by - b.r - 26);
    }
  }
}

const root: CSSProperties = {
  minHeight: "100dvh", background: C.bg, color: "#e2e8f0",
  fontFamily: "Inter, system-ui, sans-serif", display: "flex", flexDirection: "column", paddingBottom: 120,
};
const header: CSSProperties = { display: "flex", alignItems: "center", padding: "10px 12px", gap: 8 };
const backBtn: CSSProperties = {
  width: 36, height: 36, borderRadius: 10, border: "none",
  background: "rgba(255,255,255,0.06)", color: "#94a3b8", fontSize: 18, cursor: "pointer",
};
const ringOuterFixed: CSSProperties = {
  width: 280, height: 280, borderRadius: "50%",
  position: "relative", display: "flex", alignItems: "center", justifyContent: "center",
};
const ringOuter: CSSProperties = {
  width: 280, height: 280, borderRadius: "50%",
  background: "conic-gradient(from 0deg, #e8eef2, #f8fafc, #c5d0d6, #f1f5f9, #e8eef2)",
  boxShadow: "0 12px 32px rgba(0,0,0,0.45), inset 0 2px 10px rgba(255,255,255,0.85)",
  position: "absolute", left: 0, top: 0,
  animation: "raceRingSpin 14s linear infinite",
};
const playerRow: CSSProperties = {
  display: "flex", alignItems: "center", gap: 12, padding: "10px 12px",
  background: "rgba(255,255,255,0.04)", borderRadius: 12, marginBottom: 8,
};
const followBtn: CSSProperties = {
  position: "absolute", left: 12, bottom: 12, zIndex: 5,
  background: "rgba(0,0,0,0.55)", border: "1px solid rgba(255,255,255,0.12)",
  borderRadius: 20, padding: "6px 12px", color: "#e2e8f0", fontSize: 12, fontWeight: 700, cursor: "pointer",
};
const modeBtn: CSSProperties = {
  padding: "8px 14px", borderRadius: 12, border: "1px solid transparent",
  color: "#e2e8f0", fontWeight: 700, fontSize: 13, cursor: "pointer",
};
const chipBtn: CSSProperties = {
  minWidth: 52, padding: "10px 12px", borderRadius: 12,
  border: "1px solid rgba(255,255,255,0.1)", background: "rgba(255,255,255,0.07)",
  color: "#e2e8f0", fontWeight: 800, fontSize: 14, cursor: "pointer",
};
const betBar: CSSProperties = {
  position: "fixed", left: 0, right: 0, bottom: 62, zIndex: 40, padding: "6px 12px 10px",
};
const winnerOverlay: CSSProperties = {
  position: "fixed", inset: 0, background: "rgba(0,0,0,0.75)",
  display: "flex", alignItems: "center", justifyContent: "center", zIndex: 50, padding: 20,
};
const winnerCard: CSSProperties = {
  background: "linear-gradient(160deg,#1a1a22,#0e0e12)", borderRadius: 20,
  padding: "28px 32px", textAlign: "center",
  border: "1px solid rgba(168,85,247,0.25)", boxShadow: "0 20px 50px rgba(0,0,0,0.55)", minWidth: 240,
};
const againBtn: CSSProperties = {
  marginTop: 18, width: "100%", padding: "12px", borderRadius: 12, border: "none",
  background: "linear-gradient(135deg,#7c3aed,#a855f7)", color: "#fff", fontWeight: 800, fontSize: 15, cursor: "pointer",
};
