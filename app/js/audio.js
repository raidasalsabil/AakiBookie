// Speech (recorded clips first, browser voice as a fallback), beeps and vibration.
export const DEFAULT_SETTINGS = {
  voice: true, volume: 1, speechRate: 1, vibration: 'medium', feedback: 'both', language: 'en',
};
let settings = { ...DEFAULT_SETTINGS };
export const applySettings = (s) => { settings = { ...DEFAULT_SETTINGS, ...(s || {}) }; };
export const getSettings = () => ({ ...settings });

const VIB = { off: 0, low: 0.6, medium: 1, high: 1.6 };
export const PATTERNS = {
  target: [40], reached: [30, 40, 30], soft: [15], medium: [40], strong: [90],
  complete: [100, 60, 100, 60, 300],
};

export function vibrate(pattern) {
  if (!('vibrate' in navigator) || settings.feedback === 'audio') return;   // iPhones don't support this
  const m = VIB[settings.vibration] ?? 1;
  if (!m) return;
  const p = Array.isArray(pattern) ? pattern : [pattern];
  navigator.vibrate(p.map((v, i) => (i % 2 === 0 ? Math.max(5, Math.round(v * m)) : v)));
}

let ctx = null;
export function unlockAudio() {
  try {
    ctx = ctx || new (window.AudioContext || window.webkitAudioContext)();
    if (ctx.state === 'suspended') ctx.resume();
  } catch { /* no WebAudio */ }
}
export function tone(freq = 660, dur = 0.12, type = 'sine') {
  if (settings.feedback === 'vibration' || settings.volume <= 0 || !ctx) return;
  try {
    const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime;
    o.type = type; o.frequency.value = freq;
    g.gain.setValueAtTime(0.18 * settings.volume, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(ctx.destination);
    o.start(t); o.stop(t + dur);
  } catch { /* ignore */ }
}

// Continuous proximity sound for the guided levels. Nodes are released on lift.
let guideTone = null;
export function startGuideTone() {
  if (guideTone || !ctx || settings.feedback === 'vibration' || settings.volume <= 0) return;
  try {
    const gain = ctx.createGain(), trem = ctx.createGain(), wobble = ctx.createGain();
    gain.gain.value = 0; trem.gain.value = 1; wobble.gain.value = 0;
    const osc = ctx.createOscillator(), lfo = ctx.createOscillator();
    osc.type = 'triangle'; osc.frequency.value = 380; lfo.frequency.value = 5;
    osc.connect(trem); trem.connect(gain); gain.connect(ctx.destination);
    lfo.connect(wobble); wobble.connect(trem.gain);
    osc.start(); lfo.start();
    guideTone = { gain, trem, wobble, osc, lfo };
  } catch { /* Web Audio may be unavailable. */ }
}
export function updateGuideTone(error) {
  if (!guideTone || !ctx) return;
  const t = ctx.currentTime, g = guideTone;
  const off = Math.max(0, Math.min(1, error));
  if (!off) {
    g.gain.gain.cancelScheduledValues(t);
    g.gain.gain.setValueAtTime(0, t);
    return;
  }
  g.gain.gain.setTargetAtTime(0.14 * settings.volume * Math.sqrt(off), t, 0.035);
  g.osc.frequency.setTargetAtTime(180 + 420 * off, t, 0.05);
  g.lfo.frequency.setTargetAtTime(2 + 16 * off, t, 0.05);
  g.wobble.gain.setTargetAtTime(0.55 * off, t, 0.05);
  g.trem.gain.setTargetAtTime(1 - 0.5 * off, t, 0.05);
}
export function stopGuideTone() {
  if (!guideTone) return;
  const g = guideTone; guideTone = null;
  try { g.osc.stop(); g.lfo.stop(); g.gain.disconnect(); g.trem.disconnect(); g.wobble.disconnect(); } catch { /* already stopped */ }
}

// ---- speech ----------------------------------------------------------------
let manifest = {};
let currentClip = null;
export async function loadAudioManifest() {
  try { const r = await fetch('audio/manifest.json'); if (r.ok) manifest = await r.json(); } catch { /* optional */ }
}
const talking = (on) => document.querySelector('.aaki')?.classList.toggle('talking', on);

export function stopSpeaking() {
  if (currentClip) { currentClip.pause(); currentClip = null; }
  if ('speechSynthesis' in window) speechSynthesis.cancel();
  talking(false);
}

function browserVoice(text, done) {
  if (!('speechSynthesis' in window)) return done();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = settings.language === 'bn' ? 'bn-BD' : 'en-US';
  u.rate = settings.speechRate; u.volume = settings.volume;
  u.onend = u.onerror = () => { talking(false); done(); };
  talking(true);
  speechSynthesis.speak(u);
}

export function speak(text, { key, interrupt = true } = {}) {
  if (!settings.voice || !text) return Promise.resolve();
  if (interrupt) stopSpeaking();
  return new Promise((resolve) => {
    const file = key && manifest[key];
    if (file) {
      const a = new Audio('audio/' + file);
      a.volume = settings.volume; a.playbackRate = settings.speechRate;
      currentClip = a; talking(true);
      a.onended = () => { talking(false); resolve(); };
      a.onerror = () => browserVoice(text, resolve);
      a.play().catch(() => browserVoice(text, resolve));
    } else {
      browserVoice(text, resolve);
    }
  });
}
