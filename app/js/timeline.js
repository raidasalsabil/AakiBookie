// Pure helpers for the time-lapse (no DOM imports, so they can be unit-tested).
// strokes = [[ [x, y, t], ... ], ...]  with x,y in 0..1 and t in ms since the level started.

// Re-times the strokes so long pauses (thinking, finger lifted) are trimmed to at most maxGap ms.
export function buildTimeline(strokes, maxGap = 400) {
  const segs = [];
  let comp = 0, prev = null;
  for (const s of strokes || []) {
    if (!s || !s.length) continue;
    const pts = [];
    for (const [x, y, t] of s) {
      if (prev !== null) comp += Math.min(Math.max(t - prev, 0), maxGap);
      prev = t;
      pts.push({ x, y, t: comp });
    }
    segs.push(pts);
  }
  return { segs, duration: comp };
}

// Draws the picture as it looked at time `pos` (compressed ms). `level` is optional: it adds a faint guide.
export function drawFrame(ctx, w, h, tl, pos, level) {
  ctx.fillStyle = '#FFFDF8'; ctx.fillRect(0, 0, w, h);
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  if (level && level.points && level.points.length) {
    const pts = level.closed ? [...level.points, level.points[0]] : level.points;
    ctx.strokeStyle = '#E9E4DB'; ctx.lineWidth = w * 0.012;
    ctx.beginPath();
    pts.forEach(([x, y], i) => (i ? ctx.lineTo(x * w, y * h) : ctx.moveTo(x * w, y * h)));
    ctx.stroke();
    ctx.fillStyle = '#C8C4BC';
    for (const [x, y] of level.points) { ctx.beginPath(); ctx.arc(x * w, y * h, w * 0.018, 0, Math.PI * 2); ctx.fill(); }
  }
  ctx.strokeStyle = '#2F6FDB'; ctx.fillStyle = '#2F6FDB'; ctx.lineWidth = w * 0.014;
  for (const seg of tl.segs) {
    if (!seg.length || seg[0].t > pos) break;
    ctx.beginPath(); ctx.moveTo(seg[0].x * w, seg[0].y * h);
    let drawn = 1;
    for (let i = 1; i < seg.length && seg[i].t <= pos; i++) { ctx.lineTo(seg[i].x * w, seg[i].y * h); drawn++; }
    ctx.stroke();
    if (drawn === 1) { ctx.beginPath(); ctx.arc(seg[0].x * w, seg[0].y * h, w * 0.007, 0, Math.PI * 2); ctx.fill(); }
  }
}

// ---- Freestyle (many kinds of actions) -----------------------------------------------------------------
// ops = [{type:'stroke', pts:[[x,y,t],...]}, {type:'fill', t}, {type:'addLayer', t}, ...] in the order they happened.
// Returns each op with its re-timed moment(s) (long pauses trimmed to maxGap ms) and the total length.
export function buildOpTimeline(ops, maxGap = 400) {
  const items = [];
  let comp = 0, prev = null;
  const step = (raw) => {
    if (prev !== null) comp += Math.min(Math.max(raw - prev, 0), maxGap);
    prev = raw;
    return comp;
  };
  for (const op of ops || []) {
    if (op.type === 'stroke') {
      if (!op.pts || !op.pts.length) continue;
      items.push({ op, ts: op.pts.map((p) => step(p[2])) });
    } else {
      items.push({ op, ts: step(typeof op.t === 'number' ? op.t : (prev ?? 0)) });
    }
  }
  return { items, duration: comp };
}
