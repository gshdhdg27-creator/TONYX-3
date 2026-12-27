import { useLang } from "@/lib/LanguageContext";
import { tr } from "@/lib/tr";
/**
 * CoinFlip — casino style (CasinoBetBar + 3D coin)
 * Max bet = balance (no artificial 15 TON cap)
 * Payout ×1.92 (house ~4%)
 */
import { useState, useRef, useEffect, type CSSProperties } from "react";
import CasinoBetBar from "@/components/CasinoBetBar";

type Side = "heads" | "tails";

const MULTIPLIER = 1.92;
const MIN_BET = 0.1;
const BET_PRESETS = [0.1, 0.5, 1, 2, 5, 10, 25, 50];
const FLIP_MS = 2800;

function haptic(type: "light" | "medium" | "heavy" = "light") {
  try {
    (window as any).Telegram?.WebApp?.HapticFeedback?.impactOccurred?.(type);
  } catch {
    /* */
  }
}
function hapticNotify(type: "success" | "error" | "warning") {
  try {
    (window as any).Telegram?.WebApp?.HapticFeedback?.notificationOccurred?.(type);
  } catch {
    /* */
  }
}

function EagleSvg({ size = 56 }: { size?: number }) {
  return (
    <svg viewBox="0 0 64 64" width={size} height={size} aria-hidden>
      <defs>
        <linearGradient id="eg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#fff7cc" />
          <stop offset="45%" stopColor="#f5d76e" />
          <stop offset="100%" stopColor="#a16207" />
        </linearGradient>
      </defs>
      <circle cx="32" cy="32" r="28" fill="none" stroke="url(#eg)" strokeWidth="1.5" opacity="0.55" />
      <path
        fill="url(#eg)"
        d="M32 10c2 6 4 10 4 14 0 2-1 4-2 5 4-1 9-1 13 1-3 2-7 3-11 3h-1c1 3 2 7 2 11 0 4-1 7-3 10-2-3-3-6-3-10 0-4 1-8 2-11h-1c-4 0-8-1-11-3 4-2 9-2 13-1-1-1-2-3-2-5 0-4 2-8 4-14z"
      />
      <circle cx="32" cy="24" r="2.2" fill="#78350f" opacity="0.5" />
    </svg>
  );
}

function CrestSvg({ size = 56 }: { size?: number }) {
  return (
    <svg viewBox="0 0 64 64" width={size} height={size} aria-hidden>
      <defs>
        <linearGradient id="sg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#ffffff" />
          <stop offset="40%" stopColor="#e2e8f0" />
          <stop offset="100%" stopColor="#64748b" />
        </linearGradient>
      </defs>
      <circle cx="32" cy="32" r="28" fill="none" stroke="url(#sg)" strokeWidth="1.5" opacity="0.5" />
      <path fill="url(#sg)" d="M32 12l10 4v12c0 10-6 18-10 22-4-4-10-12-10-22V16l10-4z" />
      <circle cx="32" cy="30" r="3" fill="#f8fafc" opacity="0.85" />
    </svg>
  );
}

