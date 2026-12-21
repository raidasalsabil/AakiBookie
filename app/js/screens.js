// The app flow: Aaki greets -> who is here -> terms + mic -> sign in -> child profile -> settings -> levels.
import { drawingApi } from './drawingApi.js';
import { h, mount, bigButton, aaki, logo, announce, withLoading, busyClick } from './ui.js';
import { api, isConfigured } from './api.js';
import { state } from './state.js';
import { T } from './script.js';
import { speak, applySettings, DEFAULT_SETTINGS, stopSpeaking } from './audio.js';
import { requestMic } from './voice.js';
import { levelScreen } from './levelScreen.js';
import { TERMS_VERSION } from './config.js';
import { teacherStart } from './teacher.js';
import { drawingsScreen } from './replay.js';
import { freestyleScreen } from './freestyle.js';
import { coursePage } from './course/coursePage.js';
import { classApi, friendly } from './classApi.js';

const say = (key, ...a) => speak(T(key, ...a), { key });
const AVATARS = [['star', '⭐'], ['tiger', '🐯'], ['fish', '🐠'], ['rocket', '🚀'], ['rainbow', '🌈'], ['turtle', '🐢']];
const avatarEmoji = (id) => (AVATARS.find((a) => a[0] === id) || AVATARS[0])[1];
const back = (fn) => bigButton('← Back', fn, 'ghost');
const field = (label, id, input) => h('div', { class: 'field' }, h('label', { for: id }, label), input);

// ---- entry point (called after "Tap to begin") --------------------------------------------------
export async function start({ welcomed = false } = {}) {
  try {
    const user = await api.getUser();
    if (user) {
      state.user = user;
      state.children = await withLoading('Signing you in…', () => api.listChildren());
      window.dispatchEvent(new Event('aaki:authenticated'));
      if (state.children.length) return chooseChild();          // returning user: skip greeting + terms
    }
  } catch (e) { console.warn('start check failed', e); }
  if (welcomed) who(); else greeting();
}

export function welcomeScreen(onBegin) {
  const begin = h('button', {
    class: 'landing-stage', type: 'button', 'aria-label': 'Tap Aaki to begin', onClick: onBegin,
  },
    h('span', { class: 'landing-bubble', 'aria-hidden': 'true' },
      h('span', {}, "Hi, I'm Aaki!"), h('strong', {}, "LET'S DRAW TOGETHER!")),
    logo(),
    h('span', { class: 'landing-hint', 'aria-hidden': 'true' }, 'Tap to begin'));
  mount(h('div', { class: 'landing' }, begin));
}

function greeting() {
  welcomeScreen(who);
  say('greet');
}

function who() {
  mount(h('div', { class: 'center' }, aaki(), h('h1', {}, 'Who is here today?'),
    bigButton('👨‍👩‍👧 Parent', terms, 'primary'),
    bigButton('🧑‍🏫 Teacher', () => teacherStart(who)),
    bigButton('🧒 Child with a class code', childCodeScreen),
    back(greeting)));
  say('askWho');
}

function comingSoon(what) {
  mount(h('div', { class: 'center' }, aaki(), h('h1', {}, `${what}: coming soon`),
    h('p', {}, 'This part is built in the next step. Parents can start now.'),
    bigButton('Back', who)));
}

