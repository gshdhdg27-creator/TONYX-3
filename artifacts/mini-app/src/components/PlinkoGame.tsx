/**
 * Plinko — sequential multi-ball, autoplay, curved multipliers
 */
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import CasinoBetBar from "@/components/CasinoBetBar";

const MIN_BET = 0.1;
const PRESETS = [0.1, 0.5, 1, 2, 5, 10];
const BALL_PRESETS = [1, 3, 5, 10, 25];
const MAX_BALLS = 50;
const BALL_COLORS = ["#fbbf24", "#a78bfa", "#34d399", "#f472b6", "#38bdf8", "#fb923c", "#e879f9", "#4ade80"];

type Risk = "low" | "med" | "high";
type BallState = { x: number; y: number; visible: boolean; color: string };

/**
 * House-favored curve: center low (0.3–0.7), edges rise with rows.
 * Must match API tables.
 */
function buildTable(rows: number, risk: Risk): number[] {
  const TABLES: Record<Risk, Record<number, number[]>> = {
    low: {
      8: [1.8, 1.3, 1.1, 0.9, 0.5, 0.9, 1.1, 1.3, 1.8],
      9: [2.0, 1.4, 1.1, 0.9, 0.6, 0.6, 0.9, 1.1, 1.4, 2.0],
      10: [2.2, 1.5, 1.2, 0.95, 0.7, 0.45, 0.7, 0.95, 1.2, 1.5, 2.2],
      11: [2.5, 1.6, 1.2, 1.0, 0.75, 0.5, 0.5, 0.75, 1.0, 1.2, 1.6, 2.5],
      12: [2.8, 1.7, 1.3, 1.0, 0.8, 0.55, 0.4, 0.55, 0.8, 1.0, 1.3, 1.7, 2.8],
      13: [3.2, 1.9, 1.35, 1.05, 0.85, 0.6, 0.45, 0.45, 0.6, 0.85, 1.05, 1.35, 1.9, 3.2],
      14: [3.6, 2.1, 1.4, 1.1, 0.85, 0.65, 0.5, 0.35, 0.5, 0.65, 0.85, 1.1, 1.4, 2.1, 3.6],
      15: [4.0, 2.3, 1.5, 1.15, 0.9, 0.7, 0.5, 0.35, 0.35, 0.5, 0.7, 0.9, 1.15, 1.5, 2.3, 4.0],
      16: [4.5, 2.5, 1.6, 1.2, 0.95, 0.7, 0.55, 0.4, 0.3, 0.4, 0.55, 0.7, 0.95, 1.2, 1.6, 2.5, 4.5],
    },
    med: {
      8: [3.5, 1.6, 1.0, 0.6, 0.35, 0.6, 1.0, 1.6, 3.5],
      9: [4.2, 1.8, 1.1, 0.7, 0.4, 0.4, 0.7, 1.1, 1.8, 4.2],
      10: [5.0, 2.1, 1.2, 0.75, 0.45, 0.3, 0.45, 0.75, 1.2, 2.1, 5.0],
      11: [6.0, 2.4, 1.3, 0.8, 0.5, 0.3, 0.3, 0.5, 0.8, 1.3, 2.4, 6.0],
      12: [7.5, 2.8, 1.4, 0.9, 0.55, 0.3, 0.2, 0.3, 0.55, 0.9, 1.4, 2.8, 7.5],
      13: [9.0, 3.2, 1.5, 0.95, 0.6, 0.35, 0.2, 0.2, 0.35, 0.6, 0.95, 1.5, 3.2, 9.0],
      14: [11, 3.6, 1.7, 1.0, 0.65, 0.4, 0.25, 0.15, 0.25, 0.4, 0.65, 1.0, 1.7, 3.6, 11],
      15: [13, 4.0, 1.9, 1.1, 0.7, 0.4, 0.25, 0.15, 0.15, 0.25, 0.4, 0.7, 1.1, 1.9, 4.0, 13],
      16: [16, 4.5, 2.1, 1.2, 0.75, 0.45, 0.3, 0.15, 0.1, 0.15, 0.3, 0.45, 0.75, 1.2, 2.1, 4.5, 16],
    },
    high: {
      8: [10, 2.8, 1.1, 0.45, 0.2, 0.45, 1.1, 2.8, 10],
      9: [13, 3.2, 1.2, 0.5, 0.2, 0.2, 0.5, 1.2, 3.2, 13],
      10: [16, 3.8, 1.3, 0.55, 0.25, 0.15, 0.25, 0.55, 1.3, 3.8, 16],
      11: [20, 4.5, 1.4, 0.6, 0.25, 0.15, 0.15, 0.25, 0.6, 1.4, 4.5, 20],
      12: [25, 5.0, 1.6, 0.65, 0.3, 0.15, 0.1, 0.15, 0.3, 0.65, 1.6, 5.0, 25],
      13: [30, 5.5, 1.8, 0.7, 0.3, 0.15, 0.1, 0.1, 0.15, 0.3, 0.7, 1.8, 5.5, 30],
      14: [38, 6.5, 2.0, 0.8, 0.35, 0.2, 0.1, 0.08, 0.1, 0.2, 0.35, 0.8, 2.0, 6.5, 38],
      15: [45, 7.5, 2.2, 0.9, 0.4, 0.2, 0.1, 0.08, 0.08, 0.1, 0.2, 0.4, 0.9, 2.2, 7.5, 45],
      16: [55, 9.0, 2.5, 1.0, 0.4, 0.2, 0.12, 0.08, 0.05, 0.08, 0.12, 0.2, 0.4, 1.0, 2.5, 9.0, 55],
    },
  };
  return TABLES[risk][rows] ?? TABLES.med[12];
}

