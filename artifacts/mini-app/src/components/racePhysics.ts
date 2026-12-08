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

export const TRACK_W = 320;
export const TRACK_H = 1800;
export const BALL_R = 8;
export const FINISH_Y = TRACK_H - 50;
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
  share: number;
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

  let y = 160;
  while (y < FINISH_Y - 200) {
    const roll = rng();
    const gap = 75 + rng() * 50;

    if (roll < 0.12) {
      add({ type: "boost", x: 28 + rng() * (TRACK_W - 130), y, w: 70 + rng() * 70, h: 26, force: 2.4 + rng() * 1.6 });
    } else if (roll < 0.22) {
      add({ type: "slow", x: 28 + rng() * (TRACK_W - 130), y, w: 65 + rng() * 70, h: 24, force: 0.4 + rng() * 0.25 });
    } else if (roll < 0.34) {
      const g = rng() < 0.34 ? 1.6 : rng() < 0.5 ? 1.0 : 0.5;
      add({ type: "gravity", x: 16, y, w: TRACK_W - 32, h: 48 + rng() * 36, gMult: g });
    } else if (roll < 0.5) {
      const n = 1 + Math.floor(rng() * 3);
      for (let i = 0; i < n; i++) {
        add({
          type: "bumper",
          x: 28 + rng() * (TRACK_W - 56),
          y: y + rng() * 28,
          w: 16 + rng() * 12,
          h: 16 + rng() * 12,
        });
      }
    } else if (roll < 0.62) {
      add({
        type: "swing",
        x: TRACK_W / 2,
        y: y + 18,
        w: 85 + rng() * 55,
        h: 12,
        angle: rng() * Math.PI,
        speed: 1.1 + rng() * 1.7,
        phase: rng() * Math.PI * 2,
      });
    } else if (roll < 0.76) {
      add({
        type: "gate",
        x: TRACK_W / 2,
        y,
        w: 36 + rng() * 48,
        h: 13,
        period: 1.5 + rng() * 1.5,
        phase: rng() * Math.PI * 2,
      });
    } else if (roll < 0.88) {
      const side = rng() < 0.5 ? "left" : "right";
      add({
        type: "cannon",
        x: side === "left" ? 6 : TRACK_W - 26,
        y: y + 8,
        w: 20,
        h: 22,
        force: (side === "left" ? 1 : -1) * (2.6 + rng() * 2.2),
        period: 1.0 + rng() * 1.3,
        phase: rng() * Math.PI * 2,
        side,
      });
    } else {
      add({
        type: "flipper",
        x: TRACK_W / 2,
        y: y + 10,
        w: 70,
        h: 14,
        period: 1.8 + rng() * 1.2,
        phase: rng() * Math.PI * 2,
        force: 3.2,
      });
    }
    y += gap;
  }

  return { seed, obstacles };
}

function circleRect(
  bx: number, by: number, br: number,
  rx: number, ry: number, rw: number, rh: number,
) {
  const cx = Math.max(rx, Math.min(bx, rx + rw));
  const cy = Math.max(ry, Math.min(by, ry + rh));
  return (bx - cx) ** 2 + (by - cy) ** 2 < br * br;
}