// ---- terms + microphone consent -----------------------------------------------------------------------
function terms() {
  // DRAFT wording. Get it reviewed and translated into Bangla before real families use the app.
  const agree = h('input', { type: 'checkbox', id: 'agree' });
  const micMsg = h('p', { class: 'msg', 'aria-live': 'polite' }, state.micAllowed ? 'Microphone allowed.' : '');
  const next = h('button', { class: 'btn primary', type: 'button', disabled: true, onClick: afterTerms }, 'Continue');
  agree.addEventListener('change', () => { next.disabled = !agree.checked; });
  mount(h('div', { class: 'page' }, h('h1', {}, 'Before we start'),
    h('ul', { class: 'terms' },
      h('li', {}, h('strong', {}, 'We save: '), "your child's nickname, settings, level progress, and the lines they draw (for the time-lapse)."),
      h('li', {}, h('strong', {}, "We don't save voice recordings. "), 'When you tap the microphone, a short clip is sent to Google to turn it into text. We do not store the audio.'),
      h('li', {}, h('strong', {}, 'Who sees it: '), "you, the parent. A teacher sees progress and drawings only if your child joins their class."),
      h('li', {}, h('strong', {}, 'Picture Adventures: '), "answers Aaki asks (like who to draw) are saved with the picture. Only you can see them, not teachers."),
      h('li', {}, h('strong', {}, 'You can delete '), "your child's data at any time from the Parent corner.")),
    h('div', { class: 'row' },
      bigButton('🎤 Allow microphone', async () => {
        state.micAllowed = await requestMic();
        localStorage.setItem('aaki.mic', state.micAllowed ? 'on' : 'off');
        micMsg.textContent = state.micAllowed ? 'Microphone allowed.' : 'Microphone blocked. Buttons will be used instead.';
        say(state.micAllowed ? 'micAllowed' : 'micSkipped');
      }),
      bigButton('Use buttons only', () => { state.micAllowed = false; localStorage.setItem('aaki.mic', 'off'); micMsg.textContent = 'Buttons only.'; say('micSkipped'); }, 'ghost')),
    micMsg,
    h('label', { class: 'check' }, agree, " I'm a parent or guardian and I agree."),
    h('div', { class: 'row' }, back(who), next)));
  say('termsIntro');
}

async function afterTerms() {
  state.consent = { terms: TERMS_VERSION, mic: state.micAllowed };
  const user = isConfigured ? await api.getUser().catch(() => null) : await api.getUser();
  if (user) { state.user = user; await finishAuth(); }   // already signed in (or demo mode)
  else authScreen();
}

// ---- sign in / sign up ----------------------------------------------------------------------------------------
function authScreen() {
  const email = h('input', { id: 'email', type: 'email', autocomplete: 'email', required: true });
  const pw = h('input', { id: 'pw', type: 'password', autocomplete: 'current-password', minlength: 6, required: true });
  const msg = h('p', { class: 'msg', role: 'alert' }, '');
  const run = async (kind) => {
    msg.textContent = '';
    if (!email.value || pw.value.length < 6) { msg.textContent = 'Enter an email and a password of at least 6 characters.'; return; }
    try {
      const user = kind === 'up'
        ? await api.signUp(email.value.trim(), pw.value)
        : await api.signIn(email.value.trim(), pw.value);
      state.user = user || await api.getUser();
      await finishAuth();

    } catch (e) { msg.textContent = e.message || 'Something went wrong.'; }
  };
  mount(h('div', { class: 'page' }, h('h1', {}, 'Parent sign in'),
    h('div', { class: 'field' }, h('label', { for: 'email' }, 'Email'), email),
    h('div', { class: 'field' }, h('label', { for: 'pw' }, 'Password'), pw),
    msg,
    h('div', { class: 'row' }, bigButton('Sign in', busyClick(() => run('in'), 'Signing in…'), 'primary'), bigButton('Create account', busyClick(() => run('up'), 'Creating…'))),
    back(terms)));
  say('authPrompt');
}

async function finishAuth() {
  if (state.consent) { await api.recordConsent(state.consent).catch((e) => console.warn('consent not saved', e)); state.consent = null; }
  state.children = await api.listChildren();
  window.dispatchEvent(new Event('aaki:authenticated'));
  state.children.length ? chooseChild() : profileScreen();
}

