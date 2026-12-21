// The drawing studio for a course adventure: canvas + Aaki the tutor + tools + tray of things to add.
// Voice, touch and typing all lead to the same actions, so a child can use whichever suits them.
import { h, mount, bigButton, loadingScreen, withCorner, busyClick, logo } from '../ui.js';
import { state } from '../state.js';
import { speak, stopSpeaking, vibrate, tone, PATTERNS, getSettings } from '../audio.js';
import { listenOnce, speechSupported } from '../voice.js';
import { DrawingEngine, BRUSH_SIZES } from '../drawingEngine.js';
import { ELEMENTS, iconCanvas, elementRadius } from './elements.js';
import { COLORS } from './colours.js';
import { recognize } from './recognize.js';
import { Tutor } from './tutor.js';
import { COURSE } from './catalog.js';
import { courseApi } from './courseApi.js';
import { artReplayScreen } from '../artReplay.js';
import { friendly } from '../classApi.js';

const r4 = (n) => Math.round(n * 10000) / 10000;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const TOOL_BUTTONS = [
  { id: 'move', icon: '✋', label: 'Move' }, { id: 'brush', icon: '🖌️', label: 'Brush' }, { id: 'pencil', icon: '✏️', label: 'Pencil' },
  { id: 'crayon', icon: '🖍️', label: 'Crayon' }, { id: 'eraser', icon: '🧽', label: 'Eraser' }, { id: 'bucket', icon: '🪣', label: 'Colour' },
];
const lastT = (ops) => { const o = ops[ops.length - 1]; if (!o) return 0; return o.type === 'stroke' ? (o.pts[o.pts.length - 1] || [0, 0, 0])[2] : (o.t || 0); };

// A drawing session lives outside the screen so the picture and the conversation survive a trip to the time-lapse.
export function newCourseSession(meta, art) {
  const engine = new DrawingEngine();
  const s = {
    meta, engine, ops: [{ type: 'addLayer', id: 'L2', name: 'Lines', above: true, t: 0 }], redo: [], artId: crypto.randomUUID(),
    title: `${meta.title} ${new Date().toLocaleDateString()}`, status: 'in_progress', answers: {}, resume: false,
    tool: 'brush', colour: COLORS.find((c) => c.id === 'blue'), sizeIdx: 1, selected: null, lastTouch: null, eidSeq: 0,
    dirty: false, base: 0, t0: performance.now(), tutor: null, lastSaid: '', trayCat: 0, trayOpen: false, awaitTap: false,
  };
  if (art && art.doc && Array.isArray(art.doc.ops)) {
    s.artId = art.id; s.title = art.title || s.title; s.status = art.status || 'in_progress'; s.ops = art.doc.ops.slice();
    s.answers = (art.meta && art.meta.answers) || {}; s.resume = true;
    s.eidSeq = Math.max(0, ...s.ops.filter((o) => o.type === 'place').map((o) => parseInt(String(o.eid).replace(/\D/g, ''), 10) || 0));
    s.base = lastT(s.ops) + 1000;
  }
  engine.rebuild(s.ops);
  return s;
}
const clock = (s) => Math.round(s.base + performance.now() - s.t0);