export function stepPhysics(
  balls: Ball[],
  obstacles: Obstacle[],
  time: number,
  dt: number,
): { balls: Ball[]; firstFinishId: string | null; firstBall: Ball | null } {
  const g = 460;
  let firstFinishId: string | null = null;
  let firstBall: Ball | null = null;

  for (const b of balls) {
    if (b.finished) continue;
    let localG = g;

    for (const o of obstacles) {
      if (o.type === "gravity") {
        if (b.x > o.x && b.x < o.x + o.w && b.y > o.y && b.y < o.y + o.h) {
          localG = g * (o.gMult ?? 1);
        }
      }
      if (o.type === "boost" && circleRect(b.x, b.y, b.r, o.x, o.y, o.w, o.h)) {
        b.vy += (o.force ?? 2) * 70 * dt;
      }
      if (o.type === "slow" && circleRect(b.x, b.y, b.r, o.x, o.y, o.w, o.h)) {
        b.vx *= 0.9;
        b.vy *= o.force ?? 0.45;
      }
      if (o.type === "bumper") {
        const dx = b.x - (o.x + o.w / 2);
        const dy = b.y - (o.y + o.h / 2);
        const dist = Math.hypot(dx, dy) || 0.01;
        const minD = b.r + Math.max(o.w, o.h) / 2;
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
        }
      }
      if (o.type === "cannon") {
        const period = o.period ?? 1.4;
        const t = (time + (o.phase ?? 0)) % period;
        if (t < 0.16) {
          if (Math.abs(b.y - (o.y + o.h / 2)) < 42 && Math.abs(b.x - (o.x + o.w / 2)) < 95) {
            b.vx += (o.force ?? 2) * 55 * dt;
          }
        }
      }
      if (o.type === "gate") {
        const period = o.period ?? 2;
        const openAmount = (Math.sin(time * ((Math.PI * 2) / period) + (o.phase ?? 0)) + 1) / 2;
        const gap = 28 + openAmount * (o.w ?? 48);
        const leftX = TRACK_W / 2 - gap / 2 - 78;
        const rightX = TRACK_W / 2 + gap / 2;
        if (circleRect(b.x, b.y, b.r, leftX, o.y, 78, o.h)) {
          b.vy = -Math.abs(b.vy) * 0.35;
          b.y = o.y - b.r - 1;
        }
        if (circleRect(b.x, b.y, b.r, rightX, o.y, 78, o.h)) {
          b.vy = -Math.abs(b.vy) * 0.35;
          b.y = o.y - b.r - 1;
        }
      }
      if (o.type === "swing") {
        const ang = (o.angle ?? 0) + Math.sin(time * (o.speed ?? 1.4) + (o.phase ?? 0)) * 0.95;
        const hw = (o.w ?? 100) / 2;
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
          b.vx -= 1.55 * dot * nx;
          b.vy -= 1.55 * dot * ny;
        }
      }
      if (o.type === "flipper") {
        const period = o.period ?? 2;
        const open = (Math.sin(time * ((Math.PI * 2) / period) + (o.phase ?? 0)) + 1) / 2;
        const armLen = 55;
        const gap = 20 + open * 50;
        const lx = TRACK_W / 2 - gap / 2 - armLen;
        const rx = TRACK_W / 2 + gap / 2;
        if (circleRect(b.x, b.y, b.r, lx, o.y, armLen, 12)) {
          b.vy = -Math.abs(b.vy) * 0.3 - (o.force ?? 2);
          b.vx -= 40 * dt;
          b.y = o.y - b.r - 1;
        }
        if (circleRect(b.x, b.y, b.r, rx, o.y, armLen, 12)) {
          b.vy = -Math.abs(b.vy) * 0.3 - (o.force ?? 2);
          b.vx += 40 * dt;
          b.y = o.y - b.r - 1;
        }
      }
    }

    b.vy += localG * dt;
    b.vx *= 0.996;
    b.vy *= 0.996;
    b.x += b.vx * dt;
    b.y += b.vy * dt;

    if (b.x < b.r) {
      b.x = b.r;
      b.vx = Math.abs(b.vx) * 0.65;
    }
    if (b.x > TRACK_W - b.r) {
      b.x = TRACK_W - b.r;
      b.vx = -Math.abs(b.vx) * 0.65;
    }

    if (b.y >= FINISH_Y) {
      b.finished = true;
      b.finishTime = time;
      b.y = FINISH_Y;
      b.vx = 0;
      b.vy = 0;
      if (!firstFinishId) {
        firstFinishId = b.playerId;
        firstBall = b;
      }
    }
  }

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
        const overlap = (minD - dist) / 2;
        a.x -= nx * overlap;
        a.y -= ny * overlap;
        b.x += nx * overlap;
        b.y += ny * overlap;
        const impact = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
        if (impact > 0) {
          a.vx -= impact * nx * 0.48;
          a.vy -= impact * ny * 0.48;
          b.vx += impact * nx * 0.48;
          b.vy += impact * ny * 0.48;
        }
      }
    }
  }

  return { balls, firstFinishId, firstBall };
}
