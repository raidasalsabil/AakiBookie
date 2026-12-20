// The dot-to-dot drawing screen: finger tracking, haptic guidance, voice, saving.
import { h, mount, bigButton, aaki, announce, withCorner } from './ui.js';
import { PathGuide } from './engine.js';
import { speak, stopSpeaking, vibrate, tone, PATTERNS, getSettings, applySettings } from './audio.js';
import { listenOnce, speechSupported, classify } from './voice.js';
import { T } from './script.js';
import { api } from './api.js';
import { state } from './state.js';
import { replayScreen } from './replay.js';

export function levelScreen({ level, onExit, onNext }) {
  const guide = new PathGuide(level.points, { tolerance: level.tolerance, closed: level.closed });
  const strokes = [];            // [[{x,y,t}, ...], ...]
  let current = null;            // stroke being drawn
  let t0 = performance.now();
  let finished = false;
  let lastVibAt = 0, lastHintAt = 0, lastSpokenBand = 'on', recording = null;

  const say = (key, ...args) => speak(T(key, ...args), { key });
  const sayText = (text, key) => speak(text, { key });
  const intro = () => sayText(`${level.intro} ${level.start_hint}`, `${level.id}.intro`);

  const canvas = h('canvas', { class: 'draw', role: 'img', 'aria-label': `Drawing area. ${level.title}. ${level.start_hint}` });
  const ctx = canvas.getContext('2d');
  const status = h('p', { class: 'status', 'aria-live': 'polite' }, '');
  const micBtn = h('button', { class: 'btn mic', type: 'button', 'aria-label': 'Talk to Aaki', onClick: talk }, '🎤 Talk');

  // ---- drawing ------------------------------------------------------------------
  function resize() {
    const r = canvas.getBoundingClientRect(), dpr = window.devicePixelRatio || 1;
    canvas.width = Math.max(1, Math.round(r.width * dpr));
    canvas.height = Math.max(1, Math.round(r.height * dpr));
    draw();
  }
  function draw() {
    const w = canvas.width, hh = canvas.height;
    ctx.fillStyle = '#FFFDF8'; ctx.fillRect(0, 0, w, hh);
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.strokeStyle = '#2E8B3E'; ctx.lineWidth = w * 0.014;       // path completed so far
    ctx.beginPath();
    for (let i = 0; i < guide.i && i < guide.pts.length; i++) {
      const [x, y] = guide.pts[i];
      i ? ctx.lineTo(x * w, y * hh) : ctx.moveTo(x * w, y * hh);
    }
    ctx.stroke();
    ctx.strokeStyle = '#2F6FDB'; ctx.lineWidth = w * 0.01;          // the child's own strokes
    for (const s of strokes) {
      ctx.beginPath();
      s.forEach((p, i) => (i ? ctx.lineTo(p.x * w, p.y * hh) : ctx.moveTo(p.x * w, p.y * hh)));
      ctx.stroke();
    }
    guide.pts.forEach((p, i) => {                                    // the dots
      const done = i < guide.i, cur = i === guide.i;
      ctx.beginPath(); ctx.arc(p[0] * w, p[1] * hh, w * (cur ? 0.04 : 0.025), 0, Math.PI * 2);
      ctx.fillStyle = done ? '#2E8B3E' : cur ? '#D6336C' : '#2B2140'; ctx.fill();
      ctx.lineWidth = w * 0.006; ctx.strokeStyle = '#2B2140'; ctx.stroke();
    });
  }
  const norm = (e) => {
    const r = canvas.getBoundingClientRect();
    return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height];
  };

  // ---- guidance feedback --------------------------------------------------------------
  function feedback(r) {
    const now = performance.now();
    if (r.reached) {
      vibrate(PATTERNS.reached); tone(660, 0.14);
      if (r.done) return complete();
      say(guide.remaining === 1 ? 'oneMore' : 'keepGoing');
      lastSpokenBand = 'on';
      return;
    }
    if (r.mode === 'search') {
      if (r.band === 'near' && now - lastVibAt > 350) { vibrate(PATTERNS.soft); lastVibAt = now; }
      if (r.band === 'near' && lastSpokenBand !== 'near' && now - lastHintAt > 3000) { say('closer'); lastHintAt = now; }
      lastSpokenBand = r.band;
      return;
    }
    if (r.band !== 'on' && now - lastVibAt > 300) {
      vibrate(PATTERNS[r.band]); tone(r.band === 'strong' ? 180 : 260, 0.06, 'square'); lastVibAt = now;
    }
    if ((r.band === 'medium' || r.band === 'strong') && now - lastHintAt > 3500) {
      say('hint_' + r.dir); lastHintAt = now;
    } else if (r.band === 'on' && lastSpokenBand !== 'on' && now - lastHintAt > 3500) {
      say('onTrack'); lastHintAt = now;
    }
    lastSpokenBand = r.band;
  }

  canvas.addEventListener('pointerdown', (e) => {
    if (finished) return;
    e.preventDefault(); canvas.setPointerCapture(e.pointerId);
    current = []; strokes.push(current); record(e); feedback(guide.update(norm(e))); draw();
  });
  canvas.addEventListener('pointermove', (e) => {
    if (finished || !current) return;
    e.preventDefault(); record(e); feedback(guide.update(norm(e))); draw();
  });
  const up = () => { current = null; };
  canvas.addEventListener('pointerup', up);
  canvas.addEventListener('pointercancel', up);

  function record(e) {
    const [x, y] = norm(e), last = current[current.length - 1];
    if (last && Math.hypot(last.x - x, last.y - y) < 0.004) return;       // skip tiny moves
    current.push({ x: +x.toFixed(4), y: +y.toFixed(4), t: Math.round(performance.now() - t0) });
  }

  // ---- finishing & saving -------------------------------------------------------------------
  async function save(completed) {
    const payload = {
      childId: state.child.id, levelId: level.id, completed,
      accuracy: +guide.accuracy.toFixed(3),
      strokes: strokes.filter((s) => s.length).map((s) => s.map((p) => [p.x, p.y, p.t])),
      durationMs: Math.round(performance.now() - t0),
    };
    if (!completed && !payload.strokes.length) return { queued: false };
   const res = await withCorner('Saving…', () => api.saveResult(payload));
    state.progress = await api.getProgress(state.child.id);
    return res;
  }

  async function complete() {
    if (finished) return;
    finished = true; draw();
    vibrate(PATTERNS.complete); tone(523, 0.15); setTimeout(() => tone(659, 0.15), 160); setTimeout(() => tone(784, 0.3), 320);
    sayText(level.done, `${level.id}.done`);
    announce(level.done);
    const res = await save(true);
    if (res.queued) say('offlineSaved');
    showEnd(level.done);
  }

  async function stopToday() {
    finished = true; stopSpeaking();
    await say('stopToday');
    await save(false);
    onExit();
  }

  function showEnd(msg) {
    const idx = state.levels.findIndex((l) => l.id === level.id);
    const next = state.levels[idx + 1];
    mount(h('div', { class: 'center' }, aaki(), h('h1', {}, msg),
      next ? bigButton('Next level', () => onNext(next), 'primary') : null,
           bigButton('▶ Watch my drawing', () => replayScreen({
        title: level.title, level, filename: `${state.child.nickname}-${level.id}`,
        strokes: strokes.filter((s) => s.length).map((s) => s.map((p) => [p.x, p.y, p.t])),
        onBack: () => showEnd(msg),
      })),
      bigButton('Play again', () => onNext(level)),
      bigButton('All levels', onExit)));
  }

  // ---- voice ------------------------------------------------------------------------------------------
  async function talk() {
    if (recording) { recording.stop(); return; }                           // tap again = stop early
    if (localStorage.getItem('aaki.mic') === 'off') return say('micOff');
    if (!speechSupported()) return say('micFailed');
    try {
      stopSpeaking();
      recording = listenOnce(getSettings().language);
      micBtn.classList.add('listening'); status.textContent = 'Listening…'; announce('Listening');
      const text = await recording.text;
      recording = null; micBtn.classList.remove('listening');
      status.textContent = text ? `You said: ${text}` : '';
      handle(classify(text));
    } catch (e) {
      console.warn(e); recording = null; micBtn.classList.remove('listening'); status.textContent = '';
      say('micFailed');
    }
  }

    async function leave(fn, key) {
    finished = true; stopSpeaking();
    await say(key);
    await save(false);
    fn();
  }

  function go(step) {
    const i = state.levels.findIndex((l) => l.id === level.id);
    const target = state.levels[i + step];
    if (!target) return say(step < 0 ? 'noPrev' : 'noNext');
    const open = step < 0 || new URLSearchParams(location.search).has('unlock')
      || state.progress[level.id]?.status === 'completed';
    if (!open) return say('noNext');
    return leave(() => onNext(target), step < 0 ? 'goPrev' : 'goNext');
  }


  function handle(intent) {
    const s = getSettings();
    switch (intent) {
      case 'stop': return stopToday();
      case 'repeat': return intro();
      case 'dontUnderstand': return sayText(level.explain || level.intro, `${level.id}.explain`);
      case 'whatDrawing': return say('whatDrawing', level.title);
      case 'pointsLeft': return say('pointsLeft', guide.remaining);
      case 'vibMore': applySettings({ ...s, vibration: s.vibration === 'low' ? 'medium' : 'high' }); vibrate(PATTERNS.medium); return say('vibMore');
      case 'vibLess': applySettings({ ...s, vibration: s.vibration === 'high' ? 'medium' : 'low' }); vibrate(PATTERNS.medium); return say('vibLess');
      case 'soundOff': applySettings({ ...s, feedback: 'vibration' }); return say('soundOff');
      case 'prevLevel': return go(-1);
      case 'nextLevel': return go(1);
      case 'restart': return leave(() => onNext(level), 'restart');
      case 'home': return leave(onExit, 'goHome');
      default: return say('notUnderstood');
    }
  }

  // ---- layout -------------------------------------------------------------------------------------------------
  mount(
    h('div', { class: 'level' },
      h('h1', {}, level.title),
      h('div', { class: 'canvas-wrap' }, canvas),
      status,
      h('div', { class: 'row' },
        micBtn,
        bigButton('🔁 Again', intro),
        bigButton('⏹ Stop for today', stopToday)),
    ),
  );
  requestAnimationFrame(() => { resize(); intro(); });
  window.addEventListener('resize', () => { if (canvas.isConnected) resize(); });
}
