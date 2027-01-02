/**
 * Premium Mines — Stake-style 5×5
 * All cells show royal dog. After bet and on cell open the real video plays once
 * (black bg removed via blend). Click the same safe cell again to replay.
 */
import { useState, useEffect, useRef, type CSSProperties } from "react";
import { haptic, hapticNotify } from "@/lib/telegram";
import { translations, type Lang } from "@/lib/i18n";
import { tr } from "@/lib/tr";
import CasinoBetBar, { MineCountSelector } from "@/components/CasinoBetBar";

type Cell = "hidden" | "safe" | "mine";

interface MineGameState {
  id: number;
  stake: number;
  minesCount: number;
  revealed: Cell[][];
  multiplier: number;
  status: "active" | "won" | "lost";
  payout: number | null;
  safeCount: number;
}

const MINE_OPTIONS = [3, 5, 10, 15];
const BET_PRESETS = [1, 2, 5, 10, 25, 50];
const MIN_BET = 1;
const GRID = 5;
const LS_KEY = (tid: string) => `mines_active_${tid}`;
const DOG_STATIC = "/mines/dog-static.png";
const DOG_VIDEO = "/mines/dog-dance.mp4";

function formatTon(v: number): string {
  const x = Math.round(v * 1000) / 1000;
  return x % 1 === 0 ? x.toFixed(1) : String(x);
}

function nextStepMult(safeOpened: number, mines: number): number {
  const total = 25;
  const safe = total - mines;
  if (safe <= 0) return 1;
  const opened = Math.max(0, Math.min(safeOpened, safe));
  let m = 1;
  for (let i = 0; i < opened; i++) {
    const den = safe - i;
    if (den <= 0) break;
    m *= (total - i) / den;
  }
  if (opened < safe) {
    const den = safe - opened;
    const rem = total - opened;
    if (den > 0 && rem > 0) m *= rem / den;
  }
  if (!Number.isFinite(m) || m < 1) return 1;
  return Math.round(m * 0.97 * 100) / 100;
}

function multSteps(safeOpened: number, mines: number, count = 7): number[] {
  const total = 25;
  const safe = total - mines;
  const out: number[] = [];
  const maxExtra = Math.max(0, safe - safeOpened);
  const n = Math.min(count, Math.max(1, maxExtra + 1));
  for (let i = 0; i < n; i++) {
    const v = nextStepMult(safeOpened + i, mines);
    if (!Number.isFinite(v)) break;
    out.push(v);
  }
  return out.length ? out : [1];
}