const CSS = `
@keyframes cfIdleFloat {
  0%, 100% { transform: translateY(0px) rotateX(12deg) rotateY(var(--faceY, 0deg)); }
  50% { transform: translateY(-7px) rotateX(12deg) rotateY(calc(var(--faceY, 0deg) + 6deg)); }
}
@keyframes cfShadowPulse {
  0% { transform: translateX(-50%) scaleX(1); opacity: 0.45; }
  15% { transform: translateX(-50%) scaleX(0.4); opacity: 0.15; }
  85% { transform: translateX(-50%) scaleX(0.9); opacity: 0.35; }
  95% { transform: translateX(-50%) scaleX(1.2); opacity: 0.55; }
  100% { transform: translateX(-50%) scaleX(1); opacity: 0.4; }
}
@keyframes cfRingSpin { to { transform: rotate(360deg); } }
@keyframes cfSpark {
  0% { opacity: 0; transform: translate(-50%, -50%) scale(0.3); }
  25% { opacity: 1; }
  100% { opacity: 0; transform: translate(calc(-50% + var(--dx)), calc(-50% + var(--dy))) scale(0); }
}
@keyframes cfWinPulse {
  0%, 100% { box-shadow: 0 0 28px rgba(250,204,21,0.3), 0 0 70px rgba(250,204,21,0.12); }
  50% { box-shadow: 0 0 44px rgba(250,204,21,0.65), 0 0 100px rgba(250,204,21,0.25); }
}
@keyframes cfLosePulse {
  0%, 100% { box-shadow: 0 0 20px rgba(148,163,184,0.2); }
  50% { box-shadow: 0 0 32px rgba(248,113,113,0.35); }
}
@keyframes cfShine {
  0% { background-position: 200% 0; }
  100% { background-position: -200% 0; }
}
@keyframes cfPop {
  0% { opacity: 0; transform: translateY(8px) scale(0.92); }
  100% { opacity: 1; transform: translateY(0) scale(1); }
}
.cf-root { position: relative; overflow: hidden; }
.cf-ambient {
  pointer-events: none; position: absolute; inset: -40px -20px auto;
  height: 260px; z-index: 0; transition: background 0.35s ease;
}
.cf-arena {
  position: relative; z-index: 1; height: 220px;
  display: flex; align-items: center; justify-content: center; margin: 4px 0 8px;
}
.cf-floor {
  position: absolute; bottom: 20px; left: 50%; width: 130px; height: 16px;
  border-radius: 50%; background: radial-gradient(ellipse, rgba(0,0,0,0.55) 0%, transparent 70%);
  transform: translateX(-50%); z-index: 0;
}
.cf-floor.tossing { animation: cfShadowPulse ${FLIP_MS}ms cubic-bezier(0.2, 0.8, 0.2, 1) forwards; }
.cf-ring {
  position: absolute; width: 188px; height: 188px; border-radius: 50%; z-index: 0;
  transition: border-color 0.35s;
}
.cf-ring::before {
  content: ""; position: absolute; inset: -8px; border-radius: 50%;
  border: 1px dashed rgba(167,139,250,0.18); animation: cfRingSpin 18s linear infinite;
}
.cf-stage {
  perspective: 1100px; width: 148px; height: 148px; position: relative;
  z-index: 2; border-radius: 50%;
}
.cf-stage.win { animation: cfWinPulse 1.4s ease-in-out infinite; }
.cf-stage.lose { animation: cfLosePulse 1.4s ease-in-out infinite; }
.cf-coin {
  width: 100%; height: 100%; position: relative; transform-style: preserve-3d;
  transform: translateY(0) rotateX(12deg) rotateY(var(--faceY, 0deg)); will-change: transform;
}
.cf-coin.idle { animation: cfIdleFloat 3.2s ease-in-out infinite; }
.cf-face {
  position: absolute; inset: 0; border-radius: 50%;
  backface-visibility: hidden; -webkit-backface-visibility: hidden;
  display: flex; align-items: center; justify-content: center;
  flex-direction: column; gap: 2px; overflow: hidden;
}
.cf-heads {
  background: radial-gradient(circle at 32% 28%, #fffbeb 0%, #fde68a 18%, #fbbf24 42%, #d97706 72%, #92400e 100%);
  transform: rotateY(0deg) translateZ(4px);
  box-shadow: inset 0 3px 10px rgba(255,255,255,0.45), inset 0 -8px 18px rgba(120,53,15,0.45),
    0 0 0 3px rgba(180,120,20,0.5), 0 14px 36px rgba(0,0,0,0.5);
}
.cf-tails {
  background: radial-gradient(circle at 32% 28%, #ffffff 0%, #f1f5f9 18%, #cbd5e1 42%, #94a3b8 72%, #475569 100%);
  transform: rotateY(180deg) translateZ(4px);
  box-shadow: inset 0 3px 10px rgba(255,255,255,0.5), inset 0 -8px 18px rgba(30,41,59,0.4),
    0 0 0 3px rgba(148,163,184,0.5), 0 14px 36px rgba(0,0,0,0.5);
}
.cf-rim { position: absolute; inset: 8px; border-radius: 50%; border: 1.5px solid rgba(255,255,255,0.28); pointer-events: none; }
.cf-rim-inner { position: absolute; inset: 14px; border-radius: 50%; border: 1px dashed rgba(255,255,255,0.18); pointer-events: none; }
.cf-shine {
  position: absolute; inset: 0; border-radius: 50%;
  background: linear-gradient(115deg, transparent 30%, rgba(255,255,255,0.35) 48%, transparent 62%);
  background-size: 200% 100%; animation: cfShine 4s ease-in-out infinite;
  pointer-events: none; mix-blend-mode: soft-light;
}
.cf-label { font-size: 11px; font-weight: 900; letter-spacing: 0.16em; text-transform: uppercase; margin-top: 2px; }
.cf-heads .cf-label { color: #78350f; }
.cf-tails .cf-label { color: #1e293b; }
.cf-sparks { position: absolute; inset: 0; pointer-events: none; z-index: 5; }
.cf-spark {
  position: absolute; left: 50%; top: 50%; width: 6px; height: 6px; border-radius: 50%;
  background: radial-gradient(circle, #fff 0%, #facc15 40%, transparent 70%);
  animation: cfSpark 0.9s ease-out forwards;
}
.cf-result { animation: cfPop 0.35s ease-out; text-align: center; margin: 0 0 10px; }
.cf-result-title { font-size: 17px; font-weight: 900; }
.cf-result-sub { font-size: 13px; margin-top: 2px; font-weight: 700; opacity: 0.9; }
`;

