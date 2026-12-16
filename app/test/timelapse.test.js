import assert from 'node:assert/strict';
import { buildTimeline } from '../js/timeline.js';

// Two strokes; a 10-second pause between them and a 5-second pause inside stroke 2.
const strokes = [
  [[0.1, 0.5, 1000], [0.2, 0.5, 1100], [0.3, 0.5, 1200]],
  [[0.4, 0.5, 11200], [0.5, 0.5, 11300], [0.6, 0.5, 16300]],
];
const tl = buildTimeline(strokes, 400);
assert.equal(tl.segs.length, 2);
assert.equal(tl.segs[0][0].t, 0);                         // starts at 0: the initial wait is dropped
assert.equal(tl.segs[0][2].t, 200);                       // normal speed is kept
assert.equal(tl.segs[1][0].t, 600);                       // 10 s pause trimmed to 400 ms
assert.equal(tl.segs[1][2].t, 1100);                      // 5 s pause trimmed to 400 ms
assert.equal(tl.duration, 1100);
// Empty / missing input is safe.
assert.equal(buildTimeline([]).duration, 0);
assert.equal(buildTimeline(null).segs.length, 0);
assert.equal(buildTimeline([[], [[0, 0, 5]]]).segs.length, 1);
console.log('Timelapse tests passed');
