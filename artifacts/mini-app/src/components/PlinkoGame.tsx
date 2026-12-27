import { useLang } from "@/lib/LanguageContext";
import { tr } from "@/lib/tr";
/**
 * Plinko — sequential multi-ball, autoplay, curved multipliers
 * Stream: play-batch + launch every 110ms (no wait for land)
 * AUTO: continuous stream; RTP tables ~55–97%
 */
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import CasinoBetBar from "@/components/CasinoBetBar";

const MIN_BET = 0.1;
const PRESETS = [0.1, 0.5, 1, 2, 5, 10];
const BALL_PRESETS = [1, 3, 5, 10, 25];
const MAX_BALLS = 50;
const LAUNCH_GAP_MS = 110;
const BALL_COLORS = ["#fbbf24", "#a78bfa", "#34d399", "#f472b6", "#38bdf8", "#fb923c", "#e879f9", "#4ade80"];

type Risk = "low" | "med" | "high";
type BallState = { x: number; y: number; visible: boolean; color: string };
type BallResult = { path: number[]; slot: number; profit: number; mult: number };

function buildTable(rows: number, risk: Risk): number[] {
  const TABLES: Record<Risk, Record<number, number[]>> = {
    low: {
      8: [6.6, 2.74, 1.23, 0.72, 0.59, 0.72, 1.23, 2.74, 6.6],
      9: [7, 3.2, 1.53, 0.88, 0.66, 0.66, 0.88, 1.53, 3.2, 7],
      10: [7.3, 3.63, 1.84, 1.06, 0.75, 0.66, 0.75, 1.06, 1.84, 3.63, 7.3],
      11: [7.6, 4.01, 2.15, 1.26, 0.86, 0.71, 0.71, 0.86, 1.26, 2.15, 4.01, 7.6],
      12: [7.8, 4.37, 2.45, 1.47, 0.99, 0.78, 0.71, 0.78, 0.99, 1.47, 2.45, 4.37, 7.8],
      13: [8, 4.68, 2.74, 1.68, 1.13, 0.86, 0.74, 0.74, 0.86, 1.13, 1.68, 2.74, 4.68, 8],
      14: [8.2, 4.98, 3.02, 1.89, 1.28, 0.96, 0.8, 0.74, 0.8, 0.96, 1.28, 1.89, 3.02, 4.98, 8.2],
      15: [8.3, 5.24, 3.28, 2.1, 1.43, 1.07, 0.87, 0.77, 0.77, 0.87, 1.07, 1.43, 2.1, 3.28, 5.24, 8.3],
      16: [8.5, 5.49, 3.53, 2.31, 1.59, 1.19, 0.94, 0.81, 0.76, 0.81, 0.94, 1.19, 1.59, 2.31, 3.53, 5.49, 8.5],
    },
    med: {
      8: [10.4, 4.02, 1.45, 0.51, 0.23, 0.51, 1.45, 4.02, 10.4],
      9: [11.8, 4.96, 1.95, 0.75, 0.29, 0.29, 0.75, 1.95, 4.96, 11.8],
      10: [13.1, 5.87, 2.47, 1.03, 0.48, 0.29, 0.48, 1.03, 2.47, 5.87, 13.1],
      11: [14.2, 6.7, 3, 1.34, 0.64, 0.34, 0.34, 0.64, 1.34, 3, 6.7, 14.2],
      12: [15.3, 8, 3.83, 1.71, 0.77, 0.43, 0.34, 0.43, 0.77, 1.71, 3.83, 8, 15.3],
      13: [16.3, 8.3, 4.09, 2, 1.01, 0.56, 0.39, 0.39, 0.56, 1.01, 2, 4.09, 8.3, 16.3],
      14: [17.2, 9.1, 4.67, 2.37, 1.21, 0.67, 0.44, 0.38, 0.44, 0.67, 1.21, 2.37, 4.67, 9.1, 17.2],
      15: [18, 9.8, 5.22, 2.74, 1.44, 0.81, 0.51, 0.42, 0.42, 0.51, 0.81, 1.44, 2.74, 5.22, 9.8, 18],
      16: [18.8, 10.5, 5.76, 3.12, 1.68, 0.96, 0.6, 0.45, 0.41, 0.45, 0.6, 0.96, 1.68, 3.12, 5.76, 10.5, 18.8],
    },
    high: {
      8: [10.3, 3.69, 0.93, 0.13, 0.02, 0.13, 0.93, 3.69, 10.3],
      9: [12.3, 4.85, 1.41, 0.28, 0.05, 0.05, 0.28, 1.41, 4.85, 12.3],
      10: [14.4, 6.1, 1.98, 0.5, 0.12, 0.03, 0.12, 0.5, 1.98, 6.1, 14.4],
      11: [16.5, 7.4, 2.63, 0.78, 0.23, 0.06, 0.06, 0.23, 0.78, 2.63, 7.4, 16.5],
      12: [18.7, 8.8, 3.37, 1.13, 0.37, 0.11, 0.04, 0.11, 0.37, 1.13, 3.37, 8.8, 18.7],
      13: [20.9, 10.2, 4.18, 1.54, 0.56, 0.19, 0.07, 0.07, 0.19, 0.56, 1.54, 4.18, 10.2, 20.9],
      14: [23.2, 11.8, 5.07, 2.02, 0.79, 0.3, 0.12, 0.05, 0.12, 0.3, 0.79, 2.02, 5.07, 11.8, 23.2],
      15: [25.4, 13.4, 6.02, 2.56, 1.08, 0.44, 0.18, 0.08, 0.08, 0.18, 0.44, 1.08, 2.56, 6.02, 13.4, 25.4],
      16: [27.7, 17.2, 9.9, 5.3, 2.52, 1.03, 0.36, 0.12, 0.06, 0.12, 0.36, 1.03, 2.52, 5.3, 9.9, 17.2, 27.7],
    },
  };
  return TABLES[risk][rows] ?? TABLES.med[12];
}

