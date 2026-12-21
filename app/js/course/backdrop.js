// The flat-colour scenery behind everything (sky, hills, ground, river). Flat colours on purpose:
// the bucket can recolour any area with one tap, and the picture stays easy to read.
export const HORIZON = 0.56;
export const RIVER = { y0: 0.74, y1: 0.9 };            // the river band, as fractions of the canvas height

export function drawBackdrop(ctx, N, b) {
  if (!b) return;
  ctx.save();
  ctx.fillStyle = b.sky || '#9ED8FF'; ctx.fillRect(0, 0, N, N * HORIZON);
  if (b.hills) {                                         // distant hills
    ctx.fillStyle = b.hills; ctx.beginPath(); ctx.moveTo(0, N * HORIZON);
    ctx.lineTo(0, N * 0.47); ctx.quadraticCurveTo(N * 0.18, N * 0.4, N * 0.36, N * 0.48);
    ctx.quadraticCurveTo(N * 0.56, N * 0.38, N * 0.78, N * 0.47); ctx.quadraticCurveTo(N * 0.9, N * 0.43, N, N * 0.48);
    ctx.lineTo(N, N * HORIZON); ctx.closePath(); ctx.fill();
  }
  ctx.fillStyle = b.ground || '#A5D96A'; ctx.fillRect(0, N * HORIZON, N, N * (1 - HORIZON));
  if (b.river) {                                          // a gentle S-shaped river across the bottom
    ctx.fillStyle = b.river; ctx.beginPath();
    ctx.moveTo(0, N * RIVER.y0); ctx.bezierCurveTo(N * 0.3, N * (RIVER.y0 - 0.06), N * 0.6, N * (RIVER.y0 + 0.06), N, N * (RIVER.y0 - 0.02));
    ctx.lineTo(N, N * (RIVER.y1 - 0.02)); ctx.bezierCurveTo(N * 0.6, N * (RIVER.y1 + 0.06), N * 0.3, N * (RIVER.y1 - 0.06), 0, N * RIVER.y1);
    ctx.closePath(); ctx.fill();
  }
  ctx.restore();
}
