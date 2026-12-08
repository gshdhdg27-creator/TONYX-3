/**
 * Race physics + 30-ball allocation
 * Always exactly 30 balls. Share by stake %. Split ball if needed.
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

export const TRACK_W = 300;
export const TRACK_H = 2000;
export const BALL_R = 10;
export const FINISH_Y = TRACK_H - 60;
export const TOTAL_BALLS = 30;

export type ObstacleType =
  | "boost"
  | "slow"
  | "gravity"
  | "bumper"
  | "swing"
  | "gate"
  | "cannon"
  | "flipper";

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
};

export type BallOwner = {
  playerId: string;
  share: number; // 1 = full, 0.5 = half of split ball
};

export type Ball = {
  id: string;
  playerId: string;
  owners: BallOwner[];
  color: string;
  color2?: string;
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
    if (Math.abs(e0 - Math.round(e0)) > 0.15 && Math.abs(e1 - Math.round(e1)) > 0.15) {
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
  players.forEach((p, i) => {
    colorMap[p.id] = p.color || playerColor(i);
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
        x: TRACK_W / 2 + spread,
        y: 24 + rng() * 50,
        vx: (rng() - 0.5) * 1.4,
        vy: 0.3 + rng() * 0.8,
        finished: false,
        finishTime: 0,
        r: BALL_R,
        isSplit: false,
      });
    }
  }

  if (split) {
    const spread = (rng() - 0.5) * 40;
    balls.push({
      id: `b${bi++}`,
      playerId: split.a,
      owners: [
        { playerId: split.a, share: 0.5 },
        { playerId: split.b, share: 0.5 },
      ],
      color: colorMap[split.a],
      color2: colorMap[split.b],
      x: TRACK_W / 2 + spread,
      y: 30 + rng() * 40,
      vx: (rng() - 0.5) * 1.2,
      vy: 0.4 + rng() * 0.6,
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
      x: TRACK_W / 2 + (rng() - 0.5) * 80,
      y: 28 + rng() * 45,
      vx: (rng() - 0.5) * 1.2,
      vy: 0.4 + rng() * 0.5,
      finished: false,
      finishTime: 0,
      r: BALL_R,
      isSplit: false,
    });
  }

  return balls;
}

export function generateTrack(seed: string): Track {
  const rng = makeRng(seed);
  const obstacles: Obstacle[] = [];
  let id = 0;
  const add = (o: Omit<Obstacle, "id">) => obstacles.push({ ...o, id: `o${id++}` });

  // row of white triangle bumps near start (like video)
  const bumpY = 200 + rng() * 40;
  for (let i = 0; i < 5; i++) {
    add({
      type: "bumper",
      x: 28 + i * ((TRACK_W - 60) / 4),
      y: bumpY + (i % 2) * 8,
      w: 18 + rng() * 6,
      h: 16 + rng() * 4,
    });
  }

  let y = bumpY + 100;
  while (y < FINISH_Y - 280) {
    const roll = rng();
    if (roll < 0.18) {
      // pink gates row
      const open = rng() > 0.4;
      for (let i = 0; i < 3; i++) {
        add({
          type: "gate",
          x: 40 + i * 70,
          y,
          w: 55,
          h: 14,
          phase: open ? 0 : Math.PI,
          period: 1.8 + rng() * 1.2,
          speed: 1,
        });
      }
      y += 90 + rng() * 40;
    } else if (roll < 0.32) {
      // teal flippers with yellow tips + center
      add({
        type: "flipper",
        x: TRACK_W / 2,
        y,
        w: 120,
        h: 28,
        side: "left",
        phase: rng() * Math.PI,
        period: 2.2 + rng(),
        force: 4 + rng() * 2,
      });
      y += 110 + rng() * 30;
    } else if (roll < 0.45) {
      // boost
      add({ type: "boost", x: 60 + rng() * 180, y, w: 36, h: 28, force: 2.5 + rng() });
      y += 70 + rng() * 30;
    } else if (roll < 0.55) {
      // slow
      add({ type: "slow", x: 50 + rng() * 200, y, w: 40, h: 24, force: 0.4 + rng() * 0.3 });
      y += 70 + rng() * 25;
    } else if (roll < 0.68) {
      // gravity zones
      const g = [0.55, 1, 1.55][Math.floor(rng() * 3)];
      add({ type: "gravity", x: 40 + rng() * 160, y, w: 80, h: 50, gMult: g });
      y += 80 + rng() * 30;
    } else if (roll < 0.8) {
      // swing / cannon
      add({
        type: rng() > 0.5 ? "swing" : "cannon",
        x: 50 + rng() * 200,
        y,
        w: 30,
        h: 20,
        force: 3 + rng() * 3,
        phase: rng() * 6,
        period: 1.5 + rng(),
      });
      y += 75 + rng() * 35;
    } else {
      // extra bumpers
      for (let i = 0; i < 3; i++) {
        add({
          type: "bumper",
          x: 40 + i * 80 + rng() * 20,
          y: y + (i % 2) * 12,
          w: 16,
          h: 14,
        });
      }
      y += 85 + rng() * 25;
    }
  }

  // red / blue V barriers before finish (like video)
  const vY = FINISH_Y - 180;
  add({ type: "swing", x: 70, y: vY, w: 12, h: 90, angle: 0.35, side: "left" });
  add({ type: "swing", x: 230, y: vY, w: 12, h: 90, angle: -0.35, side: "right" });

  return { seed, obstacles };
}

export function stepPhysics(
  balls: Ball[],
  track: Track,
  dt: number,
  time: number
): { finished: Ball[] } {
  const finished: Ball[] = [];
  const g = 0.18;
  const friction = 0.992;
  const wallL = 12;
  const wallR = TRACK_W - 12;

  for (const b of balls) {
    if (b.finished) continue;

    let gx = 0;
    let gy = g;

    for (const o of track.obstacles) {
      const dx = b.x - o.x;
      const dy = b.y - o.y;
      const near = Math.abs(dx) < o.w / 2 + b.r + 8 && Math.abs(dy) < o.h / 2 + b.r + 8;

      if (!near) continue;

      if (o.type === "boost" && Math.abs(dx) < o.w / 2 && Math.abs(dy) < o.h / 2) {
        b.vy += (o.force || 2) * 0.35;
      } else if (o.type === "slow" && Math.abs(dx) < o.w / 2 && Math.abs(dy) < o.h / 2) {
        b.vx *= 0.92;
        b.vy *= 0.85;
      } else if (o.type === "gravity" && Math.abs(dx) < o.w / 2 && Math.abs(dy) < o.h / 2) {
        gy *= o.gMult || 1;
      } else if (o.type === "bumper") {
        const dist = Math.hypot(dx, dy) || 0.01;
        if (dist < b.r + Math.min(o.w, o.h) / 2) {
          const nx = dx / dist;
          const ny = dy / dist;
          const vn = b.vx * nx + b.vy * ny;
          if (vn < 0) {
            b.vx -= 1.7 * vn * nx;
            b.vy -= 1.7 * vn * ny;
            b.x = o.x + nx * (b.r + Math.min(o.w, o.h) / 2 + 1);
            b.y = o.y + ny * (b.r + Math.min(o.w, o.h) / 2 + 1);
          }
        }
      } else if (o.type === "gate") {
        const openAmt = (Math.sin(time * (o.period || 2) + (o.phase || 0)) + 1) / 2;
        if (openAmt < 0.55 && Math.abs(dy) < o.h / 2 + b.r && Math.abs(dx) < o.w / 2 + b.r) {
          if (b.vy > 0) b.vy *= -0.4;
          b.y = o.y - o.h / 2 - b.r - 1;
        }
      } else if (o.type === "flipper") {
        const ang = Math.sin(time * (o.period || 2) + (o.phase || 0)) * 0.6;
        const tipX = o.x + Math.cos(ang) * 50;
        const tipY = o.y + Math.sin(ang) * 20;
        const ddx = b.x - tipX;
        const ddy = b.y - tipY;
        if (Math.hypot(ddx, ddy) < b.r + 14) {
          b.vx += Math.cos(ang) * (o.force || 4) * 0.4;
          b.vy += Math.sin(ang) * (o.force || 4) * 0.3 + 1.2;
        }
      } else if (o.type === "cannon" || o.type === "swing") {
        const pulse = Math.sin(time * (o.period || 1.5) + (o.phase || 0));
        if (pulse > 0.7 && Math.abs(dx) < 40 && Math.abs(dy) < 30) {
          const dir = o.side === "left" ? 1 : o.side === "right" ? -1 : (dx > 0 ? 1 : -1);
          b.vx += dir * (o.force || 3) * 0.5;
          b.vy += 0.8;
        }
      }
    }

    b.vx += gx * dt;
    b.vy += gy * dt;
    b.vx *= friction;
    b.vy *= friction;
    b.x += b.vx * dt * 60;
    b.y += b.vy * dt * 60;

    if (b.x < wallL + b.r) { b.x = wallL + b.r; b.vx = Math.abs(b.vx) * 0.7; }
    if (b.x > wallR - b.r) { b.x = wallR - b.r; b.vx = -Math.abs(b.vx) * 0.7; }

    if (b.y >= FINISH_Y) {
      b.finished = true;
      b.finishTime = time;
      b.y = FINISH_Y;
      b.vx *= 0.3;
      b.vy = 0;
      finished.push(b);
    }
  }

  // simple ball-ball soft collision
  for (let i = 0; i < balls.length; i++) {
    for (let j = i + 1; j < balls.length; j++) {
      const a = balls[i];
      const b = balls[j];
      if (a.finished && b.finished) continue;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const dist = Math.hypot(dx, dy) || 0.01;
      const minD = a.r + b.r;
      if (dist < minD) {
        const nx = dx / dist;
        const ny = dy / dist;
        const overlap = minD - dist;
        const push = overlap * 0.5;
        if (!a.finished) { a.x -= nx * push; a.y -= ny * push; }
        if (!b.finished) { b.x += nx * push; b.y += ny * push; }
        const dvx = a.vx - b.vx;
        const dvy = a.vy - b.vy;
        const vn = dvx * nx + dvy * ny;
        if (vn > 0) {
          a.vx -= vn * nx * 0.5;
          a.vy -= vn * ny * 0.5;
          b.vx += vn * nx * 0.5;
          b.vy += vn * ny * 0.5;
        }
      }
    }
  }

  return { finished };
}
