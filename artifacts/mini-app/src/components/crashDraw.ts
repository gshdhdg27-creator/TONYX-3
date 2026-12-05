/** Crash canvas draw helpers */
export function drawRocket(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  angle: number,
  thrust: boolean,
  img: HTMLImageElement | null,
  alpha = 1,
) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(x, y);
  ctx.rotate(angle);
  const w = 88;
  const h = 88;
  if (img && img.complete && img.naturalWidth > 0) {
    ctx.drawImage(img, -w / 2, -h / 2, w, h);
  } else {
    ctx.fillStyle = "#e2e8f0";
    ctx.beginPath();
    ctx.moveTo(0, -28);
    ctx.lineTo(18, 24);
    ctx.lineTo(-18, 24);
    ctx.closePath();
    ctx.fill();
  }
  if (thrust) {
    ctx.fillStyle = "rgba(251,146,60,0.9)";
    ctx.beginPath();
    ctx.moveTo(-10, 24);
    ctx.lineTo(0, 44 + Math.random() * 8);
    ctx.lineTo(10, 24);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

export function drawExplosion(ctx: CanvasRenderingContext2D, x: number, y: number, t: number) {
  const r = 20 + t * 40;
  const g = ctx.createRadialGradient(x, y, 2, x, y, r);
  g.addColorStop(0, "rgba(255,255,255,0.9)");
  g.addColorStop(0.4, "rgba(251,146,60,0.7)");
  g.addColorStop(1, "rgba(239,68,68,0)");
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = `rgba(248,113,113,${Math.max(0, 0.8 - t)})`;
  ctx.beginPath();
  ctx.arc(x, y, 6 + t * 10, 0, Math.PI * 2);
  ctx.fill();
}
