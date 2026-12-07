/**
 * CasinoBetBar — unified bet bar for solo games (Mines / Crash / Plinko)
 * Style: 1win / Stake — CASH · MULT · BET + −/PLAY/+ + presets
 */
import { useMemo, type CSSProperties, type ReactNode } from "react";

export type CasinoPhase = "idle" | "playing" | "result";

export type CasinoBetBarProps = {
  balance: number;
  bet: number;
  onBetChange: (next: number) => void;
  phase?: CasinoPhase;
  multiplier?: number;
  potentialWin?: number;
  centerLabel?: string;
  centerValue?: string;
  minBet?: number;
  maxBet?: number;
  /** If set, −/+ change bet by this step instead of half/double */
  betStep?: number;
  presets?: number[];
  onPlay?: () => void;
  onCashout?: () => void;
  onNewRound?: () => void;
  busy?: boolean;
  disabled?: boolean;
  canCashout?: boolean;
  riskSlot?: ReactNode;
  error?: string | null;
  currency?: string;
  playLabel?: string;
  cashoutLabel?: string;
  resultLabel?: string;
  /** Hide CASH / WIN / BET row */
  showStats?: boolean;
};

const DEFAULT_PRESETS = [0.1, 0.5, 1, 2, 5, 10, 25, 50];

function fmt(v: number, digits = 2): string {
  if (!Number.isFinite(v)) return "0";
  const x = Math.round(v * 1000) / 1000;
  if (Math.abs(x) >= 100) return x.toFixed(1);
  if (Number.isInteger(x)) return x.toFixed(0);
  return x.toFixed(digits);
}

export default function CasinoBetBar({
  balance,
  bet,
  onBetChange,
  phase = "idle",
  multiplier,
  potentialWin,
  centerLabel,
  centerValue,
  minBet = 0.1,
  maxBet,
  betStep,
  presets = DEFAULT_PRESETS,
  onPlay,
  onCashout,
  onNewRound,
  busy = false,
  disabled = false,
  canCashout = true,
  riskSlot,
  error,
  currency = "TON",
  playLabel = "PLAY",
  cashoutLabel = "CASHOUT",
  resultLabel = "AGAIN",
  showStats = true,
}: CasinoBetBarProps) {
  const locked = busy || disabled;
  const betLocked = locked || phase === "playing";
  const cap = maxBet ?? balance;
  const safeBet = useMemo(() => {
    const n = Number(bet);
    if (!Number.isFinite(n) || n < minBet) return minBet;
    return Math.min(n, Math.max(minBet, cap));
  }, [bet, minBet, cap]);

  const winShow =
    potentialWin != null
      ? potentialWin
      : multiplier != null
        ? Math.round(safeBet * multiplier * 1000) / 1000
        : 0;

  const midLabel =
    centerLabel ??
    (phase === "playing" ? "WIN" : phase === "result" ? "WIN" : "NEXT");

  const midValue =
    centerValue ??
    (multiplier != null ? `×${fmt(multiplier)}` : fmt(winShow));

  const midColor =
    phase === "result" && winShow > 0
      ? "#4ade80"
      : phase === "playing"
        ? "#fbbf24"
        : "#e2e8f0";

  const stepDown = () => {
    if (betLocked) return;
    if (betStep != null && betStep > 0) {
      const next = Math.round((safeBet - betStep) * 1000) / 1000;
      onBetChange(Math.max(minBet, next));
      return;
    }
    onBetChange(Math.max(minBet, Math.round((safeBet / 2) * 1000) / 1000));
  };
  const stepUp = () => {
    if (betLocked) return;
    if (betStep != null && betStep > 0) {
      const next = Math.round((safeBet + betStep) * 1000) / 1000;
      onBetChange(Math.min(Math.max(minBet, cap), next));
      return;
    }
    onBetChange(Math.min(Math.max(minBet, cap), Math.round(safeBet * 2 * 1000) / 1000));
  };
  const setPreset = (p: number) => {
    if (betLocked) return;
    onBetChange(Math.min(Math.max(minBet, p), Math.max(minBet, cap)));
  };
  const onInput = (raw: string) => {
    if (betLocked) return;
    const n = parseFloat(raw.replace(",", "."));
    if (!Number.isFinite(n)) {
      onBetChange(minBet);
      return;
    }
    onBetChange(Math.max(0, n));
  };

  const mainAction = () => {
    if (locked) return;
    if (phase === "playing") {
      if (canCashout) onCashout?.();
      return;
    }
    if (phase === "result") {
      (onNewRound ?? onPlay)?.();
      return;
    }
    onPlay?.();
  };

  const mainDisabled =
    locked ||
    (phase === "idle" && (safeBet > balance + 1e-9 || safeBet < minBet)) ||
    (phase === "playing" && !canCashout);

  const mainText =
    busy && phase !== "playing"
      ? "…"
      : phase === "playing"
        ? busy
          ? "…"
          : `${cashoutLabel} ${fmt(winShow)}`
        : phase === "result"
          ? resultLabel
          : playLabel;

  const mainStyle: CSSProperties = {
    ...S.mainBtn,
    ...(phase === "playing" ? S.mainCashout : phase === "result" ? S.mainResult : S.mainPlay),
    ...(mainDisabled ? S.mainDisabled : null),
  };

  return (
    <div style={S.root}>
      {showStats ? (
        <div style={S.stats}>
          <div style={S.statBox}>
            <div style={S.statLabel}>CASH</div>
            <div style={S.statVal}>
              {fmt(balance)} <span style={S.unit}>{currency}</span>
            </div>
          </div>
          <div style={{ ...S.statBox, ...S.statMid }}>
            <div style={S.statLabel}>{midLabel}</div>
            <div style={{ ...S.statVal, color: midColor, fontSize: 16 }}>{midValue}</div>
          </div>
          <div style={S.statBox}>
            <div style={S.statLabel}>BET</div>
            <div style={S.statVal}>
              {fmt(safeBet)} <span style={S.unit}>{currency}</span>
            </div>
          </div>
        </div>
      ) : null}

      {riskSlot ? <div style={S.risk}>{riskSlot}</div> : null}

      <div style={S.row}>
        <button type="button" style={S.pm} onClick={stepDown} disabled={betLocked} aria-label="minus">−</button>
        <div style={S.inputWrap}>
          <input
            type="number"
            inputMode="decimal"
            min={minBet}
            step={betStep ?? 0.1}
            value={Number.isFinite(bet) ? bet : minBet}
            onChange={(e) => onInput(e.target.value)}
            disabled={betLocked}
            style={S.input}
          />
          <span style={S.inputCur}>{currency}</span>
        </div>
        <button type="button" style={S.pm} onClick={stepUp} disabled={betLocked} aria-label="plus">+</button>
      </div>

      <div style={S.presets}>
        {presets.map((p) => {
          const on = Math.abs(safeBet - p) < 1e-9;
          return (
            <button
              key={p}
              type="button"
              style={{ ...S.preset, ...(on ? S.presetOn : null) }}
              onClick={() => setPreset(p)}
              disabled={betLocked}
            >
              {p}
            </button>
          );
        })}
      </div>

      <button type="button" style={mainStyle} onClick={mainAction} disabled={mainDisabled}>
        {mainText}
      </button>

      {error ? <div style={S.error}>{error}</div> : null}
    </div>
  );
}