// ---- child profile + settings -----------------------------------------------------------------------------------
function profileScreen(onBack = who) {
  let avatar = 'star';
  const name = h('input', { id: 'nick', type: 'text', maxlength: 30, autocomplete: 'off' });
  const picks = AVATARS.map(([id, emoji]) => {
    const b = h('button', { type: 'button', class: 'avatar' + (id === avatar ? ' on' : ''), 'aria-label': id, 'aria-pressed': id === avatar ? 'true' : 'false' }, emoji);
    b.addEventListener('click', () => {
      avatar = id;
      picks.forEach((p) => { const on = p === b; p.classList.toggle('on', on); p.setAttribute('aria-pressed', String(on)); });
    });
    return b;
  });
  const msg = h('p', { class: 'msg', role: 'alert' }, '');
  mount(h('div', { class: 'page' }, h('h1', {}, "Your child's profile"),
    h('div', { class: 'field' }, h('label', { for: 'nick' }, 'Nickname (no real names needed)'), name),
    h('div', { class: 'avatars', role: 'group', 'aria-label': 'Pick an avatar' }, picks), msg,
    bigButton('Next', () => {
      if (!name.value.trim()) { msg.textContent = 'Please enter a nickname.'; return; }
      settingsScreen({
        initial: DEFAULT_SETTINGS, submitLabel: 'Save and start',
        onSubmit: async (settings) => {
          const child = await api.createChild({ nickname: name.value.trim(), avatar, settings });
          state.children = [...state.children, child];
          selectChild(child);
        },
        onBack: () => profileScreen(onBack),
      });
    }, 'primary'), back(() => onBack())));
  say('profilePrompt');
}

function settingsScreen({ initial, submitLabel, onSubmit, onBack }) {
  const s = { ...DEFAULT_SETTINGS, ...initial };
  const sel = (id, label, opts, val) =>
    h('div', { class: 'field' }, h('label', { for: id }, label),
      h('select', { id }, opts.map(([v, t]) => h('option', { value: String(v), selected: String(v) === String(val) }, t))));
  const voice = h('input', { type: 'checkbox', id: 'voice', checked: !!s.voice });
  const msg = h('p', { class: 'msg', role: 'alert' }, '');
  const get = (id) => document.getElementById(id).value;
  mount(h('div', { class: 'page' }, h('h1', {}, 'How should Aaki help?'),
    h('label', { class: 'check' }, voice, ' Voice guidance on'),
    sel('rate', 'Speech speed', [[0.8, 'Slow'], [1, 'Normal'], [1.2, 'Fast']], s.speechRate),
    sel('vib', 'Vibration strength', [['off', 'Off'], ['low', 'Low'], ['medium', 'Medium'], ['high', 'High']], s.vibration),
    sel('fb', 'Feedback type', [['both', 'Sound and vibration'], ['audio', 'Sound only'], ['vibration', 'Vibration only']], s.feedback),
    sel('tutor', 'Aaki in drawing adventures', [['chatty', 'Chatty: comments as I draw'], ['calm', 'Calm: only when I ask']], s.tutor || 'chatty'),
    sel('lang', 'Aaki speaks', [['en', 'English'], ['bn', 'Bangla (needs recorded clips)']], s.language),
    msg,
    h('div', { class: 'row' }, back(onBack),
      bigButton(submitLabel, busyClick(async () => {
        const settings = { voice: voice.checked, speechRate: Number(get('rate')), vibration: get('vib'), feedback: get('fb'), language: get('lang'), tutor: get('tutor'), volume: 1 };
        try { await onSubmit(settings); } catch (e) { msg.textContent = e.message || 'Could not save.'; }
      }, 'Saving…'), 'primary'))));
  say('settingsPrompt');
}

// ---- choosing a child and a level -----------------------------------------------------------------------------------
function chooseChild() {
  if (state.children.length === 1) return selectChild(state.children[0]);
  mount(h('div', { class: 'center' }, aaki(), h('h1', {}, "Who's drawing?"),
    state.children.map((c) => bigButton(`${avatarEmoji(c.avatar)} ${c.nickname}`, () => selectChild(c), 'primary')),
    bigButton('＋ Add a child', () => profileScreen(chooseChild), 'ghost'), back(who)));
}

async function selectChild(child) {
  state.child = child;
  applySettings(child.settings);
  await withLoading(`Getting ${child.nickname}'s levels ready…`, async () => {
    state.progress = await api.getProgress(child.id);
    state.homework = await classApi.homework(child.id).catch(() => []);   // offline or no class: just none
  });
  levelSelect();
}