/** Video with black keyed out. Plays once on open, static after. Re-click always restarts. */
function DogCell({ playKey }: { playKey: number }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [showVideo, setShowVideo] = useState(false);
  const raf = useRef(0);
  const playing = useRef(false);

  const stop = () => {
    playing.current = false;
    cancelAnimationFrame(raf.current);
    setShowVideo(false);
  };

  const drawLoop = () => {
    if (!playing.current) return;
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (video && canvas && video.readyState >= 2 && !video.paused && !video.ended) {
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      if (ctx) {
        const w = canvas.width;
        const h = canvas.height;
        ctx.clearRect(0, 0, w, h);
        ctx.drawImage(video, 0, 0, w, h);
        try {
          const img = ctx.getImageData(0, 0, w, h);
          const d = img.data;
          for (let i = 0; i < d.length; i += 4) {
            const mx = Math.max(d[i], d[i + 1], d[i + 2]);
            if (mx < 30) d[i + 3] = 0;
            else if (mx < 60) d[i + 3] = Math.round(((mx - 30) / 30) * 255);
          }
          ctx.putImageData(img, 0, 0);
        } catch {
          /* */
        }
      }
    }
    raf.current = requestAnimationFrame(drawLoop);
  };

  const startPlay = () => {
    const video = videoRef.current;
    if (!video) return;
    playing.current = true;
    setShowVideo(true);
    video.currentTime = 0;
    const p = video.play();
    if (p && typeof p.then === "function") {
      p.then(() => {
        cancelAnimationFrame(raf.current);
        drawLoop();
      }).catch(() => stop());
    } else {
      drawLoop();
    }
  };

  // Whenever playKey changes and is > 0, restart the video
  useEffect(() => {
    if (playKey <= 0) return;
    const video = videoRef.current;
    if (!video) return;
    if (video.readyState >= 2) {
      startPlay();
    } else {
      const onReady = () => startPlay();
      video.addEventListener("canplay", onReady, { once: true });
      video.load();
      return () => video.removeEventListener("canplay", onReady);
    }
    return () => cancelAnimationFrame(raf.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playKey]);

  return (
    <div className="mn-dog-wrap">
      <video
        ref={videoRef}
        src={DOG_VIDEO}
        muted
        playsInline
        preload="auto"
        onEnded={stop}
        style={{ display: "none" }}
      />
      <canvas
        ref={canvasRef}
        width={180}
        height={162}
        className="mn-dog"
        style={{ display: showVideo ? "block" : "none" }}
      />
      {!showVideo && <img src={DOG_STATIC} alt="" draggable={false} className="mn-dog" />}
    </div>
  );
}

function MineIcon({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <g stroke="#0a0a0a" strokeWidth="2.2" strokeLinecap="round">
        <line x1="12" y1="2.5" x2="12" y2="5.5" />
        <line x1="12" y1="18.5" x2="12" y2="21.5" />
        <line x1="2.5" y1="12" x2="5.5" y2="12" />
        <line x1="18.5" y1="12" x2="21.5" y2="12" />
        <line x1="5.2" y1="5.2" x2="7.3" y2="7.3" />
        <line x1="16.7" y1="16.7" x2="18.8" y2="18.8" />
        <line x1="18.8" y1="5.2" x2="16.7" y2="7.3" />
        <line x1="7.3" y1="16.7" x2="5.2" y2="18.8" />
      </g>
      <circle cx="12" cy="12" r="6.2" fill="#111111" stroke="#000" strokeWidth="1" />
      <circle cx="10.2" cy="10.2" r="1.5" fill="#3a3a3a" opacity="0.55" />
      <circle cx="12" cy="12" r="1.1" fill="#222" />
    </svg>
  );
}

export default function MinesGame({
  telegramId,
  balance,
  lang,
  onBalanceChange,
}: {
  telegramId: string;
  balance: number;
  lang: Lang;
  onBalanceChange: () => void;
}) {
  const t = translations[lang].games.mines;
  const [bet, setBet] = useState(1);
  const [mines, setMines] = useState(3);
  const [game, setGame] = useState<MineGameState | null>(null);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<{ msg: string; type: "success" | "error" | "info" } | null>(null);
  const [boomKey, setBoomKey] = useState<string | null>(null);
  const [flipKeys, setFlipKeys] = useState<Set<string>>(new Set());
  const [displayMult, setDisplayMult] = useState(1);
  const [cellKeys, setCellKeys] = useState<Record<string, number>>({});
  const resumeTried = useRef(false);

  const flash = (msg: string, type: "success" | "error" | "info" = "info") => {
    setToast({ msg, type });
    setTimeout(() => setToast(null), 2400);
  };

  const clearActiveLs = () => {
    try {
      localStorage.removeItem(LS_KEY(telegramId));
    } catch {
      /* */
    }
  };

  const saveActiveLs = (id: number) => {
    try {
      localStorage.setItem(LS_KEY(telegramId), String(id));
    } catch {
      /* */
    }
  };

  useEffect(() => {
    if (!telegramId || resumeTried.current) return;
    resumeTried.current = true;
    (async () => {
      try {
        const r = await fetch(`/api/mini/games/mines/active?telegramId=${encodeURIComponent(telegramId)}`);
        const d = await r.json().catch(() => ({}));
        if (r.ok && d?.game) {
          setGame(d.game as MineGameState);
          saveActiveLs(d.game.id);
          setDisplayMult(d.game.multiplier || 1);
        } else {
          const saved = localStorage.getItem(LS_KEY(telegramId));
          if (saved) {
            const r2 = await fetch(`/api/mini/games/mines/${saved}`);
            const d2 = await r2.json().catch(() => ({}));
            if (r2.ok && d2?.status === "active") {
              setGame(d2 as MineGameState);
              setDisplayMult(d2.multiplier || 1);
            } else clearActiveLs();
          }
        }
      } catch {
        /* */
      }
    })();
  }, [telegramId]);

  useEffect(() => {
    if (!game) return;
    setDisplayMult(game.multiplier || 1);
  }, [game?.multiplier, game?.id]);

  const startGame = async () => {
    if (busy) return;
    if (bet < MIN_BET || bet > balance + 1e-9) {
      flash(tr(lang, "Недостаточно TON"), "error");
      hapticNotify("error");
      return;
    }
    setBusy(true);
    try {
      const r = await fetch("/api/mini/games/mines/start", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ telegramId, stake: bet, minesCount: mines }),
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) {
        flash(d.error || tr(lang, "Ошибка старта"), "error");
        hapticNotify("error");
        return;
      }
      setGame(d as MineGameState);
      saveActiveLs(d.id);
      setDisplayMult(1);
      setFlipKeys(new Set());
      setBoomKey(null);
      setCellKeys({});
      onBalanceChange();
      haptic("medium");
    } catch {
      flash(tr(lang, "Сеть недоступна"), "error");
    } finally {
      setBusy(false);
    }
  };

  const reveal = async (row: number, col: number) => {
    if (!game || game.status !== "active" || busy) return;
    if (game.revealed[row]?.[col] !== "hidden") return;
    const left = 25 - game.minesCount - game.safeCount;
    if (left <= 0) return;
    setBusy(true);
    try {
      const r = await fetch("/api/mini/games/mines/reveal", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ telegramId, gameId: game.id, row, col }),
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) {
        flash(d.error || tr(lang, "Ошибка"), "error");
        return;
      }
      const key = `${row}-${col}`;
      setFlipKeys((prev) => new Set(prev).add(key));
      const g = (d.game ?? d) as MineGameState;
      const lost = d.hit === true || g.status === "lost";
      const won = g.status === "won";
      if (lost) {
        setBoomKey(key);
        setGame(g);
        clearActiveLs();
        hapticNotify("error");
        onBalanceChange();
      } else {
        setGame(g);
        setDisplayMult(Number(g.multiplier ?? d.multiplier) || 1);
        // Play the dog video once on this safe cell
        setCellKeys((prev) => ({ ...prev, [key]: (prev[key] || 0) + 1 }));
        haptic("light");
        if (won) {
          clearActiveLs();
          hapticNotify("success");
          onBalanceChange();
          flash(`+${formatTon(g.payout ?? 0)} TON`, "success");
        }
      }
    } catch {
      flash(tr(lang, "Сеть недоступна"), "error");
    } finally {
      setBusy(false);
    }
  };

  const cashout = async () => {
    if (!game || game.status !== "active" || busy) return;
    if (game.safeCount <= 0) return;
    setBusy(true);
    try {
      const r = await fetch("/api/mini/games/mines/cashout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ telegramId, gameId: game.id }),
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) {
        flash(d.error || tr(lang, "Ошибка кэшаута"), "error");
        return;
      }
      const payout = Number(d.payout ?? d.game?.payout ?? 0);
      const mult = Number(d.multiplier ?? d.game?.multiplier ?? game.multiplier);
      setGame({
        ...game,
        ...(d.game ?? {}),
        status: "won",
        payout,
        multiplier: mult,
      });
      clearActiveLs();
      hapticNotify("success");
      onBalanceChange();
      flash(`+${formatTon(payout)} TON`, "success");
    } catch {
      flash(tr(lang, "Сеть недоступна"), "error");
    } finally {
      setBusy(false);
    }
  };

  const isPlaying = game?.status === "active";
  const isOver = game?.status === "won" || game?.status === "lost";
  const steps = multSteps(game?.safeCount ?? 0, game?.minesCount ?? mines);
  const nextMult = nextStepMult(game?.safeCount ?? 0, game?.minesCount ?? mines);
  const cashoutAmt = game ? Math.round(game.stake * game.multiplier * 1000) / 1000 : 0;
  const gemsLeft = 25 - (game?.minesCount ?? mines) - (game?.safeCount ?? 0);

  return (
    <div style={root}>
      <style>{CSS}</style>
      {toast && <div className={`mn-toast mn-toast-${toast.type}`}>{toast.msg}</div>}

      <div style={header}>
        <div style={titleRow}>
          <span style={title}>Mines</span>
          <span style={titleDot}>·</span>
          <span style={subtitle}>Stake style · 5×5</span>
        </div>
      </div>

      <div style={hero}>
        <div style={heroLabel}>
          {isPlaying
            ? tr(lang, "ТЕКУЩИЙ")
            : isOver
              ? game!.status === "won"
                ? tr(lang, "ВЫИГРЫШ")
                : tr(lang, "ПРОИГРЫШ")
              : tr(lang, "СЛЕДУЮЩИЙ")}
        </div>
        <div
          className="mn-hero-mult"
          style={{
            color:
              isOver && game!.status === "lost"
                ? "#f87171"
                : isOver && game!.status === "won"
                  ? "#4ade80"
                  : "#fbbf24",
            textShadow:
              isOver && game!.status === "lost"
                ? "0 0 36px rgba(248,113,113,0.5)"
                : isOver && game!.status === "won"
                  ? "0 0 36px rgba(74,222,128,0.45)"
                  : "0 0 40px rgba(251,191,36,0.45)",
          }}
        >
          {isOver && game!.status === "won" && game!.payout != null
            ? `+${formatTon(game!.payout)}`
            : isPlaying
              ? `×${(Number.isFinite(displayMult) ? displayMult : 1).toFixed(2)}`
              : `×${(Number.isFinite(nextMult) ? nextMult : 1).toFixed(2)}`}
        </div>
      </div>

      <div style={gridWrap}>
        <div style={grid}>
          {Array.from({ length: GRID }, (_, row) =>
            Array.from({ length: GRID }, (_, col) => {
              const key = `${row}-${col}`;
              const cell = game?.revealed?.[row]?.[col] ?? "hidden";
              const isBoom = boomKey === key;
              const isFlip = flipKeys.has(key);
              const isSafe = cell === "safe";
              const isHidden = cell === "hidden";
              const canReplay = isSafe && !busy;
              const playKey = cellKeys[key] || 0;
              return (
                <button
                  key={key}
                  type="button"
                  disabled={(!isPlaying || !isHidden || busy || gemsLeft <= 0) && !canReplay}
                  onClick={() => {
                    if (canReplay) {
                      setCellKeys((prev) => ({ ...prev, [key]: (prev[key] || 0) + 1 }));
                      haptic("light");
                      return;
                    }
                    void reveal(row, col);
                  }}
                  className={[
                    "mn-cell",
                    cell === "safe" ? "mn-safe" : "",
                    cell === "mine" ? "mn-mine" : "",
                    isHidden && isPlaying ? "mn-hidden" : "",
                    isHidden && !isPlaying ? "mn-idle" : "",
                    isBoom ? "mn-boom" : "",
                    isFlip ? "mn-flip" : "",
                  ]
                    .filter(Boolean)
                    .join(" ")}
                >
                  {cell === "mine" ? (
                    <MineIcon />
                  ) : isSafe ? (
                    <DogCell playKey={playKey} />
                  ) : null}
                </button>
              );
            }),
          )}
        </div>
      </div>

      <div style={ladder}>
        {steps.map((m, i) => (
          <div
            key={i}
            className={i === 0 ? "mn-ladder-active" : ""}
            style={{
              ...ladderItem,
              background: i === 0 ? "rgba(251,191,36,0.16)" : "rgba(15,23,42,0.5)",
              borderColor: i === 0 ? "rgba(251,191,36,0.5)" : "rgba(148,163,184,0.07)",
              color: i === 0 ? "#fbbf24" : "#64748b",
              boxShadow: i === 0 ? "0 0 14px rgba(251,191,36,0.2)" : "none",
            }}
          >
            ×{(Number.isFinite(m) ? m : 0).toFixed(2)}
          </div>
        ))}
      </div>

      <CasinoBetBar
        balance={balance}
        bet={bet}
        onBetChange={(v) => setBet(Math.max(MIN_BET, Math.min(balance, Math.round(v))))}
        betStep={1}
        showStats={false}
        phase={isPlaying ? "playing" : isOver ? "result" : "idle"}
        multiplier={isPlaying ? game!.multiplier : nextMult}
        potentialWin={isPlaying ? cashoutAmt : Math.round(bet * nextMult * 1000) / 1000}
        centerLabel={isPlaying ? "WIN" : isOver ? "WIN" : "NEXT"}
        centerValue={
          isOver && game?.status === "won" && game.payout != null
            ? `+${formatTon(game.payout)}`
            : isPlaying
              ? `×${(Number.isFinite(displayMult) ? displayMult : 1).toFixed(2)}`
              : `×${(Number.isFinite(nextMult) ? nextMult : 1).toFixed(2)}`
        }
        minBet={MIN_BET}
        maxBet={balance}
        presets={BET_PRESETS}
        onPlay={() => void startGame()}
        onCashout={() => void cashout()}
        onNewRound={() => {
          setGame(null);
          clearActiveLs();
          setCellKeys({});
          haptic("light");
        }}
        busy={busy}
        disabled={busy}
        canCashout={isPlaying && (game?.safeCount ?? 0) > 0}
        playLabel={busy ? t.busy : t.startGame}
        cashoutLabel="CASHOUT"
        resultLabel={tr(lang, "ЕЩЁ РАЗ")}
        riskSlot={
          !isPlaying ? (
            <MineCountSelector
              value={mines}
              onChange={(n) => {
                setMines(Math.max(1, Math.min(24, n)));
                haptic("light");
              }}
              options={MINE_OPTIONS}
              min={1}
              max={24}
              disabled={busy}
            />
          ) : (
            <div style={{ textAlign: "center", fontSize: 12, color: "#94a3b8", fontWeight: 600 }}>
              ⭐ {game?.safeCount ?? 0} · 💣 {game?.minesCount ?? mines} · left {Math.max(0, gemsLeft)}
            </div>
          )
        }
      />
    </div>
  );
}

