/**
 * Race physics — solid collisions, funnel finish, varied obstacles, half speed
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
export const TRACK_H = 1600;
export const BALL_R = 11;
export const FINISH_Y = TRACK_H - 40;
export const TOTAL_BALLS = 30;
export const FUNNEL_START = FINISH_Y - 220;

export type ObstacleType =
  | "boost" | "slow" | "gravity" | "bumper" | "swing" | "gate" | "cannon" | "flipper" | "wall";

export type Obstacle = {
  id: string; type: ObstacleType; x: number; y: number; w: number; h: number;
  angle?: number; speed?: number; phase?: number; force?: number;
  gMult?: number; period?: number; side?: "left" | "right";
};

export type BallOwner = { playerId: string; share: number };

export type Ball = {
  id: string; playerId: string; owners: BallOwner[]; color: string; color2?: string;
  x: number; y: number; vx: number; vy: number;
  finished: boolean; finishTime: number; r: number; isSplit: boolean;
};

export type Track = { seed: string; obstacles: Obstacle[] };

export type PlayerInput = {
  id: string; name: string; stake: number; color: string; photo?: string | null;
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
  const raw = players.map((p) => ({ id: p.id, exact: (p.stake / totalStake) * TOTAL_BALLS }));
  const floors = raw.map((r) => ({ id: r.id, n: Math.floor(r.exact), frac: r.exact - Math.floor(r.exact) }));
  let remaining = TOTAL_BALLS - floors.reduce((s, f) => s + f.n, 0);
  const byFrac = [...floors].sort((a, b) => b.frac - a.frac);
  const counts: Record<string, number> = {};
  for (const f of floors) counts[f.id] = f.n;
  for (let i = 0; i < remaining; i++) counts[byFrac[i % byFrac.length].id] += 1;

  let split: { a: string; b: string } | null = null;
  if (players.length === 2) {
    const [p0, p1] = players;
    const e0 = (p0.stake / totalStake) * TOTAL_BALLS;
    if (Math.abs(e0 - Math.round(e0)) > 0.12) {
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
  players.forEach((p, i) => { colorMap[p.id] = p.color || playerColor(i); });
  const balls: Ball[] = [];
  let bi = 0;
  for (const p of players) {
    const n = counts[p.id] ?? 0;
    for (let i = 0; i < n; i++) {
      balls.push({
        id: `b${bi++}`, playerId: p.id, owners: [{ playerId: p.id, share: 1 }],
        color: colorMap[p.id],
        x: TRACK_W / 2 + (rng() - 0.5) * 80,
        y: 16 + rng() * 28,
        vx: (rng() - 0.5) * 14,
        vy: 18 + rng() * 16,
        finished: false, finishTime: 0, r: BALL_R, isSplit: false,
      });
    }
  }
  if (split) {
    balls.push({
      id: `b${bi++}`, playerId: split.a,
      owners: [{ playerId: split.a, share: 0.5 }, { playerId: split.b, share: 0.5 }],
      color: colorMap[split.a], color2: colorMap[split.b],
      x: TRACK_W / 2 + (rng() - 0.5) * 30, y: 18 + rng() * 20,
      vx: (rng() - 0.5) * 12, vy: 20 + rng() * 14,
      finished: false, finishTime: 0, r: BALL_R, isSplit: true,
    });
  }
  while (balls.length > TOTAL_BALLS) balls.pop();
  while (balls.length < TOTAL_BALLS && players.length > 0) {
    const p = players[balls.length % players.length];
    balls.push({
      id: `b${bi++}`, playerId: p.id, owners: [{ playerId: p.id, share: 1 }],
      color: colorMap[p.id],
      x: TRACK_W / 2 + (rng() - 0.5) * 70, y: 16 + rng() * 24,
      vx: (rng() - 0.5) * 12, vy: 18 + rng() * 15,
      finished: false, finishTime: 0, r: BALL_R, isSplit: false,
    });
  }
  return balls;
}

export function generateTrack(seed: string): Track {
  const rng = makeRng(seed);
  const obstacles: Obstacle[] = [];
  let id = 0;
  const add = (o: Omit<Obstacle, "id">) => obstacles.push({ ...o, id: `o${id++}` });

  const bumpY = 140 + rng() * 25;
  for (let i = 0; i < 6; i++) {
    add({ type: "bumper", x: 28 + i * ((TRACK_W - 56) / 5), y: bumpY + (i % 2) * 14, w: 18, h: 14 });
  }

  let y = bumpY + 80;
  while (y < FUNNEL_START - 40) {
    const roll = rng();
    if (roll < 0.18) {
      for (let i = 0; i < 3; i++)
        add({ type: "gate", x: 48 + i * 68, y, w: 54, h: 12, phase: rng() * Math.PI, period: 1.4 + rng() * 1.2 });
      y += 75 + rng() * 30;
    } else if (roll < 0.34) {
      add({ type: "flipper", x: TRACK_W / 2, y, w: 120, h: 28, phase: rng() * Math.PI, period: 1.8 + rng(), force: 3.5 + rng() * 2 });
      y += 95 + rng() * 25;
    } else if (roll < 0.46) {
      const left = rng() > 0.5;
      add({ type: "wall", x: left ? 70 : TRACK_W - 70, y, w: 90, h: 14, angle: left ? 0.35 : -0.35 });
      y += 55 + rng() * 20;
    } else if (roll < 0.56) {
      add({ type: "boost", x: 50 + rng() * 200, y, w: 36, h: 26, force: 2 + rng() });
      y += 55 + rng() * 20;
    } else if (roll < 0.66) {
      add({ type: "slow", x: 40 + rng() * 200, y, w: 44, h: 22, force: 0.4 + rng() * 0.2 });
      y += 55 + rng() * 18;
    } else if (roll < 0.76) {
      const g = [0.5, 1, 1.55][Math.floor(rng() * 3)];
      add({ type: "gravity", x: 35 + rng() * 140, y, w: 90, h: 50, gMult: g });
      y += 70 + rng() * 20;
    } else if (roll < 0.88) {
      add({
        type: rng() > 0.45 ? "cannon" : "swing",
        x: 55 + rng() * 190, y, w: 26, h: 18,
        force: 3 + rng() * 2, phase: rng() * 6, period: 1.2 + rng(),
        side: rng() > 0.5 ? "left" : "right",
      });
      y += 60 + rng() * 25;
    } else {
      for (let i = 0; i < 4; i++)
        add({ type: "bumper", x: 36 + i * 60 + rng() * 12, y: y + (i % 2) * 12, w: 16, h: 13 });
      y += 70 + rng() * 18;
    }
  }

  for (let i = 0; i < 8; i++) {
    const t = i / 7;
    const yy = FUNNEL_START + t * (FINISH_Y - FUNNEL_START - 20);
    const halfGap = 90 - t * 55;
    add({ type: "wall", x: TRACK_W / 2 - halfGap - 20, y: yy, w: 40, h: 18, angle: 0.4 });
    add({ type: "wall", x: TRACK_W / 2 + halfGap + 20, y: yy, w: 40, h: 18, angle: -0.4 });
  }

  add({ type: "swing", x: 55, y: FUNNEL_START + 40, w: 14, h: 70, angle: 0.45, side: "left" });
  add({ type: "swing", x: 245, y: FUNNEL_START + 40, w: 14, h: 70, angle: -0.45, side: "right" });

  return { seed, obstacles };
}

function closestOnRect(px: number, py: number, rx: number, ry: number, rw: number, rh: number) {
  const hl = rw / 2, hh = rh / 2;
  const cx = Math.max(rx - hl, Math.min(px, rx + hl));
  const cy = Math.max(ry - hh, Math.min(py, ry + hh));
  return { cx, cy };
}

function collideBallRect(
  b: Ball,
  ox: number, oy: number, ow: number, oh: number,
  bounce = 0.55,
) {
  const { cx, cy } = closestOnRect(b.x, b.y, ox, oy, ow, oh);
  const dx = b.x - cx, dy = b.y - cy;
  const dist = Math.hypot(dx, dy);
  if (dist < 1e-6) {
    const hl = ow / 2, hh = oh / 2;
    const left = b.x - (ox - hl);
    const right = (ox + hl) - b.x;
    const top = b.y - (oy - hh);
    const bottom = (oy + hh) - b.y;
    const m = Math.min(left, right, top, bottom);
    if (m === left) { b.x = ox - hl - b.r; b.vx = -Math.abs(b.vx) * bounce; }
    else if (m === right) { b.x = ox + hl + b.r; b.vx = Math.abs(b.vx) * bounce; }
    else if (m === top) { b.y = oy - hh - b.r; b.vy = -Math.abs(b.vy) * bounce; }
    else { b.y = oy + hh + b.r; b.vy = Math.abs(b.vy) * bounce; }
    return;
  }
  if (dist < b.r) {
    const nx = dx / dist, ny = dy / dist;
    const overlap = b.r - dist;
    b.x += nx * overlap;
    b.y += ny * overlap;
    const vn = b.vx * nx + b.vy * ny;
    if (vn < 0) {
      b.vx -= (1 + bounce) * vn * nx;
      b.vy -= (1 + bounce) * vn * ny;
    }
  }
}

export function stepPhysics(
  balls: Ball[],
  track: Track,
  dt: number,
  time: number,
): { finished: Ball[]; balls: Ball[] } {
  const finished: Ball[] = [];
  const g = 310;
  const wallL = 12, wallR = TRACK_W - 12;
  const maxVy = 360;
  const maxV = 420;

  for (const b of balls) {
    if (b.finished) continue;
    let localG = g;

    for (const o of track.obstacles) {
      if (Math.abs(b.x - o.x) > o.w / 2 + b.r + 24) continue;
      if (Math.abs(b.y - o.y) > o.h / 2 + b.r + 24) continue;

      if (o.type === "gravity") {
        if (Math.abs(b.x - o.x) < o.w / 2 && Math.abs(b.y - o.y) < o.h / 2)
          localG = g * (o.gMult ?? 1);
      } else if (o.type === "boost") {
        if (Math.abs(b.x - o.x) < o.w / 2 && Math.abs(b.y - o.y) < o.h / 2)
          b.vy += (o.force || 2) * 2.2;
      } else if (o.type === "slow") {
        if (Math.abs(b.x - o.x) < o.w / 2 && Math.abs(b.y - o.y) < o.h / 2) {
          b.vx *= 0.9;
          b.vy *= o.force ?? 0.45;
        }
      } else if (o.type === "bumper") {
        const dx = b.x - o.x, dy = b.y - o.y;
        const dist = Math.hypot(dx, dy) || 0.01;
        const minD = b.r + Math.min(o.w, o.h) * 0.55;
        if (dist < minD) {
          const nx = dx / dist, ny = dy / dist;
          const overlap = minD - dist;
          b.x += nx * overlap;
          b.y += ny * overlap;
          const vn = b.vx * nx + b.vy * ny;
          if (vn < 0) {
            b.vx -= 1.8 * vn * nx;
            b.vy -= 1.8 * vn * ny;
          }
          b.vy -= 20;
        }
      } else if (o.type === "gate") {
        const openAmt = (Math.sin(time * (o.period || 2) + (o.phase || 0)) + 1) / 2;
        const gap = 6 + openAmt * 30;
        const half = o.w / 2;
        collideBallRect(b, o.x - half / 2 - gap / 4, o.y, Math.max(8, half - gap / 2), o.h + 4, 0.4);
        collideBallRect(b, o.x + half / 2 + gap / 4, o.y, Math.max(8, half - gap / 2), o.h + 4, 0.4);
      } else if (o.type === "wall") {
        collideBallRect(b, o.x, o.y, o.w, o.h, 0.5);
      } else if (o.type === "flipper") {
        const ang = Math.sin(time * (o.period || 2) + (o.phase || 0)) * 0.5;
        const lx = o.x + Math.cos(Math.PI + ang) * 35;
        const ly = o.y + Math.sin(Math.PI + ang) * 12;
        const rx = o.x + Math.cos(ang) * 35;
        const ry = o.y + Math.sin(ang) * 12;
        collideBallRect(b, lx, ly, 55, 14, 0.65);
        collideBallRect(b, rx, ry, 55, 14, 0.65);
        collideBallRect(b, o.x, o.y, 22, 22, 0.5);
        if (Math.hypot(b.x - lx, b.y - ly) < b.r + 16 || Math.hypot(b.x - rx, b.y - ry) < b.r + 16) {
          b.vy -= 16;
          b.vx += (b.x < o.x ? -1 : 1) * (o.force || 3.5);
        }
      } else if (o.type === "cannon" || o.type === "swing") {
        const pulse = Math.sin(time * (o.period || 1.4) + (o.phase || 0));
        collideBallRect(b, o.x, o.y, Math.max(o.w, 16), Math.max(o.h, 50), 0.45);
        if (pulse > 0.7 && Math.abs(b.x - o.x) < 50 && Math.abs(b.y - o.y) < 40) {
          const dir = o.side === "left" ? 1 : o.side === "right" ? -1 : b.x > o.x ? 1 : -1;
          b.vx += dir * (o.force || 3) * 1.8;
          b.vy += 12;
        }
      }
    }

    if (b.y > FUNNEL_START) {
      const t = Math.min(1, (b.y - FUNNEL_START) / (FINISH_Y - FUNNEL_START));
      const halfGap = 90 - t * 58;
      const leftEdge = TRACK_W / 2 - halfGap;
      const rightEdge = TRACK_W / 2 + halfGap;
      if (b.x - b.r < leftEdge) {
        b.x = leftEdge + b.r;
        b.vx = Math.abs(b.vx) * 0.5;
      }
      if (b.x + b.r > rightEdge) {
        b.x = rightEdge - b.r;
        b.vx = -Math.abs(b.vx) * 0.5;
      }
    }

    b.vy += localG * dt;
    if (b.vy > maxVy) b.vy = maxVy;
    b.vx *= 0.999;
    b.x += b.vx * dt;
    b.y += b.vy * dt;

    if (b.x < wallL + b.r) { b.x = wallL + b.r; b.vx = Math.abs(b.vx) * 0.55; }
    if (b.x > wallR - b.r) { b.x = wallR - b.r; b.vx = -Math.abs(b.vx) * 0.55; }

    const spd = Math.hypot(b.vx, b.vy);
    if (spd > maxV) {
      b.vx *= maxV / spd;
      b.vy *= maxV / spd;
    }

    if (b.y >= FINISH_Y) {
      b.finished = true;
      b.finishTime = time;
      b.y = FINISH_Y;
      b.vx = 0;
      b.vy = 0;
      finished.push(b);
    }
  }

  for (let i = 0; i < balls.length; i++) {
    for (let j = i + 1; j < balls.length; j++) {
      const a = balls[i], b = balls[j];
      if (a.finished && b.finished) continue;
      const dx = b.x - a.x, dy = b.y - a.y;
      const dist = Math.hypot(dx, dy) || 0.01;
      const minD = a.r + b.r;
      if (dist < minD) {
        const nx = dx / dist, ny = dy / dist;
        const push = (minD - dist) * 0.5;
        if (!a.finished) { a.x -= nx * push; a.y -= ny * push; }
        if (!b.finished) { b.x += nx * push; b.y += ny * push; }
        const vn = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
        if (vn > 0) {
          a.vx -= vn * nx * 0.5; a.vy -= vn * ny * 0.5;
          b.vx += vn * nx * 0.5; b.vy += vn * ny * 0.5;
        }
      }
    }
  }
  return { finished, balls };
}
