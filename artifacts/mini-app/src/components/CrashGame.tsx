import { useLang } from "@/lib/LanguageContext";
import { tr } from "@/lib/tr";
import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import { CRASH_ROCKET_SRC } from "@/components/crashRocketSrc";
import CasinoBetBar from "@/components/CasinoBetBar";
import { WinFxStyles, ResultBanner } from "@/components/WinFx";

const MIN_BET = 0.1;
const PRESETS = [0.1, 0.5, 1, 2, 5, 10];
const ROUND_MS = 20_000;
const BETTING_MS = 10_000;
const FLY_MS = 7_500;
const HIST_KEY = "tonyx_crash_hist_v4";
const HIST_MAX = 40;

type UiPhase = "betting" | "fly" | "result";
type Hist = {
  roundId: number;
  crash: number;
  hash: string;
  at: number;
  status: string;
  won?: boolean;
  payout?: number;
};

type RoundSnap = {
  roundId: number;
  phase: "betting" | "fly" | "result";
  phaseElapsed: number;
  phaseRemaining: number;
};

function loadHist(): Hist[] {
  try {
    const raw = localStorage.getItem(HIST_KEY);
    if (!raw) return [];
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? arr.slice(0, HIST_MAX) : [];
  } catch {
    return [];
  }
}
function saveHist(items: Hist[]) {
  try {
    localStorage.setItem(HIST_KEY, JSON.stringify(items.slice(0, HIST_MAX)));
  } catch {
    /* */
  }
}

function snapFromClock(offsetMs: number, epochMs: number): RoundSnap {
  const now = Date.now() + offsetMs;
  const elapsedTotal = Math.max(0, now - epochMs);
  const idx0 = Math.floor(elapsedTotal / ROUND_MS);
  const roundId = idx0 + 1;
  const elapsed = elapsedTotal % ROUND_MS;
  if (elapsed < BETTING_MS) {
    return { roundId, phase: "betting", phaseElapsed: elapsed, phaseRemaining: BETTING_MS - elapsed };
  }
  if (elapsed < BETTING_MS + FLY_MS) {
    return {
      roundId,
      phase: "fly",
      phaseElapsed: elapsed - BETTING_MS,
      phaseRemaining: BETTING_MS + FLY_MS - elapsed,
    };
  }
  return {
    roundId,
    phase: "result",
    phaseElapsed: elapsed - BETTING_MS - FLY_MS,
    phaseRemaining: ROUND_MS - elapsed,
  };
}

function multAt(elapsedMs: number, crash: number): number {
  const t = Math.max(0, elapsedMs) / 1000;
  const m = Math.pow(Math.E, 0.06 * t);
  return Math.min(crash, Math.max(1, Math.floor(m * 100) / 100));
}

function flyProgress(elapsedMs: number, crash: number): number {
  if (crash <= 1.01) return 1;
  const targetT = Math.log(crash) / 0.06;
  const t = Math.max(0, elapsedMs) / 1000;
  return Math.min(1, t / Math.max(0.01, targetT));
}

