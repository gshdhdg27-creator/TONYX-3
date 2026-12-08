/**
 * Race — 1:1 visual match to Portals-style marble race
 * 30 balls by stake %, first across finish wins.
 * Bet bar = Arena style. Solo not touched.
 */
import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import {
  TRACK_W,
  FINISH_Y,
  TOTAL_BALLS,
  BALL_R,
  generateTrack,
  createBalls,
  allocateBalls,
  stepPhysics,
  playerColor,
  type Ball,
  type Obstacle,
  type Track,
  type PlayerInput,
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

/* ===== colors from video ===== */
const C = {
  bg: "#0e0e10",
  trackGray: "#c5d0d6",
  trackGrayDark: "#9aabb4",
  trackGreen: "#5f9f6e",
  trackTeal: "#4a8f9a",
  trackTealDark: "#3a7a84",
  wall: "#e8eef2",
  wallEdge: "#b0bec5",
  gate: "#e8436a",
  gateLine: "#ffffff",
  flipper: "#2eb0c0",
  flipperTip: "#f5c542",
  flipperHinge: "#e8a820",
  barrierRed: "#e74c5c",
  barrierBlue: "#3aa0d8",
  boost: "#4ade80",
  slow: "#c084fc",
  bumper: "#f1f5f9",
  checkLight: "#f8fafc",
  checkDark: "#1a1a1a",
  purple: "#a855f7",
  purpleDark: "#7c3aed",
  blackBall: "#1f2937",
  blackBallRim: "#7f1d1d",
};

function TonIcon({ size = 18 }: { size?: number }) {
  return (
    <img
      src="/toncoin.png"
      alt="TON"
      width={size}
      height={size}
      style={{ display: "inline-block", verticalAlign: "middle", borderRadius: "50%" }}
      draggable={false}
      onError={(e) => { (e.target as HTMLImageElement).style.display = "none"; }}
    />
  );
}

function initials(name: string) {
  return (name || "?").replace(/^@/, "").slice(0, 2).toUpperCase() || "?";
}

export default function RaceGame({ telegramId, tonBalance, onClose }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const ballsRef = useRef<Ball[]>([]);
  const trackRef = useRef<Track | null>(null);
  const timeRef = useRef(0);
  const rafRef = useRef(0);
  const cameraY = useRef(0);
  const followLeader = useRef(true);
  const leaderNameRef = useRef("");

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
          id: "bot-1", name: "Grey Gem", stake: botStake,
          color: C.purple, photo: null,
        };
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
      setPhase("countdown");
      setCountdown(COUNTDOWN_SEC);
    }
  }, [phase, players.length]);

  useEffect(() => {
    if (phase !== "countdown") return;
    if (countdown <= 0) { startRace(); return; }
    const t = setTimeout(() => setCountdown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [phase, countdown]);

  const placeBet = (amount: number) => {
    if (joined || busy || amount < MIN_STAKE || amount > tonBalance) return;
    setBusy(true);
    const me: PlayerInput = {
      id: telegramId || "me", name: "You", stake: amount,
      color: C.blackBall, photo: null,
    };
    const { counts } = allocateBalls([me]);
    setPlayers([{ ...me, balls: counts[me.id] ?? TOTAL_BALLS }]);
    setJoined(true);
    setBusy(false);
  };

  const startRace = useCallback(() => {
    const s = `race-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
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
      const finishedThis = res.finished || [];
      setFinishedCount(ballsRef.current.filter((b) => b.finished).length);

      let bestY = -1, bestPid = "";
      for (const b of ballsRef.current) {
        if (!b.finished && b.y > bestY) { bestY = b.y; bestPid = b.playerId; }
      }
      leaderNameRef.current = players.find((p) => p.id === bestPid)?.name || "";

      if (finishedThis.length > 0 && !done) {
        done = true;
        const first = finishedThis[0];
        let w = players.find((p) => p.id === first.playerId) || null;
        if (first.isSplit && first.owners.length === 2) {
          const pick = Math.random() < 0.5 ? first.owners[0].playerId : first.owners[1].playerId;
          w = players.find((p) => p.id === pick) || w;
        }
        setTimeout(() => { setWinner(w); setPhase("finished"); }, 900);
      }

      if (followLeader.current) {
        cameraY.current += (Math.max(0, bestY - 220) - cameraY.current) * 0.12;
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
      <div style={header}>
        <button type="button" onClick={onClose} style={backBtn}>←</button>
        <div style={{ flex: 1, textAlign: "center" }}>
          <div style={{ fontWeight: 900, fontSize: 15, letterSpacing: "-0.02em" }}>Race</div>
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
        <div style={lobbyWrap}>
          <div style={{ display: "flex", justifyContent: "center", marginBottom: 12 }}>
            <div style={ringOuter}>
              <div style={ringInner}>
                {players.length === 0 && (
                  <div style={{ color: "#666", fontSize: 12, textAlign: "center", marginTop: 70 }}>
                    Ждём игроков…
                  </div>
                )}
                {players.length > 0 && (
                  <svg width="180" height="180" style={{ position: "absolute", left: 10, top: 10 }}>
                    {(() => {
                      const total = players.reduce((s, p) => s + p.stake, 0) || 1;
                      let acc = 0;
                      return players.map((p) => {
                        const share = p.stake / total;
                        const start = acc * 360 - 90;
                        acc += share;
                        const end = acc * 360 - 90;
                        const large = share > 0.5 ? 1 : 0;
                        const sr = (Math.PI * start) / 180;
                        const er = (Math.PI * end) / 180;
                        const x1 = 90 + 80 * Math.cos(sr);
                        const y1 = 90 + 80 * Math.sin(sr);
                        const x2 = 90 + 80 * Math.cos(er);
                        const y2 = 90 + 80 * Math.sin(er);
                        return (
                          <path
                            key={p.id}
                            d={`M 90 90 L ${x1} ${y1} A 80 80 0 ${large} 1 ${x2} ${y2} Z`}
                            fill={p.color}
                            opacity={0.45}
                          />
                        );
                      });
                    })()}
                  </svg>
                )}
                {players.map((p, i) => {
                  const a = (i / Math.max(players.length, 1)) * Math.PI * 2 - Math.PI / 2;
                  const cx = 100 + Math.cos(a) * 92;
                  const cy = 100 + Math.sin(a) * 92;
                  return (
                    <div
                      key={p.id}
                      style={{
                        position: "absolute", left: cx - 6, top: cy - 6,
                        width: 12, height: 12, borderRadius: "50%",
                        background: p.color, border: "2px solid #fff",
                        boxShadow: "0 0 6px rgba(0,0,0,0.4)",
                      }}
                    />
                  );
                })}
              </div>
            </div>
          </div>

          <div style={{ padding: "0 16px", maxWidth: 360, margin: "0 auto" }}>
            {players.map((p) => {
              const total = totalPot || 1;
              const pct = Math.round((p.stake / total) * 100);
              return (
                <div key={p.id} style={playerRow}>
                  <div style={{
                    width: 40, height: 40, borderRadius: "50%",
                    background: p.color, display: "flex", alignItems: "center",
                    justifyContent: "center", color: "#fff", fontWeight: 800, fontSize: 13,
                    overflow: "hidden", flexShrink: 0,
                  }}>
                    {p.photo ? <img src={p.photo} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} /> : initials(p.name)}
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
        <div style={{ position: "relative", flex: 1, display: "flex", justifyContent: "center", overflow: "hidden" }}>
          <canvas
            ref={canvasRef}
            width={TRACK_W}
            height={520}
            style={{ width: "100%", maxWidth: 360, height: "auto", background: C.bg, borderRadius: 12 }}
          />
          <button
            type="button"
            onClick={() => { followLeader.current = !followLeader.current; }}
            style={followBtn}
          >
            👁 За лидером
          </button>
        </div>
      )}

      {canBet && (
        <div style={betBar}>
          <div style={{ display: "flex", gap: 8, marginBottom: 8, justifyContent: "center" }}>
            <button
              type="button"
              onClick={() => setBetMode("gift")}
              style={{
                ...modeBtn,
                background: betMode === "gift" ? "rgba(168,85,247,0.25)" : "rgba(255,255,255,0.06)",
                borderColor: betMode === "gift" ? "#a855f7" : "transparent",
              }}
            >
              🎁
            </button>
            <button
              type="button"
              onClick={() => setBetMode("ton")}
              style={{
                ...modeBtn,
                background: betMode === "ton" ? "rgba(34,211,238,0.2)" : "rgba(255,255,255,0.06)",
                borderColor: betMode === "ton" ? "#22d3ee" : "transparent",
              }}
            >
              <TonIcon size={16} /> TON
            </button>
          </div>
          <div style={{ display: "flex", gap: 8, justifyContent: "center", flexWrap: "wrap" }}>
            {chips.map((c) => (
              <button
                key={c}
                type="button"
                disabled={busy || c > tonBalance}
                onClick={() => placeBet(c)}
                style={{
                  ...chipBtn,
                  opacity: c > tonBalance ? 0.4 : 1,
                }}
              >
                {c}
              </button>
            ))}
            <button
              type="button"
              disabled={busy || tonBalance < MIN_STAKE}
              onClick={() => placeBet(Math.max(MIN_STAKE, Math.floor(tonBalance * 10) / 10))}
              style={{ ...chipBtn, background: "linear-gradient(135deg,#7c3aed,#a855f7)", color: "#fff", border: "none" }}
            >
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
              width: 56, height: 56, borderRadius: "50%", margin: "0 auto 10px",
              background: winner.color, display: "flex", alignItems: "center", justifyContent: "center",
              color: "#fff", fontWeight: 900, fontSize: 18,
            }}>
              {initials(winner.name)}
            </div>
            <div style={{ fontWeight: 900, fontSize: 18 }}>{winner.name}</div>
            <div style={{ marginTop: 8, fontSize: 15, color: "#a855f7", fontWeight: 700 }}>
              +{totalPot.toFixed(2)} TON
            </div>
            <button type="button" style={againBtn} onClick={() => {
              setPhase("lobby");
              setPlayers([]);
              setJoined(false);
              setWinner(null);
              setFinishedCount(0);
            }}>
              Ещё раз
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
  camY: number,
  time: number,
  leaderName: string,
  players: Player[],
) {
  const W = TRACK_W;
  const H = 520;
  ctx.clearRect(0, 0, W, H);

  const sections = [
    { y0: 0, y1: 180, c: C.trackGreen },
    { y0: 180, y1: 900, c: C.trackGray },
    { y0: 900, y1: 1400, c: C.trackTeal },
    { y0: 1400, y1: 2000, c: C.trackGray },
  ];
  for (const s of sections) {
    const y1 = s.y0 - camY;
    const y2 = s.y1 - camY;
    if (y2 < 0 || y1 > H) continue;
    ctx.fillStyle = s.c;
    ctx.fillRect(0, Math.max(0, y1), W, Math.min(H, y2) - Math.max(0, y1));
  }

  ctx.fillStyle = "rgba(0,0,0,0.06)";
  for (let y = 0; y < H; y += 14) {
    for (let x = 16; x < W - 16; x += 14) {
      ctx.beginPath();
      ctx.arc(x, y, 1.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  ctx.fillStyle = C.wall;
  ctx.fillRect(0, 0, 14, H);
  ctx.fillRect(W - 14, 0, 14, H);
  ctx.strokeStyle = C.wallEdge;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(14, 0); ctx.lineTo(14, H);
  ctx.moveTo(W - 14, 0); ctx.lineTo(W - 14, H);
  ctx.stroke();

  const fy = FINISH_Y - camY;
  if (fy > -40 && fy < H + 40) {
    const ch = 18;
    for (let i = 0; i < 12; i++) {
      ctx.fillStyle = i % 2 === 0 ? C.checkLight : C.checkDark;
      ctx.fillRect(14 + i * ((W - 28) / 12), fy - ch / 2, (W - 28) / 12, ch);
    }
  }

  for (const o of obstacles) {
    const ox = o.x;
    const oy = o.y - camY;
    if (oy < -80 || oy > H + 80) continue;

    if (o.type === "bumper") {
      ctx.fillStyle = C.bumper;
      ctx.beginPath();
      ctx.moveTo(ox, oy - o.h / 2);
      ctx.lineTo(ox + o.w / 2, oy + o.h / 2);
      ctx.lineTo(ox - o.w / 2, oy + o.h / 2);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = "rgba(0,0,0,0.15)";
      ctx.stroke();
    } else if (o.type === "gate") {
      const openAmt = (Math.sin(time * (o.period || 2) + (o.phase || 0)) + 1) / 2;
      const gap = openAmt * 22;
      ctx.fillStyle = C.gate;
      ctx.fillRect(ox - o.w / 2, oy - o.h / 2, o.w / 2 - gap, o.h);
      ctx.fillRect(ox + gap, oy - o.h / 2, o.w / 2 - gap, o.h);
      ctx.fillStyle = C.gateLine;
      ctx.fillRect(ox - o.w / 2, oy - 2, o.w / 2 - gap, 4);
      ctx.fillRect(ox + gap, oy - 2, o.w / 2 - gap, 4);
    } else if (o.type === "flipper") {
      const ang = Math.sin(time * (o.period || 2) + (o.phase || 0)) * 0.55;
      ctx.save();
      ctx.translate(ox, oy);
      ctx.rotate(-ang);
      ctx.fillStyle = C.flipper;
      ctx.fillRect(-60, -6, 55, 12);
      ctx.fillStyle = C.flipperTip;
      ctx.beginPath();
      ctx.moveTo(-60, -8); ctx.lineTo(-72, 0); ctx.lineTo(-60, 8);
      ctx.fill();
      ctx.restore();
      ctx.save();
      ctx.translate(ox, oy);
      ctx.rotate(ang);
      ctx.fillStyle = C.flipper;
      ctx.fillRect(5, -6, 55, 12);
      ctx.fillStyle = C.flipperTip;
      ctx.beginPath();
      ctx.moveTo(60, -8); ctx.lineTo(72, 0); ctx.lineTo(60, 8);
      ctx.fill();
      ctx.restore();
      ctx.fillStyle = C.flipperHinge;
      ctx.beginPath();
      ctx.moveTo(ox - 12, oy); ctx.lineTo(ox, oy - 10); ctx.lineTo(ox + 12, oy); ctx.lineTo(ox, oy + 10);
      ctx.closePath();
      ctx.fill();
    } else if (o.type === "boost") {
      ctx.fillStyle = C.boost;
      ctx.beginPath();
      ctx.moveTo(ox, oy - 10);
      ctx.lineTo(ox + 10, oy + 6);
      ctx.lineTo(ox - 10, oy + 6);
      ctx.closePath();
      ctx.fill();
    } else if (o.type === "slow") {
      ctx.fillStyle = C.slow;
      ctx.fillRect(ox - o.w / 2, oy - o.h / 2, o.w, o.h);
    } else if (o.type === "gravity") {
      ctx.fillStyle = o.gMult && o.gMult > 1 ? "rgba(74,222,128,0.25)" : o.gMult && o.gMult < 1 ? "rgba(192,132,252,0.25)" : "rgba(148,163,184,0.2)";
      ctx.fillRect(ox - o.w / 2, oy - o.h / 2, o.w, o.h);
    } else if (o.type === "swing") {
      const isLeft = o.side === "left" || o.x < TRACK_W / 2;
      ctx.strokeStyle = isLeft ? C.barrierRed : C.barrierBlue;
      ctx.lineWidth = 10;
      ctx.lineCap = "round";
      ctx.beginPath();
      if (isLeft) {
        ctx.moveTo(ox - 10, oy - 40);
        ctx.lineTo(ox + 30, oy + 40);
      } else {
        ctx.moveTo(ox + 10, oy - 40);
        ctx.lineTo(ox - 30, oy + 40);
      }
      ctx.stroke();
    } else if (o.type === "cannon") {
      ctx.fillStyle = "#64748b";
      ctx.fillRect(ox - 8, oy - 12, 16, 24);
    }
  }

  for (const b of balls) {
    const bx = b.x;
    const by = b.y - camY;
    if (by < -30 || by > H + 30) continue;

    ctx.fillStyle = "rgba(0,0,0,0.2)";
    ctx.beginPath();
    ctx.ellipse(bx + 2, by + 3, b.r * 0.9, b.r * 0.5, 0, 0, Math.PI * 2);
    ctx.fill();

    const grd = ctx.createRadialGradient(bx - 3, by - 4, 1, bx, by, b.r);
    if (b.isSplit && b.color2) {
      grd.addColorStop(0, "#e9d5ff");
      grd.addColorStop(0.5, b.color);
      grd.addColorStop(1, b.color2);
    } else if (b.color === C.blackBall || b.color === "#1f2937") {
      grd.addColorStop(0, "#4b5563");
      grd.addColorStop(0.6, "#1f2937");
      grd.addColorStop(1, "#7f1d1d");
    } else {
      grd.addColorStop(0, "#e9d5ff");
      grd.addColorStop(0.55, b.color);
      grd.addColorStop(1, C.purpleDark);
    }
    ctx.fillStyle = grd;
    ctx.beginPath();
    ctx.arc(bx, by, b.r, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "rgba(255,255,255,0.35)";
    ctx.beginPath();
    ctx.ellipse(bx - 3, by - 4, 3.5, 2.2, -0.4, 0, Math.PI * 2);
    ctx.fill();

    const p = players.find((pl) => pl.id === b.playerId);
    const letter = initials(p?.name || b.playerId).slice(0, 2);
    ctx.fillStyle = "#fff";
    ctx.font = "bold 9px Inter, system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(letter, bx, by + 0.5);

    if (leaderName && p?.name === leaderName && !b.finished) {
      ctx.fillStyle = "#ef4444";
      ctx.font = "bold 11px Inter, system-ui, sans-serif";
      ctx.fillText("▼▼", bx, by - b.r - 14);
      ctx.fillStyle = "#fff";
      ctx.font = "bold 10px Inter, system-ui, sans-serif";
      ctx.fillText(leaderName, bx, by - b.r - 26);
    }
  }
}

const root: CSSProperties = {
  minHeight: "100dvh", background: C.bg, color: "#e2e8f0",
  fontFamily: "Inter, system-ui, sans-serif", display: "flex", flexDirection: "column",
  paddingBottom: 120,
};
const header: CSSProperties = {
  display: "flex", alignItems: "center", padding: "10px 12px", gap: 8,
};
const backBtn: CSSProperties = {
  width: 36, height: 36, borderRadius: 10, border: "none",
  background: "rgba(255,255,255,0.06)", color: "#94a3b8", fontSize: 18, cursor: "pointer",
};
const lobbyWrap: CSSProperties = { padding: "8px 0 20px" };
const ringOuter: CSSProperties = {
  width: 200, height: 200, borderRadius: "50%",
  background: "linear-gradient(145deg,#f1f5f9,#cbd5e1)",
  boxShadow: "0 8px 24px rgba(0,0,0,0.35), inset 0 2px 6px rgba(255,255,255,0.7)",
  position: "relative", display: "flex", alignItems: "center", justifyContent: "center",
};
const ringInner: CSSProperties = {
  width: 180, height: 180, borderRadius: "50%",
  background: "linear-gradient(160deg,#94a3b8,#64748b)",
  position: "relative", overflow: "hidden",
};
const playerRow: CSSProperties = {
  display: "flex", alignItems: "center", gap: 12, padding: "10px 12px",
  background: "rgba(255,255,255,0.04)", borderRadius: 12, marginBottom: 8,
};
const followBtn: CSSProperties = {
  position: "absolute", left: 12, bottom: 12, zIndex: 5,
  background: "rgba(0,0,0,0.55)", border: "1px solid rgba(255,255,255,0.12)",
  borderRadius: 20, padding: "6px 12px", color: "#e2e8f0", fontSize: 12, fontWeight: 700,
  cursor: "pointer",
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
  position: "fixed", left: 0, right: 0, bottom: 62, zIndex: 40,
  padding: "6px 12px 10px", background: "transparent",
};
const winnerOverlay: CSSProperties = {
  position: "fixed", inset: 0, background: "rgba(0,0,0,0.75)",
  display: "flex", alignItems: "center", justifyContent: "center", zIndex: 50, padding: 20,
};
const winnerCard: CSSProperties = {
  background: "linear-gradient(160deg, #1a1a22, #0e0e12)", borderRadius: 20,
  padding: "28px 32px", textAlign: "center",
  border: "1px solid rgba(168,85,247,0.25)", boxShadow: "0 20px 50px rgba(0,0,0,0.55)", minWidth: 240,
};
const againBtn: CSSProperties = {
  marginTop: 18, width: "100%", padding: "12px", borderRadius: 12, border: "none",
  background: "linear-gradient(135deg, #7c3aed, #a855f7)", color: "#fff",
  fontWeight: 800, fontSize: 15, cursor: "pointer",
};
