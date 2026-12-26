import { useEffect, useRef, useState } from "react";

interface HpBarProps {
  hp: number;       // 0–100 percent
  maxHp: number;    // actual max HP value
  bossName: string;
  showLabel?: boolean;
}

function fmtHp(n: number): string {
  return Math.round(n).toLocaleString("ru-RU");
}

export default function HpBar({ hp, maxHp, bossName, showLabel = true }: HpBarProps) {
  const targetPct = Math.max(0, Math.min(100, hp));
  const [displayPct, setDisplayPct] = useState(targetPct);
  const displayPctRef = useRef(targetPct);
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    const from = displayPctRef.current;
    const to = targetPct;
    if (Math.abs(from - to) < 0.01) {
      displayPctRef.current = to;
      setDisplayPct(to);
      return;
    }
    const duration = 420; // ms — smooth drain / jump after boost
    const t0 = performance.now();
    if (rafRef.current != null) cancelAnimationFrame(rafRef.current);

    const step = (now: number) => {
      const t = Math.min(1, (now - t0) / duration);
      // ease-out cubic
      const eased = 1 - Math.pow(1 - t, 3);
      const v = from + (to - from) * eased;
      displayPctRef.current = v;
      setDisplayPct(v);
      if (t < 1) {
        rafRef.current = requestAnimationFrame(step);
      } else {
        rafRef.current = null;
      }
    };
    rafRef.current = requestAnimationFrame(step);
    return () => {
      if (rafRef.current != null) cancelAnimationFrame(rafRef.current);
    };
  }, [targetPct]);

  const isLow = displayPct <= 50;
  const currentHp = Math.round((displayPct / 100) * maxHp);
  return (
    <div className="hp-bar-wrap">
      {showLabel && (
        <div className="hp-label">
          <span>{bossName}</span>
          <span className="hp-label-value">{fmtHp(currentHp)} / {fmtHp(maxHp)} HP</span>
        </div>
      )}
      <div className="hp-bar-track">
        <div
          className={`hp-bar-fill${isLow ? " low" : ""}`}
          style={{ width: `${displayPct}%` }}
        />
      </div>
    </div>
  );
}
