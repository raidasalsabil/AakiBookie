// Decides where a new object goes: where the child said ("here", "on the left", "in the sky", "near the house"),
// or somewhere sensible for that kind of object, without landing on top of other things.
import { ELEMENTS } from './elements.js';
import { RIVER } from './backdrop.js';
import { mulberry32 } from '../paint.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const H = { left: [0.12, 0.36], middle: [0.38, 0.62], right: [0.64, 0.88] };
const V = { top: [0.12, 0.34], middle: [0.4, 0.62], bottom: [0.7, 0.9] };
const round = (n) => Math.round(n * 1000) / 1000;
const boxFor = (zone, scene) => {
  if (zone === 'sky') return { x: [0.1, 0.9], y: [0.1, 0.3] };
  if (zone === 'water') { const m = (RIVER.y0 + RIVER.y1) / 2; return { x: [0.14, 0.86], y: [m - 0.02, m + 0.03] }; }
  return { x: [0.1, 0.9], y: scene.hasRiver ? [0.56, 0.66] : [0.6, 0.88] };
};

// scene = { elements:[{kind,x,y,s}], hasRiver, lastTouch:[x,y]|null }
// → { x, y }  or  { need: 'water' } when something that lives on water has no water to live on.
export function resolvePosition(kind, place, scene, nth = 0) {
  const def = ELEMENTS[kind]; place = place || {};
  if (place.ref === 'here' && scene.lastTouch) return { x: round(clamp(scene.lastTouch[0], 0.05, 0.95)), y: round(clamp(scene.lastTouch[1], 0.05, 0.95)) };
  const zone = place.zone || def.zone;
  if (zone === 'water' && !scene.hasRiver) {
    const pond = [...scene.elements].reverse().find((e) => e.kind === 'pond');
    if (pond) return { x: round(pond.x + (nth % 2 ? 0.05 : -0.05)), y: round(pond.y) };
    return { need: 'water' };
  }
  if (place.near) {
    const ref = [...scene.elements].reverse().find((e) => e.kind === place.near);
    if (ref) {
      const dx = (ELEMENTS[ref.kind].size * (ref.s || 1) * 0.5 + def.size * 0.5 + 0.03) * (nth % 2 ? -1 : 1);
      return { x: round(clamp(ref.x + dx, 0.06, 0.94)), y: round(clamp(ref.y, 0.06, 0.94)) };
    }
  }
  const box = boxFor(zone, scene);
  const xr = place.h ? H[place.h] : box.x, yr = place.v && !place.zone ? V[place.v] : box.y;
  const rng = mulberry32(1000 + scene.elements.length * 31 + nth * 7 + kind.length);
  let last = null;
  for (let i = 0; i < 30; i++) {
    const x = xr[0] + rng() * (xr[1] - xr[0]), y = yr[0] + rng() * (yr[1] - yr[0]);
    last = { x: round(x), y: round(y) };
    const free = scene.elements.every((e) => Math.hypot(e.x - x, e.y - y) > (ELEMENTS[e.kind].size * (e.s || 1) + def.size) * 0.38);
    if (free) return last;
  }
  return last;
}
