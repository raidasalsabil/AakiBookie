// Pure geometry + guidance logic (no DOM), so it can be unit-tested. Coordinates are 0..1.
export const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

export function distToSegment(p, a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1];
  const l2 = dx * dx + dy * dy;
  if (l2 === 0) return dist(p, a);
  let t = ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l2;
  t = Math.max(0, Math.min(1, t));
  return dist(p, [a[0] + t * dx, a[1] + t * dy]);
}

// How far from the path -> how strong the correction should be.
export function band(d, tol) {
  if (d <= tol) return 'on';
  if (d <= 2 * tol) return 'soft';
  if (d <= 4 * tol) return 'medium';
  return 'strong';
}

export function direction(from, to) {
  const dx = to[0] - from[0], dy = to[1] - from[1];
  return Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up');
}

export function expandCircle({ cx, cy, r, n = 12, startAngle = -90 }) {
  const pts = [];
  for (let k = 0; k < n; k++) {
    const a = ((startAngle + (k * 360) / n) * Math.PI) / 180;
    pts.push([+(cx + r * Math.cos(a)).toFixed(4), +(cy + r * Math.sin(a)).toFixed(4)]);
  }
  return pts;
}

export class PathGuide {
  constructor(points, { tolerance = 0.07, closed = false } = {}) {
    this.pts = closed ? [...points, points[0]] : [...points];
    this.tol = tolerance;
    this.i = 0;            // index of the target point the child is heading to
    this.samples = 0;
    this.good = 0;
  }
  get remaining() { return this.pts.length - this.i; }
  get done() { return this.i >= this.pts.length; }
  get accuracy() { return this.samples ? this.good / this.samples : 0; }

  // p = [x, y]. Returns what the UI should do.
  update(p) {
    if (this.done) return { mode: 'done', band: 'on', reached: false, done: true };
    const target = this.pts[this.i];
    const dTarget = dist(p, target);
    let mode, ref, b;
    if (this.i === 0) {                       // still searching for the first dot
      mode = 'search'; ref = dTarget;
      b = dTarget <= 3 * this.tol ? 'near' : 'far';
    } else {                                  // following the path from the previous dot
      mode = 'follow'; ref = distToSegment(p, this.pts[this.i - 1], target);
      b = band(ref, this.tol);
      this.samples++;
      if (ref <= this.tol * 1.5) this.good++;
    }
    let reached = false;
    if (dTarget <= this.tol * 1.2) { this.i++; reached = true; }
    return { mode, band: b, reached, done: this.done, dir: direction(p, target), ref };
  }
}
