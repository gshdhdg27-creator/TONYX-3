/**
 * Race physics — ordered obstacle rows, funnel finish, deterministic seed.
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

export const TRACK_W = 300;
export const TRACK_H = 1750;
export const BALL_R = 11;
export const FINISH_Y = 1520;
export const COLLECT_Y = 1680;
export const TOTAL_BALLS = 30;
export const FIXED_DT = 1 / 60;

export type ObstacleType =
  | "boost" | "slow" | "gravity" | "bumper" | "swing" | "gate" | "cannon" | "flipper" | "platform" | "wall";

export type Obstacle = {
  id: string; type: ObstacleType; x: number; y: number; w: number; h: number;
  angle?: number; speed?: number; phase?: number; force?: number;
  gMult?: number; period?: number; side?: "left" | "right"; dir?: number;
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
  for (const p of players) {
    if ((counts[p.id] ?? 0) === 0 && players.length <= 4) {
      const largest = Object.entries(counts).sort((a, b) => b[1] - a[1])[0];
      if (largest && largest[1] > 1) { counts[largest[0]] -= 1; counts[p.id] = 1; }
    }
  }
  let split: { a: string; b: string } | null = null;
  if (players.length === 2) {
    const [p0, p1] = players;
    const e0 = (p0.stake / totalStake) * TOTAL_BALLS;
    if (Math.abs(e0 - Math.round(e0)) > 0.12) {
      const richer = counts[p0.id] >= counts[p1.id] ? p0.id : p1.id;
      const poorer = richer === p0.id ? p1.id : p0.id;
      if (counts[richer] > 1) { counts[richer] -= 1; split = { a: richer, b: poorer }; }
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
        x: TRACK_W / 2 + (rng() - 0.5) * 100, y: 18 + rng() * 40,
        vx: (rng() - 0.5) * 50, vy: 40 + rng() * 40,
        finished: false, finishTime: 0, r: BALL_R, isSplit: false,
      });
    }
  }
  if (split) {
    balls.push({
      id: `b${bi++}`, playerId: split.a,
      owners: [{ playerId: split.a, share: 0.5 }, { playerId: split.b, share: 0.5 }],
      color: colorMap[split.a], color2: colorMap[split.b],
      x: TRACK_W / 2 + (rng() - 0.5) * 40, y: 22 + rng() * 30,
      vx: (rng() - 0.5) * 40, vy: 45 + rng() * 35,
      finished: false, finishTime: 0, r: BALL_R, isSplit: true,
    });
  }
  while (balls.length > TOTAL_BALLS) balls.pop();
  while (balls.length < TOTAL_BALLS && players.length > 0) {
    const p = players[balls.length % players.length];
    balls.push({
      id: `b${bi++}`, playerId: p.id, owners: [{ playerId: p.id, share: 1 }],
      color: colorMap[p.id],
      x: TRACK_W / 2 + (rng() - 0.5) * 80, y: 20 + rng() * 35,
      vx: (rng() - 0.5) * 40, vy: 40 + rng() * 40,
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

  // Section 1: bumper row
  {
    const y = 160 + rng() * 30;
    const n = 4 + Math.floor(rng() * 3);
    for (let i = 0; i < n; i++) {
      add({ type: "bumper", x: 22 + i * ((TRACK_W - 50) / Math.max(1, n - 1)), y: y + (i % 2) * 14, w: 16 + rng() * 8, h: 14 + rng() * 6 });
    }
  }
  // Section 2: gates or flippers
  {
    const y = 280 + rng() * 40;
    if (rng() < 0.55) {
      add({ type: "gate", x: TRACK_W / 2, y, w: 36 + rng() * 40, h: 16, period: 1.5 + rng() * 1.4, phase: rng() * Math.PI * 2 });
    } else {
      add({ type: "flipper", x: TRACK_W / 2, y: y + 6, w: 70, h: 14, period: 1.6 + rng() * 1.2, phase: rng() * Math.PI * 2, force: 3.2 });
    }
  }
  // Section 3: angled walls
  {
    const y = 400 + rng() * 30;
    add({ type: "wall", x: 12, y, w: 70 + rng() * 40, h: 12, angle: 0.35 + rng() * 0.25 });
    add({ type: "wall", x: TRACK_W - 90 - rng() * 30, y: y + 40, w: 70 + rng() * 40, h: 12, angle: -(0.35 + rng() * 0.25) });
  }
  // Section 4: boost/slow
  {
    const y = 520 + rng() * 30;
    if (rng() < 0.5) add({ type: "boost", x: 40 + rng() * 40, y, w: 70 + rng() * 40, h: 28, force: 2.4 + rng() });
    else add({ type: "slow", x: 50 + rng() * 40, y, w: 60 + rng() * 50, h: 24, force: 0.42 });
  }
  // Section 5: moving platforms
  {
    const y = 620 + rng() * 25;
    const n = 2 + Math.floor(rng() * 2);
    for (let i = 0; i < n; i++) {
      add({ type: "platform", x: 30 + i * 90 + rng() * 20, y: y + i * 55, w: 55 + rng() * 25, h: 12, speed: 0.9 + rng() * 1.2, phase: rng() * Math.PI * 2, dir: rng() < 0.5 ? 1 : -1 });
    }
  }
  // Section 6: gravity zones
  {
    const y = 780 + rng() * 30;
    const variants = [1.6, 1.0, 0.45];
    for (let i = variants.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [variants[i], variants[j]] = [variants[j], variants[i]]; }
    const w = (TRACK_W - 28) / 3;
    for (let i = 0; i < 3; i++) add({ type: "gravity", x: 14 + i * w, y, w: w - 4, h: 50 + rng() * 20, gMult: variants[i] });
  }
  // Section 7: cannons + bumpers
  {
    const y = 900 + rng() * 25;
    add({ type: "cannon", x: 8, y, w: 18, h: 22, force: 3.2 + rng(), period: 1.0 + rng() * 1.1, phase: rng() * Math.PI * 2, side: "left" });
    add({ type: "cannon", x: TRACK_W - 26, y: y + 70, w: 18, h: 22, force: -(3.2 + rng()), period: 1.1 + rng(), phase: rng() * Math.PI * 2, side: "right" });
    for (let i = 0; i < 3; i++) add({ type: "bumper", x: 40 + rng() * (TRACK_W - 80), y: y + 30 + i * 28, w: 14 + rng() * 10, h: 14 + rng() * 8 });
  }
  // Section 8: swing / gate
  {
    const y = 1080 + rng() * 30;
    if (rng() < 0.5) add({ type: "swing", x: TRACK_W / 2 + (rng() - 0.5) * 30, y, w: 80 + rng() * 40, h: 12, angle: (rng() - 0.5) * 0.6, speed: 1.1 + rng() * 1.2, phase: rng() * Math.PI * 2 });
    else add({ type: "gate", x: TRACK_W / 2, y, w: 30 + rng() * 35, h: 14, period: 1.4 + rng() * 1.2, phase: rng() * Math.PI * 2 });
  }
  // Section 9: more platforms
  {
    const y = 1220 + rng() * 20;
    add({ type: "platform", x: 40 + rng() * 30, y, w: 70 + rng() * 30, h: 12, speed: 1.0 + rng(), phase: rng() * Math.PI * 2, dir: 1 });
    add({ type: "platform", x: 150 + rng() * 30, y: y + 50, w: 60 + rng() * 25, h: 12, speed: 1.1 + rng(), phase: rng() * Math.PI * 2, dir: -1 });
  }
  // Pre-finish V barriers
  {
    const vy = FINISH_Y - 140;
    add({ type: "swing", x: TRACK_W * 0.30, y: vy, w: 95, h: 14, angle: 0.55, speed: 0.25, phase: 0 });
    add({ type: "swing", x: TRACK_W * 0.70, y: vy, w: 95, h: 14, angle: -0.55, speed: 0.25, phase: Math.PI });
  }
  return { seed, obstacles };
}

function circleRect(bx: number, by: number, br: number, rx: number, ry: number, rw: number, rh: number) {
  const cx = Math.max(rx, Math.min(bx, rx + rw));
  const cy = Math.max(ry, Math.min(by, ry + rh));
  return (bx - cx) ** 2 + (by - cy) ** 2 < br * br;
}

function funnelWalls(y: number): { leftX: number; rightX: number } | null {
  if (y < FINISH_Y - 80) return null;
  if (y < FINISH_Y) {
    const t = (y - (FINISH_Y - 80)) / 80;
    const half = 140 - t * 110;
    return { leftX: TRACK_W / 2 - half, rightX: TRACK_W / 2 + half };
  }
  if (y < FINISH_Y + 70) return { leftX: TRACK_W / 2 - 28, rightX: TRACK_W / 2 + 28 };
  if (y < COLLECT_Y) {
    const t = (y - (FINISH_Y + 70)) / (COLLECT_Y - FINISH_Y - 70);
    const half = 28 + t * 110;
    return { leftX: TRACK_W / 2 - half, rightX: TRACK_W / 2 + half };
  }
  return { leftX: 20, rightX: TRACK_W - 20 };
}

export function stepPhysics(
  balls: Ball[],
  obstacles: Obstacle[],
  time: number,
  dt: number,
): { balls: Ball[]; firstFinishId: string | null; firstBall: Ball | null } {
  const g = 520;
  let firstFinishId: string | null = null;
  let firstBall: Ball | null = null;

  for (const b of balls) {
    if (b.finished && b.y >= COLLECT_Y - 4) {
      b.vx *= 0.85; b.vy = 0; b.y = Math.min(b.y, COLLECT_Y - 2); continue;
    }
    let localG = g;
    for (const o of obstacles) {
      let ox = o.x, oy = o.y;
      if (o.type === "platform") {
        ox = o.x + Math.sin(time * (o.speed ?? 1) + (o.phase ?? 0)) * 40 * (o.dir ?? 1);
      }
      if (o.type === "gravity") {
        if (b.x > o.x && b.x < o.x + o.w && b.y > o.y && b.y < o.y + o.h) localG = g * (o.gMult ?? 1);
      }
      if (o.type === "boost" && circleRect(b.x, b.y, b.r, o.x, o.y, o.w, o.h)) b.vy += (o.force ?? 2) * 55 * dt;
      if (o.type === "slow" && circleRect(b.x, b.y, b.r, o.x, o.y, o.w, o.h)) { b.vx *= 0.92; b.vy *= o.force ?? 0.5; }
      if (o.type === "bumper" || o.type === "platform") {
        const cx = ox + o.w / 2, cy = oy + o.h / 2;
        const dx = b.x - cx, dy = b.y - cy;
        const dist = Math.hypot(dx, dy) || 0.01;
        const minD = b.r + Math.max(o.w, o.h) * 0.45;
        if (dist < minD) {
          const nx = dx / dist, ny = dy / dist;
          const overlap = minD - dist;
          b.x += nx * overlap; b.y += ny * overlap;
          const dot = b.vx * nx + b.vy * ny;
          if (dot < 0) { b.vx -= 1.8 * dot * nx; b.vy -= 1.8 * dot * ny; }
          if (o.type === "platform") b.vx += Math.cos(time * (o.speed ?? 1) + (o.phase ?? 0)) * 30 * dt * (o.dir ?? 1);
        }
      }
      if (o.type === "wall") {
        const ang = o.angle ?? 0, hw = o.w / 2;
        const cos = Math.cos(ang), sin = Math.sin(ang);
        const x1 = o.x - cos * hw, y1 = o.y - sin * hw;
        const x2 = o.x + cos * hw, y2 = o.y + sin * hw;
        const dx = x2 - x1, dy = y2 - y1;
        const len2 = dx * dx + dy * dy || 1;
        let t = ((b.x - x1) * dx + (b.y - y1) * dy) / len2;
        t = Math.max(0, Math.min(1, t));
        const px = x1 + t * dx, py = y1 + t * dy;
        const dist = Math.hypot(b.x - px, b.y - py);
        if (dist < b.r + 5) {
          const nx = (b.x - px) / (dist || 1), ny = (b.y - py) / (dist || 1);
          b.x = px + nx * (b.r + 5); b.y = py + ny * (b.r + 5);
          const dot = b.vx * nx + b.vy * ny;
          if (dot < 0) { b.vx -= 1.6 * dot * nx; b.vy -= 1.6 * dot * ny; }
        }
      }
      if (o.type === "cannon") {
        const period = o.period ?? 1.4;
        const t = (time + (o.phase ?? 0)) % period;
        if (t < 0.14 && Math.abs(b.y - (o.y + o.h / 2)) < 48 && Math.abs(b.x - (o.x + o.w / 2)) < 100)
          b.vx += (o.force ?? 2) * 50 * dt;
      }
      if (o.type === "gate") {
        const period = o.period ?? 2;
        const openAmount = (Math.sin(time * ((Math.PI * 2) / period) + (o.phase ?? 0)) + 1) / 2;
        const gap = 26 + openAmount * (o.w ?? 48);
        const leftX = TRACK_W / 2 - gap / 2 - 78;
        const rightX = TRACK_W / 2 + gap / 2;
        if (circleRect(b.x, b.y, b.r, leftX, o.y, 78, o.h + 4)) { b.vy = -Math.abs(b.vy) * 0.4; b.y = o.y - b.r - 1; }
        if (circleRect(b.x, b.y, b.r, rightX, o.y, 78, o.h + 4)) { b.vy = -Math.abs(b.vy) * 0.4; b.y = o.y - b.r - 1; }
      }
      if (o.type === "swing") {
        const ang = (o.angle ?? 0) + Math.sin(time * (o.speed ?? 1.4) + (o.phase ?? 0)) * 0.9;
        const hw = (o.w ?? 100) / 2;
        const cos = Math.cos(ang), sin = Math.sin(ang);
        const x1 = o.x - cos * hw, y1 = o.y - sin * hw;
        const x2 = o.x + cos * hw, y2 = o.y + sin * hw;
        const dx = x2 - x1, dy = y2 - y1;
        const len2 = dx * dx + dy * dy || 1;
        let t = ((b.x - x1) * dx + (b.y - y1) * dy) / len2;
        t = Math.max(0, Math.min(1, t));
        const cx = x1 + t * dx, cy = y1 + t * dy;
        const dist = Math.hypot(b.x - cx, b.y - cy);
        if (dist < b.r + 6) {
          const nx = (b.x - cx) / (dist || 1), ny = (b.y - cy) / (dist || 1);
          b.x = cx + nx * (b.r + 6); b.y = cy + ny * (b.r + 6);
          const dot = b.vx * nx + b.vy * ny;
          if (dot < 0) { b.vx -= 1.55 * dot * nx; b.vy -= 1.55 * dot * ny; }
        }
      }
      if (o.type === "flipper") {
        const period = o.period ?? 2;
        const open = (Math.sin(time * ((Math.PI * 2) / period) + (o.phase ?? 0)) + 1) / 2;
        const armLen = 55;
        const gap = 18 + open * 52;
        const lx = TRACK_W / 2 - gap / 2 - armLen;
        const rx = TRACK_W / 2 + gap / 2;
        if (circleRect(b.x, b.y, b.r, lx, o.y, armLen, 14)) { b.vy = -Math.abs(b.vy) * 0.35 - (o.force ?? 2); b.vx -= 50 * dt; b.y = o.y - b.r - 1; }
        if (circleRect(b.x, b.y, b.r, rx, o.y, armLen, 14)) { b.vy = -Math.abs(b.vy) * 0.35 - (o.force ?? 2); b.vx += 50 * dt; b.y = o.y - b.r - 1; }
      }
    }
    const fw = funnelWalls(b.y);
    if (fw) {
      if (b.x - b.r < fw.leftX) { b.x = fw.leftX + b.r; b.vx = Math.abs(b.vx) * 0.55; }
      if (b.x + b.r > fw.rightX) { b.x = fw.rightX - b.r; b.vx = -Math.abs(b.vx) * 0.55; }
    }
    b.vy += localG * dt;
    if (b.vy > 720) b.vy = 720;
    b.vx *= 0.998; b.vy *= 0.998;
    b.x += b.vx * dt; b.y += b.vy * dt;
    if (b.y < FINISH_Y - 80) {
      if (b.x < b.r + 10) { b.x = b.r + 10; b.vx = Math.abs(b.vx) * 0.6; }
      if (b.x > TRACK_W - b.r - 10) { b.x = TRACK_W - b.r - 10; b.vx = -Math.abs(b.vx) * 0.6; }
    }
    if (!b.finished && b.y >= FINISH_Y) {
      b.finished = true; b.finishTime = time;
      if (!firstFinishId) { firstFinishId = b.playerId; firstBall = b; }
    }
    if (b.y > COLLECT_Y - 2) { b.y = COLLECT_Y - 2; b.vy = 0; b.vx *= 0.7; }
  }
  for (let i = 0; i < balls.length; i++) {
    for (let j = i + 1; j < balls.length; j++) {
      const a = balls[i], b = balls[j];
      const dx = b.x - a.x, dy = b.y - a.y;
      const dist = Math.hypot(dx, dy) || 0.01;
      const minD = a.r + b.r;
      if (dist < minD) {
        const nx = dx / dist, ny = dy / dist;
        const overlap = (minD - dist) / 2;
        a.x -= nx * overlap; a.y -= ny * overlap;
        b.x += nx * overlap; b.y += ny * overlap;
        const impact = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
        if (impact > 0) {
          a.vx -= impact * nx * 0.5; a.vy -= impact * ny * 0.5;
          b.vx += impact * nx * 0.5; b.vy += impact * ny * 0.5;
        }
      }
    }
  }
  return { balls, firstFinishId, firstBall };
}