function haptic(t: "light" | "medium" | "heavy" = "light") {
  try {
    (window as any).Telegram?.WebApp?.HapticFeedback?.impactOccurred?.(t);
  } catch {
    /* */
  }
}
function hapticNotify(t: "success" | "error") {
  try {
    (window as any).Telegram?.WebApp?.HapticFeedback?.notificationOccurred?.(t);
  } catch {
    /* */
  }
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function bucketColor(m: number, maxM: number): string {
  if (m >= maxM * 0.7) return "#fbbf24";
  if (m >= 1.5) return "#a78bfa";
  if (m >= 1) return "#94a3b8";
  return "#64748b";
}

export default function PlinkoGame({
  telegramId,
  balance,
  onBalanceChange,
}: {
  telegramId: string;
  balance: number;
  onBalanceChange: () => void;
}) {
  const [stake, setStake] = useState(1);
  const [risk, setRisk] = useState<Risk>("med");
  const [rows, setRows] = useState(12);
  const [balls, setBalls] = useState(1);
  const [busy, setBusy] = useState(false);
  const [autoPlay, setAutoPlay] = useState(false);
  const [autoInfinite, setAutoInfinite] = useState(false);
  const [autoLeft, setAutoLeft] = useState(0);
  const [toast, setToast] = useState<string | null>(null);
  const [last, setLast] = useState<null | { mult: number; profit: number; count: number }>(null);
  const [sessionProfit, setSessionProfit] = useState(0);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const ballsRef = useRef<BallState[]>([]);
  const animRef = useRef(0);
  const pegsRef = useRef<{ x: number; y: number }[][]>([]);
  const highlightRef = useRef<number | null>(null);
  const stopAutoRef = useRef(false);
  const balanceRef = useRef(balance);
  const stakeRef = useRef(stake);
  const riskRef = useRef(risk);
  const rowsRef = useRef(rows);
  const ballsRefN = useRef(balls);
  const autoInfiniteRef = useRef(false);
  const nextBallId = useRef(0);

  balanceRef.current = balance;
  stakeRef.current = stake;
  riskRef.current = risk;
  rowsRef.current = rows;
  ballsRefN.current = balls;
  autoInfiniteRef.current = autoInfinite;

  const table = useMemo(() => buildTable(rows, risk), [rows, risk]);
  const maxM = useMemo(() => Math.max(...table, 1), [table]);
  const totalCost = Math.round(stake * balls * 1000) / 1000;

  const flash = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 2200);
  };

  const draw = useCallback(
    (highlight: number | null = highlightRef.current) => {
      highlightRef.current = highlight;
      const c = canvasRef.current;
      if (!c) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const W = Math.max(1, c.clientWidth);
      const H = Math.max(1, c.clientHeight);
      if (c.width !== Math.floor(W * dpr) || c.height !== Math.floor(H * dpr)) {
        c.width = Math.floor(W * dpr);
        c.height = Math.floor(H * dpr);
      }
      const ctx = c.getContext("2d");
      if (!ctx) return;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);

      ctx.fillStyle = "rgba(255,255,255,0.35)";
      [
        [0.1, 0.12],
        [0.9, 0.14],
        [0.18, 0.4],
        [0.82, 0.38],
        [0.12, 0.68],
        [0.88, 0.65],
      ].forEach(([sx, sy]) => {
        ctx.beginPath();
        ctx.arc(sx * W, sy * H, 1.2, 0, Math.PI * 2);
        ctx.fill();
      });

      const pad = 12;
      const topY = 36;
      const bucketH = 36;
      const areaH = H - topY - bucketH - 4;
      const slots = table.length;

      const dx = W / 2;
      const grad = ctx.createLinearGradient(dx - 24, 10, dx + 24, 22);
      grad.addColorStop(0, "#ffe9a8");
      grad.addColorStop(0.5, "#f5c542");
      grad.addColorStop(1, "#c99212");
      ctx.fillStyle = grad;
      ctx.shadowColor = "rgba(245,197,66,0.65)";
      ctx.shadowBlur = 12;
      roundRect(ctx, dx - 24, 10, 48, 12, 6);
      ctx.fill();
      ctx.shadowBlur = 0;

      const pegs: { x: number; y: number }[][] = [];
      for (let r = 0; r < rows; r++) {
        const count = r + 3;
        const y = topY + ((r + 0.5) / rows) * areaH;
        const usable = W - pad * 2;
        const span = usable * Math.min(1, (count - 1) / (rows + 2) + 0.12);
        const row: { x: number; y: number }[] = [];
        for (let i = 0; i < count; i++) {
          const x = count === 1 ? W / 2 : W / 2 - span / 2 + (i / (count - 1)) * span;
          row.push({ x, y });
        }
        pegs.push(row);
      }
      pegsRef.current = pegs;

      const pegR = Math.max(2.8, Math.min(4.5, (W - pad * 2) / (rows * 2.6)));
      for (const row of pegs) {
        for (const p of row) {
          const g = ctx.createRadialGradient(p.x - pegR * 0.3, p.y - pegR * 0.3, 0, p.x, p.y, pegR);
          g.addColorStop(0, "#fff");
          g.addColorStop(0.4, "#ddd6fe");
          g.addColorStop(1, "#7c3aed");
          ctx.beginPath();
          ctx.arc(p.x, p.y, pegR, 0, Math.PI * 2);
          ctx.fillStyle = g;
          ctx.fill();
        }
      }

      const bw = (W - pad * 2) / slots;
      for (let i = 0; i < slots; i++) {
        const x = pad + i * bw;
        const y = H - bucketH;
        const m = table[i] ?? 0;
        const active = highlight === i;
        ctx.fillStyle = active ? "rgba(251,191,36,0.35)" : "rgba(15,23,42,0.75)";
        ctx.strokeStyle = active ? "#fbbf24" : "rgba(148,163,184,0.25)";
        ctx.lineWidth = active ? 2 : 1;
        roundRect(ctx, x + 1, y, bw - 2, bucketH - 4, 6);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = bucketColor(m, maxM);
        ctx.font = `bold ${Math.max(9, Math.min(12, bw * 0.38))}px system-ui`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        const label = m < 1 ? `×${m}` : m % 1 === 0 ? `×${m}` : `×${m}`;
        ctx.fillText(label, x + bw / 2, y + (bucketH - 4) / 2);
      }

      for (const b of ballsRef.current) {
        if (!b.visible) continue;
        const r = 7;
        const g = ctx.createRadialGradient(b.x - 2, b.y - 2, 1, b.x, b.y, r);
        g.addColorStop(0, "#fff");
        g.addColorStop(0.35, b.color);
        g.addColorStop(1, "#92400e");
        ctx.beginPath();
        ctx.arc(b.x, b.y, r, 0, Math.PI * 2);
        ctx.fillStyle = g;
        ctx.shadowColor = b.color;
        ctx.shadowBlur = 10;
        ctx.fill();
        ctx.shadowBlur = 0;
      }
    },
    [rows, table, maxM],
  );

  useEffect(() => {
    draw(null);
    const onResize = () => draw(highlightRef.current);
    window.addEventListener("resize", onResize);
    return () => {
      window.removeEventListener("resize", onResize);
      cancelAnimationFrame(animRef.current);
      stopAutoRef.current = true;
    };
  }, [draw]);

  const animateOne = useCallback(
    (path: number[], slot: number, color: string) =>
      new Promise<void>((resolve) => {
        const pegs = pegsRef.current;
        const c = canvasRef.current;
        if (!c || !pegs.length) {
          resolve();
          return;
        }
        const W = c.clientWidth;
        const H = c.clientHeight;
        const topY = 36;
        const startX = W / 2;
        const startY = 22;
        const idx = ballsRef.current.length;
        ballsRef.current.push({ x: startX, y: startY, visible: true, color });

        let step = 0;
        let fromX = startX;
        let fromY = startY;
        let toX = startX;
        let toY = startY;
        let t0 = performance.now();
        let dur = 90;

        const setupStep = () => {
          const pegRow = pegs[step];
          if (!pegRow) {
            const pad = 12;
            const slots = table.length;
            const bw = (W - pad * 2) / slots;
            fromX = ballsRef.current[idx]?.x ?? startX;
            fromY = ballsRef.current[idx]?.y ?? startY;
            toX = pad + slot * bw + bw / 2;
            toY = H - 18;
            t0 = performance.now();
            dur = 130;
            return;
          }
          const rights = path.slice(0, step + 1).reduce((a, b) => a + b, 0);
          const peg = pegRow[Math.min(rights, pegRow.length - 1)];
          fromX = ballsRef.current[idx]?.x ?? startX;
          fromY = ballsRef.current[idx]?.y ?? (step === 0 ? startY : topY);
          toX = peg?.x ?? startX;
          toY = peg?.y ?? topY;
          t0 = performance.now();
          dur = 80 + Math.random() * 20;
        };
        setupStep();

        const tick = (now: number) => {
          const p = Math.min(1, (now - t0) / dur);
          const arc = Math.sin(p * Math.PI) * 10;
          const b = ballsRef.current[idx];
          if (b) {
            b.x = fromX + (toX - fromX) * p;
            b.y = fromY + (toY - fromY) * p - arc;
            b.visible = true;
          }
          draw(null);
          if (p < 1) {
            requestAnimationFrame(tick);
            return;
          }
          if (step < path.length) {
            step += 1;
            setupStep();
            requestAnimationFrame(tick);
            return;
          }
          if (b) {
            b.x = toX;
            b.y = toY;
          }
          highlightRef.current = slot;
          draw(slot);
          setTimeout(() => {
            if (b) b.visible = false;
            draw(slot);
            resolve();
          }, 120);
        };
        requestAnimationFrame(tick);
      }),
    [draw, table.length],
  );

  const playOneApi = async (): Promise<{
    path: number[];
    slot: number;
    profit: number;
    mult: number;
  } | null> => {
    const s = stakeRef.current;
    if (s > balanceRef.current + 1e-9) return null;
    const res = await fetch("/api/mini/games/plinko/play", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        telegramId,
        stake: s,
        risk: riskRef.current,
        rows: rowsRef.current,
      }),
    });
    const d = await res.json();
    if (!res.ok) {
      flash(d.error ?? "Ошибка");
      return null;
    }
    return {
      path: Array.isArray(d.path) ? d.path : [],
      slot: Number(d.slot) || 0,
      profit: Number(d.profit) || 0,
      mult: Number(d.multiplier) || 0,
    };
  };

  const dropBatch = async (n: number) => {
    const count = Math.max(1, Math.min(MAX_BALLS, n));
    let totalProfit = 0;
    let lastMult = 0;
    let ok = 0;
    const pending: Promise<void>[] = [];

    for (let i = 0; i < count; i++) {
      if (stopAutoRef.current) break;
      if (stakeRef.current > balanceRef.current + 1e-9) {
        flash("Недостаточно TON");
        break;
      }
      const r = await playOneApi();
      if (!r) break;
      ok += 1;
      totalProfit += r.profit;
      lastMult = r.mult;
      const color = BALL_COLORS[nextBallId.current++ % BALL_COLORS.length];
      pending.push(animateOne(r.path, r.slot, color));
      onBalanceChange();
      await new Promise((res) => setTimeout(res, 140));
    }

    await Promise.all(pending);

    if (ok > 0) {
      const profit = Math.round(totalProfit * 1000) / 1000;
      setLast({
        mult: ok === 1 ? lastMult : Math.round((profit / (stakeRef.current * ok) + 1) * 100) / 100,
        profit,
        count: ok,
      });
      setSessionProfit((p) => Math.round((p + profit) * 1000) / 1000);
      if (profit >= 0) hapticNotify("success");
      else hapticNotify("error");
      if (ok === 1) {
        flash(`${profit >= 0 ? "+" : ""}${profit.toFixed(3)} TON · ×${lastMult}`);
      }
    }
    return ok;
  };

  const play = async () => {
    if (busy || !telegramId) return;
    stopAutoRef.current = false;
    setBusy(true);
    haptic("medium");
    try {
      await dropBatch(ballsRefN.current);
    } catch {
      flash("Сеть недоступна");
    } finally {
      setBusy(false);
    }
  };

  const startAuto = async () => {
    if (!telegramId || busy) return;
    stopAutoRef.current = false;
    setAutoPlay(true);
    setBusy(true);
    haptic("medium");
    setSessionProfit(0);

    try {
      if (autoInfiniteRef.current) {
        setAutoLeft(-1);
        while (!stopAutoRef.current) {
          if (stakeRef.current > balanceRef.current + 1e-9) {
            flash("Недостаточно TON");
            break;
          }
          const ok = await dropBatch(1);
          if (!ok) break;
          await new Promise((r) => setTimeout(r, 80));
        }
      } else {
        let left = Math.max(1, ballsRefN.current);
        setAutoLeft(left);
        while (left > 0 && !stopAutoRef.current) {
          if (stakeRef.current > balanceRef.current + 1e-9) {
            flash("Недостаточно TON");
            break;
          }
          const ok = await dropBatch(1);
          if (!ok) break;
          left -= 1;
          setAutoLeft(left);
          await new Promise((r) => setTimeout(r, 80));
        }
      }
    } catch {
      flash("Сеть недоступна");
    } finally {
      setAutoPlay(false);
      setBusy(false);
      setAutoLeft(0);
      stopAutoRef.current = false;
    }
  };

  const stopAuto = () => {
    stopAutoRef.current = true;
    setAutoPlay(false);
    haptic("light");
  };

  return (
    <div style={root}>
      {toast && <div style={toastStyle}>{toast}</div>}

      <div style={header}>
        <span style={title}>Plinko</span>
        <span style={titleDot}>·</span>
        <span style={sub}>multi-ball</span>
      </div>

      <div style={board}>
        <canvas ref={canvasRef} style={{ width: "100%", height: "100%", display: "block" }} />
      </div>

      {(last || autoPlay) && (
        <div
          style={{
            textAlign: "center",
            fontWeight: 900,
            fontSize: 14,
            margin: "6px 0 4px",
            color: (last?.profit ?? sessionProfit) >= 0 ? "#4ade80" : "#f87171",
          }}
        >
          {autoPlay
            ? `Авто · ${autoInfinite ? "∞" : autoLeft} · ${sessionProfit >= 0 ? "+" : ""}${sessionProfit.toFixed(3)} TON`
            : last
              ? `${last.count > 1 ? `${last.count} шаров · ` : ""}${
                  last.count === 1 ? `×${last.mult} → ` : ""
                }${last.profit >= 0 ? "+" : ""}${last.profit.toFixed(3)} TON`
              : null}
        </div>
      )}

      <CasinoBetBar
        balance={balance}
        bet={stake}
        onBetChange={(v) => setStake(Math.max(MIN_BET, Math.round(v * 1000) / 1000))}
        betStep={0.1}
        showStats={false}
        phase={busy || autoPlay ? "playing" : "idle"}
        multiplier={last?.mult}
        potentialWin={Math.round(stake * (table[Math.floor(table.length / 2)] ?? 1) * 1000) / 1000}
        minBet={MIN_BET}
        maxBet={balance}
        presets={PRESETS}
        onPlay={() => void play()}
        busy={busy || autoPlay}
        disabled={busy || autoPlay || totalCost > balance + 1e-9}
        canCashout={false}
        playLabel={
          autoPlay
            ? "…"
            : busy
              ? "…"
              : balls > 1
                ? `PLAY ×${balls}`
                : "PLAY"
        }
        riskSlot={
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            <div style={riskRow}>
              {(
                [
                  ["low", "Лёгкий"],
                  ["med", "Средний"],
                  ["high", "Сложный"],
                ] as [Risk, string][]
              ).map(([r, label]) => (
                <button
                  key={r}
                  type="button"
                  disabled={busy || autoPlay}
                  onClick={() => {
                    setRisk(r);
                    haptic("light");
                  }}
                  style={{
                    ...riskBtn,
                    background: risk === r ? "rgba(124,58,237,0.35)" : "rgba(15,23,42,0.85)",
                    borderColor: risk === r ? "rgba(167,139,250,0.65)" : "rgba(51,65,85,0.8)",
                    color: risk === r ? "#e9d5ff" : "#94a3b8",
                  }}
                >
                  {label}
                </button>
              ))}
            </div>

            <div style={ctrlRow}>
              <span style={ctrlLabel}>РЯДЫ</span>
              <button
                type="button"
                disabled={busy || autoPlay || rows <= 8}
                onClick={() => setRows((r) => Math.max(8, r - 1))}
                style={pmBtn}
              >
                −
              </button>
              <span style={ctrlVal}>{rows}</span>
              <button
                type="button"
                disabled={busy || autoPlay || rows >= 16}
                onClick={() => setRows((r) => Math.min(16, r + 1))}
                style={pmBtn}
              >
                +
              </button>
            </div>

            <div style={ballPanel}>
              <span style={ctrlLabel}>ШАРЫ</span>
              <div style={ballPills}>
                {BALL_PRESETS.map((n) => (
                  <button
                    key={n}
                    type="button"
                    disabled={busy || autoPlay}
                    onClick={() => {
                      setBalls(n);
                      haptic("light");
                    }}
                    style={{
                      ...ballPill,
                      ...(balls === n ? ballPillOn : null),
                    }}
                  >
                    {n}
                  </button>
                ))}
              </div>
              {balls > 1 && !autoPlay && (
                <div style={costHint}>
                  серия ×{balls} · <b>{totalCost.toFixed(2)}</b> TON
                </div>
              )}
            </div>

            <div style={autoRow}>
              {!autoPlay ? (
                <>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void startAuto()}
                    style={autoBtn}
                  >
                    АВТО · {autoInfinite ? "∞" : balls}
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      setAutoInfinite((v) => !v);
                      haptic("light");
                    }}
                    style={{
                      ...autoModeBtn,
                      ...(autoInfinite ? autoModeOn : null),
                    }}
                  >
                    {autoInfinite ? "∞ ON" : "∞ OFF"}
                  </button>
                </>
              ) : (
                <button type="button" onClick={stopAuto} style={stopBtn}>
                  СТОП{autoInfinite ? "" : ` · ${autoLeft}`}
                </button>
              )}
            </div>
          </div>
        }
      />
    </div>
  );
}