const root: CSSProperties = {
  display: "flex",
  flexDirection: "column",
  gap: 12,
  paddingBottom: 20,
  background: "radial-gradient(ellipse 120% 80% at 50% 0%, #0c1a3a 0%, #070b16 45%, #05070f 100%)",
  borderRadius: 16,
  padding: "4px 2px 20px",
};
const header: CSSProperties = { display: "flex", alignItems: "center", marginBottom: 4 };
const titleRow: CSSProperties = { display: "flex", alignItems: "baseline", gap: 8, flexWrap: "wrap" };
const title: CSSProperties = { fontSize: 20, fontWeight: 900, color: "#f1f5f9", letterSpacing: "-0.02em" };
const titleDot: CSSProperties = { color: "#475569", fontWeight: 700 };
const subtitle: CSSProperties = { fontSize: 13, color: "#94a3b8", fontWeight: 600 };
const hero: CSSProperties = { textAlign: "center", padding: "10px 0 8px" };
const heroLabel: CSSProperties = { fontSize: 11, fontWeight: 800, letterSpacing: "0.12em", color: "#64748b" };
const gridWrap: CSSProperties = { display: "flex", justifyContent: "center" };
const grid: CSSProperties = {
  display: "grid",
  gridTemplateColumns: "repeat(5, 1fr)",
  gap: 8,
  width: "min(100%, 340px)",
};
const ladder: CSSProperties = {
  display: "flex",
  gap: 8,
  overflowX: "auto",
  padding: "10px 2px 12px",
  marginTop: 4,
  marginBottom: 4,
};
const ladderItem: CSSProperties = {
  flex: "0 0 auto",
  padding: "8px 12px",
  borderRadius: 10,
  border: "1px solid",
  fontSize: 13,
  fontWeight: 800,
};