export default function CrashGame({
  telegramId,
  balance,
  onBalanceChange,
}: {
  telegramId: string;
  balance: number;
  onBalanceChange: () => void;
}) {
  const [ready, setReady] = useState(false);
  const [phase, setPhase] = useState<UiPhase>("betting");
  const [mult, setMult] = useState(1);
  const [countdown, setCountdown] = useState(10);
  const [roundId, setRoundId] = useState(0);
  const [stake, setStake] = useState(0.5);
  const [cashoutAt, setCashoutAt] = useState(2);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [hist, setHist] = useState<Hist[]>(() => loadHist());
  const [detail, setDetail] = useState<Hist | null>(null);
  const [betActive, setBetActive] = useState(false);

  const offsetRef = useRef(0);
  const epochRef = useRef(0);
  const crashMapRef = useRef<Map<number, number>>(new Map());
  const hashMapRef = useRef<Map<number, string>>(new Map());
  const activeRoundRef = useRef(-1);
  const betRoundRef = useRef<number | null>(null);
  const settledRef = useRef<Set<number>>(new Set());
  const phaseRef = useRef<UiPhase>("betting");
  const multRef = useRef(1);
  const progressRef = useRef(0);
  const explodeRef = useRef(0);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rafRef = useRef(0);
  const imgRef = useRef<HTMLImageElement | null>(null);

  const pushHist = useCallback((item: Hist) => {
    setHist((h) => {
      const next = [item, ...h.filter((x) => x.roundId !== item.roundId)].slice(0, HIST_MAX);
      saveHist(next);
      return next;
    });
  }, []);

  const applyServer = useCallback(
    (d: any) => {
      if (typeof d.serverNow === "number") offsetRef.current = d.serverNow - Date.now();
      if (typeof d.epochMs === "number" && Number.isFinite(d.epochMs)) epochRef.current = d.epochMs;
      const rid = Number(d.roundId);
      if (Number.isFinite(rid)) {
        if (d.crashPoint != null) crashMapRef.current.set(rid, Number(d.crashPoint));
        if (d.hash) hashMapRef.current.set(rid, String(d.hash));
      }
      if (d.prevRoundId != null && Number.isFinite(Number(d.prevRoundId))) {
        const pr = Number(d.prevRoundId);
        if (d.prevCrashPoint != null) crashMapRef.current.set(pr, Number(d.prevCrashPoint));
        if (d.prevHash) hashMapRef.current.set(pr, String(d.prevHash));
        if (!settledRef.current.has(pr) && d.prevCrashPoint != null) {
          settledRef.current.add(pr);
          pushHist({
            roundId: pr,
            crash: Number(d.prevCrashPoint),
            hash: String(d.prevHash || ""),
            at: Date.now() - ROUND_MS,
            status: tr(lang, 'Завершён'),
          });
        }
      }
    },
    [pushHist],
  );

  useEffect(() => {
    let alive = true;
    const pull = async (isBoot: boolean) => {
      try {
        const r = await fetch("/api/mini/games/crash/state");
        const d = await r.json();
        if (!alive || d.error) return;
        applyServer(d);
        if (isBoot && epochRef.current > 0) {
          const st = snapFromClock(offsetRef.current, epochRef.current);
          activeRoundRef.current = st.roundId;
          setRoundId(st.roundId);
          if (st.phase === "betting") {
            phaseRef.current = "betting";
            setPhase("betting");
            multRef.current = 1;
            setMult(1);
            progressRef.current = 0;
            explodeRef.current = 0;
            setCountdown(Math.max(1, Math.ceil(st.phaseRemaining / 1000)));
          } else if (st.phase === "fly") {
            const crash = crashMapRef.current.get(st.roundId) ?? Number(d.crashPoint) ?? 2;
            crashMapRef.current.set(st.roundId, crash);
            phaseRef.current = "fly";
            setPhase("fly");
            const m = multAt(st.phaseElapsed, crash);
            multRef.current = m;
            setMult(m);
            progressRef.current = flyProgress(st.phaseElapsed, crash);
            explodeRef.current = 0;
          } else {
            const crash = crashMapRef.current.get(st.roundId) ?? Number(d.crashPoint) ?? 1;
            crashMapRef.current.set(st.roundId, crash);
            phaseRef.current = "result";
            setPhase("result");
            multRef.current = crash;
            setMult(crash);
            progressRef.current = 1;
            explodeRef.current = 1;
          }
          setReady(true);
        }
      } catch {
        /* */
      }
    };
    void pull(true);
    const id = setInterval(() => void pull(false), 2500);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, [applyServer]);

  useEffect(() => {
    if (!ready || epochRef.current <= 0) return;
    const tick = () => {
      const st = snapFromClock(offsetRef.current, epochRef.current);
      if (st.roundId !== activeRoundRef.current) {
        const prev = activeRoundRef.current;
        if (prev > 0 && !settledRef.current.has(prev)) {
          const c = crashMapRef.current.get(prev);
          if (c != null) {
            settledRef.current.add(prev);
            pushHist({
              roundId: prev,
              crash: c,
              hash: hashMapRef.current.get(prev) || "",
              at: Date.now(),
              status: tr(lang, 'Завершён'),
            });
          }
        }
        activeRoundRef.current = st.roundId;
        setRoundId(st.roundId);
        explodeRef.current = 0;
        progressRef.current = 0;
        if (betRoundRef.current != null && betRoundRef.current !== st.roundId) {
          setBetActive(false);
          betRoundRef.current = null;
        }
      }

      if (st.phase === "betting") {
        phaseRef.current = "betting";
        setPhase("betting");
        multRef.current = 1;
        setMult(1);
        progressRef.current = 0;
        explodeRef.current = 0;
        setCountdown(Math.max(1, Math.ceil(st.phaseRemaining / 1000)));
        return;
      }

      if (st.phase === "fly") {
        const crash = crashMapRef.current.get(st.roundId);
        if (crash == null) {
          phaseRef.current = "fly";
          setPhase("fly");
          return;
        }
        const m = multAt(st.phaseElapsed, crash);
        const p = flyProgress(st.phaseElapsed, crash);
        multRef.current = m;
        progressRef.current = p;
        setMult(m);
        if (m >= crash || p >= 0.999) {
          phaseRef.current = "result";
          setPhase("result");
          multRef.current = crash;
          setMult(crash);
          progressRef.current = 1;
          explodeRef.current = Math.min(1, explodeRef.current + 0.08);
          if (!settledRef.current.has(st.roundId)) {
            settledRef.current.add(st.roundId);
            pushHist({
              roundId: st.roundId,
              crash,
              hash: hashMapRef.current.get(st.roundId) || "",
              at: Date.now(),
              status: tr(lang, 'Завершён'),
            });
          }
        } else {
          phaseRef.current = "fly";
          setPhase("fly");
          explodeRef.current = 0;
        }
        return;
      }

      const crash = crashMapRef.current.get(st.roundId) ?? 1;
      phaseRef.current = "result";
      setPhase("result");
      multRef.current = crash;
      setMult(crash);
      progressRef.current = 1;
      explodeRef.current = Math.min(1, explodeRef.current + 0.05);
      if (!settledRef.current.has(st.roundId) && crashMapRef.current.has(st.roundId)) {
        settledRef.current.add(st.roundId);
        pushHist({
          roundId: st.roundId,
          crash,
          hash: hashMapRef.current.get(st.roundId) || "",
          at: Date.now(),
          status: tr(lang, 'Завершён'),
        });
      }
    };
    tick();
    const id = setInterval(tick, 50);
    return () => clearInterval(id);
  }, [ready, pushHist]);

  useEffect(() => {
    const img = new Image();
    img.src = CRASH_ROCKET_SRC;
    img.onload = () => {
      imgRef.current = img;
    };
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !ready) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const draw = () => {
      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);

      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, "#0b1220");
      g.addColorStop(1, "#020617");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);

      const p = progressRef.current;
      const exp = explodeRef.current;
      const x0 = w * 0.12;
      const y0 = h * 0.82;
      const x1 = w * 0.88;
      const y1 = h * 0.18;
      const rx = x0 + (x1 - x0) * p;
      const ry = y0 + (y1 - y0) * p;

      ctx.strokeStyle = "rgba(148,163,184,0.25)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x1, y1);
      ctx.stroke();

      if (phaseRef.current === "betting") {
        drawRocket(ctx, x0, y0, -0.35, false, imgRef.current);
      } else if (phaseRef.current === "fly") {
        const ang = -0.55 + p * 0.25;
        drawRocket(ctx, rx, ry, ang, true, imgRef.current);
      } else {
        const ang = -0.3;
        if (exp < 0.55) {
          drawRocket(ctx, rx, ry, ang, false, imgRef.current, Math.max(0, 1 - exp * 1.3));
          drawExplosion(ctx, rx, ry, exp);
        } else {
          drawExplosion(ctx, rx, ry, exp);
          drawRocket(ctx, rx, ry, ang, true, imgRef.current);
        }
      }

      rafRef.current = requestAnimationFrame(draw);
    };
    rafRef.current = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(rafRef.current);
  }, [ready]);

  const placeBet = async () => {
    if (busy || phase !== "betting" || !telegramId || betActive) return;
    if (stake < MIN_BET || stake > balance + 1e-9) {
      setMsg(tr(lang, 'Недостаточно TON'));
      return;
    }
    setBusy(true);
    setMsg("");
    try {
      const r = await fetch("/api/mini/games/crash/bet", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ telegramId, stake, cashoutAt, roundId }),
      });
      const d = await r.json();
      if (!r.ok || d.error) {
        setMsg(d.error || tr(lang, 'Ошибка ставки'));
        return;
      }
      setBetActive(true);
      betRoundRef.current = roundId;
      onBalanceChange();
      setMsg(tr(lang, 'Ставка принята'));
    } catch {
      setMsg(tr(lang, 'Сеть недоступна'));
    } finally {
      setBusy(false);
    }
  };

  const barPhase = phase === "fly" ? "playing" : phase === "result" ? "result" : "idle";

  return (
    <div style={S.root}>
      <WinFxStyles />
      <div style={S.top}>
        <div>
          <div style={S.badge}>CRASH · #{roundId || "—"}</div>
          <div style={S.phasePill}>
            {phase === "betting" ? tr(lang, 'СТАВКИ') : phase === "fly" ? tr(lang, 'ПОЛЁТ') : tr(lang, 'КРАШ')}
          </div>
        </div>
        <div style={S.balMini}>{balance.toFixed(2)} TON</div>
      </div>

      <div style={S.canvasWrap}>
        {!ready ? (
          <div style={S.loading}>Синхронизация…</div>
        ) : (
          <>
            <canvas
              ref={canvasRef}
              width={360}
              height={240}
              style={{ width: "100%", height: "auto", borderRadius: 16, display: "block" }}
            />
            <div style={S.multOverlay}>
              <div
                style={{
                  ...S.multBig,
                  color:
                    phase === "result"
                      ? betActive && mult >= cashoutAt
                        ? "#4ade80"
                        : "#f87171"
                      : phase === "fly"
                        ? "#fbbf24"
                        : "#e2e8f0",
                  textShadow:
                    phase === "fly"
                      ? "0 0 28px rgba(251,191,36,0.55)"
                      : phase === "result"
                        ? betActive && mult >= cashoutAt
                          ? "0 0 28px rgba(74,222,128,0.45)"
                          : "0 0 28px rgba(248,113,113,0.45)"
                        : "none",
                }}
              >
                {phase === "betting" ? `⏳ ${countdown}s` : `×${mult.toFixed(2)}`}
              </div>
              {phase === "fly" && betActive ? (
                <div style={S.multSub}>авто ×{cashoutAt.toFixed(2)}</div>
              ) : null}
            </div>
            {phase === "result" ? (
              <ResultBanner
                kind={betActive && mult >= cashoutAt ? "win" : "lose"}
                title={betActive && mult >= cashoutAt ? `WIN ×${cashoutAt.toFixed(2)}` : `CRASH ×${mult.toFixed(2)}`}
                subtitle={betActive ? (mult >= cashoutAt ? tr(lang, 'Авто-вывод сработал') : tr(lang, 'Не успел')) : tr(lang, 'Раунд завершён')}
              />
            ) : null}
          </>
        )}
      </div>

      <div style={S.hist}>
        {hist.slice(0, 14).map((h) => (
          <button
            key={h.roundId}
            type="button"
            onClick={() => setDetail(h)}
            style={{
              ...S.chip,
              color: h.crash >= 2 ? "#4ade80" : h.crash < 1.5 ? "#f87171" : "#fbbf24",
              borderColor:
                h.crash >= 2
                  ? "rgba(74,222,128,0.35)"
                  : h.crash < 1.5
                    ? "rgba(248,113,113,0.35)"
                    : "rgba(251,191,36,0.3)",
            }}
          >
            ×{h.crash.toFixed(2)}
          </button>
        ))}
      </div>

      <div style={{ padding: "0 4px" }}>
        <CasinoBetBar
          balance={balance}
          bet={stake}
          onBetChange={setStake}
          phase={barPhase as any}
          multiplier={phase === "betting" ? cashoutAt : mult}
          potentialWin={Math.round(stake * (phase === "betting" ? cashoutAt : Math.min(mult, cashoutAt)) * 1000) / 1000}
          centerLabel={phase === "betting" ? "AUTO" : "MULT"}
          centerValue={phase === "betting" ? `×${cashoutAt.toFixed(2)}` : `×${mult.toFixed(2)}`}
          minBet={MIN_BET}
          maxBet={balance}
          presets={PRESETS}
          onPlay={() => void placeBet()}
          busy={busy}
          disabled={!ready || phase !== "betting" || betActive}
          canCashout={false}
          error={msg || null}
          playLabel={betActive ? "BETTED" : "BET"}
          riskSlot={
            <div style={S.autoRow}>
              <span style={S.autoLabel}>AUTO OUT</span>
              <input
                type="number"
                min={1.1}
                step={0.1}
                value={cashoutAt}
                disabled={phase !== "betting" || betActive}
                onChange={(e) => setCashoutAt(Math.max(1.1, Number(e.target.value) || 1.1))}
                style={S.autoInput}
              />
            </div>
          }
        />
      </div>

      {detail ? (
        <div style={S.modal} onClick={() => setDetail(null)}>
          <div style={S.modalCard} onClick={(e) => e.stopPropagation()}>
            <div style={{ fontWeight: 800 }}>Round #{detail.roundId}</div>
            <div style={{ marginTop: 8 }}>Crash ×{detail.crash.toFixed(2)}</div>
            <div style={{ fontSize: 11, color: "#94a3b8", marginTop: 6, wordBreak: "break-all" }}>
              {detail.hash}
            </div>
            <button type="button" style={S.close} onClick={() => setDetail(null)}>
              OK
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}

function drawRocket(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  angle: number,
  thrust: boolean,
  img: HTMLImageElement | null,
  alpha = 1,
) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(x, y);
  ctx.rotate(angle);
  const w = 88;
  const h = 88;
  if (img && img.complete && img.naturalWidth > 0) {
    ctx.drawImage(img, -w / 2, -h / 2, w, h);
  } else {
    ctx.fillStyle = "#e2e8f0";
    ctx.beginPath();
    ctx.moveTo(0, -28);
    ctx.lineTo(18, 24);
    ctx.lineTo(-18, 24);
    ctx.closePath();
    ctx.fill();
  }
  if (thrust) {
    ctx.fillStyle = "rgba(251,146,60,0.9)";
    ctx.beginPath();
    ctx.moveTo(-10, 24);
    ctx.lineTo(0, 44 + Math.random() * 8);
    ctx.lineTo(10, 24);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

function drawExplosion(ctx: CanvasRenderingContext2D, x: number, y: number, t: number) {
  const r = 20 + t * 40;
  const g = ctx.createRadialGradient(x, y, 2, x, y, r);
  g.addColorStop(0, "rgba(255,255,255,0.9)");
  g.addColorStop(0.4, "rgba(251,146,60,0.7)");
  g.addColorStop(1, "rgba(239,68,68,0)");
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = `rgba(248,113,113,${Math.max(0, 0.8 - t)})`;
  ctx.beginPath();
  ctx.arc(x, y, 6 + t * 10, 0, Math.PI * 2);
  ctx.fill();
}

const S: Record<string, CSSProperties> = {
  root: { display: "flex", flexDirection: "column", gap: 12, paddingBottom: 24 },
  top: { display: "flex", justifyContent: "space-between", alignItems: "center" },
  badge: {
    fontSize: 12,
    fontWeight: 800,
    letterSpacing: "0.08em",
    color: "#94a3b8",
  },
  phasePill: {
    marginTop: 4,
    display: "inline-block",
    fontSize: 10,
    fontWeight: 800,
    letterSpacing: "0.1em",
    color: "#fbbf24",
    background: "rgba(251,191,36,0.12)",
    border: "1px solid rgba(251,191,36,0.35)",
    borderRadius: 8,
    padding: "3px 8px",
  },
  balMini: {
    fontSize: 13,
    fontWeight: 800,
    color: "#e2e8f0",
    background: "rgba(15,23,42,0.9)",
    border: "1px solid #334155",
    borderRadius: 10,
    padding: "8px 12px",
  },
  mult: { fontSize: 28, fontWeight: 900, color: "#f8fafc", fontVariantNumeric: "tabular-nums" },
  multOverlay: {
    position: "absolute",
    left: 0,
    right: 0,
    top: "42%",
    transform: "translateY(-50%)",
    textAlign: "center",
    pointerEvents: "none",
    zIndex: 2,
  },
  multBig: {
    fontSize: 44,
    fontWeight: 900,
    letterSpacing: "-0.03em",
    fontVariantNumeric: "tabular-nums",
    lineHeight: 1,
  },
  multSub: {
    marginTop: 6,
    fontSize: 12,
    fontWeight: 700,
    color: "#94a3b8",
  },
  canvasWrap: {
    position: "relative",
    borderRadius: 16,
    overflow: "hidden",
    border: "1px solid rgba(51,65,85,0.8)",
    background: "#020617",
    boxShadow: "0 0 40px rgba(249,115,22,0.08)",
  },
  loading: { padding: 48, textAlign: "center", color: "#64748b" },
  hist: { display: "flex", flexWrap: "wrap", gap: 6 },
  chip: {
    background: "rgba(15,23,42,0.9)",
    border: "1px solid #334155",
    borderRadius: 8,
    padding: "4px 8px",
    fontSize: 12,
    fontWeight: 800,
    cursor: "pointer",
  },
  autoRow: {
    display: "flex",
    alignItems: "center",
    gap: 8,
    background: "rgba(15,23,42,0.85)",
    border: "1px solid rgba(51,65,85,0.7)",
    borderRadius: 12,
    padding: "8px 10px",
  },
  autoLabel: { fontSize: 10, fontWeight: 800, letterSpacing: "0.1em", color: "#94a3b8" },
  autoInput: {
    flex: 1,
    height: 36,
    borderRadius: 8,
    border: "1px solid #334155",
    background: "#0f172a",
    color: "#f1f5f9",
    fontWeight: 800,
    textAlign: "center",
    outline: "none",
  },
  modal: {
    position: "fixed",
    inset: 0,
    background: "rgba(0,0,0,0.6)",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    zIndex: 50,
  },
  modalCard: {
    background: "#0f172a",
    border: "1px solid #334155",
    borderRadius: 16,
    padding: 20,
    width: "min(320px, 90vw)",
  },
  close: {
    marginTop: 14,
    width: "100%",
    height: 40,
    borderRadius: 10,
    border: "1px solid rgba(255,255,255,0.1)",
    background: "#0f172a",
    color: "#f1f5f9",
    fontFamily: "inherit",
  },
};