export function MineCountSelector({
  value,
  onChange,
  options = [1, 3, 5, 10, 15, 24],
  min = 1,
  max = 24,
  disabled,
}: {
  value: number;
  onChange: (n: number) => void;
  options?: number[];
  min?: number;
  max?: number;
  disabled?: boolean;
}) {
  const clamp = (n: number) => Math.max(min, Math.min(max, Math.round(n)));
  return (
    <div style={S.mineRow}>
      <span style={S.mineLabel}>MINES</span>
      <button
        type="button"
        disabled={disabled || value <= min}
        onClick={() => onChange(clamp(value - 1))}
        style={S.minePm}
        aria-label="mines minus"
      >
        −
      </button>
      <div style={S.mineValue}>{value}</div>
      <button
        type="button"
        disabled={disabled || value >= max}
        onClick={() => onChange(clamp(value + 1))}
        style={S.minePm}
        aria-label="mines plus"
      >
        +
      </button>
      <div style={S.minePills}>
        {options.map((n) => (
          <button
            key={n}
            type="button"
            disabled={disabled}
            onClick={() => onChange(clamp(n))}
            style={{
              ...S.minePill,
              ...(value === n ? S.minePillOn : null),
            }}
          >
            {n}
          </button>
        ))}
      </div>
    </div>
  );
}

