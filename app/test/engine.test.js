import assert from 'node:assert/strict';
import { PathGuide, distToSegment, band, direction, expandCircle } from '../js/engine.js';
import { classify } from '../js/voice.js';

assert.equal(distToSegment([0.5, 0.5], [0, 0.5], [1, 0.5]), 0);
assert.ok(Math.abs(distToSegment([0.5, 0.8], [0, 0.5], [1, 0.5]) - 0.3) < 1e-9);
assert.equal(band(0.05, 0.07), 'on'); assert.equal(band(0.1, 0.07), 'soft');
assert.equal(band(0.2, 0.07), 'medium'); assert.equal(band(0.5, 0.07), 'strong');
assert.equal(direction([0.5, 0.5], [0.9, 0.5]), 'right'); assert.equal(direction([0.5, 0.5], [0.5, 0.1]), 'up');

// Straight line: far away = search mode, then reach every dot in order.
const g = new PathGuide([[0.15, 0.5], [0.38, 0.5], [0.62, 0.5], [0.85, 0.5]], { tolerance: 0.07 });
assert.equal(g.update([0.9, 0.9]).mode, 'search');
assert.equal(g.update([0.5, 0.1]).band, 'far');
assert.equal(g.update([0.3, 0.5]).band, 'near');   // close to dot 1 but not on it
assert.equal(g.update([0.15, 0.5]).reached, true);        // first dot
assert.equal(g.update([0.25, 0.5]).band, 'on');           // following the line
assert.equal(g.update([0.25, 0.9]).band, 'strong');         // wandered off
assert.equal(g.update([0.38, 0.5]).reached, true);
assert.equal(g.update([0.62, 0.5]).reached, true);
const last = g.update([0.85, 0.5]);
assert.equal(last.reached, true); assert.equal(last.done, true); assert.equal(g.done, true);
assert.ok(g.accuracy > 0 && g.accuracy < 1);

// Skipping ahead must not count: dot 3 is not reachable before dot 2.
const g2 = new PathGuide([[0.1, 0.5], [0.4, 0.5], [0.7, 0.5]], { tolerance: 0.05 });
g2.update([0.1, 0.5]); assert.equal(g2.update([0.7, 0.5]).reached, false);

// Closed shapes return to the start; circles expand to n points.
const tri = new PathGuide([[0.5, 0.1], [0.9, 0.9], [0.1, 0.9]], { closed: true });
assert.equal(tri.pts.length, 4);
assert.equal(expandCircle({ cx: 0.5, cy: 0.5, r: 0.3, n: 12 }).length, 12);

// Voice intents
assert.equal(classify("I don't want to do this anymore"), 'stop');
assert.equal(classify('say it again please'), 'repeat');
assert.equal(classify('How many are left? how many'), 'pointsLeft');
assert.equal(classify('blah blah'), 'unknown');
console.log('All engine + intent tests passed');
