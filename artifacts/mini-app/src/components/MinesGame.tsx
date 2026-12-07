/**
 * Premium Mines — Stake-style 5×5
 * Resume + CasinoBetBar (1win/Stake unified controls)
 */
import { useState, useMemo, useEffect, useRef, type CSSProperties } from "react";
import { haptic, hapticNotify } from "@/lib/telegram";
import { translations, type Lang } from "@/lib/i18n";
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

const MINE_OPTIONS = [1, 3, 5, 10, 15, 24];
const BET_PRESETS = [1, 2, 5, 10, 25, 50];
const MIN_BET = 1;
const GRID = 5;
const LS_KEY = (tid: string) => `mines_active_${tid}`;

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

function GemIcon({ size = 26 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <path d="M12 2L3 9l9 13 9-13-9-7z" fill="#34d399" stroke="#6ee7b7" strokeWidth="1" />
      <path d="M12 2v20M3 9h18" stroke="rgba(255,255,255,0.35)" strokeWidth="1" />
    </svg>
  );
}

function BombIcon({ size = 26 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <circle cx="12" cy="14" r="7" fill="#f87171" />
      <path d="M12 7V4M10 4h4" stroke="#fbbf24" strokeWidth="2" strokeLinecap="round" />
      <circle cx="10" cy="13" r="1.2" fill="#450a0a" />
      <circle cx="14" cy="15" r="1" fill="#450a0a" />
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

  const abandonStuck = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const r = await fetch("/api/mini/games/mines/abandon", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ telegramId }),
      });
      const d = await r.json().catch(() => ({}));
      if (r.ok) flash(d.refunded ? `Ставка ${d.refunded} TON возвращена` : "Игра сброшена", "success");
      else flash(d.error || "Ошибка сброса", "error");
      setGame(null);
      clearActiveLs();
      onBalanceChange();
    } catch {
      flash("Сеть недоступна", "error");
    } finally {
      setBusy(false);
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
      flash("Недостаточно TON", "error");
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
        flash(d.error || "Ошибка старта", "error");
        hapticNotify("error");
        return;
      }
      setGame(d as MineGameState);
      saveActiveLs(d.id);
      setDisplayMult(1);
      setFlipKeys(new Set());
      setBoomKey(null);
      onBalanceChange();
      haptic("medium");
    } catch {
      flash("Сеть недоступна", "error");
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
        flash(d.error || "Ошибка", "error");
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
        haptic("light");
        if (won) {
          clearActiveLs();
          hapticNotify("success");
          onBalanceChange();
          flash(`+${formatTon(g.payout ?? 0)} TON`, "success");
        }
      }
    } catch {
      flash("Сеть недоступна", "error");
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
        flash(d.error || "Ошибка кэшаута", "error");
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
      flash("Сеть недоступна", "error");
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
        <div>
          <div style={title}>Mines</div>
          <div style={subtitle}>Stake style · 5×5</div>
        </div>
        <div style={balPill}>
          <span style={{ opacity: 0.55, fontSize: 10, letterSpacing: "0.06em" }}>БАЛАНС</span>
          <span style={{ fontWeight: 800, color: "#f8fafc", fontVariantNumeric: "tabular-nums" }}>
            {formatTon(balance)} <span style={{ color: "#94a3b8", fontWeight: 600 }}>TON</span>
          </span>
        </div>
      </div>

      <div style={hero}>
        <div style={heroLabel}>
          {isPlaying ? "ТЕКУЩИЙ" : isOver ? (game!.status === "won" ? "ВЫИГРЫШ" : "ПРОИГРЫШ") : "СЛЕДУЮЩИЙ"}
        </div>
        <div
          className="mn-hero-mult"
          style={{
            color: isOver && game!.status === "lost" ? "#f87171" : isOver && game!.status === "won" ? "#4ade80" : "#fbbf24",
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
              return (
                <button
                  key={key}
                  type="button"
                  disabled={!isPlaying || cell !== "hidden" || busy || gemsLeft <= 0}
                  onClick={() => reveal(row, col)}
                  className={[
                    "mn-cell",
                    cell === "safe" ? "mn-safe" : "",
                    cell === "mine" ? "mn-mine" : "",
                    cell === "hidden" && isPlaying ? "mn-hidden" : "",
                    cell === "hidden" && !isPlaying ? "mn-idle" : "",
                    isBoom ? "mn-boom" : "",
                    isFlip ? "mn-flip" : "",
                  ]
                    .filter(Boolean)
                    .join(" ")}
                >
                  {cell === "safe" && <GemIcon />}
                  {cell === "mine" && <BombIcon />}
                  {cell === "hidden" && <span className="mn-dot" />}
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
          haptic("light");
        }}
        busy={busy}
        disabled={busy}
        canCashout={isPlaying && (game?.safeCount ?? 0) > 0}
        playLabel={busy ? t.busy : t.startGame}
        cashoutLabel="CASHOUT"
        resultLabel="ЕЩЁ РАЗ"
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
              💎 {game?.safeCount ?? 0} · 💣 {game?.minesCount ?? mines} · left {Math.max(0, gemsLeft)}
            </div>
          )
        }
      />

      {!isPlaying ? (
        <button
          type="button"
          disabled={busy}
          onClick={abandonStuck}
          style={{
            width: "100%",
            marginTop: 8,
            padding: "10px 0",
            borderRadius: 12,
            border: "1px solid rgba(248,113,113,0.35)",
            background: "rgba(127,29,29,0.25)",
            color: "#fca5a5",
            fontWeight: 700,
            fontSize: 12,
            cursor: busy ? "not-allowed" : "pointer",
            fontFamily: "inherit",
          }}
        >
          Сбросить зависшую игру
        </button>
      ) : null}

      {isOver && (
        <div
          className="mn-result"
          style={{
            ...resultCard,
            borderColor: game!.status === "won" ? "rgba(34,197,94,0.5)" : "rgba(248,113,113,0.45)",
            boxShadow:
              game!.status === "won"
                ? "0 0 40px rgba(34,197,94,0.15)"
                : "0 0 40px rgba(248,113,113,0.12)",
          }}
        >
          <div style={{ fontSize: 36, marginBottom: 6 }}>{game!.status === "won" ? "🎉" : "💥"}</div>
          <div style={{ fontSize: 18, fontWeight: 900, color: game!.status === "won" ? "#4ade80" : "#f87171" }}>
            {game!.status === "won" ? t.wonCard(game!.payout ?? cashoutAmt) : t.lostCard(game!.stake)}
          </div>
          <div style={{ fontSize: 12, color: "#94a3b8", marginTop: 4 }}>
            {game!.status === "won" ? t.wonSub(game!.multiplier) : t.lostSub}
          </div>
        </div>
      )}
    </div>
  );
}