const pathSvg = (tag, attrs) => {
  const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
  Object.entries(attrs).forEach(([key, value]) => el.setAttribute(key, value));
  return el;
};

function pathIcon(status) {
  const svg = pathSvg('svg', { viewBox: '0 0 24 24', 'aria-hidden': 'true' });
  const shapes = {
    done: 'M5 12l4 4L19 6',
    current: 'M12 2l3.1 6.3 6.9 1-5 4.9 1.2 6.9L12 17.8l-6.2 3.3L7 14.2l-5-4.9 6.9-1z',
    locked: 'M7 10V7a5 5 0 0 1 10 0v3M5 10h14v11H5z',
  };
  svg.append(pathSvg('path', {
    d: shapes[status], fill: status === 'current' ? 'currentColor' : 'none',
    stroke: 'currentColor', 'stroke-width': '2.2', 'stroke-linecap': 'round', 'stroke-linejoin': 'round',
  }));
  return svg;
}

function pathLink(from, to) {
  const svg = pathSvg('svg', {
    class: 'path-link', viewBox: '0 0 100 100', preserveAspectRatio: 'none', 'aria-hidden': 'true',
  });
  const d = 'M' + from + ' 0 C' + from + ' 50 ' + to + ' 50 ' + to + ' 100';
  svg.append(pathSvg('path', { d, 'vector-effect': 'non-scaling-stroke' }));
  return svg;
}

function levelPreview(level) {
  const points = (level.points || []).filter((p) => Array.isArray(p) && Number.isFinite(p[0]) && Number.isFinite(p[1]));
  const svg = pathSvg('svg', { class: 'level-preview', viewBox: '0 0 76 54', 'aria-hidden': 'true' });
  if (points.length < 2) return svg;
  const xs = points.map((p) => p[0]), ys = points.map((p) => p[1]);
  const minX = Math.min(...xs), maxX = Math.max(...xs);
  const minY = Math.min(...ys), maxY = Math.max(...ys);
  const scale = Math.min(58 / Math.max(maxX - minX, 0.0001), 38 / Math.max(maxY - minY, 0.0001));
  const coords = points.map(([x, y]) => [
    38 + (x - (minX + maxX) / 2) * scale,
    27 + (y - (minY + maxY) / 2) * scale,
  ]);
  const d = coords.map(([x, y], i) => (i ? 'L' : 'M') + x.toFixed(2) + ' ' + y.toFixed(2)).join(' ') + (level.closed ? ' Z' : '');
  svg.append(pathSvg('path', { d, class: 'preview-guide' }));
  svg.append(pathSvg('path', { d, class: 'preview-ink', pathLength: '1' }));
  return svg;
}
function levelSelect() {
  const unlockAll = new URLSearchParams(location.search).has('unlock');
  const homework = (state.homework || []).filter((a) => state.levels.some((l) => l.id === a.level_id));
  const hwLevels = new Set(homework.map((a) => a.level_id));
  const positions = [50, 35, 25, 35, 50, 65, 75, 65];
  const nodes = state.levels.map((l, i) => {
    const done = state.progress[l.id]?.status === 'completed';
    const open = done || unlockAll || i === 0 || hwLevels.has(l.id) || state.progress[state.levels[i - 1].id]?.status === 'completed';
    const status = done ? 'done' : open ? 'current' : 'locked';
    const label = done ? 'Completed' : open ? 'Play' : 'Locked';
    const x = positions[i % positions.length];
    const row = h('div', {
      class: 'path-step ' + (x <= 50 ? 'label-right' : 'label-left'),
      style: '--node-x:' + x + '%',
    });
    if (i < state.levels.length - 1) row.append(pathLink(x, positions[(i + 1) % positions.length]));
    row.append(h('button', {
      class: 'path-node ' + status, type: 'button', disabled: !open,
      'aria-label': 'Level ' + (l.levelNumber || i + 1) + ': ' + l.title + '. ' + label,
      onClick: () => playLevel(l),
    }, h('span', { class: 'path-icon' }, pathIcon(status))));
    row.append(h('div', { class: 'path-label', 'aria-hidden': 'true' },
      h('div', { class: 'path-label-text' },
        h('small', {}, 'Level ' + (l.levelNumber || i + 1) + ' · ' + label),
        h('strong', {}, l.title)),
      levelPreview(l)));
    return row;
  });
  const completed = state.levels.filter((l) => state.progress[l.id]?.status === 'completed').length;
  const hw = homework.length
    ? h('section', { class: 'homework', 'aria-label': 'Homework' }, h('h2', {}, 'Homework'),
      homework.map((a) => {
        const lvl = state.levels.find((l) => l.id === a.level_id);
        const due = a.due_at ? ' · due ' + new Date(a.due_at).toLocaleDateString() : '';
        return h('button', { class: 'btn hw', type: 'button', onClick: () => playLevel(lvl) }, '📚 ' + a.title + due);
      }))
    : null;
  const freestyleBtn = h('button', {
    class: 'freestyle-btn', type: 'button', 'aria-label': 'Freestyle drawing. Draw anything with colours and brushes.',
    onClick: () => freestyleScreen({ onExit: levelSelect }),
  }, h('span', { class: 'fs-ico' }, '🎨'), h('span', {}, h('strong', {}, 'Freestyle'), h('small', {}, 'Draw anything')));
  const coursesBtn = h('button', {
    class: 'freestyle-btn courses-btn', type: 'button', 'aria-label': 'Courses. Picture Adventures with Aaki.',
    onClick: () => coursePage({ onExit: levelSelect }),
  }, h('span', { class: 'fs-ico' }, '📚'), h('span', {}, h('strong', {}, 'Courses'), h('small', {}, 'Picture Adventures')));
  mount(h('div', { class: 'page' },
    back(who),
    h('div', { class: 'toprow' }, freestyleBtn, coursesBtn),
    h('header', { class: 'path-hero' }, logo(),
      h('div', {}, h('h1', {}, avatarEmoji(state.child.avatar) + ' Hi ' + state.child.nickname + '!'),
        h('p', {}, 'Your drawing adventure'),
        h('span', { class: 'path-count' }, completed + ' / ' + state.levels.length + ' completed'))),
    hw,
    h('section', { class: 'learning-path', 'aria-label': 'Drawing levels' }, nodes),
    h('div', { class: 'row' }, bigButton('Parent corner', parentGate, 'ghost'))));
  say('levelSelect', state.child.nickname);
}
function playLevel(level) {
  levelScreen({ level, onExit: levelSelect, onNext: playLevel });
}