export default function CoinFlipGame({
  telegramId,
  balance,
  onBalanceChange,
}: {
  telegramId: string;
  balance: number;
  onBalanceChange: () => void;
}) {
  const [bet, setBet] = useState(1);
  const [choice, setChoice] = useState<Side>("heads");
  const [busy, setBusy] = useState(false);
  const [spinning, setSpinning] = useState(false);
  const [face, setFace] = useState<Side>("heads");
  const [sparks, setSparks] = useState<{ id: number; dx: number; dy: number; delay: number }[]>([]);
  const [lastResult, setLastResult] = useState<{
    won: boolean;
    result: Side;
    payout: number;
    profit: number;
  } | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const coinRef = useRef<HTMLDivElement>(null);
  const animRef = useRef<Animation | null>(null);
  const faceYRef = useRef(0);
  const sparkId = useRef(0);

  const flash = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 2400);
  };

  useEffect(() => {
    if (!lastResult?.won) return;
    const list = Array.from({ length: 14 }, () => {
      const ang = Math.random() * Math.PI * 2;
      const dist = 48 + Math.random() * 70;
      return {
        id: ++sparkId.current,
        dx: Math.cos(ang) * dist,
        dy: Math.sin(ang) * dist,
        delay: Math.random() * 0.25,
      };
    });
    setSparks(list);
    const t = setTimeout(() => setSparks([]), 1000);
    return () => clearTimeout(t);
  }, [lastResult]);

  useEffect(() => {
    const el = coinRef.current;
    if (!el || spinning) return;
    el.style.setProperty("--faceY", `${faceYRef.current}deg`);
  }, [face, spinning]);

  const play = async () => {
    if (busy || spinning) return;
    const stake = Math.round(Number(bet) * 1000) / 1000;
    if (!telegramId) {
      flash(tr(lang, 'Нет Telegram ID'));
      return;
    }
    if (!Number.isFinite(stake) || stake < MIN_BET) {
      flash(`Мин. ставка ${MIN_BET} TON`);
      return;
    }
    if (stake > balance + 1e-9) {
      flash(tr(lang, 'Недостаточно TON'));
      return;
    }

    setBusy(true);
    setLastResult(null);
    setSparks([]);
    haptic("medium");

    try {
      const r = await fetch("/api/mini/games/coin/play", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ telegramId, stake, side: choice }),
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) {
        flash(d.error ?? tr(lang, 'Ошибка сети'));
        setBusy(false);
        return;
      }

      const result = d.result as Side;
      const el = coinRef.current;
      if (!el) {
        setBusy(false);
        return;
      }

      animRef.current?.cancel();
      const startY = faceYRef.current;
      const startNorm = ((startY % 360) + 360) % 360;
      const wantNorm = result === "heads" ? 0 : 180;
      const spins = 6 + Math.floor(Math.random() * 3);
      let delta = spins * 360 + (wantNorm - startNorm);
      if (delta < spins * 360) delta += 360;
      const endY = startY + delta;

      setSpinning(true);
      el.classList.remove("idle");

      const keyframes: Keyframe[] = [
        { transform: `translateY(0px) scale(1) rotateX(12deg) rotateY(${startY}deg)`, offset: 0 },
        { transform: `translateY(-120px) scale(1.1) rotateX(55deg) rotateY(${startY + delta * 0.22}deg)`, offset: 0.18 },
        { transform: `translateY(-55px) scale(1.04) rotateX(25deg) rotateY(${startY + delta * 0.55}deg)`, offset: 0.45 },
        { transform: `translateY(-12px) scale(1) rotateX(14deg) rotateY(${startY + delta * 0.88}deg)`, offset: 0.78 },
        { transform: `translateY(6px) scale(0.96) rotateX(16deg) rotateY(${endY}deg)`, offset: 0.9 },
        { transform: `translateY(0px) scale(1) rotateX(12deg) rotateY(${endY}deg)`, offset: 1 },
      ];

      const anim = el.animate(keyframes, {
        duration: FLIP_MS,
        easing: "cubic-bezier(0.2, 0.7, 0.15, 1)",
        fill: "forwards",
      });
      animRef.current = anim;
      setTimeout(() => haptic("light"), 350);
      setTimeout(() => haptic("light"), 1100);
      setTimeout(() => haptic("heavy"), FLIP_MS - 180);
      await anim.finished.catch(() => undefined);

      faceYRef.current = endY;
      el.style.setProperty("--faceY", `${endY}deg`);
      el.style.transform = `translateY(0px) rotateX(12deg) rotateY(${endY}deg)`;
      anim.cancel();

      setFace(result);
      setSpinning(false);
      setLastResult({
        won: !!d.won,
        result,
        payout: Number(d.payout) || 0,
        profit: Number(d.profit) || 0,
      });

      if (d.won) {
        hapticNotify("success");
        flash(`+${Number(d.payout).toFixed(2)} TON · ×${MULTIPLIER}`);
      } else {
        hapticNotify("error");
        flash(`−${stake.toFixed(2)} TON`);
      }
      onBalanceChange();
    } catch {
      flash(tr(lang, 'Ошибка сети'));
      setSpinning(false);
    } finally {
      setBusy(false);
    }
  };

  const potential = Math.round(Number(bet) * MULTIPLIER * 1000) / 1000;
  const phase = spinning || busy ? "playing" : lastResult ? "result" : "idle";
  const ambient = choice === "heads" ? "rgba(250,204,21,0.16)" : "rgba(148,163,184,0.14)";
  const ring = choice === "heads" ? "rgba(250,204,21,0.22)" : "rgba(148,163,184,0.22)";

  return (
    <div className="cf-root" style={root}>
      <style>{CSS}</style>
      <div
        className="cf-ambient"
        style={{
          background: `radial-gradient(ellipse 70% 55% at 50% 40%, ${ambient} 0%, transparent 70%),
            radial-gradient(ellipse 50% 40% at 20% 60%, rgba(124,58,237,0.1) 0%, transparent 70%)`,
        }}
      />

      {toast && <div style={toastStyle}>{toast}</div>}

      <div style={header}>
        <span style={title}>Coin Flip</span>
        <span style={titleDot}>·</span>
        <span style={sub}>×{MULTIPLIER}</span>
      </div>

      <div className="cf-arena">
        <div
          className="cf-ring"
          style={{ border: `1px solid ${ring}`, boxShadow: `inset 0 0 36px ${ambient}` }}
        />
        <div className={`cf-floor ${spinning ? "tossing" : ""}`} />
        <div
          className={`cf-stage ${
            !spinning && lastResult ? (lastResult.won ? "win" : "lose") : ""
          }`}
        >
          <div
            ref={coinRef}
            className={`cf-coin ${!spinning && !lastResult ? "idle" : ""}`}
            style={{ ["--faceY" as string]: `${faceYRef.current}deg` } as CSSProperties}
          >
            <div className="cf-face cf-heads">
              <div className="cf-rim" />
              <div className="cf-rim-inner" />
              <div className="cf-shine" />
              <EagleSvg />
              <div className="cf-label">{tr(lang, 'Орёл')}</div>
            </div>
            <div className="cf-face cf-tails">
              <div className="cf-rim" />
              <div className="cf-rim-inner" />
              <div className="cf-shine" />
              <CrestSvg />
              <div className="cf-label">{tr(lang, 'Решка')}</div>
            </div>
          </div>
          {sparks.length > 0 && (
            <div className="cf-sparks">
              {sparks.map((s) => (
                <span
                  key={s.id}
                  className="cf-spark"
                  style={
                    {
                      ["--dx" as string]: `${s.dx}px`,
                      ["--dy" as string]: `${s.dy}px`,
                      animationDelay: `${s.delay}s`,
                      background:
                        choice === "tails"
                          ? "radial-gradient(circle, #fff 0%, #cbd5e1 40%, transparent 70%)"
                          : undefined,
                    } as CSSProperties
                  }
                />
              ))}
            </div>
          )}
        </div>
      </div>

      {lastResult && !spinning && (
        <div className="cf-result">
          <div
            className="cf-result-title"
            style={{ color: lastResult.won ? "#86efac" : "#fca5a5" }}
          >
            {lastResult.won ? tr(lang, 'Победа!') : tr(lang, 'Мимо')}
          </div>
          <div
            className="cf-result-sub"
            style={{ color: lastResult.won ? "#bbf7d0" : "#fecaca" }}
          >
            {lastResult.won
              ? `+${lastResult.payout.toFixed(2)} TON`
              : `Выпало: ${lastResult.result === "heads" ? tr(lang, 'Орёл') : tr(lang, 'Решка')}`}
          </div>
        </div>
      )}

      <CasinoBetBar
        balance={balance}
        bet={bet}
        onBetChange={(v) =>
          setBet(Math.max(MIN_BET, Math.min(balance, Math.round(v * 1000) / 1000)))
        }
        betStep={0.1}
        showStats={false}
        phase={phase}
        multiplier={MULTIPLIER}
        potentialWin={potential}
        minBet={MIN_BET}
        maxBet={balance}
        presets={BET_PRESETS}
        onPlay={() => void play()}
        onNewRound={() => {
          setLastResult(null);
          void play();
        }}
        busy={busy || spinning}
        disabled={busy || spinning || bet > balance + 1e-9}
        canCashout={false}
        playLabel={spinning || busy ? "…" : "FLIP"}
        resultLabel="AGAIN"
        riskSlot={
          <div style={sideRow}>
            <button
              type="button"
              disabled={busy || spinning}
              onClick={() => {
                setChoice("heads");
                haptic("light");
              }}
              style={{
                ...sideBtn,
                borderColor: choice === "heads" ? "rgba(250,204,21,0.65)" : "rgba(51,65,85,0.8)",
                background:
                  choice === "heads" ? "rgba(250,204,21,0.2)" : "rgba(15,23,42,0.9)",
                color: choice === "heads" ? "#fef08a" : "#94a3b8",
                boxShadow:
                  choice === "heads" ? "0 0 18px rgba(250,204,21,0.25)" : undefined,
              }}
            >
              <EagleSvg size={28} />
              <span style={{ fontWeight: 900, fontSize: 13 }}>{tr(lang, 'Орёл')}</span>
            </button>
            <button
              type="button"
              disabled={busy || spinning}
              onClick={() => {
                setChoice("tails");
                haptic("light");
              }}
              style={{
                ...sideBtn,
                borderColor: choice === "tails" ? "rgba(226,232,240,0.55)" : "rgba(51,65,85,0.8)",
                background:
                  choice === "tails" ? "rgba(226,232,240,0.16)" : "rgba(15,23,42,0.9)",
                color: choice === "tails" ? "#e2e8f0" : "#94a3b8",
                boxShadow:
                  choice === "tails" ? "0 0 18px rgba(148,163,184,0.25)" : undefined,
              }}
            >
              <CrestSvg size={28} />
              <span style={{ fontWeight: 900, fontSize: 13 }}>{tr(lang, 'Решка')}</span>
            </button>
          </div>
        }
      />
    </div>
  );
}

const root: CSSProperties = { color: "#e2e8f0", position: "relative" };
const header: CSSProperties = {
  display: "flex",
  alignItems: "center",
  gap: 8,
  marginBottom: 4,
  position: "relative",
  zIndex: 1,
};
const title: CSSProperties = { fontWeight: 900, fontSize: 18, color: "#f8fafc" };
const titleDot: CSSProperties = { color: "#64748b" };
const sub: CSSProperties = { fontSize: 12, color: "#facc15", fontWeight: 800 };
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
const sideRow: CSSProperties = {
  display: "grid",
  gridTemplateColumns: "1fr 1fr",
  gap: 8,
};
const sideBtn: CSSProperties = {
  display: "flex",
  flexDirection: "column",
  alignItems: "center",
  gap: 4,
  padding: "10px 8px",
  borderRadius: 14,
  border: "1.5px solid",
  cursor: "pointer",
  fontFamily: "inherit",
};
