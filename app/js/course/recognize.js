// Recognises roughly-drawn shapes. Local, instant, no network. Points are [x, y] in 0..1.
// It is deliberately forgiving: it names what it SEES so the tutor can respond to the child's own drawing.
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

export function pathLength(pts) { let L = 0; for (let i = 1; i < pts.length; i++) L += dist(pts[i - 1], pts[i]); return L; }

export function resample(pts, n = 64) {
  const L = pathLength(pts); if (L === 0) return pts.slice();
  const step = L / (n - 1), out = [pts[0]]; let acc = 0, prev = pts[0];
  for (let i = 1; i < pts.length; i++) {
    const cur = pts[i]; let d = dist(prev, cur);
    while (acc + d >= step && d > 0) {
      const t = (step - acc) / d, q = [prev[0] + t * (cur[0] - prev[0]), prev[1] + t * (cur[1] - prev[1])];
      out.push(q); prev = q; d = dist(prev, cur); acc = 0;
    }
    acc += d; prev = cur;
  }
  while (out.length < n) out.push(pts[pts.length - 1]);
  return out.slice(0, n);
}

// Moving average: removes finger jitter so shaky outlines are measured by their overall shape.
function smooth(pts, k = 3) {
  return pts.map((_, i) => {
    let sx = 0, sy = 0, n = 0;
    for (let j = Math.max(0, i - k); j <= Math.min(pts.length - 1, i + k); j++) { sx += pts[j][0]; sy += pts[j][1]; n++; }
    return [sx / n, sy / n];
  });
}
function segDist(p, a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy;
  if (l2 === 0) return dist(p, a);
  const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l2));
  return dist(p, [a[0] + t * dx, a[1] + t * dy]);
}
function dpOpen(pts, eps) {                                       // Douglas–Peucker on an open polyline
  if (pts.length < 3) return pts.slice();
  const a = pts[0], b = pts[pts.length - 1];
  let idx = -1, max = 0;
  for (let i = 1; i < pts.length - 1; i++) { const d = segDist(pts[i], a, b); if (d > max) { max = d; idx = i; } }
  if (max <= eps) return [a, b];
  return dpOpen(pts.slice(0, idx + 1), eps).slice(0, -1).concat(dpOpen(pts.slice(idx), eps));
}
function cornersOfClosed(pts, eps) {                              // corners of a closed outline
  let far = 0, m = 0;
  for (let i = 1; i < pts.length; i++) { const d = dist(pts[0], pts[i]); if (d > far) { far = d; m = i; } }
  const A = dpOpen(pts.slice(0, m + 1), eps), B = dpOpen(pts.slice(m).concat([pts[0]]), eps);
  const v = A.concat(B.slice(1, -1));                             // closed vertex ring (no repeated end point)
  const per = pathLength(pts.concat([pts[0]]));
  for (let again = true; again && v.length > 3;) {                // drop vertices that are not real corners
    again = false;
    for (let i = 0; i < v.length && v.length > 3; i++) {
      const p = v[(i + v.length - 1) % v.length], c = v[i], n = v[(i + 1) % v.length];
      const ux = c[0] - p[0], uy = c[1] - p[1], vx = n[0] - c[0], vy = n[1] - c[1];
      const turn = Math.abs(Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy));
      if (turn < 0.5 || dist(p, c) < 0.07 * per) { v.splice(i, 1); again = true; break; }
    }
  }
  return v.length;
}
function area(pts) { let s = 0; for (let i = 0; i < pts.length; i++) { const p = pts[i], q = pts[(i + 1) % pts.length]; s += p[0] * q[1] - q[0] * p[1]; } return Math.abs(s) / 2; }

