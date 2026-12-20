// Freestyle drawing: colours (spoken), brushes, bucket, layers, undo/redo, save, time-lapse, gallery.
import { h, mount, bigButton, loadingScreen, withCorner, busyClick } from './ui.js';
import { state } from './state.js';
import { speak, stopSpeaking, vibrate, tone, PATTERNS } from './audio.js';
import { DrawingEngine, TOOLS, BRUSH_SIZES, MAX_LAYERS } from './drawingEngine.js';
import { FT } from './freestyleLines.js';
import { artApi } from './artApi.js';
import { artReplayScreen, artCard } from './artReplay.js';
import { friendly } from './classApi.js';

export const COLORS = [
  { id: 'red', name: 'Red', hex: '#E03131' },        { id: 'orange', name: 'Orange', hex: '#F76707' },
  { id: 'yellow', name: 'Yellow', hex: '#FFD43B' },  { id: 'lime', name: 'Lime green', hex: '#82C91E' },
  { id: 'green', name: 'Green', hex: '#2F9E44' },    { id: 'teal', name: 'Teal', hex: '#12B886' },
  { id: 'skyblue', name: 'Sky blue', hex: '#4DABF7' }, { id: 'blue', name: 'Blue', hex: '#1C7ED6' },
  { id: 'navy', name: 'Navy blue', hex: '#1B3A8C' },  { id: 'purple', name: 'Purple', hex: '#7048E8' },
  { id: 'pink', name: 'Pink', hex: '#F783AC' },      { id: 'magenta', name: 'Hot pink', hex: '#D6336C' },
  { id: 'brown', name: 'Brown', hex: '#8D5524' },    { id: 'peach', name: 'Peach', hex: '#FFC9A3' },
  { id: 'tan', name: 'Sand', hex: '#E8C39E' },       { id: 'gray', name: 'Gray', hex: '#868E96' },
  { id: 'lightgray', name: 'Light gray', hex: '#CED4DA' }, { id: 'black', name: 'Black', hex: '#1A1A1A' },
  { id: 'white', name: 'White', hex: '#FFFFFF' },     { id: 'maroon', name: 'Dark red', hex: '#862E2E' },
];
const TOOL_LIST = [...Object.keys(TOOLS), 'bucket'];
const toolMeta = (id) => (id === 'bucket' ? { label: 'Bucket', icon: '🪣' } : TOOLS[id]);
const SIZE_NAMES = ['small', 'medium', 'big'];
const r4 = (n) => Math.round(n * 10000) / 10000;
const say = (key, ...a) => speak(FT(key, ...a), { key: 'fs.' + key });
const lastT = (ops) => {
  const o = ops[ops.length - 1]; if (!o) return 0;
  return o.type === 'stroke' ? (o.pts[o.pts.length - 1] || [0, 0, 0])[2] : (o.t || 0);
};

// ---- a drawing session lives outside the screen, so you can leave to watch the time-lapse and come back ----
export function newSession(art) {
  const engine = new DrawingEngine();
  const s = {
    engine, ops: [], redo: [], artId: crypto.randomUUID(), title: `Drawing ${new Date().toLocaleDateString()}`,
    tool: 'brush', color: COLORS.find((c) => c.id === 'blue'), sizeIdx: 1, active: 'L1', layerSeq: 1,
    dirty: false, base: 0, t0: performance.now(), welcomed: false, panelOpen: false,
  };
  if (art && art.doc && Array.isArray(art.doc.ops)) {
    s.artId = art.id; s.title = art.title || s.title; s.ops = art.doc.ops.slice();
    engine.rebuild(s.ops);
    s.layerSeq = Math.max(1, ...engine.layers.map((l) => parseInt(String(l.id).replace(/\D/g, ''), 10) || 1));
    s.active = engine.layers[engine.layers.length - 1].id;
    s.base = lastT(s.ops) + 1000;
  }
  return s;
}
const clock = (s) => Math.round(s.base + performance.now() - s.t0);

