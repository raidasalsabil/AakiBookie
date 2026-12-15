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
