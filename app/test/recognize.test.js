import assert from 'node:assert/strict';
import { recognize, describePosition, matchesShape } from '../js/course/recognize.js';

// Seeded jitter so the "hand-drawn" shapes are wobbly but the test is repeatable.
let seed = 11; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const wob = (p, a) => [p[0] + (rnd() - 0.5) * a * 2, p[1] + (rnd() - 0.5) * a * 2];
const lerp = (a, b, n) => Array.from({ length: n }, (_, i) => [a[0] + ((b[0] - a[0]) * i) / n, a[1] + ((b[1] - a[1]) * i) / n]);
const path = (c, a, n = 18) => c.flatMap((p, i) => lerp(p, c[(i + 1) % c.length], n)).map((p) => wob(p, a));
const circle = (cx, cy, rx, ry, a, n = 60) => Array.from({ length: n + 1 }, (_, i) => wob([cx + rx * Math.cos((i / n) * 2 * Math.PI), cy + ry * Math.sin((i / n) * 2 * Math.PI)], a));
const make = {
  circle: (a) => { const r = 0.1 + rnd() * 0.12; return circle(0.5, 0.5, r, r, a); },
  oval: (a) => { const rx = 0.12 + rnd() * 0.1; return circle(0.5, 0.5, rx, rx * (0.4 + rnd() * 0.25), a); },
  square: (a) => { const s = 0.12 + rnd() * 0.2; return path([[0.2, 0.2], [0.2 + s, 0.2], [0.2 + s, 0.2 + s], [0.2, 0.2 + s]], a); },
  rectangle: (a) => { const w = 0.25 + rnd() * 0.25, h = w * (0.35 + rnd() * 0.3); return path([[0.2, 0.3], [0.2 + w, 0.3], [0.2 + w, 0.3 + h], [0.2, 0.3 + h]], a); },
  triangle: (a) => { const w = 0.2 + rnd() * 0.2; return path([[0.5, 0.2], [0.5 + w, 0.2 + w * 1.6], [0.5 - w, 0.2 + w * 1.6]], a); },
};
// How often is each shape recognised with a normally shaky hand? (A wrong guess is harmless: the tutor says
// what it sees in a friendly way, so the bar is "mostly right".)
const MIN = { circle: 0.9, oval: 0.85, square: 0.9, rectangle: 0.85, triangle: 0.95 };
for (const [name, fn] of Object.entries(make)) {
  let ok = 0; const N = 150;
  for (let i = 0; i < N; i++) if (recognize(fn(0.01)).shape === name) ok++;
  console.log(`  ${name.padEnd(9)} ${(100 * ok / N).toFixed(0)}% recognised`);
  assert.ok(ok / N >= MIN[name], `${name} recognised only ${(100 * ok / N).toFixed(0)}% (need ${100 * MIN[name]}%)`);
}
assert.equal(recognize(lerp([0.1, 0.5], [0.8, 0.52], 40).map((p) => wob(p, 0.004))).shape, 'line');
assert.equal(recognize([[0.1, 0.5], [0.2, 0.3], [0.3, 0.5], [0.4, 0.3], [0.5, 0.5], [0.6, 0.3]].flatMap((p, i, a) => (i ? lerp(a[i - 1], p, 8) : [])).map((p) => wob(p, 0.004))).shape, 'zigzag');
assert.equal(recognize(Array.from({ length: 70 }, (_, i) => [0.1 + i * 0.01, 0.5 + 0.06 * Math.sin(i / 6)])).shape, 'wave');   // a river!
assert.equal(recognize([[0.5, 0.5], [0.501, 0.5]]).shape, 'dot');
assert.equal(recognize(lerp([0.5, 0.1], [0.5, 0.8], 30)).orientation, 'vertical');
assert.equal(recognize(lerp([0.1, 0.8], [0.7, 0.1], 30)).orientation, 'diagonal');
assert.ok(matchesShape('square', 'rectangle')); assert.ok(matchesShape('rectangle', 'square')); assert.ok(!matchesShape('triangle', 'circle'));
assert.equal(describePosition([0.5, 0.15]).phrase, 'at the top');
assert.equal(describePosition([0.5, 0.5]).phrase, 'in the middle');
assert.equal(describePosition([0.1, 0.5]).phrase, 'on the left');
assert.equal(describePosition([0.85, 0.85]).phrase, 'at the bottom right');
console.log('Shape recognition tests passed');