export function freestyleScreen({ session, onExit }) {
  const s = session || newSession();
  const eng = s.engine;

  // ---- canvas ---------------------------------------------------------------------------------------
  const canvas = h('canvas', { class: 'draw', role: 'img', 'aria-label': 'Drawing canvas. Draw with your finger.' });
  const ctx = canvas.getContext('2d');
  let raf = 0, stroking = false;
  const draw = () => { raf = 0; eng.render(ctx, canvas.width, canvas.height); };
  const scheduleDraw = () => { if (!raf) raf = requestAnimationFrame(draw); };
  function resize() {
    const r = canvas.getBoundingClientRect(), dpr = window.devicePixelRatio || 1;
    canvas.width = Math.max(1, Math.round(Math.min(r.width * dpr, 1000))); canvas.height = canvas.width;
    draw();
  }
  const pos = (e) => {
    const r = canvas.getBoundingClientRect();
    return [Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), Math.min(1, Math.max(0, (e.clientY - r.top) / r.height))];
  };
  function commit(op) { s.ops.push(op); s.redo.length = 0; s.dirty = true; refresh(); }

  canvas.addEventListener('pointerdown', (e) => {
    if (e.button > 0) return;
    e.preventDefault();
    const L = eng.layer(s.active);
    if (!L || !L.visible) { say('layerHidden'); return; }
    const [x, y] = pos(e);
    if (s.tool === 'bucket') {
      const op = { type: 'fill', t: clock(s), layer: s.active, x: r4(x), y: r4(y), color: s.color.hex };
      eng.fill(op); commit(op); vibrate(PATTERNS.reached); tone(520, 0.1); scheduleDraw();
      return;
    }
    canvas.setPointerCapture(e.pointerId);
    eng.beginStroke({ layer: s.active, tool: s.tool, color: s.color.hex, size: BRUSH_SIZES[s.sizeIdx], seed: (Math.random() * 2147483647) | 0 });
    stroking = true; eng.addPoint(x, y, clock(s)); scheduleDraw();
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!stroking) return;
    e.preventDefault();
    const evs = e.getCoalescedEvents ? e.getCoalescedEvents() : [];
    for (const ev of evs.length ? evs : [e]) { const [x, y] = pos(ev); eng.addPoint(x, y, clock(s)); }
    scheduleDraw();
  });
  const endStroke = () => {
    if (!stroking) return;
    stroking = false;
    const op = eng.endStroke();
    if (op && op.pts.length) { op.t = op.pts[0][2]; commit(op); }
    scheduleDraw();
  };
  canvas.addEventListener('pointerup', endStroke);
  canvas.addEventListener('pointercancel', endStroke);

  // ---- picking colours, tools and sizes (everything is spoken) --------------------------------------------
  const swatches = COLORS.map((c) => h('button', {
    class: 'swatch', type: 'button', style: `background:${c.hex}`, 'aria-label': c.name, 'aria-pressed': 'false',
    onClick: () => {
      s.color = c; if (s.tool === 'eraser') s.tool = 'brush';
      refresh(); speak(c.name, { key: 'color.' + c.id }); vibrate(PATTERNS.target);
    },
  }));
  const toolBtns = TOOL_LIST.map((id) => h('button', {
    class: 'tool', type: 'button', 'aria-pressed': 'false', 'data-tool': id,
    onClick: () => { s.tool = id; refresh(); speak(toolMeta(id).label, { key: 'tool.' + id }); vibrate(PATTERNS.target); },
  }, h('span', { class: 'ico' }, toolMeta(id).icon), h('span', {}, toolMeta(id).label)));
  const sizeBtns = BRUSH_SIZES.map((_, i) => h('button', {
    class: 'size', type: 'button', 'aria-pressed': 'false', 'aria-label': `${SIZE_NAMES[i]} size`,
    onClick: () => { s.sizeIdx = i; refresh(); say(SIZE_NAMES[i]); vibrate(PATTERNS.target); },
  }, h('i', { style: `width:${8 + i * 9}px;height:${8 + i * 9}px` })));

  const undoBtn = h('button', { class: 'btn small', type: 'button', 'aria-label': 'Undo', onClick: undo }, '↶ Undo');
  const redoBtn = h('button', { class: 'btn small', type: 'button', 'aria-label': 'Redo', onClick: redo }, '↷ Redo');

  function refresh() {
    toolBtns.forEach((b) => { const on = b.dataset.tool === s.tool; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); });
    swatches.forEach((b, i) => b.setAttribute('aria-pressed', String(COLORS[i].id === s.color.id)));
    sizeBtns.forEach((b, i) => { const on = i === s.sizeIdx; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); });
    undoBtn.disabled = !s.ops.length; redoBtn.disabled = !s.redo.length;
  }

  // ---- undo / redo (undo rebuilds the picture from the remaining actions, so replays always match) -------------
  function afterChange() {
    if (!eng.layer(s.active)) s.active = eng.layers[eng.layers.length - 1].id;
    renderLayers(); refresh(); scheduleDraw();
  }
  function undo() {
    if (!s.ops.length) return say('nothingToUndo');
    s.redo.push(s.ops.pop()); eng.rebuild(s.ops); s.dirty = true; afterChange(); say('undo');
  }
  function redo() {
    if (!s.redo.length) return say('nothingToRedo');
    const op = s.redo.pop(); s.ops.push(op); eng.applyOp(op); s.dirty = true; afterChange(); say('redo');
  }

  // ---- layers ---------------------------------------------------------------------------------------------
  const layersEl = h('div', { class: 'card layers', hidden: !s.panelOpen });
  function layerOp(op) {
    op.t = clock(s); eng.applyOp(op); commit(op);
    if (op.type === 'delLayer' && s.active === op.id) s.active = eng.layers[eng.layers.length - 1].id;
    renderLayers(); scheduleDraw();
  }
  function addLayer() {
    if (eng.layers.length >= MAX_LAYERS) return say('layerMax');
    const id = 'L' + (++s.layerSeq), name = 'Layer ' + s.layerSeq;
    layerOp({ type: 'addLayer', id, name }); s.active = id; renderLayers(); say('layerAdded', name);
  }
  function renderLayers() {
    const n = eng.layers.length;
    const rows = [...eng.layers].reverse().map((L) => {                      // top layer first
      const idx = eng.layers.indexOf(L), on = L.id === s.active;
      return h('div', { class: 'layer-row' + (on ? ' on' : '') },
        h('button', { class: 'btn small layer-pick', type: 'button', 'aria-pressed': String(on),
          onClick: () => { s.active = L.id; renderLayers(); say('layerSelected', L.name); } }, L.name),
        h('button', { class: 'btn small', type: 'button', 'aria-pressed': String(L.visible), 'aria-label': `${L.visible ? 'Hide' : 'Show'} ${L.name}`,
          onClick: () => { layerOp({ type: 'vis', id: L.id, visible: !L.visible }); say(L.visible ? 'layerShown' : 'layerHide', L.name); } }, L.visible ? '👁' : '🚫'),
        h('button', { class: 'btn small', type: 'button', 'aria-label': `Move ${L.name} up`, disabled: idx === n - 1,
          onClick: () => layerOp({ type: 'move', id: L.id, dir: 1 }) }, '⬆'),
        h('button', { class: 'btn small', type: 'button', 'aria-label': `Move ${L.name} down`, disabled: idx === 0,
          onClick: () => layerOp({ type: 'move', id: L.id, dir: -1 }) }, '⬇'),
        h('button', { class: 'btn small', type: 'button', 'aria-label': `Delete ${L.name}`,
          onClick: () => { if (n <= 1) return say('layerLast'); layerOp({ type: 'delLayer', id: L.id }); say('layerDeleted'); } }, '🗑'));
    });
    layersEl.replaceChildren(h('h2', {}, 'Layers'), ...rows, bigButton('＋ Add layer', addLayer));
  }

  // ---- saving, leaving, new page ----------------------------------------------------------------------------------
  const status = h('p', { class: 'msg', role: 'alert', 'aria-live': 'polite' }, '');
  async function doSave(announce) {
    status.textContent = '';
    try {
      const res = await withCorner('Saving…', () => artApi.save({
        id: s.artId, childId: state.child.id, title: s.title,
        doc: { v: 1, size: eng.size, ops: s.ops }, thumb: eng.thumbnail(), durationMs: lastT(s.ops),
      }));
      s.dirty = false;
      if (announce) say(res.queued ? 'savedOffline' : 'saved');
      return true;
    } catch (e) { status.textContent = friendly(e); if (announce) say('saveFailed'); return false; }
  }
  const autosave = async () => { if (s.dirty && s.ops.length) await doSave(false); };

  async function exit() { stopSpeaking(); await autosave(); onExit(); }
  async function newPage() {
    await autosave();
    const fresh = newSession(); fresh.tool = s.tool; fresh.color = s.color; fresh.sizeIdx = s.sizeIdx; fresh.welcomed = true;
    freestyleScreen({ session: fresh, onExit }); say('newPage');
  }
  function watch() {
    if (!s.ops.length) return say('drawFirst');
    stopSpeaking();
    artReplayScreen({
      title: s.title, doc: { v: 1, size: eng.size, ops: s.ops }, filename: `${state.child.nickname}-freestyle`,
      onBack: () => freestyleScreen({ session: s, onExit }),
      onContinue: () => freestyleScreen({ session: s, onExit }),
    });
  }
  async function gallery() {
    await autosave();
    galleryScreen({ onBack: () => freestyleScreen({ session: s, onExit }), onExit });
  }

  // ---- layout -----------------------------------------------------------------------------------------------------------------
  mount(h('div', { class: 'fs' },
    h('div', { class: 'fs-bar' },
      h('button', { class: 'btn small', type: 'button', 'aria-label': 'Back to levels', onClick: busyClick(exit, 'Saving…') }, '← Back'),
      undoBtn, redoBtn,
      h('button', { class: 'btn small primary', type: 'button', onClick: busyClick(() => doSave(true), 'Saving…') }, '💾 Save')),
    h('div', { class: 'canvas-wrap' }, canvas),
    status,
    h('div', { class: 'fs-tools', role: 'toolbar', 'aria-label': 'Tools' }, ...toolBtns),
    h('div', { class: 'sizes', role: 'group', 'aria-label': 'Brush size' }, ...sizeBtns),
    h('div', { class: 'swatches', role: 'group', 'aria-label': 'Colours' }, ...swatches),
    h('div', { class: 'fs-bar' },
      h('button', { class: 'btn small', type: 'button', 'aria-expanded': String(s.panelOpen), onClick: (e) => {
        s.panelOpen = !s.panelOpen; layersEl.hidden = !s.panelOpen; e.currentTarget.setAttribute('aria-expanded', String(s.panelOpen));
      } }, '🗂 Layers'),
      h('button', { class: 'btn small', type: 'button', onClick: watch }, '▶ Time-lapse'),
      h('button', { class: 'btn small', type: 'button', onClick: busyClick(gallery, 'Saving…') }, '🖼 My art'),
      h('button', { class: 'btn small', type: 'button', onClick: busyClick(newPage, 'Saving…') }, '📄 New')),
    layersEl));
  renderLayers(); refresh();
  requestAnimationFrame(() => { resize(); });
  window.addEventListener('resize', () => { if (canvas.isConnected) resize(); });
  if (!s.welcomed) { s.welcomed = true; say('welcome'); }
}