const CSS = `
  .mn-toast {
    position: fixed; top: 16px; left: 50%; transform: translateX(-50%);
    z-index: 9999; padding: 10px 16px; border-radius: 12px; font-weight: 700; font-size: 13px;
    color: #fff; box-shadow: 0 8px 28px rgba(0,0,0,0.45);
  }
  .mn-toast-success { background: rgba(22,163,74,0.95); }
  .mn-toast-error { background: rgba(220,38,38,0.95); }
  .mn-toast-info { background: rgba(30,64,175,0.95); }
  .mn-cell {
    aspect-ratio: 1; border: none; border-radius: 14px; cursor: pointer;
    display: flex; align-items: center; justify-content: center;
    position: relative; transition: transform 0.15s ease, box-shadow 0.2s ease, filter 0.2s ease;
    background: linear-gradient(160deg, #3b82f6 0%, #1d4ed8 48%, #1e3a8a 100%);
    box-shadow:
      inset 0 1px 0 rgba(255,255,255,0.28),
      inset 0 -2px 6px rgba(15,23,42,0.35),
      0 6px 16px rgba(0,0,0,0.35);
  }
  .mn-hidden:active { transform: scale(0.94); }
  .mn-hidden:hover { filter: brightness(1.08); }
  .mn-safe {
    background: linear-gradient(160deg, #1e3a8a 0%, #1d4ed8 45%, #2563eb 100%);
    box-shadow: inset 0 1px 0 rgba(255,255,255,0.25), 0 0 18px rgba(37,99,235,0.35);
  }
  .mn-mine {
    background: linear-gradient(160deg, #f87171 0%, #dc2626 50%, #7f1d1d 100%);
    box-shadow: inset 0 1px 0 rgba(254,202,202,0.3), 0 0 20px rgba(239,68,68,0.4);
  }
  .mn-idle {
    opacity: 0.92; cursor: default;
    background: linear-gradient(160deg, #2563eb 0%, #1e40af 55%, #172554 100%);
  }
  .mn-dot { display: none; }
  .mn-dog-wrap {
    position: relative;
    width: 82%;
    height: 82%;
    display: flex;
    align-items: center;
    justify-content: center;
  }
  .mn-dog {
    width: 100%;
    height: 100%;
    object-fit: contain;
    pointer-events: none;
    user-select: none;
    filter: drop-shadow(0 3px 8px rgba(0,0,0,0.3));
  }
  .mn-dog-anim {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
  }
  .mn-flip { animation: mnFlip 0.45s cubic-bezier(0.34,1.4,0.64,1) both; }
  .mn-boom { animation: mnBoom 0.55s ease both; }
  @keyframes mnFlip {
    0% { transform: scale(0.6) rotateY(90deg); opacity: 0.3; }
    100% { transform: scale(1) rotateY(0); opacity: 1; }
  }
  @keyframes mnBoom {
    0% { transform: scale(1); }
    30% { transform: scale(1.18); filter: brightness(2); }
    100% { transform: scale(1); }
  }
  .mn-ladder-active { animation: mnLadderPulse 1.6s ease infinite; }
  @keyframes mnLadderPulse {
    0%, 100% { box-shadow: 0 0 14px rgba(251,191,36,0.2); }
    50% { box-shadow: 0 0 22px rgba(251,191,36,0.4); }
  }
  .mn-hero-mult {
    font-size: 42px; font-weight: 900; letter-spacing: -0.03em; line-height: 1.1;
    font-variant-numeric: tabular-nums;
  }
`;