const S: Record<string, CSSProperties> = {
  root: {
    width: "100%",
    maxWidth: 420,
    margin: "0 auto",
    display: "flex",
    flexDirection: "column",
    gap: 8,
    padding: "4px 2px 8px",
    fontFamily: "system-ui, -apple-system, sans-serif",
    color: "#e2e8f0",
  },
  stats: { display: "flex", gap: 6, alignItems: "stretch" },
  statBox: {
    flex: 1,
    background: "rgba(15,23,42,0.92)",
    border: "1px solid rgba(51,65,85,0.85)",
    borderRadius: 12,
    padding: "8px 6px",
    textAlign: "center",
  },
  statMid: {
    borderColor: "rgba(251,191,36,0.35)",
    background: "rgba(30,20,8,0.55)",
  },
  statLabel: {
    fontSize: 9,
    fontWeight: 700,
    letterSpacing: "0.12em",
    color: "#64748b",
    marginBottom: 2,
  },
  statVal: {
    fontSize: 14,
    fontWeight: 800,
    fontVariantNumeric: "tabular-nums",
    color: "#f1f5f9",
  },
  unit: { fontSize: 10, fontWeight: 600, color: "#94a3b8" },
  risk: { width: "100%" },
  row: { display: "flex", alignItems: "center", gap: 8 },
  pm: {
    width: 42,
    height: 42,
    borderRadius: 12,
    border: "1px solid #475569",
    background: "rgba(30,41,59,0.95)",
    color: "#e2e8f0",
    fontSize: 20,
    fontWeight: 800,
    cursor: "pointer",
    flexShrink: 0,
  },
  inputWrap: { flex: 1, position: "relative", display: "flex", alignItems: "center" },
  input: {
    width: "100%",
    height: 42,
    borderRadius: 12,
    border: "1px solid rgba(51,65,85,0.9)",
    background: "rgba(15,23,42,0.95)",
    color: "#f8fafc",
    fontSize: 16,
    fontWeight: 800,
    textAlign: "center",
    outline: "none",
    fontVariantNumeric: "tabular-nums",
    padding: "0 40px 0 12px",
    boxSizing: "border-box",
  },
  inputCur: {
    position: "absolute",
    right: 12,
    fontSize: 11,
    fontWeight: 700,
    color: "#64748b",
    pointerEvents: "none",
  },
  presets: { display: "flex", flexWrap: "wrap", gap: 5, justifyContent: "center" },
  preset: {
    background: "rgba(30,41,59,0.85)",
    border: "1px solid #334155",
    color: "#cbd5e1",
    borderRadius: 8,
    padding: "5px 10px",
    fontSize: 12,
    fontWeight: 700,
    cursor: "pointer",
  },
  presetOn: {
    borderColor: "#22c55e",
    color: "#4ade80",
    background: "rgba(34,197,94,0.12)",
    boxShadow: "0 0 12px rgba(34,197,94,0.2)",
  },
  mainBtn: {
    width: "100%",
    height: 52,
    borderRadius: 14,
    border: "none",
    fontSize: 16,
    fontWeight: 900,
    letterSpacing: "0.04em",
    cursor: "pointer",
    fontFamily: "inherit",
    transition: "transform 0.1s, filter 0.15s",
  },
  mainPlay: {
    background: "linear-gradient(180deg, #22c55e, #15803d)",
    color: "#fff",
    boxShadow: "0 4px 0 #052e16, 0 0 24px rgba(34,197,94,0.35)",
  },
  mainCashout: {
    background: "linear-gradient(180deg, #fbbf24, #d97706)",
    color: "#111827",
    boxShadow: "0 4px 0 #78350f, 0 0 24px rgba(251,191,36,0.35)",
  },
  mainResult: {
    background: "linear-gradient(180deg, #38bdf8, #0284c7)",
    color: "#fff",
    boxShadow: "0 4px 0 #0c4a6e, 0 0 20px rgba(56,189,248,0.3)",
  },
  mainDisabled: {
    filter: "grayscale(0.5) brightness(0.65)",
    cursor: "not-allowed",
    boxShadow: "none",
  },
  error: { textAlign: "center", color: "#f87171", fontSize: 12, fontWeight: 600 },
  mineRow: {
    display: "flex",
    alignItems: "center",
    gap: 6,
    background: "rgba(15,23,42,0.85)",
    border: "1px solid rgba(51,65,85,0.7)",
    borderRadius: 12,
    padding: "8px 10px",
    flexWrap: "wrap",
  },
  mineLabel: {
    fontSize: 10,
    fontWeight: 800,
    letterSpacing: "0.1em",
    color: "#94a3b8",
    flexShrink: 0,
  },
  minePm: {
    width: 36,
    height: 36,
    borderRadius: 10,
    border: "1px solid #475569",
    background: "rgba(30,41,59,0.95)",
    color: "#e2e8f0",
    fontSize: 18,
    fontWeight: 800,
    cursor: "pointer",
    flexShrink: 0,
  },
  mineValue: {
    minWidth: 36,
    textAlign: "center",
    fontSize: 16,
    fontWeight: 900,
    color: "#f87171",
    fontVariantNumeric: "tabular-nums",
  },
  minePills: { display: "flex", flexWrap: "wrap", gap: 5, flex: 1, justifyContent: "flex-end" },
  minePill: {
    minWidth: 36,
    padding: "6px 8px",
    borderRadius: 8,
    border: "1px solid #334155",
    background: "rgba(30,41,59,0.9)",
    color: "#94a3b8",
    fontWeight: 800,
    fontSize: 13,
    cursor: "pointer",
  },
  minePillOn: {
    background: "linear-gradient(135deg,#dc2626,#7f1d1d)",
    borderColor: "rgba(248,113,113,0.55)",
    color: "#fff",
    boxShadow: "0 0 14px rgba(220,38,38,0.35)",
  },
};
