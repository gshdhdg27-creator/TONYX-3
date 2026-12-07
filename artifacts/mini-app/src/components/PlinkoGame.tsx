/**
 * Plinko — multi-ball parallel drop + reduced multipliers + CasinoBetBar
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

/** Reduced house-favored tables (must match API) */
function buildTable(rows: number, risk: Risk): number[] {
  const TABLES: Record<Risk, Record<number, number[]>> = {
    low: {
      8: [1.5, 1.2, 1.1, 1.0, 0.5, 1.0, 1.1, 1.2, 1.5],
      9: [1.6, 1.3, 1.1, 1.0, 0.6, 0.6, 1.0, 1.1, 1.3, 1.6],
      10: [1.8, 1.4, 1.2, 1.0, 0.7, 0.4, 0.7, 1.0, 1.2, 1.4, 1.8],
      11: [2.0, 1.5, 1.2, 1.0, 0.8, 0.5, 0.5, 0.8, 1.0, 1.2, 1.5, 2.0],
      12: [2.2, 1.6, 1.3, 1.1, 0.9, 0.6, 0.4, 0.6, 0.9, 1.1, 1.3, 1.6, 2.2],
      13: [2.4, 1.7, 1.3, 1.1, 0.9, 0.7, 0.5, 0.5, 0.7, 0.9, 1.1, 1.3, 1.7, 2.4],
      14: [2.6, 1.8, 1.4, 1.1, 0.9, 0.7, 0.5, 0.4, 0.5, 0.7, 0.9, 1.1, 1.4, 1.8, 2.6],
      15: [2.8, 1.9, 1.5, 1.2, 1.0, 0.8, 0.6, 0.4, 0.4, 0.6, 0.8, 1.0, 1.2, 1.5, 1.9, 2.8],
      16: [3.0, 2.0, 1.5, 1.2, 1.0, 0.8, 0.6, 0.5, 0.3, 0.5, 0.6, 0.8, 1.0, 1.2, 1.5, 2.0, 3.0],
    },
    med: {
      8: [3.0, 1.5, 1.0, 0.7, 0.4, 0.7, 1.0, 1.5, 3.0],
      9: [3.5, 1.7, 1.1, 0.8, 0.4, 0.4, 0.8, 1.1, 1.7, 3.5],
      10: [4.0, 2.0, 1.2, 0.9, 0.5, 0.3, 0.5, 0.9, 1.2, 2.0, 4.0],
      11: [5.0, 2.2, 1.3, 0.9, 0.5, 0.3, 0.3, 0.5, 0.9, 1.3, 2.2, 5.0],
      12: [6.0, 2.5, 1.4, 1.0, 0.6, 0.3, 0.2, 0.3, 0.6, 1.0, 1.4, 2.5, 6.0],
      13: [7.0, 2.8, 1.5, 1.0, 0.6, 0.4, 0.2, 0.2, 0.4, 0.6, 1.0, 1.5, 2.8, 7.0],
      14: [8.0, 3.0, 1.6, 1.1, 0.7, 0.4, 0.2, 0.15, 0.2, 0.4, 0.7, 1.1, 1.6, 3.0, 8.0],
      15: [9.0, 3.5, 1.8, 1.2, 0.7, 0.4, 0.25, 0.15, 0.15, 0.25, 0.4, 0.7, 1.2, 1.8, 3.5, 9.0],
      16: [10, 4.0, 2.0, 1.3, 0.8, 0.5, 0.3, 0.15, 0.1, 0.15, 0.3, 0.5, 0.8, 1.3, 2.0, 4.0, 10],
    },
    high: {
      8: [8.0, 2.5, 1.1, 0.5, 0.2, 0.5, 1.1, 2.5, 8.0],
      9: [10, 3.0, 1.2, 0.5, 0.2, 0.2, 0.5, 1.2, 3.0, 10],
      10: [12, 3.5, 1.3, 0.6, 0.25, 0.15, 0.25, 0.6, 1.3, 3.5, 12],
      11: [15, 4.0, 1.4, 0.6, 0.25, 0.15, 0.15, 0.25, 0.6, 1.4, 4.0, 15],
      12: [18, 4.5, 1.5, 0.7, 0.3, 0.15, 0.1, 0.15, 0.3, 0.7, 1.5, 4.5, 18],
      13: [22, 5.0, 1.7, 0.8, 0.3, 0.15, 0.1, 0.1, 0.15, 0.3, 0.8, 1.7, 5.0, 22],
      14: [26, 6.0, 2.0, 0.9, 0.35, 0.2, 0.1, 0.08, 0.1, 0.2, 0.35, 0.9, 2.0, 6.0, 26],
      15: [30, 7.0, 2.2, 1.0, 0.4, 0.2, 0.1, 0.08, 0.08, 0.1, 0.2, 0.4, 1.0, 2.2, 7.0, 30],
      16: [35, 8.0, 2.5, 1.1, 0.4, 0.2, 0.12, 0.08, 0.05, 0.08, 0.12, 0.2, 0.4, 1.1, 2.5, 8.0, 35],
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
  const [hit, setHit] = useState<number | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [last, setLast] = useState<null | { mult: number; profit: number; count: number }>(null);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const ballsRef = useRef<BallState[]>([]);
  const animRef = useRef(0);
  const pegsRef = useRef<{ x: number; y: number }[][]>([]);
  const highlightRef = useRef<number | null>(null);

  const table = useMemo(() => buildTable(rows, risk), [rows, risk]);
  const maxM = useMemo(() => Math.max(...table, 1), [table]);
  const totalCost = Math.round(stake * balls * 1000) / 1000;

  const flash = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 2400);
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
        ctx.fillText(`×${m}`, x + bw / 2, y + (bucketH - 4) / 2);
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
    };
  }, [draw]);

  const animateMany = (items: { path: number[]; slot: number }[]) =>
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

      ballsRef.current = items.map((_, i) => ({
        x: startX + (i - (items.length - 1) / 2) * 6,
        y: startY,
        visible: true,
        color: BALL_COLORS[i % BALL_COLORS.length],
      }));

      type Track = {
        idx: number;
        step: number;
        path: number[];
        slot: number;
        fromX: number;
        fromY: number;
        toX: number;
        toY: number;
        t0: number;
        dur: number;
        done: boolean;
        started: boolean;
        delay: number;
      };

      const tracks: Track[] = items.map((it, idx) => ({
        idx,
        step: 0,
        path: it.path,
        slot: it.slot,
        fromX: startX,
        fromY: startY,
        toX: startX,
        toY: startY,
        t0: 0,
        dur: 90,
        done: false,
        started: false,
        delay: idx * 70,
      }));

      const setupStep = (tr: Track) => {
        const pegRow = pegs[tr.step];
        if (!pegRow) {
          const pad = 12;
          const slots = table.length;
          const bw = (W - pad * 2) / slots;
          tr.fromX = ballsRef.current[tr.idx]?.x ?? startX;
          tr.fromY = ballsRef.current[tr.idx]?.y ?? startY;
          tr.toX = pad + tr.slot * bw + bw / 2;
          tr.toY = H - 18;
          tr.t0 = performance.now();
          tr.dur = 140;
          return;
        }
        const rights = tr.path.slice(0, tr.step + 1).reduce((a, b) => a + b, 0);
        const peg = pegRow[Math.min(rights, pegRow.length - 1)];
        tr.fromX = ballsRef.current[tr.idx]?.x ?? startX;
        tr.fromY = ballsRef.current[tr.idx]?.y ?? (tr.step === 0 ? startY : topY);
        tr.toX = peg?.x ?? startX;
        tr.toY = peg?.y ?? topY;
        tr.t0 = performance.now();
        tr.dur = 85 + Math.random() * 25;
      };

      const startMs = performance.now();

      const tick = (now: number) => {
        let allDone = true;
        for (const tr of tracks) {
          if (tr.done) continue;
          allDone = false;
          if (!tr.started) {
            if (now - startMs < tr.delay) continue;
            tr.started = true;
            setupStep(tr);
          }
          const p = Math.min(1, (now - tr.t0) / tr.dur);
          const arc = Math.sin(p * Math.PI) * 10;
          const b = ballsRef.current[tr.idx];
          if (b) {
            b.x = tr.fromX + (tr.toX - tr.fromX) * p;
            b.y = tr.fromY + (tr.toY - tr.fromY) * p - arc;
            b.visible = true;
          }
          if (p >= 1) {
            if (tr.step < tr.path.length) {
              tr.step += 1;
              setupStep(tr);
            } else {
              tr.done = true;
              if (b) {
                b.x = tr.toX;
                b.y = tr.toY;
              }
            }
          }
        }
        draw(null);
        if (allDone) {
          setTimeout(() => {
            for (const b of ballsRef.current) b.visible = false;
            const lastSlot = items[items.length - 1]?.slot ?? null;
            draw(lastSlot);
            haptic("medium");
            resolve();
          }, 180);
          return;
        }
        animRef.current = requestAnimationFrame(tick);
      };
      animRef.current = requestAnimationFrame(tick);
    });

  const play = async () => {
    if (busy || !telegramId) return;
    const n = Math.max(1, Math.min(MAX_BALLS, Math.round(balls) || 1));
    if (stake * n > balance + 1e-9) {
      flash(`Нужно ${totalCost} TON на ${n} шар(ов)`);
      return;
    }
    setBusy(true);
    setHit(null);
    setLast(null);
    haptic("medium");

    const results: { path: number[]; slot: number; profit: number; mult: number }[] = [];
    try {
      for (let i = 0; i < n; i++) {
        const res = await fetch("/api/mini/games/plinko/play", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ telegramId, stake, risk, rows }),
        });
        const d = await res.json();
        if (!res.ok) {
          flash(d.error ?? "Ошибка");
          break;
        }
        results.push({
          path: Array.isArray(d.path) ? d.path : [],
          slot: Number(d.slot) || 0,
          profit: Number(d.profit) || 0,
          mult: Number(d.multiplier) || 0,
        });
      }

      if (results.length > 0) {
        await animateMany(results);
        const totalProfit = Math.round(results.reduce((a, r) => a + r.profit, 0) * 1000) / 1000;
        const lastMult = results[results.length - 1]?.mult ?? 0;
        setLast({
          mult:
            results.length === 1
              ? lastMult
              : Math.round((totalProfit / (stake * results.length) + 1) * 100) / 100,
          profit: totalProfit,
          count: results.length,
        });
        setHit(results[results.length - 1]?.slot ?? null);
        if (totalProfit >= 0) hapticNotify("success");
        else hapticNotify("error");
        flash(
          results.length === 1
            ? `${totalProfit >= 0 ? "+" : ""}${totalProfit.toFixed(3)} TON · ×${lastMult}`
            : `${results.length} шаров · ${totalProfit >= 0 ? "+" : ""}${totalProfit.toFixed(3)} TON`,
        );
        onBalanceChange();
      }
    } catch {
      flash("Сеть недоступна");
    } finally {
      for (const b of ballsRef.current) b.visible = false;
      setBusy(false);
      draw(highlightRef.current);
    }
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

      {last && (
        <div
          style={{
            textAlign: "center",
            fontWeight: 900,
            fontSize: 15,
            margin: "8px 0 4px",
            color: last.profit >= 0 ? "#4ade80" : "#f87171",
          }}
        >
          {last.count > 1 ? `${last.count} шаров · ` : ""}
          {last.count === 1 ? `×${last.mult} → ` : ""}
          {last.profit >= 0 ? "+" : ""}
          {last.profit.toFixed(3)} TON
        </div>
      )}

      <CasinoBetBar
        balance={balance}
        bet={stake}
        onBetChange={(v) => setStake(Math.max(MIN_BET, Math.round(v * 1000) / 1000))}
        betStep={0.1}
        showStats={false}
        phase={busy ? "playing" : "idle"}
        multiplier={last?.mult}
        potentialWin={Math.round(stake * (table[Math.floor(table.length / 2)] ?? 1) * 1000) / 1000}
        minBet={MIN_BET}
        maxBet={balance}
        presets={PRESETS}
        onPlay={() => void play()}
        busy={busy}
        disabled={busy || totalCost > balance + 1e-9}
        canCashout={false}
        playLabel={busy ? "…" : balls > 1 ? `PLAY ×${balls}` : "PLAY"}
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
                  disabled={busy}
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
                disabled={busy || rows <= 8}
                onClick={() => setRows((r) => Math.max(8, r - 1))}
                style={pmBtn}
              >
                −
              </button>
              <span style={ctrlVal}>{rows}</span>
              <button
                type="button"
                disabled={busy || rows >= 16}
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
                    disabled={busy}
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
              {balls > 1 && (
                <div style={costHint}>
                  всего <b>{totalCost.toFixed(2)}</b> TON
                </div>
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