const root: CSSProperties = { color: "#e2e8f0", position: "relative", paddingBottom: 24 };
const header: CSSProperties = {
  display: "flex",
  alignItems: "baseline",
  gap: 8,
  marginBottom: 10,
};
const title: CSSProperties = { fontSize: 20, fontWeight: 900, color: "#f1f5f9" };
const titleDot: CSSProperties = { color: "#475569", fontWeight: 700 };
const sub: CSSProperties = { fontSize: 13, color: "#94a3b8", fontWeight: 600 };
const board: CSSProperties = {
  height: 420,
  borderRadius: 22,
  overflow: "hidden",
  marginBottom: 8,
  background: "radial-gradient(ellipse 90% 70% at 50% 0%, #5b21b6 0%, #2e1065 45%, #0c0618 100%)",
  border: "1px solid rgba(167,139,250,0.4)",
  boxShadow: "0 0 40px rgba(124,58,237,0.2)",
};
const riskRow: CSSProperties = {
  display: "grid",
  gridTemplateColumns: "1fr 1fr 1fr",
  gap: 6,
};
const riskBtn: CSSProperties = {
  padding: "10px 4px",
  borderRadius: 12,
  border: "1px solid",
  fontWeight: 800,
  fontSize: 12,
  cursor: "pointer",
  fontFamily: "inherit",
};
const ctrlRow: CSSProperties = {
  display: "flex",
  alignItems: "center",
  gap: 8,
  background: "rgba(15,23,42,0.85)",
  border: "1px solid rgba(51,65,85,0.7)",
  borderRadius: 12,
  padding: "8px 10px",
};
const ctrlLabel: CSSProperties = {
  fontSize: 10,
  fontWeight: 800,
  letterSpacing: "0.1em",
  color: "#94a3b8",
  flexShrink: 0,
};
const ctrlVal: CSSProperties = {
  minWidth: 28,
  textAlign: "center",
  fontWeight: 900,
  fontSize: 15,
  color: "#e9d5ff",
};
const pmBtn: CSSProperties = {
  width: 36,
  height: 36,
  borderRadius: 10,
  border: "1px solid #475569",
  background: "rgba(30,41,59,0.95)",
  color: "#e2e8f0",
  fontSize: 18,
  fontWeight: 800,
  cursor: "pointer",
  fontFamily: "inherit",
};
const ballPanel: CSSProperties = {
  display: "flex",
  alignItems: "center",
  gap: 8,
  flexWrap: "wrap",
  background: "rgba(15,23,42,0.85)",
  border: "1px solid rgba(51,65,85,0.7)",
  borderRadius: 12,
  padding: "8px 10px",
};
const ballPills: CSSProperties = { display: "flex", flexWrap: "wrap", gap: 6, flex: 1 };
const ballPill: CSSProperties = {
  minWidth: 40,
  padding: "8px 12px",
  borderRadius: 10,
  border: "1px solid #334155",
  background: "rgba(30,41,59,0.9)",
  color: "#94a3b8",
  fontWeight: 800,
  fontSize: 13,
  cursor: "pointer",
  fontFamily: "inherit",
};
const ballPillOn: CSSProperties = {
  background: "linear-gradient(135deg,#7c3aed,#5b21b6)",
  borderColor: "rgba(167,139,250,0.55)",
  color: "#fff",
  boxShadow: "0 0 14px rgba(124,58,237,0.4)",
};
const costHint: CSSProperties = { width: "100%", fontSize: 11, color: "#a78bfa", fontWeight: 700 };
const autoRow: CSSProperties = { display: "flex", gap: 8 };
const autoBtn: CSSProperties = {
  flex: 1,
  padding: "12px 10px",
  borderRadius: 12,
  border: "1px solid rgba(167,139,250,0.45)",
  background: "linear-gradient(135deg,#5b21b6,#7c3aed)",
  color: "#fff",
  fontWeight: 900,
  fontSize: 13,
  cursor: "pointer",
  fontFamily: "inherit",
  letterSpacing: "0.04em",
};
const autoModeBtn: CSSProperties = {
  padding: "12px 14px",
  borderRadius: 12,
  border: "1px solid #334155",
  background: "rgba(30,41,59,0.95)",
  color: "#94a3b8",
  fontWeight: 800,
  fontSize: 12,
  cursor: "pointer",
  fontFamily: "inherit",
};
const autoModeOn: CSSProperties = {
  borderColor: "rgba(251,191,36,0.55)",
  color: "#fbbf24",
  background: "rgba(120,53,15,0.35)",
};
const stopBtn: CSSProperties = {
  flex: 1,
  padding: "12px 10px",
  borderRadius: 12,
  border: "1px solid rgba(248,113,113,0.5)",
  background: "linear-gradient(135deg,#7f1d1d,#dc2626)",
  color: "#fff",
  fontWeight: 900,
  fontSize: 13,
  cursor: "pointer",
  fontFamily: "inherit",
};
const toastStyle: CSSProperties = {
  position: "fixed",
  top: 72,
  left: "50%",
  transform: "translateX(-50%)",
  zIndex: 50,
  padding: "10px 18px",
  borderRadius: 12,
  fontWeight: 800,
  fontSize: 13,
  background: "rgba(15,23,42,0.95)",
  border: "1px solid rgba(255,255,255,0.15)",
  color: "#fff",
};