// ---- gallery: all the child's freestyle drawings --------------------------------------------------------------------------------
export async function galleryScreen({ onBack, onExit }) {
  loadingScreen('Loading your art…');
  let rows;
  try { rows = await artApi.list(state.child.id); }
  catch (e) {
    return mount(h('div', { class: 'page' }, h('h1', {}, 'Could not load your art'),
      h('p', { class: 'msg', role: 'alert' }, friendly(e)), bigButton('Back', onBack, 'primary')));
  }
  mount(h('div', { class: 'page' }, h('h1', {}, '🖼 My art'),
    rows.length ? h('div', { class: 'art-grid' }, rows.map((r) => artCard(r, () => artOptions(r, { onBack, onExit }))))
      : h('p', {}, 'No saved drawings yet. Draw something and tap Save.'),
    h('div', { class: 'row' }, bigButton('🎨 New drawing', () => freestyleScreen({ session: newSession(), onExit }), 'primary'),
      bigButton('← Back', onBack, 'ghost'))));
}

function artOptions(row, { onBack, onExit }) {
  const reopen = () => galleryScreen({ onBack, onExit });
  const load = async () => { loadingScreen('Opening your drawing…'); return artApi.get(state.child.id, row.id); };
  mount(h('div', { class: 'page' }, h('h1', {}, row.title),
    row.thumb ? h('img', { class: 'art-big', src: row.thumb, alt: '' }) : null,
    bigButton('✏️ Keep drawing', async () => {
      try { const art = await load(); freestyleScreen({ session: newSession(art), onExit }); }
      catch (e) { mount(h('div', { class: 'page' }, h('h1', {}, 'Could not open it'), h('p', { class: 'msg', role: 'alert' }, friendly(e)), bigButton('Back', reopen, 'primary'))); }
    }, 'primary'),
    bigButton('▶ Watch time-lapse', async () => {
      try { const art = await load(); artReplayScreen({ title: art.title, doc: art.doc, filename: `${state.child.nickname}-freestyle`, onBack: () => artOptions(row, { onBack, onExit }) }); }
      catch (e) { mount(h('div', { class: 'page' }, h('h1', {}, 'Could not open it'), h('p', { class: 'msg', role: 'alert' }, friendly(e)), bigButton('Back', reopen, 'primary'))); }
    }),
    bigButton('🗑 Delete', async () => {
      if (!confirm(`Delete "${row.title}"? This cannot be undone.`)) return;
      try { await artApi.remove(state.child.id, row.id); } catch (e) { /* shown by the list reload */ }
      reopen();
    }, 'danger'),
    bigButton('← Back', reopen, 'ghost')));
}