// Sharp turns and direction changes along an open stroke. A corner may be spread over a few samples,
// so turning is added up over a short window.
function turns(pts) {
  const r = resample(pts, 48), ang = [];
  for (let i = 2; i < r.length; i++) {
    const ux = r[i - 1][0] - r[i - 2][0], uy = r[i - 1][1] - r[i - 2][1], vx = r[i][0] - r[i - 1][0], vy = r[i][1] - r[i - 1][1];
    ang.push(Math.hypot(ux, uy) && Math.hypot(vx, vy) ? Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy) : 0);
  }
  let sharp = 0, flips = 0, lastSign = 0;
  for (let i = 0; i < ang.length;) {
    const w = (ang[i] || 0) + (ang[i + 1] || 0) + (ang[i + 2] || 0);
    if (Math.abs(w) > 1.7) { sharp++; i += 3; continue; }
    if (Math.abs(ang[i]) > 0.12) { const sg = Math.sign(ang[i]); if (lastSign && sg !== lastSign) flips++; lastSign = sg; }
    i++;
  }
  return { sharp, flips };
}

export function recognize(points) {
  const pts = points.map((p) => [p[0], p[1]]);
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
  const bbox = { x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys) };
  bbox.w = bbox.x1 - bbox.x0; bbox.h = bbox.y1 - bbox.y0;
  const center = [(bbox.x0 + bbox.x1) / 2, (bbox.y0 + bbox.y1) / 2];
  const L = pathLength(pts), diag = Math.hypot(bbox.w, bbox.h);
  const base = { center, bbox, length: L, start: pts[0], end: pts[pts.length - 1] };
  if (L < 0.035 || diag < 0.025) return { ...base, shape: 'dot' };

  const r = smooth(resample(pts, 64)), Ls = pathLength(r), gap = dist(pts[0], pts[pts.length - 1]);
  const closed = Ls > 0.2 && gap < Math.max(0.05, 0.2 * Ls);
  if (!closed) {
    if (gap / Ls > 0.9) {
      const ang = Math.abs(Math.atan2(bbox.h, bbox.w)) * (180 / Math.PI);
      return { ...base, shape: 'line', orientation: ang < 25 ? 'horizontal' : ang > 65 ? 'vertical' : 'diagonal' };
    }
    const { sharp, flips } = turns(pts);
    if (sharp >= 8) return { ...base, shape: 'scribble' };
    if (sharp >= 2) return { ...base, shape: 'zigzag' };
    if (flips >= 2 && bbox.w > bbox.h * 1.2) return { ...base, shape: 'wave' };
    return { ...base, shape: 'curve' };
  }
  const poly = r.slice(0, -1);
  const per = Ls + dist(r[0], r[r.length - 1]), A = area(poly), circularity = (4 * Math.PI * A) / (per * per);
  const aspect = Math.min(bbox.w, bbox.h) / Math.max(bbox.w, bbox.h);
  const corners = cornersOfClosed(r, 0.075 * diag);
  const metrics = { circularity: +circularity.toFixed(2), corners, aspect: +aspect.toFixed(2) };
  if (circularity > 0.8 && corners >= 5) return { ...base, ...metrics, shape: aspect > 0.78 ? 'circle' : 'oval' };
  if (corners === 3) return { ...base, ...metrics, shape: 'triangle' };
  if (corners === 4) return { ...base, ...metrics, shape: aspect > 0.8 ? 'square' : 'rectangle' };
  if (circularity > 0.72) return { ...base, ...metrics, shape: aspect > 0.78 ? 'circle' : 'oval' };
  return { ...base, ...metrics, shape: 'blob' };
}

// Where is it on the page? → words the tutor can say ("at the top", "in the middle", "on the left").
export function describePosition([x, y]) {
  const h = x < 0.34 ? 'left' : x > 0.66 ? 'right' : 'middle';
  const v = y < 0.34 ? 'top' : y > 0.66 ? 'bottom' : 'middle';
  let phrase;
  if (h === 'middle' && v === 'middle') phrase = 'in the middle';
  else if (h === 'middle') phrase = `at the ${v}`;
  else if (v === 'middle') phrase = `on the ${h}`;
  else phrase = `at the ${v} ${h}`;
  return { h, v, phrase };
}

// Shapes that count as another shape when a lesson asks for it ("a square" accepts a rectangle).
export const SHAPE_ALIASES = {
  square: ['square', 'rectangle'], rectangle: ['rectangle', 'square'], triangle: ['triangle'],
  circle: ['circle', 'oval'], oval: ['oval', 'circle'], line: ['line'], wave: ['wave', 'curve'],
};
export const matchesShape = (expected, got) => (SHAPE_ALIASES[expected] || [expected]).includes(got);
