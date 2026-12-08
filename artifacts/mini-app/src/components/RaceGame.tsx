/**
 * Race — PvP marble race with procedural obstacles
 * NFT + TON stakes. First ball to finish wins the pot.
 */
import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import {
  TRACK_W,
  TRACK_H,
  FINISH_Y,
  BALL_R,
  generateTrack,
  createBalls,
  stepPhysics,
  playerColor,
  type Ball,
  type Obstacle,
  type Track,
} from "./racePhysics";

type Player = {
  id: string;
  name: string;
  stake: number; // TON value
  color: string;
  photo?: string | null;
};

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
const DEMO_SEED = () => `race-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

export default function RaceGame({
  telegramId,
  tonBalance,
  onBalanceChange,
  onClose,
}: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const ballsRef = useRef<Ball[]>([]);
  const trackRef = useRef<Track | null>(null);
  const timeRef = useRef(0);
  const rafRef = useRef(0);
  const cameraY = useRef(0);
  const followLeader = useRef(true);

  const [phase, setPhase] = useState<Phase>("lobby");
  const [players, setPlayers] = useState<Player[]>([]);
  const [countdown, setCountdown] = useState(COUNTDOWN_SEC);
  const [myStake, setMyStake] = useState(0.5);
  const [joined, setJoined] = useState(false);
  const [winner, setWinner] = useState<Player | null>(null);
  const [seed, setSeed] = useState("");
  const [ballCount, setBallCount] = useState(0);
  const [finishedCount, setFinishedCount] = useState(0);

  // ——— Demo: auto-add second player after join ———
  useEffect(() => {
    if (phase !== "lobby" || players.length !== 1) return;
    const t = setTimeout(() => {
      setPlayers((prev) => {
        if (prev.length >= 2) return prev;
        return [
          ...prev,
          {
            id: "bot-1",
            name: "GreyGem",
            stake: prev[0]?.stake || 0.5,
            color: playerColor(1),
          },
        ];
      });
    }, 1800);
    return () => clearTimeout(t);
  }, [phase, players.length]);

  // Start countdown when 2+ players
  useEffect(() => {
    if (phase === "lobby" && players.length >= LOBBY_NEED) {
      setPhase("countdown");
      setCountdown(COUNTDOWN_SEC);
    }
  }, [phase, players.length]);

  // Countdown timer
  useEffect(() => {
    if (phase !== "countdown") return;
    if (countdown <= 0) {
      startRace();
      return;
    }
    const t = setTimeout(() => setCountdown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [phase, countdown]);

  const joinLobby = () => {
    if (joined || myStake <= 0 || myStake > tonBalance) return;
    const me: Player = {
      id: telegramId || "me",
      name: "You",
      stake: myStake,
      color: playerColor(0),
    };
    setPlayers([me]);
    setJoined(true);
  };

  const startRace = useCallback(() => {
    const s = DEMO_SEED();
    setSeed(s);
    const track = generateTrack(s);
    trackRef.current = track;
    const balls = createBalls(players, s);
    ballsRef.current = balls;
    setBallCount(balls.length);
    setFinishedCount(0);
    timeRef.current = 0;
    cameraY.current = 0;
    setWinner(null);
    setPhase("racing");
  }, [players]);

  // Main loop
  useEffect(() => {
    if (phase !== "racing") return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let last = performance.now();
    let finishedPlayer: string | null = null;

    const tick = (now: number) => {
      const dt = Math.min(0.033, (now - last) / 1000);
      last = now;
      timeRef.current += dt;

      const track = trackRef.current;
      if (!track) return;

      const { balls, firstFinishId } = stepPhysics(
        ballsRef.current,
        track.obstacles,
        timeRef.current,
        dt,
      );
      ballsRef.current = balls;

      const done = balls.filter((b) => b.finished).length;
      setFinishedCount(done);

      if (firstFinishId && !finishedPlayer) {
        finishedPlayer = firstFinishId;
        const w = players.find((p) => p.id === firstFinishId) || null;
        setTimeout(() => {
          setWinner(w);
          setPhase("finished");
        }, 900);
      }

      // camera follow leader
      if (followLeader.current) {
        let bestY = 0;
        for (const b of balls) {
          if (b.y > bestY) bestY = b.y;
        }
        const target = Math.max(0, bestY - 280);
        cameraY.current += (target - cameraY.current) * 0.08;
      }

      draw(ctx, track.obstacles, balls, cameraY.current, timeRef.current);
      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafRef.current);
  }, [phase, players]);

  const totalPot = players.reduce((s, p) => s + p.stake, 0);

  // ——— Render ———
  return (
    <div style={root}>
      {/* Header */}
      <div style={header}>
        <button type="button" onClick={onClose} style={backBtn}>
          ←
        </button>
        <div style={{ flex: 1, textAlign: "center" }}>
          <div style={{ fontWeight: 900, fontSize: 16 }}>Race</div>
          <div style={{ fontSize: 11, color: "#94a3b8" }}>
            {phase === "lobby" && `Ожидание ${players.length}/${LOBBY_NEED}`}
            {phase === "countdown" && `Старт через ${countdown}с`}
            {phase === "racing" && `Шаров: ${finishedCount}/${ballCount}`}
            {phase === "finished" && "Финиш"}
          </div>
        </div>
        <div style={{ width: 36 }} />
      </div>

      {/* Lobby / Countdown view */}
      {(phase === "lobby" || phase === "countdown") && (
        <div style={lobbyWrap}>
          <div style={ringBox}>
            <div style={ring}>
              {players.map((p, i) => (
                <div
                  key={p.id}
                  style={{
                    ...lobbyBall,
                    background: p.color,
                    left: `${30 + (i * 37) % 50}%`,
                    top: `${35 + (i * 23) % 40}%`,
                  }}
                />
              ))}
              {players.length === 0 && (
                <div style={{ color: "#64748b", fontSize: 13, textAlign: "center", marginTop: 70 }}>
                  Ждём игроков…
                </div>
              )}
            </div>
          </div>

          <div style={statsRow}>
            <div>
              <div style={statLabel}>Тотал</div>
              <div style={statVal}>{totalPot.toFixed(2)} TON</div>
            </div>
            <div style={{ textAlign: "right" }}>
              <div style={statLabel}>Игроки</div>
              <div style={statVal}>{players.length}</div>
            </div>
          </div>

          {phase === "countdown" && (
            <div style={countdownBig}>{countdown}</div>
          )}

          <div style={{ marginTop: 12 }}>
            {players.map((p) => (
              <div key={p.id} style={playerRow}>
                <div style={{ ...dot, background: p.color }} />
                <span style={{ flex: 1, fontWeight: 700 }}>{p.name}</span>
                <span style={{ color: "#a78bfa", fontWeight: 800 }}>{p.stake} TON</span>
              </div>
            ))}
          </div>

          {!joined && phase === "lobby" && (
            <div style={{ marginTop: 20 }}>
              <div style={stakeRow}>
                {[0.2, 0.5, 1, 2, 5].map((v) => (
                  <button
                    key={v}
                    type="button"
                    onClick={() => setMyStake(v)}
                    style={{
                      ...chip,
                      borderColor: myStake === v ? "#a78bfa" : "transparent",
                      background: myStake === v ? "rgba(167,139,250,0.2)" : "rgba(255,255,255,0.06)",
                    }}
                  >
                    {v}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={joinLobby}
                disabled={myStake > tonBalance}
                style={joinBtn}
              >
                Войти · {myStake} TON
              </button>
              <div style={{ fontSize: 11, color: "#64748b", textAlign: "center", marginTop: 6 }}>
                Баланс: {tonBalance.toFixed(2)} TON · NFT скоро
              </div>
            </div>
          )}

          {joined && phase === "lobby" && (
            <div style={{ textAlign: "center", marginTop: 18, color: "#94a3b8", fontSize: 13 }}>
              Ждём соперника…
            </div>
          )}
        </div>
      )}

      {/* Racing canvas */}
      {(phase === "racing" || phase === "finished") && (
        <div ref={wrapRef} style={canvasWrap}>
          <canvas
            ref={canvasRef}
            width={TRACK_W}
            height={520}
            style={{ width: "100%", maxWidth: 360, borderRadius: 16, display: "block", margin: "0 auto" }}
          />
          <div style={raceHud}>
            <button
              type="button"
              style={hudBtn}
              onClick={() => { followLeader.current = !followLeader.current; }}
            >
              {followLeader.current ? "👁 За лидером" : "🔓 Свободно"}
            </button>
            <div style={{ fontSize: 11, color: "#94a3b8" }}>
              seed: {seed.slice(-8)}
            </div>
          </div>
        </div>
      )}

      {/* Winner */}
      {phase === "finished" && winner && (
        <div style={winnerOverlay}>
          <div style={winnerCard}>
            <div style={{ fontSize: 15, color: "#94a3b8", marginBottom: 4 }}>Победитель</div>
            <div style={{ fontSize: 22, fontWeight: 900, color: winner.color }}>
              {winner.name}
            </div>
            <div style={{ fontSize: 28, fontWeight: 900, color: "#4ade80", marginTop: 8 }}>
              +{totalPot.toFixed(2)} TON
            </div>
            <button
              type="button"
              style={againBtn}
              onClick={() => {
                setPhase("lobby");
                setPlayers([]);
                setJoined(false);
                setWinner(null);
                setSeed("");
              }}
            >
              Ещё раз
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

// ——— Drawing ———
function draw(
  ctx: CanvasRenderingContext2D,
  obstacles: Obstacle[],
  balls: Ball[],
  camY: number,
  time: number,
) {
  const W = TRACK_W;
  const H = 520;
  ctx.clearRect(0, 0, W, H);

  // background
  const grad = ctx.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, "#0f172a");
  grad.addColorStop(1, "#1e293b");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  // dotted track
  ctx.fillStyle = "rgba(148,163,184,0.08)";
  for (let y = 0; y < H; y += 18) {
    for (let x = 12; x < W; x += 18) {
      ctx.beginPath();
      ctx.arc(x, y, 1.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // walls
  ctx.fillStyle = "rgba(255,255,255,0.08)";
  ctx.fillRect(0, 0, 6, H);
  ctx.fillRect(W - 6, 0, 6, H);

  const viewY = camY;

  // obstacles
  for (const o of obstacles) {
    const sy = o.y - viewY;
    if (sy < -80 || sy > H + 80) continue;

    if (o.type === "boost") {
      ctx.fillStyle = "rgba(74,222,128,0.35)";
      roundRect(ctx, o.x, sy, o.w, o.h, 6);
      ctx.fill();
      ctx.fillStyle = "#4ade80";
      ctx.font = "bold 11px Inter,sans-serif";
      ctx.fillText("▲ BOOST", o.x + 8, sy + 18);
    } else if (o.type === "slow") {
      ctx.fillStyle = "rgba(167,139,250,0.3)";
      roundRect(ctx, o.x, sy, o.w, o.h, 6);
      ctx.fill();
      ctx.fillStyle = "#a78bfa";
      ctx.font = "bold 11px Inter,sans-serif";
      ctx.fillText("▼ SLOW", o.x + 8, sy + 18);
    } else if (o.type === "gravity") {
      const g = o.gMult ?? 1;
      const col = g > 1.2 ? "rgba(251,146,60,0.22)" : g < 0.8 ? "rgba(56,189,248,0.22)" : "rgba(148,163,184,0.15)";
      ctx.fillStyle = col;
      roundRect(ctx, o.x, sy, o.w, o.h, 4);
      ctx.fill();
      ctx.fillStyle = g > 1.2 ? "#fb923c" : g < 0.8 ? "#38bdf8" : "#94a3b8";
      ctx.font = "bold 10px Inter,sans-serif";
      ctx.fillText(g > 1.2 ? "GRAVITY FAST" : g < 0.8 ? "GRAVITY SLOW" : "GRAVITY", o.x + 10, sy + 20);
    } else if (o.type === "bumper") {
      if (o.x < 0) continue;
      ctx.beginPath();
      ctx.arc(o.x + o.w / 2, sy + o.h / 2, o.w / 2, 0, Math.PI * 2);
      ctx.fillStyle = "#e2e8f0";
      ctx.fill();
      ctx.strokeStyle = "#94a3b8";
      ctx.lineWidth = 2;
      ctx.stroke();
    } else if (o.type === "cannon") {
      ctx.fillStyle = "#0ea5e9";
      roundRect(ctx, o.x, sy, o.w, o.h, 4);
      ctx.fill();
      // pulse
      const period = o.period ?? 1.5;
      const phase = o.phase ?? 0;
      const t = (time + phase) % period;
      if (t < 0.2) {
        ctx.fillStyle = "rgba(56,189,248,0.35)";
        const dir = (o.force ?? 1) > 0 ? 1 : -1;
        ctx.fillRect(o.x + (dir > 0 ? o.w : -60), sy + 4, 60, o.h - 8);
      }
    } else if (o.type === "gate") {
      const period = o.period ?? 2;
      const phase = o.phase ?? 0;
      const openAmount = (Math.sin(time * (Math.PI * 2 / period) + phase) + 1) / 2;
      const gap = 30 + openAmount * (o.w ?? 50);
      const leftX = TRACK_W / 2 - gap / 2 - 80;
      const rightX = TRACK_W / 2 + gap / 2;
      ctx.fillStyle = "#f43f5e";
      roundRect(ctx, leftX, sy, 80, o.h, 3);
      ctx.fill();
      roundRect(ctx, rightX, sy, 80, o.h, 3);
      ctx.fill();
    } else if (o.type === "swing") {
      const ang = (o.angle ?? 0) + Math.sin(time * (o.speed ?? 1.5) + (o.phase ?? 0)) * 0.9;
      const hw = (o.w ?? 100) / 2;
      ctx.save();
      ctx.translate(o.x, sy);
      ctx.rotate(ang);
      ctx.fillStyle = "#fbbf24";
      roundRect(ctx, -hw, -6, hw * 2, 12, 4);
      ctx.fill();
      ctx.restore();
    }
  }

  // finish line
  const fy = FINISH_Y - viewY;
  if (fy > -20 && fy < H + 20) {
    const sq = 14;
    for (let i = 0; i < Math.ceil(W / sq); i++) {
      ctx.fillStyle = (i + Math.floor(fy / sq)) % 2 === 0 ? "#fff" : "#0f172a";
      ctx.fillRect(i * sq, fy, sq, 18);
    }
  }

  // balls
  for (const b of balls) {
    const sy = b.y - viewY;
    if (sy < -20 || sy > H + 20) continue;
    ctx.beginPath();
    ctx.arc(b.x, sy, b.r, 0, Math.PI * 2);
    ctx.fillStyle = b.color;
    ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,0.45)";
    ctx.lineWidth = 1.5;
    ctx.stroke();
    if (b.finished) {
      ctx.fillStyle = "#4ade80";
      ctx.beginPath();
      ctx.arc(b.x, sy, 3, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number, y: number, w: number, h: number, r: number,
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

// ——— Styles ———
const root: CSSProperties = {
  minHeight: "100dvh",
  background: "radial-gradient(ellipse at 50% 0%, #1e1b4b 0%, #0a0612 55%)",
  color: "#e2e8f0",
  fontFamily: "Inter, system-ui, sans-serif",
  paddingBottom: 100,
};
const header: CSSProperties = {
  display: "flex",
  alignItems: "center",
  padding: "12px 14px",
  gap: 8,
};
const backBtn: CSSProperties = {
  width: 36,
  height: 36,
  borderRadius: 10,
  border: "none",
  background: "rgba(255,255,255,0.06)",
  color: "#94a3b8",
  fontSize: 18,
  cursor: "pointer",
};
const lobbyWrap: CSSProperties = { padding: "0 16px 20px" };
const ringBox: CSSProperties = {
  display: "flex",
  justifyContent: "center",
  margin: "8px 0 16px",
};
const ring: CSSProperties = {
  width: 220,
  height: 220,
  borderRadius: "50%",
  border: "10px solid #334155",
  background: "radial-gradient(circle at 50% 40%, #1e293b, #0f172a)",
  position: "relative",
  boxShadow: "inset 0 0 40px rgba(0,0,0,0.5)",
};
const lobbyBall: CSSProperties = {
  position: "absolute",
  width: 18,
  height: 18,
  borderRadius: "50%",
  boxShadow: "0 2px 6px rgba(0,0,0,0.4)",
};
const statsRow: CSSProperties = {
  display: "flex",
  justifyContent: "space-between",
  marginBottom: 8,
};
const statLabel: CSSProperties = { fontSize: 11, color: "#64748b" };
const statVal: CSSProperties = { fontSize: 18, fontWeight: 900 };
const countdownBig: CSSProperties = {
  textAlign: "center",
  fontSize: 56,
  fontWeight: 900,
  color: "#a78bfa",
  margin: "10px 0",
  textShadow: "0 0 30px rgba(167,139,250,0.5)",
};
const playerRow: CSSProperties = {
  display: "flex",
  alignItems: "center",
  gap: 10,
  padding: "8px 12px",
  background: "rgba(255,255,255,0.04)",
  borderRadius: 12,
  marginBottom: 6,
};
const dot: CSSProperties = { width: 12, height: 12, borderRadius: "50%" };
const stakeRow: CSSProperties = {
  display: "flex",
  gap: 8,
  justifyContent: "center",
  marginBottom: 12,
  flexWrap: "wrap",
};
const chip: CSSProperties = {
  padding: "8px 14px",
  borderRadius: 10,
  border: "1.5px solid",
  color: "#e2e8f0",
  fontWeight: 800,
  fontSize: 13,
  cursor: "pointer",
};
const joinBtn: CSSProperties = {
  width: "100%",
  padding: "14px",
  borderRadius: 14,
  border: "none",
  background: "linear-gradient(135deg, #7c3aed, #a855f7)",
  color: "#fff",
  fontWeight: 900,
  fontSize: 16,
  cursor: "pointer",
};
const canvasWrap: CSSProperties = { padding: "0 8px" };
const raceHud: CSSProperties = {
  display: "flex",
  justifyContent: "space-between",
  alignItems: "center",
  padding: "8px 12px",
  maxWidth: 360,
  margin: "0 auto",
};
const hudBtn: CSSProperties = {
  background: "rgba(255,255,255,0.06)",
  border: "none",
  borderRadius: 8,
  padding: "6px 10px",
  color: "#94a3b8",
  fontSize: 12,
  fontWeight: 700,
  cursor: "pointer",
};
const winnerOverlay: CSSProperties = {
  position: "fixed",
  inset: 0,
  background: "rgba(0,0,0,0.65)",
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  zIndex: 50,
  padding: 20,
};
const winnerCard: CSSProperties = {
  background: "linear-gradient(160deg, #1e1b4b, #0f172a)",
  borderRadius: 20,
  padding: "28px 32px",
  textAlign: "center",
  border: "1px solid rgba(167,139,250,0.3)",
  boxShadow: "0 20px 50px rgba(0,0,0,0.5)",
  minWidth: 240,
};
const againBtn: CSSProperties = {
  marginTop: 18,
  width: "100%",
  padding: "12px",
  borderRadius: 12,
  border: "none",
  background: "linear-gradient(135deg, #7c3aed, #a855f7)",
  color: "#fff",
  fontWeight: 800,
  fontSize: 15,
  cursor: "pointer",
};