export function studioScreen({ scenario, meta, session, onExit }) {
  const s = session, eng = s.engine;

  // ---------- canvas ----------
  const canvas = h('canvas', { class: 'draw', role: 'img', 'aria-label': `${meta.title}. Drawing canvas.` });
  const ctx = canvas.getContext('2d');
  let raf = 0, stroking = false, drag = null, guide = null;
  const draw = () => {
    raf = 0; eng.render(ctx, canvas.width, canvas.height);
    const W = canvas.width;
    if (guide) drawGuide(ctx, W, guide);
    const sel = s.selected && eng.getElement(s.selected);
    if (sel) {
      const r = elementRadius(sel) * W;
      ctx.save(); ctx.setLineDash([10, 8]); ctx.lineWidth = Math.max(3, W * 0.006); ctx.strokeStyle = '#D6336C';
      ctx.strokeRect(sel.x * W - r, sel.y * W - r, r * 2, r * 2); ctx.restore();
    }
  };
  const schedule = () => { if (!raf) raf = requestAnimationFrame(draw); };
  function resize() {
    const r = canvas.getBoundingClientRect(), dpr = window.devicePixelRatio || 1;
    canvas.width = Math.max(1, Math.round(Math.min(r.width * dpr, 1000))); canvas.height = canvas.width; draw();
  }
  const pos = (e) => { const r = canvas.getBoundingClientRect(); return [clamp((e.clientX - r.left) / r.width, 0, 1), clamp((e.clientY - r.top) / r.height, 0, 1)]; };

  // ---------- applying actions ----------
  function doOp(op) { op.t = clock(s); eng.applyOp(op); s.ops.push(op); s.redo.length = 0; s.dirty = true; refresh(); schedule(); }
  function pushDone(op) { s.ops.push(op); s.redo.length = 0; s.dirty = true; refresh(); schedule(); }
  function select(id) { s.selected = id; elBar.hidden = !id; schedule(); }
  const sceneEls = () => eng.elements;

  // ---------- the host the tutor talks through ----------
  const host = {
    settings: () => getSettings(),
    say(text, opts = {}) { bubble.textContent = text; s.lastSaid = text; if (opts.major || !opts.hasOwnProperty('major')) speak(text, { key: opts.key }); },
    setChips(chips) { s.chips = chips; renderChips(); },
    showGuide(g) { guide = g; schedule(); }, clearGuide() { guide = null; schedule(); },
    guideSamples(g) {
      const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      path.setAttribute('d', g.d);
      const length = path.getTotalLength(), k = g.size / 100;
      return Array.from({ length: 64 }, (_, i) => {
        const p = path.getPointAtLength(length * i / 63);
        return [g.x + p.x * k, g.y + p.y * k];
      });
    },
    scene: () => ({ elements: sceneEls(), backdrop: eng.backdrop || {}, hasRiver: !!(eng.backdrop && eng.backdrop.river), lastTouch: s.lastTouch, selected: s.selected }),
    addElement({ kind, x, y, s: sc = 1, colors }) {
      const eid = 'E' + (++s.eidSeq); const op = { type: 'place', eid, kind, x, y, s: sc };
      if (colors && Object.keys(colors).length) op.colors = colors;
      doOp(op); select(eid); return eid;
    },
    removeElement(id) { doOp({ type: 'elDel', eid: id }); if (s.selected === id) select(null); },
    moveElement(id, x, y) { doOp({ type: 'elMove', eid: id, x: r4(x), y: r4(y) }); },
    scaleElement(id, sc) { doOp({ type: 'elScale', eid: id, s: r4(sc) }); },
    colourElement(id, part, color) { doOp({ type: 'elColor', eid: id, part, color }); },
    setBackdrop(spec) { doOp({ type: 'backdrop', spec }); },
    colourBackdrop(areaKey, color) { doOp({ type: 'backdrop', spec: { [areaKey]: color } }); },
    setTool(t) { s.tool = t; refresh(); },
    setColour(id) { s.colour = COLORS.find((c) => c.id === id) || s.colour; refresh(); },
    flashColour(id) { const i = COLORS.findIndex((c) => c.id === id); if (i >= 0) { swatches[i].classList.add('flash'); setTimeout(() => swatches[i].classList.remove('flash'), 3000); } },
    undo, redo,
    openTray(open) { s.trayOpen = open; tray.hidden = !open; trayBtn.setAttribute('aria-expanded', String(open)); },
    awaitTap(b) { s.awaitTap = b; canvas.classList.toggle('await-tap', b); },
    select,
    save: ({ completed }) => doSave(completed),
    exit: () => finishExit(),
    celebrate: () => celebrate(),
  };
  const tutor = s.tutor || (s.tutor = new Tutor({ scenario, host }));
  tutor.host = host;

  // ---------- pointer ----------
  canvas.addEventListener('pointerdown', (e) => {
    if (e.button > 0) return;
    e.preventDefault();
    const [x, y] = pos(e); s.lastTouch = [x, y];
    if (s.awaitTap && tutor.tapCanvas(x, y)) return;                 // the tutor asked "where should they stand?"
    if (s.tool === 'move') {
      const hit = eng.elementAt(x, y);
      if (hit) { select(hit.el.id); drag = { id: hit.el.id, dx: hit.el.x - x, dy: hit.el.y - y, moved: false }; canvas.setPointerCapture(e.pointerId); }
      else select(null);
      return;
    }
    if (s.tool === 'bucket') {
      const hit = eng.elementAt(x, y);
      if (hit) { doOp({ type: 'elColor', eid: hit.el.id, part: hit.key, color: s.colour.hex }); select(hit.el.id); }
      else { const op = { type: 'fill', t: clock(s), layer: 'L1', x: r4(x), y: r4(y), color: s.colour.hex }; eng.fill(op); pushDone(op); }
      vibrate(PATTERNS.reached); tone(520, 0.1); return;
    }
    canvas.setPointerCapture(e.pointerId);
    eng.beginStroke({ layer: s.tool === 'eraser' ? '*' : 'L2', tool: s.tool, color: s.colour.hex, size: BRUSH_SIZES[s.sizeIdx], seed: (Math.random() * 2147483647) | 0 });
    stroking = true; eng.addPoint(x, y, clock(s)); schedule();
  });
  canvas.addEventListener('pointermove', (e) => {
    if (drag) {
      e.preventDefault(); const [x, y] = pos(e), el = eng.getElement(drag.id);
      if (el) { el.x = clamp(x + drag.dx, 0.03, 0.97); el.y = clamp(y + drag.dy, 0.03, 0.97); drag.moved = true; schedule(); }
      return;
    }
    if (!stroking) return;
    e.preventDefault();
    const evs = e.getCoalescedEvents ? e.getCoalescedEvents() : [];
    for (const ev of evs.length ? evs : [e]) { const [x, y] = pos(ev); eng.addPoint(x, y, clock(s)); }
    schedule();
  });
  const up = () => {
    if (drag) { const el = eng.getElement(drag.id); if (drag.moved && el) doOp({ type: 'elMove', eid: drag.id, x: r4(el.x), y: r4(el.y) }); drag = null; return; }
    if (!stroking) return;
    stroking = false;
    const op = eng.endStroke();
    if (op && op.pts.length) {
      op.t = op.pts[0][2]; pushDone(op);
      if (op.tool !== 'eraser') {
        const points = op.pts.map((p) => [p[0], p[1]]);
        tutor.strokeDone(recognize(points), points);
      }
    }
    schedule();
  };
  canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);

  // ---------- undo / redo ----------
  function afterChange() { if (s.selected && !eng.getElement(s.selected)) select(null); refresh(); schedule(); }
  function undo() { if (s.ops.length <= 1) return; s.redo.push(s.ops.pop()); eng.rebuild(s.ops); s.dirty = true; afterChange(); }
  function redo() { if (!s.redo.length) return; const op = s.redo.pop(); s.ops.push(op); eng.applyOp(op); s.dirty = true; afterChange(); }

  // ---------- saving ----------
  async function doSave(completed) {
    status.textContent = '';
    try {
      if (completed) s.status = 'completed';
      const res = await withCorner('Saving…', () => courseApi.save({
        id: s.artId, childId: state.child.id, courseId: COURSE.id, scenarioId: meta.id, title: s.title,
        doc: { v: 2, course: COURSE.id, scenario: meta.id, size: eng.size, ops: s.ops },
        meta: { answers: tutor.answers, built: tutor.built, phase: tutor.phase ? tutor.phase.id : null },
        thumb: eng.thumbnail(), status: s.status, durationMs: lastT(s.ops),
      }));
      s.dirty = false; return res;
    } catch (e) { status.textContent = friendly(e); throw e; }
  }
  async function finishExit() { stopSpeaking(); if (s.dirty) { try { await doSave(false); } catch { /* shown in status */ } } onExit(); }
  function celebrate() {
    stopSpeaking();
    mount(h('div', { class: 'center' }, logo({ small: true }), h('h1', {}, `${meta.emoji} ${meta.title} is saved!`),
      h('img', { class: 'art-big', src: eng.thumbnail(320), alt: 'Your finished picture' }),
      bigButton('▶ Watch the time-lapse', () => artReplayScreen({ title: s.title, doc: { v: 2, size: eng.size, ops: s.ops }, filename: `${state.child.nickname}-${meta.id}`, onBack: celebrate }), 'primary'),
      bigButton('✏️ Keep decorating', () => { tutor.go('scene'); studioScreen({ scenario, meta, session: s, onExit }); }),
      bigButton('📚 Back to the course', onExit, 'ghost')));
  }

  // ---------- the talking part ----------
  const bubble = h('p', { class: 'bubble', 'aria-live': 'polite' }, s.lastSaid || '');
  const heard = h('p', { class: 'heard', 'aria-live': 'polite' }, '');
  const chipsEl = h('div', { class: 'chips', role: 'group', 'aria-label': 'Choices' });
  function renderChips() {
    chipsEl.replaceChildren(...(s.chips || []).map((c) => h('button', {
      class: 'chip' + (c.on ? ' on' : ''), type: 'button', 'aria-pressed': c.on === undefined ? null : String(!!c.on),
      onClick: () => { try { tutor.chip(c.id); } catch (e) { console.warn(e); } },
    }, h('span', { class: 'ce' }, c.emoji || ''), c.label)));
  }
  const sendText = (text) => { const t = String(text || '').trim(); if (!t) return; heard.textContent = `You said: ${t}`; try { tutor.input(t); } catch (e) { console.warn(e); } };
  let listening = null;
  async function talk() {
    if (listening) { listening.stop(); return; }
    if (localStorage.getItem('aaki.mic') === 'off' || !speechSupported()) { host.say('I can not hear you right now. Tap a choice or type instead.', { major: true }); return; }
    try {
      stopSpeaking(); listening = listenOnce(getSettings().language); micBtn.classList.add('listening'); heard.textContent = 'Listening…';
      const text = await listening.text; listening = null; micBtn.classList.remove('listening'); heard.textContent = '';
      if (text) sendText(text); else host.say("I didn't hear anything. Try again, or tap a choice.", { major: true });
    } catch (e) { console.warn(e); listening = null; micBtn.classList.remove('listening'); heard.textContent = ''; host.say('I could not hear you. Tap a choice or type instead.', { major: true }); }
  }
  const micBtn = h('button', { class: 'btn small', type: 'button', 'aria-label': 'Talk to Aaki', onClick: talk }, '🎤 Talk');
  const typeInput = h('input', { type: 'text', id: 'say-input', class: 'say-input', placeholder: 'Type to Aaki…', maxlength: 120, 'aria-label': 'Type a message to Aaki' });
  typeInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') { sendText(typeInput.value); typeInput.value = ''; } });
  const typeRow = h('div', { class: 'type-row', hidden: true }, typeInput, h('button', { class: 'btn small primary', type: 'button', onClick: () => { sendText(typeInput.value); typeInput.value = ''; } }, 'Send'));

  // ---------- tools, sizes, colours ----------
  const toolBtns = TOOL_BUTTONS.map((t) => h('button', { class: 'tool', type: 'button', 'data-tool': t.id, 'aria-pressed': 'false', onClick: () => { s.tool = t.id; refresh(); speak(t.label, { key: 'tool.' + t.id }); vibrate(PATTERNS.target); if (t.id !== 'move') select(null); } },
    h('span', { class: 'ico' }, t.icon), h('span', {}, t.label)));
  const sizeBtns = BRUSH_SIZES.map((_, i) => h('button', { class: 'size', type: 'button', 'aria-pressed': 'false', 'aria-label': ['Small', 'Medium', 'Big'][i] + ' size', onClick: () => { s.sizeIdx = i; refresh(); } }, h('i', { style: `width:${8 + i * 9}px;height:${8 + i * 9}px` })));
  const swatches = COLORS.map((c) => h('button', { class: 'swatch', type: 'button', style: `background:${c.hex}`, 'aria-label': c.name, 'aria-pressed': 'false',
    onClick: () => { s.colour = c; if (s.tool === 'eraser' || s.tool === 'move') s.tool = 'brush'; refresh(); speak(c.name, { key: 'color.' + c.id }); vibrate(PATTERNS.target); tutor.colourPicked(c.id); } }));
  const undoBtn = h('button', { class: 'btn small', type: 'button', 'aria-label': 'Undo', onClick: undo }, '↶ Undo');
  const redoBtn = h('button', { class: 'btn small', type: 'button', 'aria-label': 'Redo', onClick: redo }, '↷ Redo');
  const status = h('p', { class: 'msg', role: 'alert' }, '');
  function refresh() {
    toolBtns.forEach((b) => { const on = b.dataset.tool === s.tool; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); });
    sizeBtns.forEach((b, i) => { const on = i === s.sizeIdx; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); });
    swatches.forEach((b, i) => b.setAttribute('aria-pressed', String(COLORS[i].id === s.colour.id)));
    undoBtn.disabled = s.ops.length <= 1; redoBtn.disabled = !s.redo.length;
  }

  // ---------- selected object controls (buttons for everyone who prefers not to drag) ----------
  const sel = () => (s.selected ? eng.getElement(s.selected) : null);
  const nudge = (dx, dy) => { const e = sel(); if (e) doOp({ type: 'elMove', eid: e.id, x: r4(clamp(e.x + dx, 0.03, 0.97)), y: r4(clamp(e.y + dy, 0.03, 0.97)) }); };
  const scale = (f) => { const e = sel(); if (e) doOp({ type: 'elScale', eid: e.id, s: r4(clamp((e.s || 1) * f, 0.3, 3)) }); };
  const elBtn = (label, aria, fn) => h('button', { class: 'btn small', type: 'button', 'aria-label': aria, onClick: fn }, label);
  const elBar = h('div', { class: 'el-bar', role: 'group', 'aria-label': 'Selected object', hidden: true },
    elBtn('➖', 'Smaller', () => scale(0.8)), elBtn('➕', 'Bigger', () => scale(1.25)),
    elBtn('⬅️', 'Move left', () => nudge(-0.04, 0)), elBtn('⬆️', 'Move up', () => nudge(0, -0.04)), elBtn('⬇️', 'Move down', () => nudge(0, 0.04)), elBtn('➡️', 'Move right', () => nudge(0.04, 0)),
    elBtn('🎨', 'Colour this', () => { s.tool = 'bucket'; refresh(); host.say('Pick a colour, then tap the part you want to paint.', { major: true }); }),
    elBtn('🗑', 'Delete this', () => { const e = sel(); if (e) host.removeElement(e.id); }));

  // ---------- the tray of things to add ----------
  const tray = h('div', { class: 'card tray', hidden: !s.trayOpen });
  function renderTray() {
    const cats = scenario.tray;
    tray.replaceChildren(
      h('div', { class: 'tray-tabs', role: 'tablist' }, cats.map((c, i) => h('button', { class: 'tab' + (i === s.trayCat ? ' on' : ''), type: 'button', role: 'tab', 'aria-selected': String(i === s.trayCat), onClick: () => { s.trayCat = i; renderTray(); } }, `${c.icon} ${c.label}`))),
      h('div', { class: 'tray-items' }, cats[s.trayCat].items.map((k) => {
        const b = h('button', { class: 'tray-item', type: 'button', 'aria-label': `Add ${ELEMENTS[k].name}`, onClick: () => tutor.addKind(k, null, 1, null) }, h('span', {}, ELEMENTS[k].name));
        b.prepend(iconCanvas(k, 56)); return b;
      })));
  }
  const trayBtn = h('button', { class: 'btn small', type: 'button', 'aria-expanded': String(s.trayOpen), onClick: () => host.openTray(tray.hidden) }, '➕ Add things');

  // ---------- layout ----------
  mount(h('div', { class: 'studio' },
    h('div', { class: 'fs-bar' },
      h('button', { class: 'btn small', type: 'button', 'aria-label': 'Back to the course', 'data-app-back': true, onClick: busyClick(finishExit, 'Saving…') }, '← Course'),
      undoBtn, redoBtn,
      h('button', { class: 'btn small primary', type: 'button', onClick: busyClick(async () => { try { await doSave(false); host.say('Saved! Your picture is safe.', { major: true }); } catch { /* shown */ } }, 'Saving…') }, '💾 Save')),
    h('div', { class: 'canvas-wrap' }, canvas),
    status,
    elBar,
    h('div', { class: 'tutor-card' },
      h('div', { class: 'tutor-row' }, logo({ small: true }), bubble),
      heard, chipsEl,
      h('div', { class: 'fs-bar' }, micBtn, h('button', { class: 'btn small', type: 'button', onClick: () => tutor.repeat() }, '🔁 Again'),
        h('button', { class: 'btn small', type: 'button', onClick: () => { typeRow.hidden = !typeRow.hidden; if (!typeRow.hidden) typeInput.focus(); } }, '⌨ Type'), trayBtn),
      typeRow),
    tray,
    h('div', { class: 'fs-tools', role: 'toolbar', 'aria-label': 'Tools' }, ...toolBtns),
    h('div', { class: 'sizes', role: 'group', 'aria-label': 'Brush size' }, ...sizeBtns),
    h('div', { class: 'swatches', role: 'group', 'aria-label': 'Colours' }, ...swatches)));
  renderTray(); refresh(); renderChips();
  requestAnimationFrame(() => resize());
  window.addEventListener('resize', () => { if (canvas.isConnected) resize(); });

  // start (or continue) the conversation
  if (s.lastSaid && !s.resume) { bubble.textContent = s.lastSaid; tutor.refresh(); }
  else if (s.resume) { s.resume = false; tutor.start({ answers: s.answers }); }
  else {
    if (!eng.backdrop) host.setBackdrop(scenario.initial.backdrop);
    tutor.start();
  }
}

