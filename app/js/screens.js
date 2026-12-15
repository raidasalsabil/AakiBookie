// The app flow: Aaki greets -> who is here -> terms + mic -> sign in -> child profile -> settings -> levels.
import { h, mount, bigButton, aaki, announce } from './ui.js';
import { api, isConfigured } from './api.js';
import { state } from './state.js';
import { T } from './script.js';
import { speak, applySettings, DEFAULT_SETTINGS, stopSpeaking } from './audio.js';
import { requestMic } from './voice.js';
import { levelScreen } from './levelScreen.js';
import { TERMS_VERSION } from './config.js';

const say = (key, ...a) => speak(T(key, ...a), { key });
const AVATARS = [['star', '⭐'], ['tiger', '🐯'], ['fish', '🐠'], ['rocket', '🚀'], ['rainbow', '🌈'], ['turtle', '🐢']];
const avatarEmoji = (id) => (AVATARS.find((a) => a[0] === id) || AVATARS[0])[1];
const back = (fn) => bigButton('← Back', fn, 'ghost');

// ---- entry point (called after "Tap to begin") --------------------------------------------------
export async function start() {
  try {
    const user = await api.getUser();
    if (user) {
      state.user = user;
      state.children = await api.listChildren();
      if (state.children.length) return chooseChild();          // returning user: skip greeting + terms
    }
  } catch (e) { console.warn('start check failed', e); }
  greeting();
}

function greeting() {
  mount(h('div', { class: 'center' }, aaki(), h('h1', {}, "Hi, I'm Aaki!"),
    h('p', {}, 'I help you draw with your ears and your fingers.'),
    bigButton('Next', who, 'primary')));
  say('greet');
}

function who() {
  mount(h('div', { class: 'center' }, aaki(), h('h1', {}, 'Who is here today?'),
    bigButton('👨‍👩‍👧 Parent', terms, 'primary'),
    bigButton('🧑‍🏫 Teacher', () => comingSoon('Teacher dashboard')),
    bigButton('🧒 Child with a class code', () => comingSoon('Class codes')),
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
      h('li', {}, h('strong', {}, 'Who sees it: '), "you, the parent. A teacher only sees progress if you join their class."),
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
      if (kind === 'up') await api.signUp(email.value.trim(), pw.value); else await api.signIn(email.value.trim(), pw.value);
      state.user = await api.getUser();
      await finishAuth();
    } catch (e) { msg.textContent = e.message || 'Something went wrong.'; }
  };
  mount(h('div', { class: 'page' }, h('h1', {}, 'Parent sign in'),
    h('div', { class: 'field' }, h('label', { for: 'email' }, 'Email'), email),
    h('div', { class: 'field' }, h('label', { for: 'pw' }, 'Password'), pw),
    msg,
    h('div', { class: 'row' }, bigButton('Sign in', () => run('in'), 'primary'), bigButton('Create account', () => run('up'))),
    back(terms)));
  say('authPrompt');
}

async function finishAuth() {
  if (state.consent) { await api.recordConsent(state.consent).catch((e) => console.warn('consent not saved', e)); state.consent = null; }
  state.children = await api.listChildren();
  state.children.length ? chooseChild() : profileScreen();
}

// ---- child profile + settings -----------------------------------------------------------------------------------
function profileScreen() {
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
        onBack: profileScreen,
      });
    }, 'primary')));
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
    sel('lang', 'Aaki speaks', [['en', 'English'], ['bn', 'Bangla (needs recorded clips)']], s.language),
    msg,
    h('div', { class: 'row' }, back(onBack),
      bigButton(submitLabel, async () => {
        const settings = { voice: voice.checked, speechRate: Number(get('rate')), vibration: get('vib'), feedback: get('fb'), language: get('lang'), volume: 1 };
        try { await onSubmit(settings); } catch (e) { msg.textContent = e.message || 'Could not save.'; }
      }, 'primary'))));
  say('settingsPrompt');
}

// ---- choosing a child and a level -----------------------------------------------------------------------------------
function chooseChild() {
  if (state.children.length === 1) return selectChild(state.children[0]);
  mount(h('div', { class: 'center' }, aaki(), h('h1', {}, "Who's drawing?"),
    state.children.map((c) => bigButton(`${avatarEmoji(c.avatar)} ${c.nickname}`, () => selectChild(c), 'primary')),
    bigButton('＋ Add a child', profileScreen, 'ghost')));
}

async function selectChild(child) {
  state.child = child;
  applySettings(child.settings);
  state.progress = await api.getProgress(child.id);
  levelSelect();
}

function levelSelect() {
  const unlockAll = new URLSearchParams(location.search).has('unlock');     // add ?unlock=1 for demos
  const cards = state.levels.map((l, i) => {
    const done = state.progress[l.id]?.status === 'completed';
    const open = unlockAll || i === 0 || state.progress[state.levels[i - 1].id]?.status === 'completed';
    const label = done ? 'Done ✓' : open ? 'Play' : 'Locked';
    const b = h('button', {
      class: 'level-card' + (done ? ' done' : '') + (open ? '' : ' locked'), type: 'button', disabled: !open,
      'aria-label': `Level ${i + 1}: ${l.title}. ${label}`, onClick: () => playLevel(l),
    }, h('span', { class: 'num' }, i + 1), h('span', { class: 'ttl' }, l.title), h('span', { class: 'tag' }, label));
    return b;
  });
  mount(h('div', { class: 'page' },
    h('h1', {}, `${avatarEmoji(state.child.avatar)} Hi ${state.child.nickname}!`),
    h('div', { class: 'levels' }, cards),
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
    bigButton('🔄 Switch child', () => { state.children.length > 1 ? chooseChild() : profileScreen(); }),
    bigButton(`🗑 Delete ${c.nickname}'s data`, async () => {
      if (!confirm(`Delete ${c.nickname} and all progress and drawings? This cannot be undone.`)) return;
      await api.deleteChild(c.id);
      state.children = state.children.filter((k) => k.id !== c.id);
      state.child = null;
      announce('Deleted');
      state.children.length ? chooseChild() : profileScreen();
    }, 'danger'),
    isConfigured ? bigButton('Sign out', async () => { await api.signOut(); state.user = null; state.children = []; state.child = null; greeting(); }, 'ghost') : null,
    back(levelSelect)));
}
