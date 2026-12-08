/**
 * Race — 1:1 visual match to Portals-style marble race
 * 30 balls by stake %, first across finish wins.
 * Bet bar = Arena style.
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
          id: "bot-1", name: "GreyGem", stake: botStake,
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

      const { balls, firstFinishId, firstBall } = stepPhysics(
        ballsRef.current, track.obstacles, timeRef.current, dt,
      );
      ballsRef.current = balls;
      setFinishedCount(balls.filter((b) => b.finished).length);

      let bestY = -1, bestPid = "";
      for (const b of balls) {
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
        setTimeout(() => { setWinner(w); setPhase("finished"); }, 900);
      }

      if (followLeader.current) {
        cameraY.current += (Math.max(0, bestY - 220) - cameraY.current) * 0.12;
      }

      draw(ctx, track.obstacles, balls, cameraY.current, timeRef.current, leaderNameRef.current, players);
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
                {Array.from({ length: Math.min(30, players.reduce((s, p) => s + p.balls, 0) || 0) }).map((_, i) => {
                  const p = players[i % Math.max(1, players.length)];
                  if (!p) return null;
                  const ang = (i / 30) * Math.PI * 2 - Math.PI / 2;
                  const rr = 22 + (i % 6) * 8;
                  return (
                    <div
                      key={i}
                      style={{
                        position: "absolute",
                        width: 13, height: 13, borderRadius: "50%",
                        background: p.color === C.blackBall
                          ? `radial-gradient(circle at 35% 30%, #4b5563, ${C.blackBall} 60%, #0a0a0a)`
                          : `radial-gradient(circle at 35% 30%, #d8b4fe, ${p.color} 55%, #5b21b6)`,
                        left: `calc(50% + ${Math.cos(ang) * rr}px - 6.5px)`,
                        top: `calc(50% + ${Math.sin(ang) * rr}px - 6.5px)`,
                        boxShadow: "0 1px 3px rgba(0,0,0,0.5)",
                        border: "1px solid rgba(255,255,255,0.2)",
                      }}
                    />
                  );
                })}
              </div>
              {[0,1,2,3,4,5,6,7].map((i) => {
                const ang = (i / 8) * Math.PI * 2 - Math.PI / 2;
                const cols = ["#ef4444","#a855f7","#22c55e","#3b82f6","#eab308","#f472b6","#06b6d4","#f97316"];
                return (
                  <div key={i} style={{
                    position: "absolute", width: 10, height: 10, borderRadius: "50%",
                    background: cols[i],
                    left: `calc(50% + ${Math.cos(ang) * 104}px - 5px)`,
                    top: `calc(50% + ${Math.sin(ang) * 104}px - 5px)`,
                    boxShadow: "0 0 4px rgba(0,0,0,0.3)",
                  }} />
                );
              })}
            </div>
          </div>

          <div style={statsRow}>
            <div>
              <div style={statLabel}>Тотал</div>
              <div style={statVal}>{totalPot.toFixed(2)}</div>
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

          <div style={{ marginTop: 6 }}>
            {players.map((p) => {
              const pct = totalPot > 0 ? Math.round((p.stake / totalPot) * 100) : 0;
              return (
                <div key={p.id} style={playerRow}>
                  <div style={{
                    width: 36, height: 36, borderRadius: "50%", flexShrink: 0,
                    background: p.color,
                    display: "flex", alignItems: "center", justifyContent: "center",
                    border: "2px solid rgba(255,255,255,0.15)",
                    overflow: "hidden",
                  }}>
                    {p.photo ? (
                      <img src={p.photo} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                    ) : (
                      <span style={{ fontSize: 12, fontWeight: 800, color: "#fff" }}>{initials(p.name)}</span>
                    )}
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontWeight: 800, fontSize: 14 }}>{p.name}</div>
                    <div style={{ fontSize: 11, color: "#888" }}>{pct}% | Шаров: {p.balls}</div>
                  </div>
                  <div style={{ fontWeight: 900, fontSize: 14, display: "flex", alignItems: "center", gap: 4 }}>
                    {p.stake} <TonIcon size={15} />
                  </div>
                </div>
              );
            })}
          </div>

          {joined && phase === "lobby" && (
            <div style={{ textAlign: "center", marginTop: 12, color: "#888", fontSize: 13 }}>
              Ждём соперника…
            </div>
          )}
        </div>
      )}

      {(phase === "racing" || phase === "finished") && (
        <div style={{ padding: "0 6px" }}>
          <div style={{
            maxWidth: 340, margin: "0 auto", borderRadius: 18, overflow: "hidden",
            border: "3px solid #d0d8de",
            boxShadow: "0 8px 32px rgba(0,0,0,0.45)",
            background: C.trackGray,
          }}>
            <canvas
              ref={canvasRef}
              width={TRACK_W}
              height={580}
              style={{ width: "100%", display: "block" }}
            />
          </div>
          <div style={raceHud}>
            <button type="button" style={hudBtn} onClick={() => { followLeader.current = !followLeader.current; }}>
              👁 За лидером
            </button>
            <div style={{ display: "flex", gap: 6 }}>
              {players.map((p) => (
                <div key={p.id} style={{
                  display: "flex", alignItems: "center", gap: 5, padding: "3px 9px",
                  borderRadius: 20, border: `1.5px solid ${p.color}`,
                  background: "rgba(255,255,255,0.04)",
                }}>
                  <div style={{
                    width: 16, height: 16, borderRadius: "50%", background: p.color,
                    display: "flex", alignItems: "center", justifyContent: "center",
                    fontSize: 8, fontWeight: 800, color: "#fff",
                  }}>{initials(p.name)}</div>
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
            <div style={{
              width: 64, height: 64, borderRadius: "50%", margin: "0 auto",
              background: winner.color, display: "flex", alignItems: "center", justifyContent: "center",
              fontSize: 22, fontWeight: 900, color: "#fff",
              border: "3px solid rgba(255,255,255,0.2)",
            }}>{initials(winner.name)}</div>
            <div style={{ fontSize: 13, color: "#888", marginTop: 10 }}>Победитель</div>
            <div style={{ fontSize: 22, fontWeight: 900 }}>{winner.name}</div>
            <div style={{
              fontSize: 26, fontWeight: 900, color: "#4ade80", marginTop: 6,
              display: "flex", alignItems: "center", justifyContent: "center", gap: 6,
            }}>
              +{totalPot.toFixed(2)} <TonIcon size={22} />
            </div>
            <button type="button" style={againBtn} onClick={() => {
              setPhase("lobby"); setPlayers([]); setJoined(false); setWinner(null);
            }}>Ещё раз</button>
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
              <button type="button" disabled={busy || !canBet} onClick={() => setBetMode("gift")}
                style={{
                  width: 40, height: 30, borderRadius: 999, border: "none",
                  cursor: canBet && !busy ? "pointer" : "default",
                  display: "flex", alignItems: "center", justifyContent: "center", fontSize: 16,
                  background: betMode === "gift" ? "#3b82f6" : "transparent",
                  color: betMode === "gift" ? "#fff" : "rgba(255,255,255,0.55)",
                  opacity: canBet && !busy ? 1 : 0.5,
                }}>🎁</button>
              <button type="button" disabled={busy || !canBet} onClick={() => setBetMode("ton")}
                style={{
                  width: 40, height: 30, borderRadius: 999, border: "none",
                  cursor: canBet && !busy ? "pointer" : "default",
                  display: "flex", alignItems: "center", justifyContent: "center",
                  background: betMode === "ton" ? "#3b82f6" : "transparent",
                  opacity: canBet && !busy ? 1 : 0.5,
                }}><TonIcon size={22} /></button>
            </div>
          </div>
          {betMode === "ton" ? (
            <>
              <div style={{ display: "flex", gap: 8, alignItems: "center", width: "100%" }}>
                {chips.map((v, i) => (
                  <button key={i} type="button" disabled={busy || !canBet || v > tonBalance}
                    onClick={() => placeBet(v)}
                    style={{
                      flex: "1 1 0", minWidth: 0, height: 52,
                      opacity: busy || !canBet || v > tonBalance ? 0.45 : 1,
                      cursor: busy || !canBet ? "not-allowed" : "pointer",
                      display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 6,
                      padding: "0 6px", borderRadius: 16, fontWeight: 900, fontSize: 17,
                      background: "#12121a", border: "1px solid rgba(255,255,255,0.12)",
                      color: "#f1f5f9", fontFamily: "inherit",
                    }}>
                    <span>{v}</span><TonIcon size={18} />
                  </button>
                ))}
                <button type="button" disabled={busy || !canBet || tonBalance < MIN_STAKE}
                  onClick={() => placeBet(Math.floor(tonBalance * 1000) / 1000)}
                  style={{
                    flex: "1.15 1 0", minWidth: 0, height: 52,
                    opacity: busy || !canBet || tonBalance < MIN_STAKE ? 0.45 : 1,
                    cursor: busy || !canBet ? "not-allowed" : "pointer",
                    padding: "0 8px", borderRadius: 16, fontWeight: 900, fontSize: 14,
                    background: "#12121a", border: "1px solid rgba(255,255,255,0.12)",
                    color: "#f1f5f9", whiteSpace: "nowrap", fontFamily: "inherit",
                  }}>Ва-банк</button>
              </div>
              <div style={{ textAlign: "center", marginTop: 4, fontSize: 11, color: "#94a3b8", fontWeight: 600 }}>
                Баланс: <span style={{ color: "#4ade80", fontWeight: 800 }}>{tonBalance.toFixed(2)} TON</span>
              </div>
            </>
          ) : (
            <button type="button" disabled={!canBet || busy} style={{
              width: "100%", padding: "12px 16px", borderRadius: 999, border: "none",
              background: "#f1f5f9", color: "#0f172a", fontWeight: 800, fontSize: 14,
              cursor: canBet && !busy ? "pointer" : "not-allowed", opacity: canBet && !busy ? 1 : 0.5,
            }}>Выбрать гифты (скоро)</button>
          )}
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
  const H = 580;
  ctx.clearRect(0, 0, W, H);

  const worldH = FINISH_Y + 80;
  for (let py = 0; py < H; py++) {
    const wy = camY + py;
    const t = Math.max(0, Math.min(1, wy / worldH));
    let col = C.trackGray;
    if (t < 0.22) col = C.trackGreen;
    else if (t < 0.5) col = C.trackGray;
    else if (t < 0.78) col = C.trackTeal;
    else col = C.trackGrayDark;
    ctx.fillStyle = col;
    ctx.fillRect(0, py, W, 1);
  }

  ctx.fillStyle = "rgba(0,0,0,0.07)";
  for (let y = 0; y < H; y += 12) {
    for (let x = 16; x < W - 16; x += 12) {
      ctx.beginPath();
      ctx.arc(x, y, 1.15, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  ctx.fillStyle = C.wall;
  ctx.fillRect(0, 0, 10, H);
  ctx.fillRect(W - 10, 0, 10, H);
  ctx.fillStyle = C.wallEdge;
  ctx.fillRect(10, 0, 2, H);
  ctx.fillRect(W - 12, 0, 2, H);

  const viewY = camY;

  for (const o of obstacles) {
    const sy = o.y - viewY;
    if (sy < -120 || sy > H + 120) continue;

    if (o.type === "boost") {
      ctx.fillStyle = "rgba(74,222,128,0.4)";
      rr(ctx, o.x, sy, o.w, o.h, 6); ctx.fill();
      ctx.fillStyle = C.boost;
      ctx.font = "bold 16px Inter,sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("▼", o.x + o.w / 2, sy + o.h / 2 + 5);
      ctx.textAlign = "start";
    } else if (o.type === "slow") {
      ctx.fillStyle = "rgba(192,132,252,0.35)";
      rr(ctx, o.x, sy, o.w, o.h, 6); ctx.fill();
    } else if (o.type === "gravity") {
      const g = o.gMult ?? 1;
      ctx.fillStyle = g > 1.2 ? "rgba(251,146,60,0.2)" : g < 0.8 ? "rgba(56,189,248,0.2)" : "rgba(0,0,0,0.06)";
      rr(ctx, o.x, sy, o.w, o.h, 4); ctx.fill();
    } else if (o.type === "bumper") {
      if (o.x < 0) continue;
      ctx.fillStyle = C.bumper;
      ctx.beginPath();
      ctx.moveTo(o.x + o.w / 2, sy);
      ctx.lineTo(o.x + o.w + 2, sy + o.h);
      ctx.lineTo(o.x - 2, sy + o.h);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = "rgba(0,0,0,0.12)";
      ctx.lineWidth = 1;
      ctx.stroke();
    } else if (o.type === "cannon") {
      ctx.fillStyle = "#0ea5e9";
      rr(ctx, o.x, sy, o.w, o.h, 4); ctx.fill();
    } else if (o.type === "gate") {
      const period = o.period ?? 2;
      const openAmount = (Math.sin(time * ((Math.PI * 2) / period) + (o.phase ?? 0)) + 1) / 2;
      const gap = 30 + openAmount * (o.w ?? 50);
      const leftX = TRACK_W / 2 - gap / 2 - 72;
      const rightX = TRACK_W / 2 + gap / 2;
      ctx.fillStyle = C.gate;
      rr(ctx, leftX, sy, 72, 16, 4); ctx.fill();
      rr(ctx, rightX, sy, 72, 16, 4); ctx.fill();
      ctx.fillStyle = C.gateLine;
      ctx.fillRect(leftX + 10, sy + 6, 52, 4);
      ctx.fillRect(rightX + 10, sy + 6, 52, 4);
    } else if (o.type === "swing") {
      const ang = (o.angle ?? 0) + Math.sin(time * (o.speed ?? 1.4) + (o.phase ?? 0)) * 0.85;
      const hw = (o.w ?? 100) / 2;
      ctx.save();
      ctx.translate(o.x, sy);
      ctx.rotate(ang);
      ctx.fillStyle = o.x < TRACK_W / 2 ? C.barrierRed : C.barrierBlue;
      rr(ctx, -hw, -6, hw * 2, 12, 4); ctx.fill();
      ctx.restore();
    } else if (o.type === "flipper") {
      const period = o.period ?? 2;
      const open = (Math.sin(time * ((Math.PI * 2) / period) + (o.phase ?? 0)) + 1) / 2;
      const armLen = 62;
      const gap = 16 + open * 58;
      const lx = TRACK_W / 2 - gap / 2 - armLen;
      const rx = TRACK_W / 2 + gap / 2;
      ctx.fillStyle = C.flipper;
      rr(ctx, lx, sy, armLen - 12, 16, 5); ctx.fill();
      ctx.fillStyle = C.flipperTip;
      rr(ctx, lx + armLen - 16, sy - 3, 18, 22, 5); ctx.fill();
      ctx.fillStyle = C.flipper;
      rr(ctx, rx + 12, sy, armLen - 12, 16, 5); ctx.fill();
      ctx.fillStyle = C.flipperTip;
      rr(ctx, rx, sy - 3, 18, 22, 5); ctx.fill();
      ctx.fillStyle = C.flipperHinge;
      const cx = TRACK_W / 2, cy = sy + 8;
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (Math.PI / 3) * i - Math.PI / 6;
        const px = cx + Math.cos(a) * 11;
        const py = cy + Math.sin(a) * 11;
        if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
    }
  }

  const fy = FINISH_Y - viewY;
  if (fy > -30 && fy < H + 30) {
    const sq = 14;
    for (let i = 0; i < Math.ceil(W / sq); i++) {
      for (let j = 0; j < 2; j++) {
        ctx.fillStyle = (i + j) % 2 === 0 ? C.checkLight : C.checkDark;
        ctx.fillRect(i * sq, fy + j * sq, sq, sq);
      }
    }
  }

  let leaderBall: Ball | null = null;
  let bestY = -1;
  for (const b of balls) {
    if (!b.finished && b.y > bestY) { bestY = b.y; leaderBall = b; }
  }

  for (const b of balls) {
    const sy = b.y - viewY;
    if (sy < -30 || sy > H + 30) continue;

    const isDark = b.color === C.blackBall || b.color === "#1f2937" || (b.color && b.color.startsWith("#1"));
    const grd = ctx.createRadialGradient(b.x - 3, sy - 3, 1, b.x, sy, b.r + 1);
    if (b.isSplit && b.color2) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(b.x, sy, b.r, 0, Math.PI * 2);
      ctx.clip();
      ctx.fillStyle = b.color;
      ctx.fillRect(b.x - b.r, sy - b.r, b.r, b.r * 2);
      ctx.fillStyle = b.color2;
      ctx.fillRect(b.x, sy - b.r, b.r, b.r * 2);
      ctx.restore();
    } else if (isDark) {
      grd.addColorStop(0, "#4b5563");
      grd.addColorStop(0.45, "#1f2937");
      grd.addColorStop(1, "#0a0a0a");
      ctx.beginPath();
      ctx.arc(b.x, sy, b.r, 0, Math.PI * 2);
      ctx.fillStyle = grd;
      ctx.fill();
      ctx.strokeStyle = "rgba(127,29,29,0.7)";
      ctx.lineWidth = 1.5;
      ctx.stroke();
    } else {
      grd.addColorStop(0, "#e9d5ff");
      grd.addColorStop(0.35, b.color || C.purple);
      grd.addColorStop(1, "#4c1d95");
      ctx.beginPath();
      ctx.arc(b.x, sy, b.r, 0, Math.PI * 2);
      ctx.fillStyle = grd;
      ctx.fill();
      ctx.strokeStyle = "rgba(255,255,255,0.25)";
      ctx.lineWidth = 1;
      ctx.stroke();
    }

    const owner = players.find((p) => p.id === b.playerId);
    const lab = initials(owner?.name || "?");
    ctx.fillStyle = isDark ? "#e5e7eb" : "#1e1033";
    ctx.font = "bold 8px Inter,system-ui,sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(lab, b.x, sy + 0.5);
    ctx.textAlign = "start";
    ctx.textBaseline = "alphabetic";
  }

  if (leaderBall && leaderName) {
    const sy = leaderBall.y - viewY;
    if (sy > 30 && sy < H - 50) {
      ctx.fillStyle = "#ffffff";
      ctx.font = "bold 12px Inter,system-ui,sans-serif";
      ctx.textAlign = "center";
      ctx.shadowColor = "rgba(0,0,0,0.5)";
      ctx.shadowBlur = 4;
      ctx.fillText(leaderName, leaderBall.x, sy - 32);
      ctx.shadowBlur = 0;
      ctx.fillStyle = "#ef4444";
      for (const dy of [-22, -15]) {
        ctx.beginPath();
        ctx.moveTo(leaderBall.x - 9, sy + dy);
        ctx.lineTo(leaderBall.x, sy + dy + 9);
        ctx.lineTo(leaderBall.x + 9, sy + dy);
        ctx.closePath();
        ctx.fill();
      }
      ctx.textAlign = "start";
    }
  }
}

function rr(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

const root: CSSProperties = {
  minHeight: "100dvh", background: C.bg, color: "#e8e8e8",
  fontFamily: "Inter, system-ui, sans-serif", paddingBottom: 130,
};
const header: CSSProperties = { display: "flex", alignItems: "center", padding: "12px 14px", gap: 8 };
const backBtn: CSSProperties = {
  width: 36, height: 36, borderRadius: 10, border: "none",
  background: "rgba(255,255,255,0.06)", color: "#999", fontSize: 18, cursor: "pointer",
};
const lobbyWrap: CSSProperties = { padding: "0 16px 16px" };
const ringOuter: CSSProperties = {
  width: 220, height: 220, borderRadius: "50%", position: "relative",
  background: "linear-gradient(145deg, #e8eef2, #c5d0d6)",
  boxShadow: "0 4px 24px rgba(0,0,0,0.4), inset 0 0 0 10px #dfe6eb",
};
const ringInner: CSSProperties = {
  position: "absolute", inset: 14, borderRadius: "50%",
  background: "radial-gradient(circle at 50% 40%, #3a4550, #1a1f26)",
  overflow: "hidden",
};
const statsRow: CSSProperties = { display: "flex", justifyContent: "space-between", marginBottom: 4 };
const statLabel: CSSProperties = { fontSize: 11, color: "#666" };
const statVal: CSSProperties = { fontSize: 17, fontWeight: 900 };
const countdownBig: CSSProperties = {
  textAlign: "center", fontSize: 52, fontWeight: 900, color: "#a855f7",
  margin: "6px 0", textShadow: "0 0 24px rgba(168,85,247,0.4)",
};
const playerRow: CSSProperties = {
  display: "flex", alignItems: "center", gap: 10, padding: "8px 12px",
  background: "rgba(255,255,255,0.04)", borderRadius: 12, marginBottom: 6,
};
const raceHud: CSSProperties = {
  display: "flex", justifyContent: "space-between", alignItems: "center",
  padding: "8px 8px", maxWidth: 340, margin: "0 auto", gap: 8,
};
const hudBtn: CSSProperties = {
  background: "rgba(255,255,255,0.07)", border: "none", borderRadius: 8,
  padding: "6px 10px", color: "#aaa", fontSize: 12, fontWeight: 700, cursor: "pointer",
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