// Dotted outline showing roughly where a shape could go. It is a suggestion, never a rule.
function drawGuide(ctx, W, g) {
  ctx.save(); ctx.setLineDash([12, 10]); ctx.lineWidth = Math.max(4, W * 0.008); ctx.strokeStyle = 'rgba(43,33,64,0.28)'; ctx.lineCap = 'round';
  if (g.d) {
    const k = W * g.size / 100;
    ctx.translate(g.x * W, g.y * W); ctx.scale(k, k);
    ctx.lineWidth = 2.4; ctx.setLineDash([5, 4]); ctx.stroke(new Path2D(g.d)); ctx.restore(); return;
  }
  const cx = g.cx * W, cy = g.cy * W, w = g.w * W, hh = g.h * W;
  ctx.beginPath();
  if (g.path) {
    ctx.moveTo(g.path[0][0] * W, g.path[0][1] * W);
    for (const [x1, y1, x2, y2] of g.path.slice(1)) ctx.quadraticCurveTo(x1 * W, y1 * W, x2 * W, y2 * W);
  }
  else if (g.shape === 'triangle') { ctx.moveTo(cx, cy - hh / 2); ctx.lineTo(cx + w / 2, cy + hh / 2); ctx.lineTo(cx - w / 2, cy + hh / 2); ctx.closePath(); }
  else if (g.shape === 'circle' || g.shape === 'oval') ctx.ellipse(cx, cy, w / 2, hh / 2, 0, 0, Math.PI * 2);
  else ctx.rect(cx - w / 2, cy - hh / 2, w, hh);
  ctx.stroke(); ctx.restore();
}
