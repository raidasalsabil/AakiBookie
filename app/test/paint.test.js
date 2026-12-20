import assert from 'node:assert/strict';
import { mulberry32, hexToRgb, floodMask, dilate, applyMask } from '../js/paint.js';
import { buildOpTimeline } from '../js/timeline.js';

// ---- seeded random: same seed = same numbers (needed so replays match the original)
const a = mulberry32(42), b = mulberry32(42), c = mulberry32(43);
const sa = [a(), a(), a()], sb = [b(), b(), b()], sc = [c(), c(), c()];
assert.deepEqual(sa, sb); assert.notDeepEqual(sa, sc);
assert.ok(sa.every((v) => v >= 0 && v < 1));
assert.deepEqual(hexToRgb('#1C7ED6'), [28, 126, 214]);

// ---- bucket fill on a 10x10 white page with a black vertical line at x=5 (2px thick: x=5,6)
const W = 10, H = 10, img = new Uint8ClampedArray(W * H * 4).fill(255);
for (let y = 0; y < H; y++) for (const x of [5, 6]) { const i = (y * W + x) * 4; img[i] = img[i + 1] = img[i + 2] = 0; }
let mask = floodMask(img, W, H, 2, 3, 40);
let count = mask.reduce((s, v) => s + v, 0);
assert.equal(count, 5 * H, 'fills only the left side of the line');
assert.equal(mask[3 * W + 8], 0, 'does not leak across the line');
// an anti-aliased edge pixel (mid grey) next to the fill is picked up by dilate; the solid line is not
const i = (4 * W + 4) * 4; img[i] = img[i + 1] = img[i + 2] = 150;       // grey fringe at x=4
mask = floodMask(img, W, H, 2, 4, 40);
assert.equal(mask[4 * W + 4], 0, 'grey fringe not matched by strict tolerance');
const grown = dilate(mask, W, H, img, [255, 255, 255], 120);
assert.equal(grown[4 * W + 4], 1, 'fringe is covered after dilate');
assert.equal(grown[4 * W + 5], 0, 'solid black line is NOT overwritten');
// painting
const layer = new Uint8ClampedArray(W * H * 4); applyMask(layer, grown, [10, 20, 30]);
assert.deepEqual([...layer.slice((3 * W + 2) * 4, (3 * W + 2) * 4 + 4)], [10, 20, 30, 255]);
// tapping the line itself fills only the line
const lineMask = floodMask(img, W, H, 5, 0, 40);
assert.equal(lineMask.reduce((s, v) => s + v, 0), 2 * H);
// a full-page fill works and is fast enough
const big = new Uint8ClampedArray(800 * 800 * 4).fill(255);
const t0 = Date.now(); const bm = floodMask(big, 800, 800, 400, 400, 40);
assert.equal(bm.reduce((s, v) => s + v, 0), 800 * 800);
console.log('800x800 full fill took', Date.now() - t0, 'ms');

// ---- time-lapse timeline for freestyle ops
const ops = [
  { type: 'stroke', pts: [[0.1, 0.1, 1000], [0.2, 0.1, 1100]] },
  { type: 'fill', t: 9000 },                                 // 7.9 s later: trimmed to 400 ms
  { type: 'addLayer', t: 9100 },
  { type: 'stroke', pts: [[0.5, 0.5, 9200], [0.6, 0.6, 20000]] },   // 10.8 s inside a stroke: trimmed
];
const tl = buildOpTimeline(ops, 400);
assert.deepEqual(tl.items[0].ts, [0, 100]);
assert.equal(tl.items[1].ts, 500);
assert.equal(tl.items[2].ts, 600);
assert.deepEqual(tl.items[3].ts, [700, 1100]);
assert.equal(tl.duration, 1100);
assert.equal(buildOpTimeline([]).duration, 0);
console.log('Paint + timeline tests passed');
