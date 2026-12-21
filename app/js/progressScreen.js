// Progress over time: a child's finished attempts per level, shown as thumbnails (oldest first).
import { h, mount, bigButton, loadingScreen } from './ui.js';
import { state } from './state.js';
import { drawingApi } from './drawingApi.js';
import { friendly } from './classApi.js';
import { buildTimeline, drawFrame } from './timeline.js';
import { replayScreen } from './replay.js';

const fail = (e, onBack) => mount(h('div', { class: 'page' }, h('h1', {}, 'Could not load progress'),
  h('p', { class: 'msg', role: 'alert' }, friendly(e)), bigButton('Back', onBack, 'primary')));

// Step 1: the levels that have at least one finished attempt.
export async function progressScreen(child, onBack) {
  loadingScreen('Loading progress…');
  let rows;
  try { rows = await drawingApi.levelsWithAttempts(child.id); } catch (e) { return fail(e, onBack); }
  const pos = (id) => state.levels.findIndex((l) => l.id === id);
  rows.sort((a, b) => pos(a.level_id) - pos(b.level_id));
  const cards = rows.map((r) => {
    const level = state.levels.find((l) => l.id === r.level_id);
    const title = level ? level.title : r.level_id;
    const label = `${r.count} ${r.count === 1 ? 'attempt' : 'attempts'}`;
    return h('button', {
      class: 'level-card', type: 'button', 'aria-label': `${title}, ${label}. See progress`,
      onClick: () => attemptsScreen(child, r, title, () => progressScreen(child, onBack)),
    }, h('span', { class: 'num' }, '📈'), h('span', { class: 'ttl' }, title), h('span', { class: 'tag' }, label));
  });
  mount(h('div', { class: 'page' }, h('h1', {}, `${child.nickname}'s progress`),
    rows.length ? h('div', { class: 'levels' }, cards)
      : h('p', {}, 'No finished drawings yet. Finish a level and it will appear here.'),
    bigButton('← Back', onBack, 'ghost')));
}

// Step 2: one level's attempts as thumbnails. Tapping one opens the normal replay.
async function attemptsScreen(child, summary, title, onBack) {
  loadingScreen('Loading attempts…');
  let rows;
  try { rows = await drawingApi.attemptsForLevel(child.id, summary.level_id); } catch (e) { return fail(e, onBack); }
  const level = state.levels.find((l) => l.id === summary.level_id);
  const offset = Math.max(0, summary.count - rows.length);           // keeps numbering right if older attempts are not shown
  const cards = rows.map((r, i) => {
    const n = offset + i + 1, when = new Date(r.created_at).toLocaleDateString();
    const tl = buildTimeline(r.strokes);
    const canvas = h('canvas', { width: 240, height: 240, 'aria-hidden': 'true' });
    drawFrame(canvas.getContext('2d'), 240, 240, tl, tl.duration + 1, level);   // the finished picture
    return h('button', {
      class: 'art-card', type: 'button', 'aria-label': `Attempt ${n}, ${when}. Watch time-lapse`,
      onClick: () => replayScreen({
        title: `${title} · attempt ${n}`, level, strokes: r.strokes,
        filename: `${child.nickname}-${summary.level_id}-${n}`,
        onBack: () => attemptsScreen(child, summary, title, onBack),
      }),
    }, canvas, h('span', { class: 'art-title' }, `Attempt ${n}`), h('span', { class: 'tag' }, when));
  });
  mount(h('div', { class: 'page' }, h('h1', {}, title),
    h('p', {}, 'Oldest to newest. Tap a picture to watch it being drawn.'),
    h('div', { class: 'art-grid' }, cards),
    bigButton('← Back', onBack, 'ghost')));
}