// ---- parent corner (behind a simple maths check) ---------------------------------------------------------------------------
function parentGate() {
  const a = 6 + Math.floor(Math.random() * 4), b = 4 + Math.floor(Math.random() * 6);
  const ans = h('input', { id: 'ans', type: 'number', inputmode: 'numeric' });
  const msg = h('p', { class: 'msg', role: 'alert' }, '');
  stopSpeaking();
  mount(h('div', { class: 'page' }, h('h1', {}, 'Parents only'),
    h('div', { class: 'field' }, h('label', { for: 'ans' }, `What is ${a} + ${b}?`), ans), msg,
    h('div', { class: 'row' }, back(levelSelect),
      bigButton('Continue', () => (Number(ans.value) === a + b ? parentMenu() : (msg.textContent = 'Not quite. Try again.')), 'primary'))));
}

function parentMenu() {
  const c = state.child;
  mount(h('div', { class: 'page' }, h('h1', {}, 'Parent corner'),
    bigButton('⚙️ Change settings', () => settingsScreen({
      initial: c.settings, submitLabel: 'Save',
      onSubmit: async (settings) => { state.child = await api.updateChild(c.id, { settings }); applySettings(settings); parentMenu(); },
      onBack: parentMenu,
    })),
    bigButton('🎞 My drawings', () => drawingsScreen(c, parentMenu)),
    bigButton('🧹 Clear drawing history', busyClick(async () => {
      if (!confirm(`Delete all of ${c.nickname}'s level drawings? Completed levels stay completed. This cannot be undone.`)) return;
      await drawingApi.clear(c.id);
      announce('Drawing history cleared');
    }, 'Clearing…'), 'danger'),
    isConfigured ? bigButton('🏫 Join a class', joinClassScreen) : null,
    bigButton('🔄 Switch child', () => { state.children.length > 1 ? chooseChild() : profileScreen(parentMenu); }),
    bigButton(`🗑 Delete ${c.nickname}'s data`, busyClick(async () => {
      if (!confirm(`Delete ${c.nickname} and all progress and drawings? This cannot be undone.`)) return;
      await api.deleteChild(c.id);
      state.children = state.children.filter((k) => k.id !== c.id);
      state.child = null;
      announce('Deleted');
      state.children.length ? chooseChild() : profileScreen();
    }, 'Deleting…'), 'danger'),
    isConfigured ? bigButton('Sign out', async () => { await api.signOut(); state.user = null; state.children = []; state.child = null; greeting(); }, 'ghost') : null,
    back(levelSelect)));
}

