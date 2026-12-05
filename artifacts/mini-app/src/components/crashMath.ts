/** Crash timing / mult helpers */
export const MIN_BET = 0.1;
export const PRESETS = [0.1, 0.5, 1, 2, 5, 10];
export const ROUND_MS = 20_000;
export const BETTING_MS = 10_000;
export const FLY_MS = 7_500;
export const HIST_KEY = "tonyx_crash_hist_v4";
export const HIST_MAX = 40;

export type UiPhase = "betting" | "fly" | "result";
export type Hist = {
  roundId: number;
  crash: number;
  hash: string;
  at: number;
  status: string;
  won?: boolean;
  payout?: number;
};
export type RoundSnap = {
  roundId: number;
  phase: "betting" | "fly" | "result";
  phaseElapsed: number;
  phaseRemaining: number;
};

export function loadHist(): Hist[] {
  try {
    const raw = localStorage.getItem(HIST_KEY);
    if (!raw) return [];
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? arr.slice(0, HIST_MAX) : [];
  } catch {
    return [];
  }
}
export function saveHist(items: Hist[]) {
  try {
    localStorage.setItem(HIST_KEY, JSON.stringify(items.slice(0, HIST_MAX)));
  } catch {
    /* */
  }
}

export function snapFromClock(offsetMs: number, epochMs: number): RoundSnap {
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

export function multAt(elapsedMs: number, crash: number): number {
  const t = Math.max(0, elapsedMs) / 1000;
  const m = Math.pow(Math.E, 0.06 * t);
  return Math.min(crash, Math.max(1, Math.floor(m * 100) / 100));
}

export function flyProgress(elapsedMs: number, crash: number): number {
  if (crash <= 1.01) return 1;
  const targetT = Math.log(crash) / 0.06;
  const t = Math.max(0, elapsedMs) / 1000;
  return Math.min(1, t / Math.max(0.01, targetT));
}