function haptic(t: "light" | "medium" | "heavy" = "light") {
  try { (window as any).Telegram?.WebApp?.HapticFeedback?.impactOccurred?.(t); } catch { /* */ }
}
function hapticNotify(t: "success" | "error") {
  try { (window as any).Telegram?.WebApp?.HapticFeedback?.notificationOccurred?.(t); } catch { /* */ }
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
function bucketColor(m: number, maxM: number): string {
  if (m >= maxM * 0.7) return "#fbbf24";
  if (m >= 1.5) return "#a78bfa";
  if (m >= 1) return "#94a3b8";
  return "#64748b";
}

export default function PlinkoGame({
  telegramId, balance, onBalanceChange,
}: { telegramId: string; balance: number; onBalanceChange: () => void }) {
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

  const flash = (msg: string) => { setToast(msg); setTimeout(() => setToast(null), 2200); };

  const draw = useCallback((highlight: number | null = highlightRef.current) => {
    highlightRef.current = highlight;
    const c = canvasRef.current;
    if (!c) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const W = Math.max(1, c.clientWidth);
    const H = Math.max(1, c.clientHeight);
    if (c.width !== Math.floor(W * dpr) || c.height !== Math.floor(H * dpr)) {
      c.width = Math.floor(W * dpr); c.height = Math.floor(H * dpr);
    }
    const ctx = c.getContext("2d");
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = "rgba(255,255,255,0.35)";
    [[0.1,0.12],[0.9,0.14],[0.18,0.4],[0.82,0.38],[0.12,0.68],[0.88,0.65]].forEach(([sx, sy]) => {
      ctx.beginPath(); ctx.arc(sx * W, sy * H, 1.2, 0, Math.PI * 2); ctx.fill();
    });
    const pad = 12, topY = 36, bucketH = 36;
    const areaH = H - topY - bucketH - 4;
    const slots = table.length;
    const dx = W / 2;
    const grad = ctx.createLinearGradient(dx - 24, 10, dx + 24, 22);
    grad.addColorStop(0, "#ffe9a8"); grad.addColorStop(0.5, "#f5c542"); grad.addColorStop(1, "#c99212");
    ctx.fillStyle = grad; ctx.shadowColor = "rgba(245,197,66,0.65)"; ctx.shadowBlur = 12;
    roundRect(ctx, dx - 24, 10, 48, 12, 6); ctx.fill(); ctx.shadowBlur = 0;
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
    for (const row of pegs) for (const p of row) {
      const g = ctx.createRadialGradient(p.x - pegR * 0.3, p.y - pegR * 0.3, 0, p.x, p.y, pegR);
      g.addColorStop(0, "#fff"); g.addColorStop(0.4, "#ddd6fe"); g.addColorStop(1, "#7c3aed");
      ctx.beginPath(); ctx.arc(p.x, p.y, pegR, 0, Math.PI * 2); ctx.fillStyle = g; ctx.fill();
    }
    const bw = (W - pad * 2) / slots;
    for (let i = 0; i < slots; i++) {
      const x = pad + i * bw, y = H - bucketH, m = table[i] ?? 0, active = highlight === i;
      ctx.fillStyle = active ? "rgba(251,191,36,0.35)" : "rgba(15,23,42,0.75)";
      ctx.strokeStyle = active ? "#fbbf24" : "rgba(148,163,184,0.25)";
      ctx.lineWidth = active ? 2 : 1;
      roundRect(ctx, x + 1, y, bw - 2, bucketH - 4, 6); ctx.fill(); ctx.stroke();
      ctx.fillStyle = bucketColor(m, maxM);
      ctx.font = `bold ${Math.max(9, Math.min(12, bw * 0.38))}px system-ui`;
      ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.fillText(`×${m}`, x + bw / 2, y + (bucketH - 4) / 2);
    }
    for (const b of ballsRef.current) {
      if (!b.visible) continue;
      const r = 7;
      const g = ctx.createRadialGradient(b.x - 2, b.y - 2, 1, b.x, b.y, r);
      g.addColorStop(0, "#fff"); g.addColorStop(0.35, b.color); g.addColorStop(1, "#92400e");
      ctx.beginPath(); ctx.arc(b.x, b.y, r, 0, Math.PI * 2);
      ctx.fillStyle = g; ctx.shadowColor = b.color; ctx.shadowBlur = 10; ctx.fill(); ctx.shadowBlur = 0;
    }
  }, [rows, table, maxM]);

  useEffect(() => {
    draw(null);
    const onResize = () => draw(highlightRef.current);
    window.addEventListener("resize", onResize);
    return () => { window.removeEventListener("resize", onResize); cancelAnimationFrame(animRef.current); stopAutoRef.current = true; };
  }, [draw]);

  const animateOne = useCallback((path: number[], slot: number, color: string) =>
    new Promise<void>((resolve) => {
      const pegs = pegsRef.current;
      const c = canvasRef.current;
      if (!c || !pegs.length) { resolve(); return; }
      const W = c.clientWidth, H = c.clientHeight, topY = 36, startX = W / 2, startY = 22;
      const idx = ballsRef.current.length;
      ballsRef.current.push({ x: startX, y: startY, visible: true, color });
      let step = 0, fromX = startX, fromY = startY, toX = startX, toY = startY, t0 = performance.now(), dur = 90;
      const setupStep = () => {
        const pegRow = pegs[step];
        if (!pegRow) {
          const pad = 12, bw = (W - pad * 2) / table.length;
          fromX = ballsRef.current[idx]?.x ?? startX; fromY = ballsRef.current[idx]?.y ?? startY;
          toX = pad + slot * bw + bw / 2; toY = H - 18; t0 = performance.now(); dur = 130; return;
        }
        const rights = path.slice(0, step + 1).reduce((a, b) => a + b, 0);
        const peg = pegRow[Math.min(rights, pegRow.length - 1)];
        fromX = ballsRef.current[idx]?.x ?? startX;
        fromY = ballsRef.current[idx]?.y ?? (step === 0 ? startY : topY);
        toX = peg?.x ?? startX; toY = peg?.y ?? topY; t0 = performance.now(); dur = 80 + Math.random() * 20;
      };
      setupStep();
      const tick = (now: number) => {
        const p = Math.min(1, (now - t0) / dur);
        const arc = Math.sin(p * Math.PI) * 10;
        const b = ballsRef.current[idx];
        if (b) { b.x = fromX + (toX - fromX) * p; b.y = fromY + (toY - fromY) * p - arc; b.visible = true; }
        draw(null);
        if (p < 1) { requestAnimationFrame(tick); return; }
        if (step < path.length) { step += 1; setupStep(); requestAnimationFrame(tick); return; }
        if (b) { b.x = toX; b.y = toY; }
        highlightRef.current = slot; draw(slot);
        setTimeout(() => { if (b) b.visible = false; draw(slot); resolve(); }, 120);
      };
      requestAnimationFrame(tick);
    }), [draw, table.length]);

  const fetchBatch = async (n: number): Promise<BallResult[]> => {
    const count = Math.max(1, Math.min(MAX_BALLS, n));
    if (stakeRef.current > balanceRef.current + 1e-9) { flash(tr(lang, 'Недостаточно TON')); return []; }
    const res = await fetch("/api/mini/games/plinko/play-batch", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ telegramId, stake: stakeRef.current, risk: riskRef.current, rows: rowsRef.current, count }),
    });
    const d = await res.json().catch(() => ({}));
    if (!res.ok) { flash(d.error ?? tr(lang, 'Ошибка')); return []; }
    const results: BallResult[] = (Array.isArray(d.results) ? d.results : []).map((r: any) => ({
      path: Array.isArray(r.path) ? r.path : [],
      slot: Number(r.slot) || 0,
      profit: Number(r.profit) || 0,
      mult: Number(r.multiplier) || 0,
    }));
    if (results.length) onBalanceChange();
    return results;
  };

  const streamResults = async (results: BallResult[], waitLand: boolean) => {
    const pending: Promise<void>[] = [];
    for (let i = 0; i < results.length; i++) {
      if (stopAutoRef.current) break;
      const r = results[i]!;
      const color = BALL_COLORS[nextBallId.current++ % BALL_COLORS.length];
      const anim = animateOne(r.path, r.slot, color);
      if (waitLand) pending.push(anim); else void anim;
      if (i < results.length - 1) await new Promise((res) => setTimeout(res, LAUNCH_GAP_MS));
    }
    if (waitLand && pending.length) await Promise.all(pending);
    const ok = results.length;
    if (!ok) return 0;
    const totalProfit = Math.round(results.reduce((a, r) => a + r.profit, 0) * 1000) / 1000;
    const lastMult = results[results.length - 1]?.mult ?? 0;
    setLast({
      mult: ok === 1 ? lastMult : Math.round((totalProfit / (stakeRef.current * ok) + 1) * 100) / 100,
      profit: totalProfit,
      count: ok,
    });
    setSessionProfit((p) => Math.round((p + totalProfit) * 1000) / 1000);
    if (totalProfit >= 0) hapticNotify("success"); else hapticNotify("error");
    if (ok === 1) flash(`${totalProfit >= 0 ? "+" : ""}${totalProfit.toFixed(3)} TON · ×${lastMult}`);
    return ok;
  };

  const play = async () => {
    if (busy || !telegramId) return;
    stopAutoRef.current = false;
    setBusy(true);
    haptic("medium");
    try {
      const results = await fetchBatch(ballsRefN.current);
      await streamResults(results, true);
    } catch { flash(tr(lang, 'Сеть недоступна')); }
    finally { setBusy(false); }
  };

  const startAuto = async () => {
    if (!telegramId || busy) return;
    stopAutoRef.current = false;
    setAutoPlay(true);
    setBusy(true);
    haptic("medium");
    setSessionProfit(0);
    const infinite = autoInfiniteRef.current;
    let left = infinite ? -1 : Math.max(1, ballsRefN.current);
    setAutoLeft(left);
    try {
      while (!stopAutoRef.current) {
        if (stakeRef.current > balanceRef.current + 1e-9) { flash(tr(lang, 'Недостаточно TON')); break; }
        const want = infinite ? 10 : Math.min(10, Math.max(1, left));
        const results = await fetchBatch(want);
        if (!results.length) break;
        for (let i = 0; i < results.length; i++) {
          if (stopAutoRef.current) break;
          const r = results[i]!;
          const color = BALL_COLORS[nextBallId.current++ % BALL_COLORS.length];
          void animateOne(r.path, r.slot, color);
          setSessionProfit((p) => Math.round((p + r.profit) * 1000) / 1000);
          setLast({ mult: r.mult, profit: r.profit, count: 1 });
          if (!infinite) { left -= 1; setAutoLeft(Math.max(0, left)); }
          if (i < results.length - 1 || infinite || left > 0) {
            await new Promise((res) => setTimeout(res, LAUNCH_GAP_MS));
          }
          if (!infinite && left <= 0) break;
        }
        if (!infinite && left <= 0) break;
      }
    } catch { flash(tr(lang, 'Сеть недоступна')); }
    finally {
      setAutoPlay(false);
      setBusy(false);
      setAutoLeft(0);
      stopAutoRef.current = false;
    }
  };

  const stopAuto = () => { stopAutoRef.current = true; setAutoPlay(false); haptic("light"); };

  return (
    <div style={root}>
      {toast && <div style={toastStyle}>{toast}</div>}
      <div style={header}><span style={title}>Plinko</span><span style={titleDot}>·</span><span style={sub}>multi-ball</span></div>
      <div style={board}><canvas ref={canvasRef} style={{ width: "100%", height: "100%", display: "block" }} /></div>
      {(last || autoPlay) && (
        <div style={{ textAlign: "center", fontWeight: 900, fontSize: 14, margin: "6px 0 4px", color: (last?.profit ?? sessionProfit) >= 0 ? "#4ade80" : "#f87171" }}>
          {autoPlay
            ? `Авто · ${autoInfinite ? "∞" : autoLeft} · ${sessionProfit >= 0 ? "+" : ""}${sessionProfit.toFixed(3)} TON`
            : last ? `${last.count > 1 ? `${last.count} шаров · ` : ""}${last.count === 1 ? `×${last.mult} → ` : ""}${last.profit >= 0 ? "+" : ""}${last.profit.toFixed(3)} TON` : null}
        </div>
      )}
      <CasinoBetBar
        balance={balance} bet={stake}
        onBetChange={(v) => setStake(Math.max(MIN_BET, Math.round(v * 1000) / 1000))}
        betStep={0.1} showStats={false}
        phase={busy || autoPlay ? "playing" : "idle"}
        multiplier={last?.mult}
        potentialWin={Math.round(stake * (table[Math.floor(table.length / 2)] ?? 1) * 1000) / 1000}
        minBet={MIN_BET} maxBet={balance} presets={PRESETS}
        onPlay={() => void play()} busy={busy || autoPlay}
        disabled={busy || autoPlay || totalCost > balance + 1e-9} canCashout={false}
        playLabel={autoPlay || busy ? "…" : balls > 1 ? `PLAY ×${balls}` : "PLAY"}
        riskSlot={
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            <div style={riskRow}>
              {([["low", tr(lang, 'Лёгкий')], ["med", tr(lang, 'Средний')], ["high", tr(lang, 'Сложный')]] as [Risk, string][]).map(([r, label]) => (
                <button key={r} type="button" disabled={busy || autoPlay} onClick={() => { setRisk(r); haptic("light"); }}
                  style={{ ...riskBtn, background: risk === r ? "rgba(124,58,237,0.35)" : "rgba(15,23,42,0.85)", borderColor: risk === r ? "rgba(167,139,250,0.65)" : "rgba(51,65,85,0.8)", color: risk === r ? "#e9d5ff" : "#94a3b8" }}>{label}</button>
              ))}
            </div>
            <div style={ctrlRow}>
              <span style={ctrlLabel}>РЯДЫ</span>
              <button type="button" disabled={busy || autoPlay || rows <= 8} onClick={() => setRows((r) => Math.max(8, r - 1))} style={pmBtn}>−</button>
              <span style={ctrlVal}>{rows}</span>
              <button type="button" disabled={busy || autoPlay || rows >= 16} onClick={() => setRows((r) => Math.min(16, r + 1))} style={pmBtn}>+</button>
            </div>
            <div style={ballPanel}>
              <span style={ctrlLabel}>ШАРЫ</span>
              <div style={ballPills}>
                {BALL_PRESETS.map((n) => (
                  <button key={n} type="button" disabled={busy || autoPlay} onClick={() => { setBalls(n); haptic("light"); }}
                    style={{ ...ballPill, ...(balls === n ? ballPillOn : null) }}>{n}</button>
                ))}
              </div>
              {balls > 1 && !autoPlay && <div style={costHint}>серия ×{balls} · <b>{totalCost.toFixed(2)}</b> TON</div>}
            </div>
            <div style={autoRow}>
              {!autoPlay ? (
                <>
                  <button type="button" disabled={busy} onClick={() => void startAuto()} style={autoBtn}>АВТО · {autoInfinite ? "∞" : balls}</button>
                  <button type="button" disabled={busy} onClick={() => { setAutoInfinite((v) => !v); haptic("light"); }}
                    style={{ ...autoModeBtn, ...(autoInfinite ? autoModeOn : null) }}>{autoInfinite ? "∞ ON" : "∞ OFF"}</button>
                </>
              ) : (
                <button type="button" onClick={stopAuto} style={stopBtn}>СТОП{autoInfinite ? "" : ` · ${autoLeft}`}</button>
              )}
            </div>
          </div>
        }
      />
    </div>
  );
}

