/**
 * Race — 30 balls by stake %, first across finish wins.
 * Bet bar same style as Arena (don't touch Arena).
 */
import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import {
  TRACK_W,
  FINISH_Y,
  TOTAL_BALLS,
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

function TonIcon({ size = 18 }: { size?: number }) {
  return (
    <img
      src="/toncoin.png"
      alt="TON"
      width={size}
      height={size}
      style={{ display: "inline-block", verticalAlign: "middle", borderRadius: "50%" }}
      draggable={false}
      onError={(e) => {
        (e.target as HTMLImageElement).style.display = "none";
      }}
    />
  );
}

function initials(name: string) {
  return (name || "?").replace(/^@/, "").slice(0, 2).toUpperCase() || "?";
}

export default function RaceGame({
  telegramId,
  tonBalance,
  onClose,
}: Props) {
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
          id: "bot-1",
          name: "GreyGem",
          stake: botStake,
          color: playerColor(1),
          photo: null,
        };
        const list = [...prev.map((p) => ({ id: p.id, name: p.name, stake: p.stake, color: p.color, photo: p.photo })), bot];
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
    if (countdown <= 0) {
      startRace();
      return;
    }
    const t = setTimeout(() => setCountdown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [phase, countdown]);

  const placeBet = (amount: number) => {
    if (joined || busy || amount < MIN_STAKE || amount > tonBalance) return;
    setBusy(true);
    const me: PlayerInput = {
      id: telegramId || "me",
      name: "You",
      stake: amount,
      color: playerColor(0),
      photo: null,
    };
    const { counts } = allocateBalls([me]);
    setPlayers([{ ...me, balls: counts[me.id] ?? TOTAL_BALLS }]);
    setJoined(true);
    setBusy(false);
  };

  const startRace = useCallback(() => {
    const s = `race-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
    const track = generateTrack(s);
    trackRef.current = track;
    const balls = createBalls(players, s);
    ballsRef.current = balls;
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

      const { balls, firstFinishId, firstBall } = stepPhysics(
        ballsRef.current,
        track.obstacles,
        timeRef.current,
        dt,
      );
      ballsRef.current = balls;
      setFinishedCount(balls.filter((b) => b.finished).length);

      let bestY = -1;
      let bestPid = "";
      for (const b of balls) {
        if (!b.finished && b.y > bestY) {
          bestY = b.y;
          bestPid = b.playerId;
        }
      }
      const leader = players.find((p) => p.id === bestPid);
      leaderNameRef.current = leader?.name || "";

      if (firstFinishId && firstBall && !done) {
        done = true;
        const w = players.find((p) => p.id === firstFinishId) || null;
        if (firstBall.isSplit && firstBall.owners.length === 2) {
          const r = Math.random();
          const pick = r < 0.5 ? firstBall.owners[0].playerId : firstBall.owners[1].playerId;
          const wp = players.find((p) => p.id === pick) || w;
          setTimeout(() => {
            setWinner(wp);
            setPhase("finished");
          }, 800);
        } else {
          setTimeout(() => {
            setWinner(w);
            setPhase("finished");
          }, 800);
        }
      }

      if (followLeader.current) {
        const target = Math.max(0, bestY - 240);
        cameraY.current += (target - cameraY.current) * 0.1;
      }

      drawTrack(ctx, track.obstacles, balls, cameraY.current, timeRef.current, leaderNameRef.current, players);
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
          <div style={{ fontWeight: 900, fontSize: 16 }}>Race</div>
          <div style={{ fontSize: 11, color: "#94a3b8" }}>
            {phase === "lobby" && `Ожидание ${players.length}/${LOBBY_NEED}`}
            {phase === "countdown" && `Старт через ${countdown}с`}
            {phase === "racing" && `Финиш ${finishedCount}/${TOTAL_BALLS}`}
            {phase === "finished" && "Финиш"}
          </div>
        </div>
        <div style={{ width: 36 }} />
      </div>

      {(phase === "lobby" || phase === "countdown") && (
        <div style={lobbyWrap}>
          <div style={ringBox}>
            <div style={ring}>
              {players.length === 0 && (
                <div style={{ color: "#64748b", fontSize: 13, textAlign: "center", marginTop: 78 }}>
                  Ждём игроков…
                </div>
              )}
              {players.length > 0 && (
                <svg width="200" height="200" style={{ position: "absolute", inset: 10 }}>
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
                      const x1 = 100 + 88 * Math.cos(sr);
                      const y1 = 100 + 88 * Math.sin(sr);
                      const x2 = 100 + 88 * Math.cos(er);
                      const y2 = 100 + 88 * Math.sin(er);
                      const d = `M 100 100 L ${x1} ${y1} A 88 88 0 ${large} 1 ${x2} ${y2} Z`;
                      return <path key={p.id} d={d} fill={p.color} opacity={0.4} />;
                    });
                  })()}
                </svg>
              )}
              {Array.from({ length: Math.min(30, players.reduce((s, p) => s + p.balls, 0) || 0) }).map((_, i) => {
                const p = players[i % Math.max(1, players.length)];
                if (!p) return null;
                const ang = (i / 30) * Math.PI * 2 - Math.PI / 2;
                const rr = 26 + (i % 5) * 9;
                return (
                  <div
                    key={i}
                    style={{
                      position: "absolute",
                      width: 12,
                      height: 12,
                      borderRadius: "50%",
                      background: p.color,
                      left: `calc(50% + ${Math.cos(ang) * rr}px - 6px)`,
                      top: `calc(50% + ${Math.sin(ang) * rr}px - 6px)`,
                      boxShadow: "0 1px 3px rgba(0,0,0,0.45)",
                      border: "1px solid rgba(255,255,255,0.25)",
                    }}
                  />
                );
              })}
            </div>
          </div>

          <div style={statsRow}>
            <div>
              <div style={statLabel}>Тотал</div>
              <div style={statVal}>{totalPot.toFixed(2)} TON</div>
            </div>
            <div style={{ textAlign: "center" }}>
              <div style={statLabel}>Шаров</div>
              <div style={statVal}>{TOTAL_BALLS}</div>
            </div>
            <div style={{ textAlign: "right" }}>
              <div style={statLabel}>Игроки</div>
              <div style={statVal}>{players.length}</div>
            </div>
          </div>

          {phase === "countdown" && <div style={countdownBig}>{countdown}</div>}

          <div style={{ marginTop: 8 }}>
            {players.map((p) => {
              const pct = totalPot > 0 ? Math.round((p.stake / totalPot) * 100) : 0;
              return (
                <div key={p.id} style={playerRow}>
                  <div style={{ ...avatar, background: p.color }}>
                    {p.photo ? (
                      <img src={p.photo} alt="" style={{ width: "100%", height: "100%", borderRadius: "50%", objectFit: "cover" }} />
                    ) : (
                      <span style={{ fontSize: 12, fontWeight: 800, color: "#0f172a" }}>{initials(p.name)}</span>
                    )}
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontWeight: 800, fontSize: 14 }}>{p.name}</div>
                    <div style={{ fontSize: 11, color: "#94a3b8" }}>
                      {pct}% · Шаров: {p.balls}
                    </div>
                  </div>
                  <div style={{ fontWeight: 900, color: "#a78bfa", display: "flex", alignItems: "center", gap: 4 }}>
                    {p.stake} <TonIcon size={14} />
                  </div>
                </div>
              );
            })}
          </div>

          {joined && phase === "lobby" && (
            <div style={{ textAlign: "center", marginTop: 14, color: "#94a3b8", fontSize: 13 }}>
              Ждём соперника…
            </div>
          )}
        </div>
      )}

      {(phase === "racing" || phase === "finished") && (
        <div style={canvasWrap}>
          <canvas
            ref={canvasRef}
            width={TRACK_W}
            height={560}
            style={{ width: "100%", maxWidth: 360, borderRadius: 16, display: "block", margin: "0 auto" }}
          />
          <div style={raceHud}>
            <button
              type="button"
              style={hudBtn}
              onClick={() => { followLeader.current = !followLeader.current; }}
            >
              👁 За лидером
            </button>
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
              {players.map((p) => (
                <div key={p.id} style={{ ...miniChip, borderColor: p.color }}>
                  <div style={{ ...miniAv, background: p.color }}>{initials(p.name)}</div>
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
            <div style={{ ...avatarBig, background: winner.color }}>{initials(winner.name)}</div>
            <div style={{ fontSize: 14, color: "#94a3b8", marginTop: 10 }}>Победитель</div>
            <div style={{ fontSize: 22, fontWeight: 900 }}>{winner.name}</div>
            <div style={{ fontSize: 28, fontWeight: 900, color: "#4ade80", marginTop: 6, display: "flex", alignItems: "center", justifyContent: "center", gap: 6 }}>
              +{totalPot.toFixed(2)} <TonIcon size={22} />
            </div>
            <button
              type="button"
              style={againBtn}
              onClick={() => {
                setPhase("lobby");
                setPlayers([]);
                setJoined(false);
                setWinner(null);
              }}
            >
              Ещё раз
            </button>
          </div>
        </div>
      )}

      {phase === "lobby" && !joined && (
        <div style={betBar}>
          <div style={{ display: "flex", justifyContent: "flex-start", marginBottom: 8 }}>
            <div style={{
              display: "inline-flex", alignItems: "center", gap: 2, padding: 3,
              borderRadius: 999, background: "rgba(255,255,255,0.08)", border: "1px solid rgba(255,255,255,0.12)",
            }}>
              <button
                type="button"
                disabled={busy || !canBet}
                onClick={() => setBetMode("gift")}
                style={{
                  width: 40, height: 30, borderRadius: 999, border: "none",
                  cursor: canBet && !busy ? "pointer" : "default",
                  display: "flex", alignItems: "center", justifyContent: "center", fontSize: 16,
                  background: betMode === "gift" ? "#3b82f6" : "transparent",
                  color: betMode === "gift" ? "#fff" : "rgba(255,255,255,0.55)",
                  opacity: canBet && !busy ? 1 : 0.5,
                }}
              >
                🎁
              </button>
              <button
                type="button"
                disabled={busy || !canBet}
                onClick={() => setBetMode("ton")}
                style={{
                  width: 40, height: 30, borderRadius: 999, border: "none",
                  cursor: canBet && !busy ? "pointer" : "default",
                  display: "flex", alignItems: "center", justifyContent: "center", fontSize: 15,
                  background: betMode === "ton" ? "#3b82f6" : "transparent",
                  color: betMode === "ton" ? "#fff" : "rgba(255,255,255,0.55)",
                  opacity: canBet && !busy ? 1 : 0.5,
                }}
              >
                <TonIcon size={22} />
              </button>
            </div>
          </div>

          {betMode === "ton" ? (
            <>
              <div style={{ display: "flex", gap: 8, alignItems: "center", width: "100%" }}>
                {chips.map((v, i) => (
                  <button
                    key={i}
                    type="button"
                    disabled={busy || !canBet || v > tonBalance}
                    onClick={() => placeBet(v)}
                    style={{
                      flex: "1 1 0", minWidth: 0, height: 52,
                      opacity: busy || !canBet || v > tonBalance ? 0.45 : 1,
                      cursor: busy || !canBet ? "not-allowed" : "pointer",
                      display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 6,
                      padding: "0 6px", borderRadius: 16, fontWeight: 900, fontSize: 17,
                      background: "#12121a", border: "1px solid rgba(255,255,255,0.12)",
                      color: "#f1f5f9", fontFamily: "inherit",
                    }}
                  >
                    <span>{v}</span>
                    <TonIcon size={18} />
                  </button>
                ))}
                <button
                  type="button"
                  disabled={busy || !canBet || tonBalance < MIN_STAKE}
                  onClick={() => placeBet(Math.floor(tonBalance * 1000) / 1000)}
                  style={{
                    flex: "1.15 1 0", minWidth: 0, height: 52,
                    opacity: busy || !canBet || tonBalance < MIN_STAKE ? 0.45 : 1,
                    cursor: busy || !canBet ? "not-allowed" : "pointer",
                    padding: "0 8px", borderRadius: 16, fontWeight: 900, fontSize: 14,
                    background: "#12121a", border: "1px solid rgba(255,255,255,0.12)",
                    color: "#f1f5f9", whiteSpace: "nowrap", fontFamily: "inherit",
                  }}
                >
                  Ва-банк
                </button>
              </div>
              <div style={{ textAlign: "center", marginTop: 4, fontSize: 11, color: "#94a3b8", fontWeight: 600 }}>
                Баланс: <span style={{ color: "#4ade80", fontWeight: 800 }}>{tonBalance.toFixed(2)} TON</span>
              </div>
            </>
          ) : (
            <div style={{ display: "flex", gap: 10, alignItems: "center", width: "100%" }}>
              <button
                type="button"
                disabled={!canBet || busy}
                style={{
                  flex: 1, padding: "12px 16px", borderRadius: 999, border: "none",
                  background: "#f1f5f9", color: "#0f172a", fontWeight: 800, fontSize: 14,
                  cursor: canBet && !busy ? "pointer" : "not-allowed", opacity: canBet && !busy ? 1 : 0.5,
                }}
              >
                Выбрать гифты (скоро)
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function drawTrack(
  ctx: CanvasRenderingContext2D,
  obstacles: Obstacle[],
  balls: Ball[],
  camY: number,
  time: number,
  leaderName: string,
  players: Player[],
) {
  const W = TRACK_W;
  const H = 560;
  ctx.clearRect(0, 0, W, H);

  const grad = ctx.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, "#1e293b");
  grad.addColorStop(0.45, "#334155");
  grad.addColorStop(1, "#0f172a");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  ctx.fillStyle = "rgba(255,255,255,0.06)";
  for (let y = 0; y < H; y += 14) {
    for (let x = 14; x < W - 14; x += 14) {
      ctx.beginPath();
      ctx.arc(x, y, 1, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  ctx.fillStyle = "rgba(226,232,240,0.15)";
  ctx.fillRect(0, 0, 8, H);
  ctx.fillRect(W - 8, 0, 8, H);

  const viewY = camY;

  for (const o of obstacles) {
    const sy = o.y - viewY;
    if (sy < -100 || sy > H + 100) continue;

    if (o.type === "boost") {
      ctx.fillStyle = "rgba(74,222,128,0.35)";
      roundRect(ctx, o.x, sy, o.w, o.h, 6);
      ctx.fill();
      ctx.fillStyle = "#4ade80";
      ctx.font = "bold 14px Inter,sans-serif";
      ctx.fillText("▼", o.x + o.w / 2 - 6, sy + 18);
    } else if (o.type === "slow") {
      ctx.fillStyle = "rgba(244,63,94,0.3)";
      roundRect(ctx, o.x, sy, o.w, o.h, 6);
      ctx.fill();
    } else if (o.type === "gravity") {
      const g = o.gMult ?? 1;
      ctx.fillStyle = g > 1.2 ? "rgba(251,146,60,0.18)" : g < 0.8 ? "rgba(56,189,248,0.18)" : "rgba(148,163,184,0.1)";
      roundRect(ctx, o.x, sy, o.w, o.h, 4);
      ctx.fill();
    } else if (o.type === "bumper") {
      if (o.x < 0) continue;
      ctx.fillStyle = "#e2e8f0";
      ctx.beginPath();
      ctx.moveTo(o.x + o.w / 2, sy);
      ctx.lineTo(o.x + o.w, sy + o.h);
      ctx.lineTo(o.x, sy + o.h);
      ctx.closePath();
      ctx.fill();
    } else if (o.type === "cannon") {
      ctx.fillStyle = "#0ea5e9";
      roundRect(ctx, o.x, sy, o.w, o.h, 4);
      ctx.fill();
    } else if (o.type === "gate") {
      const period = o.period ?? 2;
      const openAmount = (Math.sin(time * ((Math.PI * 2) / period) + (o.phase ?? 0)) + 1) / 2;
      const gap = 28 + openAmount * (o.w ?? 48);
      const leftX = TRACK_W / 2 - gap / 2 - 78;
      const rightX = TRACK_W / 2 + gap / 2;
      ctx.fillStyle = "#f43f5e";
      roundRect(ctx, leftX, sy, 78, o.h + 2, 3);
      ctx.fill();
      roundRect(ctx, rightX, sy, 78, o.h + 2, 3);
      ctx.fill();
      ctx.fillStyle = "rgba(255,255,255,0.5)";
      ctx.fillRect(leftX + 8, sy + 4, 62, 3);
      ctx.fillRect(rightX + 8, sy + 4, 62, 3);
    } else if (o.type === "swing") {
      const ang = (o.angle ?? 0) + Math.sin(time * (o.speed ?? 1.4) + (o.phase ?? 0)) * 0.95;
      const hw = (o.w ?? 100) / 2;
      ctx.save();
      ctx.translate(o.x, sy);
      ctx.rotate(ang);
      ctx.fillStyle = "#fbbf24";
      roundRect(ctx, -hw, -5, hw * 2, 10, 3);
      ctx.fill();
      ctx.restore();
    } else if (o.type === "flipper") {
      const period = o.period ?? 2;
      const open = (Math.sin(time * ((Math.PI * 2) / period) + (o.phase ?? 0)) + 1) / 2;
      const armLen = 58;
      const gap = 18 + open * 55;
      const lx = TRACK_W / 2 - gap / 2 - armLen;
      const rx = TRACK_W / 2 + gap / 2;
      ctx.fillStyle = "#22d3ee";
      roundRect(ctx, lx, sy, armLen - 10, 14, 4);
      ctx.fill();
      ctx.fillStyle = "#fbbf24";
      roundRect(ctx, lx + armLen - 14, sy - 2, 16, 18, 4);
      ctx.fill();
      ctx.fillStyle = "#22d3ee";
      roundRect(ctx, rx + 10, sy, armLen - 10, 14, 4);
      ctx.fill();
      ctx.fillStyle = "#fbbf24";
      roundRect(ctx, rx, sy - 2, 16, 18, 4);
      ctx.fill();
      ctx.fillStyle = "#fbbf24";
      ctx.beginPath();
      ctx.arc(TRACK_W / 2, sy + 7, 9, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const fy = FINISH_Y - viewY;
  if (fy > -30 && fy < H + 30) {
    const sq = 12;
    for (let i = 0; i < Math.ceil(W / sq); i++) {
      ctx.fillStyle = (i + Math.floor(fy / sq)) % 2 === 0 ? "#f8fafc" : "#0f172a";
      ctx.fillRect(i * sq, fy, sq, 18);
    }
  }

  let leaderBall: Ball | null = null;
  let bestY = -1;
  for (const b of balls) {
    if (!b.finished && b.y > bestY) {
      bestY = b.y;
      leaderBall = b;
    }
  }

  for (const b of balls) {
    const sy = b.y - viewY;
    if (sy < -24 || sy > H + 24) continue;

    ctx.beginPath();
    ctx.arc(b.x, sy, b.r, 0, Math.PI * 2);
    if (b.isSplit && b.color2) {
      const g = ctx.createLinearGradient(b.x - b.r, sy, b.x + b.r, sy);
      g.addColorStop(0, b.color);
      g.addColorStop(0.5, b.color);
      g.addColorStop(0.5, b.color2);
      g.addColorStop(1, b.color2);
      ctx.fillStyle = g;
    } else {
      ctx.fillStyle = b.color;
    }
    ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,0.45)";
    ctx.lineWidth = 1.2;
    ctx.stroke();

    const owner = players.find((p) => p.id === b.playerId);
    const lab = initials(owner?.name || "?");
    ctx.fillStyle = "#0f172a";
    ctx.font = "bold 7px Inter,sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(lab, b.x, sy);
    ctx.textAlign = "start";
    ctx.textBaseline = "alphabetic";
  }

  if (leaderBall && leaderName) {
    const sy = leaderBall.y - viewY;
    if (sy > 20 && sy < H - 40) {
      ctx.fillStyle = "#f8fafc";
      ctx.font = "bold 11px Inter,sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(leaderName, leaderBall.x, sy - 28);
      ctx.fillStyle = "#f43f5e";
      ctx.beginPath();
      ctx.moveTo(leaderBall.x - 8, sy - 18);
      ctx.lineTo(leaderBall.x, sy - 10);
      ctx.lineTo(leaderBall.x + 8, sy - 18);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(leaderBall.x - 8, sy - 14);
      ctx.lineTo(leaderBall.x, sy - 6);
      ctx.lineTo(leaderBall.x + 8, sy - 14);
      ctx.closePath();
      ctx.fill();
      ctx.textAlign = "start";
    }
  }
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

const root: CSSProperties = {
  minHeight: "100dvh",
  background: "radial-gradient(ellipse at 50% 0%, #1e1b4b 0%, #0a0612 55%)",
  color: "#e2e8f0",
  fontFamily: "Inter, system-ui, sans-serif",
  paddingBottom: 130,
};
const header: CSSProperties = { display: "flex", alignItems: "center", padding: "12px 14px", gap: 8 };
const backBtn: CSSProperties = {
  width: 36, height: 36, borderRadius: 10, border: "none",
  background: "rgba(255,255,255,0.06)", color: "#94a3b8", fontSize: 18, cursor: "pointer",
};
const lobbyWrap: CSSProperties = { padding: "0 16px 20px" };
const ringBox: CSSProperties = { display: "flex", justifyContent: "center", margin: "6px 0 14px" };
const ring: CSSProperties = {
  width: 220, height: 220, borderRadius: "50%", border: "10px solid #334155",
  background: "radial-gradient(circle at 50% 40%, #1e293b, #0f172a)",
  position: "relative", boxShadow: "inset 0 0 40px rgba(0,0,0,0.5)", overflow: "hidden",
};
const statsRow: CSSProperties = { display: "flex", justifyContent: "space-between", marginBottom: 6 };
const statLabel: CSSProperties = { fontSize: 11, color: "#64748b" };
const statVal: CSSProperties = { fontSize: 17, fontWeight: 900 };
const countdownBig: CSSProperties = {
  textAlign: "center", fontSize: 52, fontWeight: 900, color: "#a78bfa",
  margin: "8px 0", textShadow: "0 0 28px rgba(167,139,250,0.45)",
};
const playerRow: CSSProperties = {
  display: "flex", alignItems: "center", gap: 10, padding: "9px 12px",
  background: "rgba(255,255,255,0.04)", borderRadius: 12, marginBottom: 6,
};
const avatar: CSSProperties = {
  width: 34, height: 34, borderRadius: "50%", display: "flex",
  alignItems: "center", justifyContent: "center", flexShrink: 0,
};
const canvasWrap: CSSProperties = { padding: "0 8px" };
const raceHud: CSSProperties = {
  display: "flex", justifyContent: "space-between", alignItems: "center",
  padding: "8px 12px", maxWidth: 360, margin: "0 auto", gap: 8,
};
const hudBtn: CSSProperties = {
  background: "rgba(255,255,255,0.06)", border: "none", borderRadius: 8,
  padding: "6px 10px", color: "#94a3b8", fontSize: 12, fontWeight: 700, cursor: "pointer",
};
const miniChip: CSSProperties = {
  display: "flex", alignItems: "center", gap: 5, padding: "3px 8px",
  borderRadius: 20, border: "1.5px solid", background: "rgba(255,255,255,0.04)",
};
const miniAv: CSSProperties = {
  width: 18, height: 18, borderRadius: "50%", display: "flex",
  alignItems: "center", justifyContent: "center", fontSize: 8, fontWeight: 800, color: "#0f172a",
};
const betBar: CSSProperties = {
  position: "fixed", left: 0, right: 0, bottom: 62, zIndex: 40,
  padding: "6px 12px 10px",
  background: "transparent",
};
const winnerOverlay: CSSProperties = {
  position: "fixed", inset: 0, background: "rgba(0,0,0,0.7)",
  display: "flex", alignItems: "center", justifyContent: "center", zIndex: 50, padding: 20,
};
const winnerCard: CSSProperties = {
  background: "linear-gradient(160deg, #1e1b4b, #0f172a)", borderRadius: 20,
  padding: "28px 32px", textAlign: "center",
  border: "1px solid rgba(167,139,250,0.3)", boxShadow: "0 20px 50px rgba(0,0,0,0.5)", minWidth: 240,
};
const avatarBig: CSSProperties = {
  width: 64, height: 64, borderRadius: "50%", margin: "0 auto",
  display: "flex", alignItems: "center", justifyContent: "center",
  fontSize: 22, fontWeight: 900, color: "#0f172a",
};
const againBtn: CSSProperties = {
  marginTop: 18, width: "100%", padding: "12px", borderRadius: 12, border: "none",
  background: "linear-gradient(135deg, #7c3aed, #a855f7)", color: "#fff",
  fontWeight: 800, fontSize: 15, cursor: "pointer",
};
