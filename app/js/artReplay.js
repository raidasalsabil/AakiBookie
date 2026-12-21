import { setIllustratedText } from './stickers.js';
// Time-lapse player for freestyle drawings (+ the little picture card used in lists).
import { h, mount, bigButton } from './ui.js';
import { DrawingEngine, SIZE } from './drawingEngine.js';
import { buildOpTimeline } from './timeline.js';

export function artCard(r, onClick) {
  const when = new Date(r.updated_at || r.created_at || Date.now()).toLocaleDateString();
  return h('button', { class: 'art-card', type: 'button', 'aria-label': `${r.title}, ${when}`, onClick },
    r.thumb ? h('img', { src: r.thumb, alt: '' }) : h('span', { class: 'art-ph' }, '🎨'),
    h('span', { class: 'art-title' }, r.title));
}

// Moves the engine forward to time `pos` (ms on the trimmed timeline). `st` remembers where we are.
export function advance(engine, items, st, pos) {
  while (st.i < items.length) {
    const it = items[st.i];
    if (it.op.type === 'stroke') {
      if (!st.open) {
        if (it.ts[0] > pos) return;
        if (!engine.beginStroke(it.op)) { st.i++; continue; }
        st.open = true; st.p = 0;
      }
      while (st.p < it.op.pts.length && it.ts[st.p] <= pos) { const pt = it.op.pts[st.p++]; engine.addPoint(pt[0], pt[1], pt[2]); }
      if (st.p >= it.op.pts.length) { engine.endStroke(); st.open = false; st.i++; } else return;
    } else {
      if (it.ts > pos) return;
      engine.applyOp(it.op); st.i++;
    }
  }
}

export function artReplayScreen({ title, doc, onBack, onContinue, filename = 'aakibookie-art' }) {
  const ops = (doc && doc.ops) || [];
  const tl = buildOpTimeline(ops);
  if (!tl.items.length) {
    return mount(h('div', { class: 'center' }, h('h1', {}, 'Nothing to watch yet'), bigButton('Back', onBack, 'primary')));
  }
  const eng = new DrawingEngine((doc && doc.size) || SIZE);
  const canvas = h('canvas', { class: 'draw', role: 'img', 'aria-label': `Time-lapse of the drawing: ${title}. About ${Math.max(1, Math.round(tl.duration / 1000))} seconds.` });
  const ctx = canvas.getContext('2d');
  let pos = 0, playing = false, last = 0, raf = 0, st = { i: 0, open: false, p: 0 };
  let rate = Math.max(1, tl.duration / 20000);                    // long drawings are sped up to about 20 seconds
  const scrub = h('input', { type: 'range', class: 'scrub', min: 0, max: Math.max(1, Math.round(tl.duration)), value: 0, 'aria-label': 'Drawing progress' });
  const rateLbl = h('p', { class: 'status' }, '');
  const playBtn = h('button', { class: 'btn primary', type: 'button', onClick: toggle }, '');

  const label = () => { rateLbl.textContent = `Speed ${rate < 10 ? rate.toFixed(1) : Math.round(rate)}×`; setIllustratedText(playBtn, playing ? '⏸ Pause' : (pos >= tl.duration ? '↻ Watch again' : '▶ Play')); };
  const render = () => eng.render(ctx, canvas.width, canvas.height);
  function resize() {
    const r = canvas.getBoundingClientRect(), dpr = window.devicePixelRatio || 1;
    canvas.width = Math.max(1, Math.round(Math.min(r.width * dpr, 1000))); canvas.height = canvas.width;
    render();
  }
  function seek(to) { eng.reset(); st = { i: 0, open: false, p: 0 }; advance(eng, tl.items, st, to); pos = to; }
  function tick(now) {
    if (!playing || !canvas.isConnected) { playing = false; return; }
    pos = Math.min(tl.duration, pos + (now - last) * rate); last = now;
    advance(eng, tl.items, st, pos);
    scrub.value = String(Math.round(pos)); render();
    if (pos >= tl.duration) { playing = false; label(); return; }
    raf = requestAnimationFrame(tick);
  }
  function toggle() {
    if (playing) { playing = false; cancelAnimationFrame(raf); }
    else { if (pos >= tl.duration) seek(0); playing = true; last = performance.now(); raf = requestAnimationFrame(tick); }
    label();
  }
  scrub.addEventListener('input', () => { playing = false; cancelAnimationFrame(raf); seek(Number(scrub.value)); render(); label(); });

  async function savePicture() {
    const e2 = new DrawingEngine(eng.size); e2.rebuild(ops);
    const blob = await e2.toBlob();
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = `${filename}.png`; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }

  mount(h('div', { class: 'replay' }, h('h1', {}, title),
    h('div', { class: 'canvas-wrap' }, canvas), scrub, rateLbl,
    h('div', { class: 'row' }, playBtn,
      bigButton('⏪ Slower', () => { rate = Math.max(0.5, rate / 2); label(); }),
      bigButton('⏩ Faster', () => { rate = Math.min(64, rate * 2); label(); })),
    h('div', { class: 'row' }, bigButton('💾 Save picture', savePicture),
      onContinue ? bigButton('✏️ Keep drawing', onContinue) : null,
      bigButton('← Back', onBack, 'ghost'))));
  requestAnimationFrame(() => { resize(); toggle(); });
  window.addEventListener('resize', () => { if (canvas.isConnected) resize(); });
}
