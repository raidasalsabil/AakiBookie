// The dot-to-dot drawing screen: finger tracking, haptic guidance, voice, saving.
import { h, mount, bigButton, aaki, announce, withCorner } from './ui.js';
import { PathGuide, dist, distToSegment, band, direction } from './engine.js';
import { speak, stopSpeaking, vibrate, tone, PATTERNS, getSettings, applySettings, startGuideTone, updateGuideTone, stopGuideTone } from './audio.js';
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
  let lastVibAt = 0, lastHintAt = -Infinity, lastSpokenBand = 'on', recording = null;

  const say = (key, ...args) => speak(T(key, ...args), { key });
  const sayText = (text, key) => speak(text, { key });
  const intro = () => sayText(`${level.intro} ${level.start_hint}`, `${level.id}.intro`);

  const canvas = h('canvas', { class: 'draw', role: 'img', 'aria-label': `Drawing area. ${level.title}. ${level.start_hint}` });
  const ctx = canvas.getContext('2d');
  const status = h('p', { class: 'status', 'aria-live': 'polite' }, '');
  const micBtn = h('button', { class: 'btn mic', type: 'button', 'aria-label': 'Talk to Aaki', onClick: talk }, '🎤 Talk');

  let mode = 'navigate', curtain = false, pointer = null, finger = null;
  let startFound = false;
  let vibrating = false, hintPlaying = false, hintId = 0, lastHintDir = '';
  const events = new AbortController();
  const dots = level.type === 'dots';
  const clamp = (v) => Math.max(0, Math.min(1, v));
  const modeBtn = h('button', { class: 'btn small', type: 'button', 'aria-pressed': 'false', onClick: toggleMode }, 'Navigate · Q');
  const curtainBtn = h('button', { class: 'btn small', type: 'button', 'aria-pressed': 'false', onClick: toggleCurtain }, 'Screen curtain');
  function endTouch() {
    pointer = null; finger = null; current = null;
    quietFeedback(); stopGuideTone();
  }
  function quietFeedback() {
    updateGuideTone(0);
    if (vibrating) {
      try { navigator.vibrate?.(0); } catch { /* vibration unavailable */ }
      vibrating = false;
    }
    if (hintPlaying) {
      hintPlaying = false; hintId++; stopSpeaking();
    }
  }
  function cleanup() { endTouch(); events.abort(); }
  function toggleMode() {
    if (finished) return;
    endTouch(); mode = mode === 'navigate' ? 'draw' : 'navigate';
    const drawing = mode === 'draw';
    modeBtn.textContent = drawing ? 'Draw · Q' : 'Navigate · Q';
    modeBtn.setAttribute('aria-pressed', String(drawing));
    status.textContent = drawing ? 'Draw mode. Trace the route.' : 'Navigate mode. Explore without drawing.';
    sayText(status.textContent); draw();
  }
  function toggleCurtain() {
    curtain = !curtain; curtainBtn.setAttribute('aria-pressed', String(curtain));
    status.textContent = curtain ? 'Screen curtain on. Follow the sound and vibration.' : 'Screen curtain off.';
    sayText(status.textContent); draw();
  }
  function resize() {
    const r = canvas.getBoundingClientRect(), dpr = window.devicePixelRatio || 1;
    canvas.width = Math.max(1, Math.round(r.width * dpr));
    canvas.height = Math.max(1, Math.round(r.height * dpr));
    draw();
  }
  function draw() {
    const w = canvas.width, hh = canvas.height;
    ctx.fillStyle = '#FFFDF8'; ctx.fillRect(0, 0, w, hh);
    if (curtain && !finished) {
      ctx.fillStyle = '#2B2140'; ctx.fillRect(0, 0, w, hh);
      ctx.fillStyle = '#FFFDF8'; ctx.textAlign = 'center'; ctx.font = 'bold ' + Math.round(w * 0.035) + 'px sans-serif';
      ctx.fillText('Screen curtain on', w / 2, hh / 2); return;
    }
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    const path = (pts, color, width) => {
      if (!pts.length) return;
      ctx.beginPath(); pts.forEach(([x, y], i) => i ? ctx.lineTo(x * w, y * hh) : ctx.moveTo(x * w, y * hh));
      ctx.strokeStyle = color; ctx.lineWidth = w * width; ctx.stroke();
    };
    if (!dots) path(guide.pts, 'rgba(62,139,255,.34)', 0.009);
    for (const stroke of strokes) path(stroke.map((p) => [p.x, p.y]), '#2F6FDB', 0.01);
    if (dots) {
      const count = level.points.length;
      level.points.forEach(([x, y], i) => {
        const done = finished || i < guide.i, target = !finished && (i === guide.i || (guide.i === count && i === 0));
        ctx.beginPath(); ctx.arc(x * w, y * hh, w * (target ? 0.035 : 0.023), 0, Math.PI * 2);
        ctx.fillStyle = done ? '#2E8B3E' : target ? '#D6336C' : '#FFFDF8'; ctx.fill();
        ctx.strokeStyle = '#2B2140'; ctx.lineWidth = w * 0.005; ctx.stroke();
      });
    }
    if (finger && mode === 'navigate') {
      ctx.beginPath(); ctx.arc(finger[0] * w, finger[1] * hh, w * 0.018, 0, Math.PI * 2);
      ctx.fillStyle = '#D6336C'; ctx.fill();
    }
  }
  const norm = (e) => {
    const r = canvas.getBoundingClientRect();
    return [clamp((e.clientX - r.left) / r.width), clamp((e.clientY - r.top) / r.height)];
  };
  function inspect(p) {
    const target = guide.pts[guide.i];
    if (!target) return null;
    let nearest = target, d = dist(p, target);
    if (guide.i !== 0) {
      const a = guide.pts[guide.i - 1], dx = target[0] - a[0], dy = target[1] - a[1];
      const len = dx * dx + dy * dy;
      const t = len ? clamp(((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / len) : 0;
      nearest = [a[0] + t * dx, a[1] + t * dy];
      d = distToSegment(p, a, target);
      if (d <= guide.tol) nearest = target;
    }
    return { target, d, band: band(d, guide.tol), dir: direction(p, nearest) };
  }
  function track(e) {
    if (finished) return;
    finger = norm(e);
    const info = inspect(finger);
    if (!info) return;
    const error = clamp((info.d - guide.tol) / 0.22);
    if (info.band === 'on') quietFeedback();
    else updateGuideTone(error);
    const now = performance.now();
    if (mode === 'draw') {
      const last = current && current[current.length - 1];
      if (current && (!last || Math.hypot(last.x - finger[0], last.y - finger[1]) >= 0.004))
        current.push({ x: +finger[0].toFixed(4), y: +finger[1].toFixed(4), t: Math.round(now - t0) });
      const r = guide.update(finger);
      if (r.reached) {
        if (r.done) { endTouch(); complete(); return; }
        lastSpokenBand = 'on';
      }
    } else if (guide.i === 0 && dist(finger, info.target) <= guide.tol * 1.2) {
      if (!startFound) {
        startFound = true;
        status.textContent = 'Start found. Switch to Draw when ready.';
      }
    }
    if (info.band !== 'on') {
      const interval = { soft: 450, medium: 270, strong: 130 }[info.band];
      if (!vibrating || now - lastVibAt >= interval) {
        vibrate(PATTERNS[info.band]); vibrating = true; lastVibAt = now;
      }
      const wait = lastHintDir && lastHintDir !== info.dir ? 1200 : 3000;
      if (now - lastHintAt >= wait) {
        lastHintAt = now; lastHintDir = info.dir; hintPlaying = true;
        const id = ++hintId;
        Promise.resolve(say('hint_' + info.dir)).finally(() => { if (id === hintId) hintPlaying = false; });
      }
    }
    lastSpokenBand = info.band;
    if (startFound && mode === 'navigate' && guide.i === 0 && info.d <= guide.tol * 1.2)
      status.textContent = 'Start found. Switch to Draw when ready.';
    else status.textContent = mode === 'navigate' ? 'Navigating · ' + info.band : 'Drawing · ' + info.band;
    draw();
  }
  canvas.addEventListener('pointerdown', (e) => {
    if (finished || pointer !== null || e.button > 0) return;
    e.preventDefault(); pointer = e.pointerId; canvas.setPointerCapture(e.pointerId);
    if (mode === 'draw') { current = []; strokes.push(current); }
    startGuideTone(); track(e);
  });
  canvas.addEventListener('pointermove', (e) => {
    if (pointer !== e.pointerId) return;
    e.preventDefault(); track(e);
  });
  const up = (e) => { if (pointer === e.pointerId) { endTouch(); draw(); } };
  canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
  document.addEventListener('keydown', (e) => {
    if (!canvas.isConnected) { cleanup(); return; }
    if (e.key.toLowerCase() === 'q' && !e.repeat && !/input|textarea|select/i.test(document.activeElement.tagName)) toggleMode();
  }, { signal: events.signal });
  window.addEventListener('resize', () => { if (canvas.isConnected) resize(); else cleanup(); }, { signal: events.signal });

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
    cleanup(); onExit();
  }

  function showEnd(msg) {
    cleanup();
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
    cleanup(); fn();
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

  // ---- layout ------------------------------------------------------------------
  mount(
    h('div', { class: 'level' },
      bigButton('Back to levels', () => leave(onExit, 'goHome'), 'ghost'),
      h('h1', {}, level.title),
      h('div', { class: 'row' }, modeBtn, curtainBtn),
      h('div', { class: 'canvas-wrap' }, canvas),
      status,
      h('div', { class: 'row' }, micBtn,
        bigButton('Again', intro), bigButton('Stop for today', stopToday))),
  );
  status.textContent = 'Navigate first. Press Q or tap the mode button to draw.';
  requestAnimationFrame(() => { resize(); intro(); });
}
