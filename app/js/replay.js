import { setIllustratedText } from './stickers.js';
// Time-lapse player + the "My drawings" list.
import { progressScreen } from './progressScreen.js';
import { h, mount, bigButton, aaki, loadingScreen } from './ui.js';
import { state } from './state.js';
import { drawingApi } from './drawingApi.js';
import { friendly } from './classApi.js';
import { buildTimeline, drawFrame } from './timeline.js';
import { artApi } from './artApi.js';
import { artReplayScreen, artCard } from './artReplay.js';

export function replayScreen({ title, level, strokes, onBack, filename = 'aakibookie-drawing' }) {
  const tl = buildTimeline(strokes);
  if (!tl.segs.length) {
    return mount(h('div', { class: 'center' }, aaki(), h('h1', {}, 'No drawing to show yet'), bigButton('Back', onBack, 'primary')));
  }
  const canvas = h('canvas', { class: 'draw', role: 'img', 'aria-label': `Time-lapse of the drawing: ${title}. About ${Math.max(1, Math.round(tl.duration / 1000))} seconds.` });
  const ctx = canvas.getContext('2d');
  let pos = 0, playing = false, last = 0, raf = 0;
  let rate = Math.max(1, tl.duration / 15000);                      // long drawings are sped up to about 15 seconds
  const scrub = h('input', { type: 'range', class: 'scrub', min: 0, max: Math.max(1, Math.round(tl.duration)), value: 0, 'aria-label': 'Drawing progress' });
  const rateLbl = h('p', { class: 'status' }, '');
  const playBtn = h('button', { class: 'btn primary', type: 'button', onClick: toggle }, '');

  const label = () => { rateLbl.textContent = `Speed ${rate < 10 ? rate.toFixed(1) : Math.round(rate)}×`; setIllustratedText(playBtn, playing ? '⏸ Pause' : (pos >= tl.duration ? '↻ Watch again' : '▶ Play')); };
  const render = () => drawFrame(ctx, canvas.width, canvas.height, tl, pos, level);
  function resize() {
    const r = canvas.getBoundingClientRect(), dpr = window.devicePixelRatio || 1;
    canvas.width = Math.max(1, Math.round(r.width * dpr)); canvas.height = Math.max(1, Math.round(r.height * dpr));
    render();
  }
  function tick(now) {
    if (!playing || !canvas.isConnected) { playing = false; return; }
    pos = Math.min(tl.duration, pos + (now - last) * rate); last = now;
    scrub.value = String(Math.round(pos)); render();
    if (pos >= tl.duration) { playing = false; label(); return; }
    raf = requestAnimationFrame(tick);
  }
  function toggle() {
    if (playing) { playing = false; cancelAnimationFrame(raf); }
    else { if (pos >= tl.duration) pos = 0; playing = true; last = performance.now(); raf = requestAnimationFrame(tick); }
    label();
  }
  scrub.addEventListener('input', () => { playing = false; cancelAnimationFrame(raf); pos = Number(scrub.value); render(); label(); });

  function savePicture() {
    const c = document.createElement('canvas'); c.width = c.height = 1000;
    drawFrame(c.getContext('2d'), 1000, 1000, tl, tl.duration + 1, level);
    c.toBlob((blob) => {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob); a.download = `${filename}.png`; a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    }, 'image/png');
  }

  mount(h('div', { class: 'replay' }, h('h1', {}, title),
    h('div', { class: 'canvas-wrap' }, canvas), scrub, rateLbl,
    h('div', { class: 'row' }, playBtn,
      bigButton('⏪ Slower', () => { rate = Math.max(0.5, rate / 2); label(); }),
      bigButton('⏩ Faster', () => { rate = Math.min(64, rate * 2); label(); })),
    h('div', { class: 'row' }, bigButton('💾 Save picture', savePicture), bigButton('← Back', onBack, 'ghost'))));
  requestAnimationFrame(() => { resize(); toggle(); });
  window.addEventListener('resize', () => { if (canvas.isConnected) resize(); });
}

// A child's saved drawings, newest first. Works for a parent (own child) and a teacher (class roster).
export async function drawingsScreen(child, onBack) {
  loadingScreen('Loading drawings…');
  let rows;
  try { rows = await drawingApi.list(child.id); }
  catch (e) {
    return mount(h('div', { class: 'page' }, h('h1', {}, 'Could not load drawings'),
      h('p', { class: 'msg', role: 'alert' }, friendly(e)), bigButton('Back', onBack, 'primary')));
  }
  const cards = rows.map((r) => {
    const level = state.levels.find((l) => l.id === r.level_id);
    const title = level ? level.title : r.level_id;
    return h('button', {
      class: 'level-card', type: 'button', 'aria-label': `${title}, ${new Date(r.created_at).toLocaleString()}. Watch time-lapse`,
      onClick: async () => {
        loadingScreen('Opening the drawing…');
        try {
          const d = await drawingApi.get(child.id, r.id);
          replayScreen({
            title, level, strokes: d.strokes, filename: `${child.nickname}-${r.level_id}`,
            onBack: () => drawingsScreen(child, onBack),
          });
        } catch (e) {
          mount(h('div', { class: 'page' }, h('h1', {}, 'Could not open that drawing'),
            h('p', { class: 'msg', role: 'alert' }, friendly(e)), bigButton('Back', () => drawingsScreen(child, onBack), 'primary')));
        }
      },
    }, h('span', { class: 'num' }, '🎞'), h('span', { class: 'ttl' }, title), h('span', { class: 'tag' }, new Date(r.created_at).toLocaleDateString()));
  });
  let arts = [];
  try { arts = await artApi.list(child.id); } catch { /* freestyle art is optional here */ }
  const openArt = async (a) => {
    loadingScreen('Opening the drawing…');
    try {
      const d = await artApi.get(child.id, a.id);
      artReplayScreen({ title: d.title, doc: d.doc, filename: `${child.nickname}-${d.title}`, onBack: () => drawingsScreen(child, onBack) });
    } catch (e) {
      mount(h('div', { class: 'page' }, h('h1', {}, 'Could not open that drawing'),
        h('p', { class: 'msg', role: 'alert' }, friendly(e)), bigButton('Back', () => drawingsScreen(child, onBack), 'primary')));
    }
  };
  mount(h('div', { class: 'page' }, h('h1', {}, `${child.nickname}'s drawings`),
    rows.length ? h('div', { class: 'levels' }, cards) : null,
    arts.length ? h('h2', {}, '🎨 Freestyle art') : null,
    arts.length ? h('div', { class: 'art-grid' }, arts.map((a) => artCard(a, () => openArt(a)))) : null,
    !rows.length && !arts.length ? h('p', {}, 'No drawings saved yet. Finish a level or draw in Freestyle and it will appear here.') : null,
    rows.length >= 30 ? h('p', {}, 'Showing the latest 30 level drawings.') : null,
    bigButton('📈 Progress', () => progressScreen(child, () => drawingsScreen(child, onBack))),
    bigButton('← Back', onBack, 'ghost')));
}