const root: CSSProperties = { color: "#e2e8f0", position: "relative" };
const header: CSSProperties = { display: "flex", alignItems: "center", gap: 8, marginBottom: 8 };
const title: CSSProperties = { fontWeight: 900, fontSize: 18, color: "#f8fafc" };
const titleDot: CSSProperties = { color: "#64748b" };
const sub: CSSProperties = { fontSize: 12, color: "#94a3b8", fontWeight: 700 };
const board: CSSProperties = { height: 360, borderRadius: 16, overflow: "hidden", border: "1px solid rgba(124,58,237,0.35)", background: "linear-gradient(180deg,#0f172a 0%,#1e1b4b 100%)" };
const riskRow: CSSProperties = { display: "flex", gap: 6 };
const riskBtn: CSSProperties = { flex: 1, padding: "10px 6px", borderRadius: 10, border: "1px solid", fontWeight: 800, fontSize: 12, cursor: "pointer", fontFamily: "inherit" };
const ctrlRow: CSSProperties = { display: "flex", alignItems: "center", gap: 10 };
const ctrlLabel: CSSProperties = { fontSize: 11, fontWeight: 800, color: "#94a3b8", letterSpacing: "0.06em", minWidth: 48 };
const ctrlVal: CSSProperties = { minWidth: 28, textAlign: "center", fontWeight: 900, fontSize: 15, color: "#e9d5ff" };
const pmBtn: CSSProperties = { width: 36, height: 36, borderRadius: 10, border: "1px solid #475569", background: "rgba(30,41,59,0.95)", color: "#e2e8f0", fontSize: 18, fontWeight: 800, cursor: "pointer", fontFamily: "inherit" };
const ballPanel: CSSProperties = { display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", background: "rgba(15,23,42,0.85)", border: "1px solid rgba(51,65,85,0.7)", borderRadius: 12, padding: "8px 10px" };
const ballPills: CSSProperties = { display: "flex", flexWrap: "wrap", gap: 6, flex: 1 };
const ballPill: CSSProperties = { minWidth: 40, padding: "8px 12px", borderRadius: 10, border: "1px solid #334155", background: "rgba(30,41,59,0.9)", color: "#94a3b8", fontWeight: 800, fontSize: 13, cursor: "pointer", fontFamily: "inherit" };
const ballPillOn: CSSProperties = { background: "linear-gradient(135deg,#7c3aed,#5b21b6)", borderColor: "rgba(167,139,250,0.55)", color: "#fff", boxShadow: "0 0 14px rgba(124,58,237,0.4)" };
const costHint: CSSProperties = { width: "100%", fontSize: 11, color: "#a78bfa", fontWeight: 700 };
const autoRow: CSSProperties = { display: "flex", gap: 8 };
const autoBtn: CSSProperties = { flex: 1, padding: "12px 10px", borderRadius: 12, border: "1px solid rgba(167,139,250,0.45)", background: "linear-gradient(135deg,#5b21b6,#7c3aed)", color: "#fff", fontWeight: 900, fontSize: 13, cursor: "pointer", fontFamily: "inherit", letterSpacing: "0.04em" };
const autoModeBtn: CSSProperties = { padding: "12px 14px", borderRadius: 12, border: "1px solid #334155", background: "rgba(30,41,59,0.95)", color: "#94a3b8", fontWeight: 800, fontSize: 12, cursor: "pointer", fontFamily: "inherit" };
const autoModeOn: CSSProperties = { borderColor: "rgba(251,191,36,0.55)", color: "#fbbf24", background: "rgba(120,53,15,0.35)" };
const stopBtn: CSSProperties = { flex: 1, padding: "12px 10px", borderRadius: 12, border: "1px solid rgba(248,113,113,0.5)", background: "linear-gradient(135deg,#7f1d1d,#dc2626)", color: "#fff", fontWeight: 900, fontSize: 13, cursor: "pointer", fontFamily: "inherit" };
const toastStyle: CSSProperties = { position: "fixed", top: 72, left: "50%", transform: "translateX(-50%)", zIndex: 50, padding: "10px 18px", borderRadius: 12, fontWeight: 800, fontSize: 13, background: "rgba(15,23,42,0.95)", border: "1px solid rgba(255,255,255,0.15)", color: "#fff" };