const root: CSSProperties = { display: "flex", flexDirection: "column", gap: 12, paddingBottom: 20 };
const header: CSSProperties = { display: "flex", justifyContent: "space-between", alignItems: "center" };
const title: CSSProperties = { fontSize: 20, fontWeight: 900, color: "#f1f5f9" };
const subtitle: CSSProperties = { fontSize: 12, color: "#64748b", marginTop: 2 };
const balPill: CSSProperties = {
  display: "flex",
  flexDirection: "column",
  alignItems: "flex-end",
  gap: 2,
  background: "rgba(15,23,42,0.9)",
  border: "1px solid #334155",
  borderRadius: 12,
  padding: "8px 12px",
};
const hero: CSSProperties = { textAlign: "center", padding: "8px 0 4px" };
const heroLabel: CSSProperties = { fontSize: 11, fontWeight: 800, letterSpacing: "0.12em", color: "#64748b" };
const gridWrap: CSSProperties = { display: "flex", justifyContent: "center" };
const grid: CSSProperties = {
  display: "grid",
  gridTemplateColumns: "repeat(5, 1fr)",
  gap: 8,
  width: "min(100%, 340px)",
};
const ladder: CSSProperties = { display: "flex", gap: 6, overflowX: "auto", paddingBottom: 4 };
const ladderItem: CSSProperties = {
  flex: "0 0 auto",
  padding: "6px 10px",
  borderRadius: 10,
  border: "1px solid",
  fontSize: 12,
  fontWeight: 800,
};
const resultCard: CSSProperties = {
  textAlign: "center",
  padding: "16px 14px",
  borderRadius: 16,
  border: "1px solid",
  background: "rgba(15,23,42,0.95)",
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
    aspect-ratio: 1; border: none; border-radius: 12px; cursor: pointer;
    display: flex; align-items: center; justify-content: center;
    position: relative; transition: transform 0.15s ease, box-shadow 0.2s ease;
    background: linear-gradient(160deg, #2a1f45 0%, #16102a 100%);
    box-shadow: inset 0 1px 0 rgba(255,255,255,0.06), 0 4px 12px rgba(0,0,0,0.35);
  }
  .mn-hidden:active { transform: scale(0.94); }
  .mn-safe {
    background: linear-gradient(160deg, #065f46 0%, #022c22 100%);
    box-shadow: inset 0 1px 0 rgba(74,222,128,0.25), 0 0 18px rgba(16,185,129,0.25);
  }
  .mn-mine {
    background: linear-gradient(160deg, #7f1d1d 0%, #450a0a 100%);
    box-shadow: inset 0 1px 0 rgba(248,113,113,0.25), 0 0 18px rgba(239,68,68,0.3);
  }
  .mn-idle { opacity: 0.55; cursor: default; }
  .mn-dot { width: 8px; height: 8px; border-radius: 50%; background: rgba(148,163,184,0.25); }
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
    0%,100% { box-shadow: 0 0 10px rgba(251,191,36,0.15); }
    50% { box-shadow: 0 0 18px rgba(251,191,36,0.35); }
  }
  .mn-hero-mult {
    font-size: 42px; font-weight: 900; letter-spacing: -0.04em;
    line-height: 1.1; margin-top: 4px; font-variant-numeric: tabular-nums;
  }
  .mn-result { animation: mnResultIn 0.4s cubic-bezier(0.34,1.4,0.64,1) both; }
  @keyframes mnResultIn {
    0% { transform: scale(0.85); opacity: 0; }
    100% { transform: scale(1); opacity: 1; }
  }
`;