// ---- classes: a child joins with a code ---------------------------------------------------------------------------
function childCodeScreen() {
  if (!isConfigured) return comingSoon('Class codes (needs the Supabase backend)');
  const code = h('input', { id: 'code', type: 'text', maxlength: 6, autocapitalize: 'characters', autocomplete: 'off' });
  const nick = h('input', { id: 'cnick', type: 'text', maxlength: 30, autocomplete: 'off' });
  const msg = h('p', { class: 'msg', role: 'alert' }, '');
  mount(h('div', { class: 'page' }, h('h1', {}, 'Join your class'),
    field('Class code', 'code', code), field('Your nickname (no real names needed)', 'cnick', nick), msg,
    h('div', { class: 'row' }, back(who),
      bigButton('Join', busyClick(async () => {
        msg.textContent = '';
        if (!code.value.trim() || !nick.value.trim()) { msg.textContent = 'Enter the class code and a nickname.'; return; }
        let child = null;
        try {
          let user = await api.getUser();
          if (!user) { await classApi.anonSignIn(); user = await api.getUser(); }
          state.user = user;
          child = await api.createChild({ nickname: nick.value.trim(), avatar: 'star', settings: DEFAULT_SETTINGS });
          await classApi.joinClass(code.value, child.id);
          state.children = [...state.children, child];
          localStorage.setItem('aaki.mic', 'off');          // no parent consent for the mic on this path
          selectChild(child);
        } catch (e) {
          if (child) await api.deleteChild(child.id).catch(() => {});     // don't leave an orphan profile
          msg.textContent = /anonymous/i.test(e.message || '')
            ? 'Joining with a code needs anonymous sign-ins turned on. Ask a parent to join from the Parent corner.'
            : friendly(e);
        }
      }, 'Joining…'), 'primary'))));
}

// ---- classes: a parent joins from the Parent corner ---------------------------------------------------------------
async function joinClassScreen() {
  const code = h('input', { id: 'jcode', type: 'text', maxlength: 6, autocapitalize: 'characters', autocomplete: 'off' });
  const msg = h('p', { class: 'msg', role: 'alert', 'aria-live': 'polite' }, '');
  let joined = [];
  try { joined = await classApi.childClasses(state.child.id); } catch { /* offline: show empty list */ }
  mount(h('div', { class: 'page' }, h('h1', {}, `${state.child.nickname}'s classes`),
    joined.length
      ? h('ul', { class: 'terms' }, joined.map((j) => h('li', {}, (j.classes && j.classes.name) || 'Class')))
      : h('p', {}, 'Not in a class yet.'),
    field('Class code', 'jcode', code), msg,
    h('div', { class: 'row' }, back(parentMenu),
      bigButton('Join class', busyClick(async () => {
        try {
          const r = await classApi.joinClass(code.value, state.child.id);
          state.homework = await classApi.homework(state.child.id).catch(() => []);
          announce(`Joined ${r.name}`);
          joinClassScreen();
        } catch (e) { msg.textContent = friendly(e); }
      }, 'Joining…'), 'primary'))));
}
