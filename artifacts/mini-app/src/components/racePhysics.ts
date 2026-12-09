/**
 * Race physics — ordered obstacle rows, funnel→tube→bowl finish,
 * deterministic from seed (same seed = same race for every player).
 * Always exactly 30 balls by stake %.
 */

export type Rng = () => number;

export function makeRng(seedStr: string): Rng {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < seedStr.length; i++) {
    h ^= seedStr.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  let a = h >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const TRACK_W = 320;
export const TRACK_H = 1900;
export const BALL_R = 13;
/** Entry into narrow tube = finish line */
export const FINISH_Y = 1520;
/** Bottom of open semicircle bowl where balls rest */
export const COLLECT_Y = 1760;
export const TOTAL_BALLS = 30;
export const FIXED_DT = 1 / 60;

export type ObstacleType =
  | "boost"
  | "slow"
  | "gravity"
  | "bumper"
  | "swing"
  | "gate"
  | "cannon"
  | "flipper"
  | "platform"
  | "wall";

export type Obstacle = {
  id: string;
  type: ObstacleType;
  x: number;
  y: number;
  w: number;
  h: number;
  angle?: number;
  speed?: number;
  phase?: number;
  force?: number;
  gMult?: number;
  period?: number;
  side?: "left" | "right";
  dir?: number;
};

export type BallOwner = {
  playerId: string;
  share: number;
};

export type Ball = {
  id: string;
  playerId: string;
  owners: BallOwner[];
  color: string;
  color2?: string;
  photo?: string | null;
  x: number;
  y: number;
  vx: number;
  vy: number;
  finished: boolean;
  finishTime: number;
  r: number;
  isSplit: boolean;
};

export type Track = {
  seed: string;
  obstacles: Obstacle[];
};

export type PlayerInput = {
  id: string;
  name: string;
  stake: number;
  color: string;
  photo?: string | null;
};

const COLORS = [
  "#a78bfa", "#f472b6", "#34d399", "#fbbf24", "#38bdf8",
  "#fb923c", "#e879f9", "#4ade80", "#f87171", "#22d3ee",
];

export function playerColor(i: number) {
  return COLORS[i % COLORS.length];
}

/** Allocate exactly 30 balls by largest-remainder. Optional 1 split ball. */
export function allocateBalls(players: PlayerInput[]): {
  counts: Record<string, number>;
  split: { a: string; b: string } | null;
} {
  const totalStake = players.reduce((s, p) => s + p.stake, 0) || 1;
  const raw = players.map((p) => ({
    id: p.id,
    exact: (p.stake / totalStake) * TOTAL_BALLS,
  }));

  const floors = raw.map((r) => ({
    id: r.id,
    n: Math.floor(r.exact),
    frac: r.exact - Math.floor(r.exact),
  }));
  let used = floors.reduce((s, f) => s + f.n, 0);
  let remaining = TOTAL_BALLS - used;

  const byFrac = [...floors].sort((a, b) => b.frac - a.frac);
  const counts: Record<string, number> = {};
  for (const f of floors) counts[f.id] = f.n;

  for (let i = 0; i < remaining; i++) {
    counts[byFrac[i % byFrac.length].id] += 1;
  }

  for (const p of players) {
    if ((counts[p.id] ?? 0) === 0 && players.length <= 4) {
      const largest = Object.entries(counts).sort((a, b) => b[1] - a[1])[0];
      if (largest && largest[1] > 1) {
        counts[largest[0]] -= 1;
        counts[p.id] = 1;
      }
    }
  }

  let split: { a: string; b: string } | null = null;
  if (players.length === 2) {
    const [p0, p1] = players;
    const e0 = (p0.stake / totalStake) * TOTAL_BALLS;
    const e1 = (p1.stake / totalStake) * TOTAL_BALLS;
    if (Math.abs(e0 - Math.round(e0)) > 0.12 && Math.abs(e1 - Math.round(e1)) > 0.12) {
      const richer = counts[p0.id] >= counts[p1.id] ? p0.id : p1.id;
      const poorer = richer === p0.id ? p1.id : p0.id;
      if (counts[richer] > 1) {
        counts[richer] -= 1;
        split = { a: richer, b: poorer };
      }
    }
  }

  return { counts, split };
}

export function createBalls(players: PlayerInput[], seed: string): Ball[] {
  const rng = makeRng(seed + "-balls");
  const { counts, split } = allocateBalls(players);
  const colorMap: Record<string, string> = {};
  const photoMap: Record<string, string | null | undefined> = {};
  players.forEach((p, i) => {
    colorMap[p.id] = p.color || playerColor(i);
    photoMap[p.id] = p.photo ?? null;
  });

  const balls: Ball[] = [];
  let bi = 0;

  for (const p of players) {
    const n = counts[p.id] ?? 0;
    for (let i = 0; i < n; i++) {
      const spread = (rng() - 0.5) * 90;
      balls.push({
        id: `b${bi++}`,
        playerId: p.id,
        owners: [{ playerId: p.id, share: 1 }],
        color: colorMap[p.id],
        photo: photoMap[p.id],
        x: TRACK_W / 2 + spread,
        y: 16 + rng() * 36,
        vx: (rng() - 0.5) * 45,
        vy: 35 + rng() * 35,
        finished: false,
        finishTime: 0,
        r: BALL_R,
        isSplit: false,
      });
    }
  }

  if (split) {
    const spread = (rng() - 0.5) * 36;
    balls.push({
      id: `b${bi++}`,
      playerId: split.a,
      owners: [
        { playerId: split.a, share: 0.5 },
        { playerId: split.b, share: 0.5 },
      ],
      color: colorMap[split.a],
      color2: colorMap[split.b],
      photo: photoMap[split.a],
      x: TRACK_W / 2 + spread,
      y: 20 + rng() * 28,
      vx: (rng() - 0.5) * 36,
      vy: 40 + rng() * 30,
      finished: false,
      finishTime: 0,
      r: BALL_R,
      isSplit: true,
    });
  }

  while (balls.length > TOTAL_BALLS) balls.pop();
  while (balls.length < TOTAL_BALLS && players.length > 0) {
    const p = players[balls.length % players.length];
    balls.push({
      id: `b${bi++}`,
      playerId: p.id,
      owners: [{ playerId: p.id, share: 1 }],
      color: colorMap[p.id],
      photo: photoMap[p.id],
      x: TRACK_W / 2 + (rng() - 0.5) * 70,
      y: 18 + rng() * 32,
      vx: (rng() - 0.5) * 36,
      vy: 36 + rng() * 32,
      finished: false,
      finishTime: 0,
      r: BALL_R,
      isSplit: false,
    });
  }

  return balls;
}

/**
 * Ordered track top→bottom. Every race different layout via seed.
 */
export function generateTrack(seed: string): Track {
  const rng = makeRng(seed);
  const obstacles: Obstacle[] = [];
  let id = 0;
  const add = (o: Omit<Obstacle, "id">) => obstacles.push({ ...o, id: `o${id++}` });

  // 1. Bumper row
  {
    const y = 140 + rng() * 20;
    const n = 5 + Math.floor(rng() * 2);
    for (let i = 0; i < n; i++) {
      add({
        type: "bumper",
        x: 32 + i * ((TRACK_W - 64) / Math.max(1, n - 1)),
        y: y + (i % 2) * 16,
        w: 22 + rng() * 10,
        h: 20 + rng() * 8,
      });
    }
  }

  // 2. Gate or flipper
  {
    const y = 250 + rng() * 28;
    if (rng() < 0.55) {
      add({
        type: "gate",
        x: TRACK_W / 2,
        y,
        w: 48 + rng() * 40,
        h: 22,
        period: 1.5 + rng() * 1.4,
        phase: rng() * Math.PI * 2,
      });
    } else {
      add({
        type: "flipper",
        x: TRACK_W / 2,
        y: y + 4,
        w: 90,
        h: 18,
        period: 1.6 + rng() * 1.2,
        phase: rng() * Math.PI * 2,
        force: 3.4,
      });
    }
  }

  // 3. Angled walls
  {
    const y = 370 + rng() * 24;
    add({ type: "wall", x: 22, y, w: 90 + rng() * 40, h: 16, angle: 0.34 + rng() * 0.2 });
    add({ type: "wall", x: TRACK_W - 110 - rng() * 28, y: y + 40, w: 90 + rng() * 40, h: 16, angle: -(0.34 + rng() * 0.2) });
  }

  // 4. Boost / slow
  {
    const y = 500 + rng() * 22;
    if (rng() < 0.55) {
      add({ type: "boost", x: 40 + rng() * 40, y, w: 90 + rng() * 40, h: 32, force: 2.5 + rng() * 0.9 });
    } else {
      add({ type: "slow", x: 50 + rng() * 40, y, w: 80 + rng() * 50, h: 30, force: 0.38 });
    }
  }

  // 5. Moving platforms
  {
    const y = 610 + rng() * 18;
    const n = 2 + Math.floor(rng() * 2);
    for (let i = 0; i < n; i++) {
      add({
        type: "platform",
        x: 30 + i * 100 + rng() * 18,
        y: y + i * 52,
        w: 64 + rng() * 28,
        h: 16,
        speed: 0.9 + rng() * 1.15,
        phase: rng() * Math.PI * 2,
        dir: rng() < 0.5 ? 1 : -1,
      });
    }
  }

  // 6. Gravity zones
  {
    const y = 780 + rng() * 22;
    const variants = [1.6, 1.0, 0.38];
    for (let i = variants.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [variants[i], variants[j]] = [variants[j], variants[i]];
    }
    const w = (TRACK_W - 32) / 3;
    for (let i = 0; i < 3; i++) {
      add({ type: "gravity", x: 16 + i * w, y, w: w - 6, h: 56 + rng() * 20, gMult: variants[i] });
    }
  }

  // 7. Cannons + bumpers
  {
    const y = 900 + rng() * 18;
    add({ type: "cannon", x: 6, y, w: 22, h: 28, force: 3.4 + rng(), period: 1.0 + rng() * 1.0, phase: rng() * Math.PI * 2, side: "left" });
    add({ type: "cannon", x: TRACK_W - 28, y: y + 70, w: 22, h: 28, force: -(3.4 + rng()), period: 1.05 + rng() * 0.95, phase: rng() * Math.PI * 2, side: "right" });
    for (let i = 0; i < 4; i++) {
      add({ type: "bumper", x: 48 + rng() * (TRACK_W - 96), y: y + 24 + i * 28, w: 18 + rng() * 12, h: 16 + rng() * 10 });
    }
  }

  // 8. Swing or gate
  {
    const y = 1080 + rng() * 22;
    if (rng() < 0.5) {
      add({ type: "swing", x: TRACK_W / 2 + (rng() - 0.5) * 30, y, w: 100 + rng() * 40, h: 16, angle: (rng() - 0.5) * 0.45, speed: 1.0 + rng() * 1.15, phase: rng() * Math.PI * 2 });
    } else {
      add({ type: "gate", x: TRACK_W / 2, y, w: 40 + rng() * 36, h: 20, period: 1.4 + rng() * 1.2, phase: rng() * Math.PI * 2 });
    }
  }

  // 9. Lower platforms + flipper
  {
    const y = 1220 + rng() * 16;
    add({ type: "platform", x: 36 + rng() * 30, y, w: 80 + rng() * 30, h: 16, speed: 0.95 + rng() * 0.95, phase: rng() * Math.PI * 2, dir: 1 });
    add({ type: "platform", x: 155 + rng() * 30, y: y + 52, w: 70 + rng() * 28, h: 16, speed: 1.0 + rng() * 0.9, phase: rng() * Math.PI * 2, dir: -1 });
    add({ type: "flipper", x: TRACK_W / 2, y: y + 110, w: 88, h: 18, period: 1.55 + rng() * 1.0, phase: rng() * Math.PI * 2, force: 3.2 });
  }

  // 10. Pre-finish V barriers
  {
    const vy = FINISH_Y - 140;
    add({ type: "swing", x: TRACK_W * 0.27, y: vy, w: 110, h: 18, angle: 0.55, speed: 0.2, phase: 0 });
    add({ type: "swing", x: TRACK_W * 0.73, y: vy, w: 110, h: 18, angle: -0.55, speed: 0.2, phase: Math.PI });
  }

  return { seed, obstacles };
}

function circleRect(bx: number, by: number, br: number, rx: number, ry: number, rw: number, rh: number) {
  const cx = Math.max(rx, Math.min(bx, rx + rw));
  const cy = Math.max(ry, Math.min(by, ry + rh));
  return (bx - cx) ** 2 + (by - cy) ** 2 < br * br;
}

function funnelWalls(y: number): { leftX: number; rightX: number } | null {
  const taperStart = FINISH_Y - 120;
  if (y < taperStart) return null;
  if (y < FINISH_Y) {
    const t = (y - taperStart) / (FINISH_Y - taperStart);
    const half = 140 - t * 100;
    return { leftX: TRACK_W / 2 - half, rightX: TRACK_W / 2 + half };
  }
  if (y < COLLECT_Y + 30) {
    const t = Math.min(1, (y - FINISH_Y) / (COLLECT_Y - FINISH_Y));
    const ease = 1 - (1 - t) * (1 - t);
    const half = 40 + ease * 110;
    return { leftX: TRACK_W / 2 - half, rightX: TRACK_W / 2 + half };
  }
  return { leftX: 16, rightX: TRACK_W - 16 };
}

export function pickSplitWinner(seed: string, owners: BallOwner[]): string {
  const rng = makeRng(seed + "-split");
  const r = rng();
  let acc = 0;
  for (const o of owners) {
    acc += o.share;
    if (r < acc) return o.playerId;
  }
  return owners[owners.length - 1]?.playerId ?? "";
}

export function stepPhysics(
  balls: Ball[],
  obstacles: Obstacle[],
  time: number,
  dt: number,
): { balls: Ball[]; firstFinishId: string | null; firstBall: Ball | null } {
  const g = 380;
  let firstFinishId: string | null = null;
  let firstBall: Ball | null = null;

  for (const b of balls) {
    if (b.finished && b.y >= COLLECT_Y - 6) {
      b.vx *= 0.82;
      b.vy = 0;
      b.y = Math.min(b.y, COLLECT_Y - 3);
      const fw = funnelWalls(b.y);
      if (fw) {
        if (b.x - b.r < fw.leftX) { b.x = fw.leftX + b.r; b.vx = Math.abs(b.vx) * 0.4; }
        if (b.x + b.r > fw.rightX) { b.x = fw.rightX - b.r; b.vx = -Math.abs(b.vx) * 0.4; }
      }
      continue;
    }

    let localG = g;

    for (const o of obstacles) {
      let ox = o.x;
      const oy = o.y;
      if (o.type === "platform") {
        const amp = 48;
        ox = o.x + Math.sin(time * (o.speed ?? 1) + (o.phase ?? 0)) * amp * (o.dir ?? 1);
      }

      if (o.type === "gravity") {
        if (b.x > o.x && b.x < o.x + o.w && b.y > o.y && b.y < o.y + o.h) {
          localG = g * (o.gMult ?? 1);
        }
      }
      if (o.type === "boost" && circleRect(b.x, b.y, b.r, o.x, o.y, o.w, o.h)) {
        b.vy += (o.force ?? 2) * 52 * dt;
      }
      if (o.type === "slow" && circleRect(b.x, b.y, b.r, o.x, o.y, o.w, o.h)) {
        b.vx *= 0.9;
        b.vy *= o.force ?? 0.48;
      }
      if (o.type === "bumper" || o.type === "platform") {
        const cx = ox + o.w / 2;
        const cy = oy + o.h / 2;
        const dx = b.x - cx;
        const dy = b.y - cy;
        const dist = Math.hypot(dx, dy) || 0.01;
        const minD = b.r + Math.max(o.w, o.h) * 0.42;
        if (dist < minD) {
          const nx = dx / dist;
          const ny = dy / dist;
          const overlap = minD - dist;
          b.x += nx * overlap;
          b.y += ny * overlap;
          const dot = b.vx * nx + b.vy * ny;
          if (dot < 0) {
            b.vx -= 1.75 * dot * nx;
            b.vy -= 1.75 * dot * ny;
          }
          if (o.type === "platform") {
            b.vx += Math.cos(time * (o.speed ?? 1) + (o.phase ?? 0)) * 28 * dt * (o.dir ?? 1);
          }
        }
      }
      if (o.type === "wall") {
        const ang = o.angle ?? 0;
        const hw = o.w / 2;
        const cos = Math.cos(ang);
        const sin = Math.sin(ang);
        const x1 = o.x - cos * hw;
        const y1 = o.y - sin * hw;
        const x2 = o.x + cos * hw;
        const y2 = o.y + sin * hw;
        const dx = x2 - x1;
        const dy = y2 - y1;
        const len2 = dx * dx + dy * dy || 1;
        let t = ((b.x - x1) * dx + (b.y - y1) * dy) / len2;
        t = Math.max(0, Math.min(1, t));
        const px = x1 + t * dx;
        const py = y1 + t * dy;
        const dist = Math.hypot(b.x - px, b.y - py);
        if (dist < b.r + 5) {
          const nx = (b.x - px) / (dist || 1);
          const ny = (b.y - py) / (dist || 1);
          b.x = px + nx * (b.r + 5);
          b.y = py + ny * (b.r + 5);
          const dot = b.vx * nx + b.vy * ny;
          if (dot < 0) {
            b.vx -= 1.55 * dot * nx;
            b.vy -= 1.55 * dot * ny;
          }
        }
      }
      if (o.type === "cannon") {
        const period = o.period ?? 1.4;
        const t = (time + (o.phase ?? 0)) % period;
        if (t < 0.12) {
          if (Math.abs(b.y - (o.y + o.h / 2)) < 50 && Math.abs(b.x - (o.x + o.w / 2)) < 110) {
            b.vx += (o.force ?? 2) * 48 * dt;
          }
        }
      }
      if (o.type === "gate") {
        const period = o.period ?? 2;
        const openAmount = (Math.sin(time * ((Math.PI * 2) / period) + (o.phase ?? 0)) + 1) / 2;
        const gap = 28 + openAmount * (o.w ?? 56);
        const panelW = 88;
        const leftX = TRACK_W / 2 - gap / 2 - panelW;
        const rightX = TRACK_W / 2 + gap / 2;
        if (circleRect(b.x, b.y, b.r, leftX, o.y, panelW, o.h + 4)) {
          if (b.y < o.y + o.h / 2) {
            b.y = o.y - b.r - 1;
            b.vy = -Math.abs(b.vy) * 0.45;
          } else {
            b.vx -= 48 * dt;
          }
        }
        if (circleRect(b.x, b.y, b.r, rightX, o.y, panelW, o.h + 4)) {
          if (b.y < o.y + o.h / 2) {
            b.y = o.y - b.r - 1;
            b.vy = -Math.abs(b.vy) * 0.45;
          } else {
            b.vx += 48 * dt;
          }
        }
      }
      if (o.type === "swing") {
        const ang = (o.angle ?? 0) + Math.sin(time * (o.speed ?? 1.4) + (o.phase ?? 0)) * 0.85;
        const hw = (o.w ?? 110) / 2;
        const cos = Math.cos(ang);
        const sin = Math.sin(ang);
        const x1 = o.x - cos * hw;
        const y1 = o.y - sin * hw;
        const x2 = o.x + cos * hw;
        const y2 = o.y + sin * hw;
        const dx = x2 - x1;
        const dy = y2 - y1;
        const len2 = dx * dx + dy * dy || 1;
        let t = ((b.x - x1) * dx + (b.y - y1) * dy) / len2;
        t = Math.max(0, Math.min(1, t));
        const cx = x1 + t * dx;
        const cy = y1 + t * dy;
        const dist = Math.hypot(b.x - cx, b.y - cy);
        if (dist < b.r + 6) {
          const nx = (b.x - cx) / (dist || 1);
          const ny = (b.y - cy) / (dist || 1);
          b.x = cx + nx * (b.r + 6);
          b.y = cy + ny * (b.r + 6);
          const dot = b.vx * nx + b.vy * ny;
          if (dot < 0) {
            b.vx -= 1.5 * dot * nx;
            b.vy -= 1.5 * dot * ny;
          }
        }
      }
      if (o.type === "flipper") {
        const period = o.period ?? 2;
        const open = (Math.sin(time * ((Math.PI * 2) / period) + (o.phase ?? 0)) + 1) / 2;
        const armLen = 78;
        const gap = 16 + open * 70;
        const lx = TRACK_W / 2 - gap / 2 - armLen;
        const rx = TRACK_W / 2 + gap / 2;
        if (circleRect(b.x, b.y, b.r, lx, o.y, armLen, 18)) {
          b.vy = -Math.abs(b.vy) * 0.32 - (o.force ?? 2.4);
          b.vx -= 60 * dt;
          b.y = o.y - b.r - 1;
        }
        if (circleRect(b.x, b.y, b.r, rx, o.y, armLen, 18)) {
          b.vy = -Math.abs(b.vy) * 0.32 - (o.force ?? 2.4);
          b.vx += 60 * dt;
          b.y = o.y - b.r - 1;
        }
      }
    }

    const fw = funnelWalls(b.y);
    if (fw) {
      if (b.x - b.r < fw.leftX) { b.x = fw.leftX + b.r; b.vx = Math.abs(b.vx) * 0.5; }
      if (b.x + b.r > fw.rightX) { b.x = fw.rightX - b.r; b.vx = -Math.abs(b.vx) * 0.5; }
    }

    b.vy += localG * dt;
    if (b.vy > 680) b.vy = 680;
    b.vx *= 0.9985;
    b.vy *= 0.9985;
    b.x += b.vx * dt;
    b.y += b.vy * dt;

    if (b.y < FINISH_Y - 120) {
      if (b.x < b.r + 10) { b.x = b.r + 10; b.vx = Math.abs(b.vx) * 0.55; }
      if (b.x > TRACK_W - b.r - 10) { b.x = TRACK_W - b.r - 10; b.vx = -Math.abs(b.vx) * 0.55; }
    }

    if (!b.finished && b.y >= FINISH_Y) {
      b.finished = true;
      b.finishTime = time;
      if (!firstFinishId) {
        firstFinishId = b.playerId;
        firstBall = b;
      }
    }
  }

  for (let i = 0; i < balls.length; i++) {
    for (let j = i + 1; j < balls.length; j++) {
      const a = balls[i], bb = balls[j];
      if (a.finished && bb.finished) continue;
      const dx = bb.x - a.x, dy = bb.y - a.y;
      const dist = Math.hypot(dx, dy) || 0.01;
      const minD = a.r + bb.r;
      if (dist < minD) {
        const nx = dx / dist, ny = dy / dist;
        const push = (minD - dist) * 0.5;
        a.x -= nx * push; a.y -= ny * push;
        bb.x += nx * push; bb.y += ny * push;
        const vn = (a.vx - bb.vx) * nx + (a.vy - bb.vy) * ny;
        if (vn > 0) {
          const impact = vn * 0.55;
          a.vx -= impact * nx; a.vy -= impact * ny;
          bb.vx += impact * nx; bb.vy += impact * ny;
        }
      }
    }
  }

  return { balls, firstFinishId, firstBall };
}
