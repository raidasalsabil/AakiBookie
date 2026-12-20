// Tiny DOM helpers (no framework).
export function h(tag, props = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (k === 'class') el.className = v;
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
    else if (v === true) el.setAttribute(k, '');
    else if (v !== false && v != null) el.setAttribute(k, v);
  }
  for (const kid of kids.flat(Infinity)) {
    if (kid == null || kid === false) continue;
    el.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
  }
  return el;
}

export function mount(...nodes) {
  document.body.classList.remove('splash');            // back to the normal cream background
  const app = document.getElementById('app');
  app.replaceChildren(...nodes);
  const h1 = app.querySelector('h1');
  if (h1) { h1.tabIndex = -1; h1.focus({ preventScroll: true }); }   // screen readers read the new title
  window.scrollTo(0, 0);
}

export function announce(msg) {
  const a = document.getElementById('announcer');
  a.textContent = '';
  setTimeout(() => { a.textContent = msg; }, 50);
}

export const bigButton = (label, onClick, cls = '') =>
  h('button', { class: 'btn ' + cls, type: 'button', onClick }, label);

// ---- loading states --------------------------------------------------------------------------
// The animated AakiBookie logo (looping WebP). `small` = the lighter 160px version for the corner chip.
// People who prefer reduced motion get a still frame instead.
export function logo({ small = false } = {}) {
  const s = small ? '-small' : '';
  return h('picture', { class: 'logo', 'aria-hidden': 'true' },
    h('source', { media: '(prefers-reduced-motion: reduce)', srcset: `assets/logo-still${s}.webp` }),
    h('img', { src: `assets/logo-loop${s}.webp`, alt: '', decoding: 'async', draggable: 'false' }));
}

// Turns the yellow app-colour background on or off (used by the big loading page and the title screen).
export const setSplash = (on) => document.body.classList.toggle('splash', !!on);

// BIG loading: a whole page is loading. Logo in the middle on the yellow background; after 8 s a hint appears.
export function loadingScreen(message = 'Loading…') {
  const hint = h('p', { class: 'loading-msg', 'aria-live': 'polite' }, '');
  mount(h('div', { class: 'center loading', 'aria-busy': 'true' }, logo(), h('h1', {}, message),
    h('div', { class: 'dots', 'aria-hidden': 'true' }, h('span'), h('span'), h('span')), hint));
  setSplash(true);
  setTimeout(() => { if (hint.isConnected) hint.textContent = 'Still working… please check your internet connection.'; }, 8000);
}

// Runs fn(); shows the loading page only if it takes longer than `delay` ms (so quick loads don't flash).
// The caller mounts the next screen when fn() is done.
export async function withLoading(message, fn, delay = 200) {
  const t = setTimeout(() => loadingScreen(message), delay);
  try { return await fn(); } finally { clearTimeout(t); }
}

// SMALL loading: something is happening in the background (saving, syncing, a button action).
// A little logo chip appears in the TOP-LEFT corner; it never blocks taps. Fast actions (< 0.2 s) show nothing.
let cCount = 0, cShowT = 0, cHideT = 0, cShownAt = 0;
function cornerEl() {
  let el = document.getElementById('corner-loader');
  if (!el) {
    el = h('div', { id: 'corner-loader', role: 'status', 'aria-live': 'polite' }, logo({ small: true }), h('span', { class: 'lbl' }, ''));
    document.body.append(el);
  }
  return el;
}
export function cornerStart(label = 'Loading…') {
  cCount++;
  const el = cornerEl(); el.querySelector('.lbl').textContent = label;
  clearTimeout(cHideT);
  if (!el.classList.contains('on') && !cShowT) {
    cShowT = setTimeout(() => { cShowT = 0; if (cCount > 0) { el.classList.add('on'); cShownAt = Date.now(); } }, 200);
  }
}
export function cornerEnd() {
  cCount = Math.max(0, cCount - 1);
  if (cCount > 0) return;
  clearTimeout(cShowT); cShowT = 0;
  const el = cornerEl();
  if (!el.classList.contains('on')) return;
  const wait = Math.max(0, 700 - (Date.now() - cShownAt));            // let the logo play for a moment first
  cHideT = setTimeout(() => { if (cCount === 0) el.classList.remove('on'); }, wait);
}
export async function withCorner(label, fn) {
  cornerStart(label);
  try { return await fn(); } finally { cornerEnd(); }
}

// Disables a button and shows a label while an async action runs (stops double taps). Also shows the corner logo.
export async function withBusy(btn, fn, label = 'Please wait…') {
  if (!btn || btn.disabled) return;
  const old = btn.textContent;
  btn.disabled = true; btn.setAttribute('aria-busy', 'true'); btn.textContent = label;
  cornerStart(label);
  try { return await fn(); }
  finally {
    cornerEnd();
    if (btn.isConnected) { btn.disabled = false; btn.removeAttribute('aria-busy'); btn.textContent = old; }
  }
}
export const busyClick = (fn, label) => (ev) => withBusy(ev.currentTarget, () => fn(ev), label);

const AAKI_SVG = `<svg viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg" focusable="false">
  <circle cx="60" cy="62" r="46" fill="#FFD43B" stroke="#2B2140" stroke-width="5"/>
  <circle cx="44" cy="54" r="6" fill="#2B2140"/><circle cx="76" cy="54" r="6" fill="#2B2140"/>
  <path d="M40 75 Q60 94 80 75" fill="none" stroke="#2B2140" stroke-width="5" stroke-linecap="round"/>
  <circle cx="34" cy="70" r="6" fill="#FFE3EE"/><circle cx="86" cy="70" r="6" fill="#FFE3EE"/>
  <path d="M60 16 L60 8" stroke="#2B2140" stroke-width="5" stroke-linecap="round"/>
  <circle cx="60" cy="8" r="5" fill="#D6336C" stroke="#2B2140" stroke-width="3"/>
</svg>`;
export function aaki() {
  const d = h('div', { class: 'aaki', 'aria-hidden': 'true' });
  d.innerHTML = AAKI_SVG;
  return d;
}
