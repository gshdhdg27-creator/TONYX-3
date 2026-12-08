/**
 * Race — procedural track + simple 2D physics
 * Seeded so same seed = same track on every client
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
export const TRACK_H = 1600;
export const BALL_R = 9;
export const FINISH_Y = TRACK_H - 40;

export type ObstacleType =
  | "boost"
  | "slow"
  | "gravity"
  | "bumper"
  | "swing"
  | "gate"
  | "cannon";

export type Obstacle = {
  id: string;
  type: ObstacleType;
  x: number;
  y: number;
  w: number;
  h: number;
  // extras
  angle?: number; // swing
  speed?: number;
  phase?: number;
  force?: number; // cannon / boost
  gMult?: number; // gravity zone
  open?: boolean;
  period?: number;
};

export type Ball = {
  id: string;
  playerId: string;
  color: string;
  label: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  finished: boolean;
  finishTime: number;
  r: number;
};

export type Track = {
  seed: string;
  obstacles: Obstacle[];
  length: number;
};

const COLORS = [
  "#a78bfa", "#f472b6", "#34d399", "#fbbf24", "#38bdf8",
  "#fb923c", "#e879f9", "#4ade80", "#f87171", "#22d3ee",
];

export function playerColor(i: number) {
  return COLORS[i % COLORS.length];
}

/** Build a unique track from seed */
export function generateTrack(seed: string): Track {
  const rng = makeRng(seed);
  const obstacles: Obstacle[] = [];
  let id = 0;

  const add = (o: Omit<Obstacle, "id">) => {
    obstacles.push({ ...o, id: `o${id++}` });
  };

  // Start safe zone ~ y 40..120
  let y = 140;

  while (y < FINISH_Y - 180) {
    const kindRoll = rng();
    const gap = 70 + rng() * 55;

    if (kindRoll < 0.14) {
      // boost pad
      add({
        type: "boost",
        x: 30 + rng() * (TRACK_W - 140),
        y,
        w: 80 + rng() * 60,
        h: 28,
        force: 2.2 + rng() * 1.8,
      });
    } else if (kindRoll < 0.26) {
      // slow pad
      add({
        type: "slow",
        x: 30 + rng() * (TRACK_W - 140),
        y,
        w: 70 + rng() * 70,
        h: 26,
        force: 0.35 + rng() * 0.25,
      });
    } else if (kindRoll < 0.38) {
      // gravity zone (fast / normal / slow)
      const g = rng() < 0.33 ? 1.55 : rng() < 0.5 ? 1.0 : 0.55;
      add({
        type: "gravity",
        x: 20,
        y,
        w: TRACK_W - 40,
        h: 50 + rng() * 40,
        gMult: g,
      });
    } else if (kindRoll < 0.55) {
      // static bumpers
      const n = 1 + Math.floor(rng() * 3);
      for (let i = 0; i < n; i++) {
        add({
          type: "bumper",
          x: 30 + rng() * (TRACK_W - 60),
          y: y + rng() * 30,
          w: 18 + rng() * 10,
          h: 18 + rng() * 10,
        });
      }
    } else if (kindRoll < 0.68) {
      // swinging bar
      add({
        type: "swing",
        x: TRACK_W / 2,
        y: y + 20,
        w: 90 + rng() * 50,
        h: 12,
        angle: rng() * Math.PI,
        speed: 1.2 + rng() * 1.6,
        phase: rng() * Math.PI * 2,
      });
    } else if (kindRoll < 0.82) {
      // opening gate (two panels)
      const openW = 40 + rng() * 50;
      add({
        type: "gate",
        x: TRACK_W / 2,
        y,
        w: openW,
        h: 14,
        period: 1.6 + rng() * 1.4,
        phase: rng() * Math.PI * 2,
        open: true,
      });
    } else {
      // air cannon
      const side = rng() < 0.5 ? "left" : "right";
      add({
        type: "cannon",
        x: side === "left" ? 8 : TRACK_W - 28,
        y: y + 10,
        w: 20,
        h: 24,
        force: (side === "left" ? 1 : -1) * (2.5 + rng() * 2),
        period: 1.1 + rng() * 1.2,
        phase: rng() * Math.PI * 2,
      });
    }

    y += gap;
  }

  // finish line markers (visual only)
  add({
    type: "bumper",
    x: -100,
    y: FINISH_Y,
    w: 1,
    h: 1,
  });

  return { seed, obstacles, length: TRACK_H };
}

export function createBalls(
  players: { id: string; name: string; stake: number; color: string }[],
  seed: string,
): Ball[] {
  const rng = makeRng(seed + "-balls");
  const totalStake = players.reduce((s, p) => s + p.stake, 0) || 1;
  const balls: Ball[] = [];
  let bi = 0;

  for (const p of players) {
    // 1 ball per ~0.05 TON, min 1, max 25
    const count = Math.min(25, Math.max(1, Math.round((p.stake / totalStake) * 30) || 1));
    for (let i = 0; i < count; i++) {
      const spread = (rng() - 0.5) * 100;
      balls.push({
        id: `b${bi++}`,
        playerId: p.id,
        color: p.color,
        label: p.name.slice(0, 2).toUpperCase(),
        x: TRACK_W / 2 + spread,
        y: 30 + rng() * 40,
        vx: (rng() - 0.5) * 1.2,
        vy: 0.4 + rng() * 0.6,
        finished: false,
        finishTime: 0,
        r: BALL_R,
      });
    }
  }
  return balls;
}

function circleRectCollide(
  bx: number, by: number, br: number,
  rx: number, ry: number, rw: number, rh: number,
): boolean {
  const cx = Math.max(rx, Math.min(bx, rx + rw));
  const cy = Math.max(ry, Math.min(by, ry + rh));
  const dx = bx - cx;
  const dy = by - cy;
  return dx * dx + dy * dy < br * br;
}

/** One physics step (dt in seconds) */
export function stepPhysics(
  balls: Ball[],
  obstacles: Obstacle[],
  time: number,
  dt: number,
): { balls: Ball[]; firstFinishId: string | null } {
  const g = 420; // base gravity
  let firstFinishId: string | null = null;

  for (const b of balls) {
    if (b.finished) continue;

    let localG = g;
    let friction = 0.995;

    // obstacle effects
    for (const o of obstacles) {
      if (o.type === "gravity") {
        if (b.x > o.x && b.x < o.x + o.w && b.y > o.y && b.y < o.y + o.h) {
          localG = g * (o.gMult ?? 1);
        }
      }
      if (o.type === "boost") {
        if (circleRectCollide(b.x, b.y, b.r, o.x, o.y, o.w, o.h)) {
          b.vy += (o.force ?? 2) * 60 * dt;
        }
      }
      if (o.type === "slow") {
        if (circleRectCollide(b.x, b.y, b.r, o.x, o.y, o.w, o.h)) {
          b.vx *= 0.92;
          b.vy *= o.force ?? 0.5;
        }
      }
      if (o.type === "bumper") {
        const dx = b.x - (o.x + o.w / 2);
        const dy = b.y - (o.y + o.h / 2);
        const dist = Math.hypot(dx, dy);
        const minD = b.r + Math.max(o.w, o.h) / 2;
        if (dist < minD && dist > 0.1) {
          const nx = dx / dist;
          const ny = dy / dist;
          const overlap = minD - dist;
          b.x += nx * overlap;
          b.y += ny * overlap;
          const dot = b.vx * nx + b.vy * ny;
          if (dot < 0) {
            b.vx -= 1.7 * dot * nx;
            b.vy -= 1.7 * dot * ny;
          }
        }
      }
      if (o.type === "cannon") {
        const period = o.period ?? 1.5;
        const phase = o.phase ?? 0;
        const t = (time + phase) % period;
        if (t < 0.18) {
          // active burst
          if (Math.abs(b.y - (o.y + o.h / 2)) < 40 && Math.abs(b.x - (o.x + o.w / 2)) < 90) {
            b.vx += (o.force ?? 2) * 50 * dt;
          }
        }
      }
      if (o.type === "gate") {
        const period = o.period ?? 2;
        const phase = o.phase ?? 0;
        const openAmount = (Math.sin(time * (Math.PI * 2 / period) + phase) + 1) / 2; // 0..1
        const gap = 30 + openAmount * (o.w ?? 50);
        const leftX = TRACK_W / 2 - gap / 2 - 80;
        const rightX = TRACK_W / 2 + gap / 2;
        // left panel
        if (circleRectCollide(b.x, b.y, b.r, leftX, o.y, 80, o.h)) {
          b.vy *= -0.4;
          b.y = o.y - b.r - 1;
        }
        // right panel
        if (circleRectCollide(b.x, b.y, b.r, rightX, o.y, 80, o.h)) {
          b.vy *= -0.4;
          b.y = o.y - b.r - 1;
        }
      }
      if (o.type === "swing") {
        const ang = (o.angle ?? 0) + Math.sin(time * (o.speed ?? 1.5) + (o.phase ?? 0)) * 0.9;
        const hw = (o.w ?? 100) / 2;
        // approximate as line segment collision
        const cos = Math.cos(ang);
        const sin = Math.sin(ang);
        const x1 = o.x - cos * hw;
        const y1 = o.y - sin * hw;
        const x2 = o.x + cos * hw;
        const y2 = o.y + sin * hw;
        // closest point on segment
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
          b.vx -= 1.5 * dot * nx;
          b.vy -= 1.5 * dot * ny;
        }
      }
    }

    // integrate
    b.vy += localG * dt;
    b.vx *= friction;
    b.vy *= friction;
    b.x += b.vx * dt;
    b.y += b.vy * dt;

    // walls
    if (b.x < b.r) {
      b.x = b.r;
      b.vx = Math.abs(b.vx) * 0.7;
    }
    if (b.x > TRACK_W - b.r) {
      b.x = TRACK_W - b.r;
      b.vx = -Math.abs(b.vx) * 0.7;
    }

    // finish
    if (b.y >= FINISH_Y) {
      b.finished = true;
      b.finishTime = time;
      b.y = FINISH_Y;
      b.vx = 0;
      b.vy = 0;
      if (!firstFinishId) firstFinishId = b.playerId;
    }
  }

  // soft ball-ball collision
  for (let i = 0; i < balls.length; i++) {
    for (let j = i + 1; j < balls.length; j++) {
      const a = balls[i];
      const b = balls[j];
      if (a.finished && b.finished) continue;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const dist = Math.hypot(dx, dy);
      const minD = a.r + b.r;
      if (dist < minD && dist > 0.01) {
        const nx = dx / dist;
        const ny = dy / dist;
        const overlap = (minD - dist) / 2;
        a.x -= nx * overlap;
        a.y -= ny * overlap;
        b.x += nx * overlap;
        b.y += ny * overlap;
        const dvx = a.vx - b.vx;
        const dvy = a.vy - b.vy;
        const impact = dvx * nx + dvy * ny;
        if (impact > 0) {
          a.vx -= impact * nx * 0.5;
          a.vy -= impact * ny * 0.5;
          b.vx += impact * nx * 0.5;
          b.vy += impact * ny * 0.5;
        }
      }
    }
  }

  return { balls, firstFinishId };
}
