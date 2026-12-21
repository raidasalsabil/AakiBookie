/* Illustrated UI stickers. The drawings are original, scalable SVGs. */
const palettes = [
  ['#F7A0B8', '#752040'], ['#F8C9C2', '#A94717'],
  ['#E8E99C', '#68243D'], ['#DDA4D1', '#642354'],
  ['#A8C5F3', '#304C88'], ['#FFD06B', '#804314'],
  ['#B7DDBB', '#245C42'], ['#C1AFE8', '#4D347D'],
];
const art = {
  tiger: '<path d="m15 24-2-12 13 7c4-2 10-2 14 0l12-7-3 13c6 8 3 22-6 26-8 4-17 4-25-2-8-6-9-17-3-25Z"/><path d="m25 18 3 8m9-8-3 8m-19 8 9 3m26-3-9 3m-17-5h3m11 0h3m-12 8 4 3 4-3m-9 6 5 3 5-3"/>',
  turtle: '<path d="M12 35c1-13 12-21 24-19 9 1 15 8 16 19Zm8 0-4 9 9-2 4-7m10 0 5 9 8-2-4-7m-36-3-6-4"/><path d="M50 28c8-8 14 2 7 7h-7M22 23l8 7 10-10m-10 10v5"/>',
  teacher: '<path d="M12 12h40v29H35m-23 0h8m19-19h8m-8 7h7"/><circle cx="26" cy="32" r="7"/><path d="M13 52c0-15 25-16 27 0Z"/>',
  help: '<circle cx="32" cy="32" r="22"/><path d="M24 24c0-12 19-12 19-1 0 8-11 9-11 17m0 5v2"/>',
  clean: '<path d="m34 10-9 24m-4-2 12 5-4 14-19-7 11-12Zm-4 10 11 4"/>',
  next: '<path d="m13 17 17 15-17 15Zm18 0 17 15-17 15Zm21 0v30"/>',
  record: '<circle cx="32" cy="32" r="19"/><circle cx="32" cy="32" r="8"/>',
  fast: '<path d="m12 16 19 16-19 16Zm21 0 19 16-19 16Z"/>',
  hidden: '<path d="M10 32c13-18 34-18 45 0-10 15-30 19-43 3m-1-23 42 41"/><path d="M27 27a7 7 0 0 0 10 10"/>',
  palette: '<path d="M31 12C18 12 10 21 11 33c1 12 11 20 22 19 7-1 7-6 4-10-3-5 2-8 8-8 8 0 10-7 6-13-4-6-11-9-20-9Z"/><circle cx="23" cy="25" r="2.5"/><circle cx="34" cy="20" r="2.5"/><circle cx="43" cy="26" r="2.5"/><circle cx="20" cy="36" r="2.5"/>',
  books: '<path d="M15 15h30l4 5v29H18l-4-5V16Zm4 5h30M19 20v29M23 28h18M23 34h13"/>',
  book: '<path d="M31 19c-6-5-14-6-21-4v29c8-2 15 0 21 5 6-5 13-7 23-5V15c-9-2-16-1-23 4Zm0 0v30"/>',
  pencil: '<path d="m15 43 5-12 21-21 11 11-22 21-13 5Zm5-12 10 11m7-28 11 11M15 43l2 4 6-2"/>',
  brush: '<path d="M29 35 45 12c3-4 9 0 6 5L36 40m-7-5 7 5c-1 8-11 12-23 9 6-3 5-11 10-14 2-1 4-1 6 0Z"/>',
  pen: '<path d="m17 46 4-13 22-23 9 9-22 23-13 4Zm5-13 8 9m9-28 9 9M17 46l6-2"/>',
  crayon: '<path d="m16 42 6-13 18-19 12 12-19 19-13 7Zm6-13 11 12m2-25 12 12m-27 20 5-2"/>',
  eraser: '<path d="m12 34 20-22 20 18-18 21H25Zm10-11 20 19m-8 9h18"/>',
  bucket: '<path d="m15 25 5 25h25l5-25Zm0 0c0-5 35-5 35 0s-35 5-35 0Zm6-3c0-17 23-17 23 0"/>',
  spray: '<path d="M14 33h18l4 17H18Zm5 0v-8h12l3 8m-14-8v-6h15l5 5-8 2m12 1h5m-4-7 5-3m-5 15 5 3"/>',
  hand: '<path d="M17 34V24c0-5 6-5 6 0v7-16c0-4 6-4 6 0v14-17c0-4 6-4 6 0v17-13c0-4 6-4 6 0v18l4-5c4-4 9 0 6 5L41 48c-3 4-17 4-21-2l-9-12c-3-5 3-8 6 0Z"/>',
  mic: '<rect x="24" y="9" width="16" height="29" rx="8"/><path d="M18 29c0 18 28 18 28 0M32 43v9m-9 0h18"/>',
  bulb: '<path d="M24 39c0-6-8-9-8-18a16 16 0 0 1 32 0c0 9-8 12-8 18Zm1 5h14m-12 5h10M28 25l4 7 4-7"/>',
  save: '<path d="M14 12h31l6 7v32H13V13Zm7 0v15h22V12M21 51V34h22v17m-7-37v9"/>',
  image: '<rect x="11" y="14" width="42" height="36" rx="4"/><circle cx="24" cy="25" r="4"/><path d="m13 44 13-13 9 8 7-10 11 13"/>',
  file: '<path d="M19 10h19l12 12v30H18V11Zm19 0v13h12M24 33h19m-19 7h15"/>',
  layers: '<path d="m10 24 22-12 22 12-22 12Zm0 9 22 12 22-12m-44 9 22 12 22-12"/>',
  lock: '<rect x="15" y="27" width="34" height="24" rx="5"/><path d="M21 27v-8a11 11 0 0 1 22 0v8m-11 9v7"/>',
  unlock: '<rect x="15" y="27" width="34" height="24" rx="5"/><path d="M22 27v-8a11 11 0 0 1 21-4m-11 21v7"/>',
  trash: '<path d="M16 21h32m-25 0 3 30h14l3-30M25 16h14l3 5m-13 7v16m7-16v16"/>',
  play: '<path d="m23 15 26 17-26 17Z"/>',
  pause: '<path d="M22 16h6v32h-6zm15 0h6v32h-6z"/>',
  repeat: '<path d="M14 28c2-11 13-16 24-12l8 5m-1-10 2 11-11 1m14 14c-2 11-13 16-24 12l-8-5m1 10-2-11 11-1"/>',
  eye: '<path d="M9 32c11-17 35-19 46 0-12 17-35 17-46 0Z"/><circle cx="32" cy="32" r="7"/>',
  check: '<path d="m15 32 11 12 24-27"/>',
  plus: '<path d="M32 13v38M13 32h38"/>',
  minus: '<path d="M13 32h38"/>',
  arrow: '<path d="M13 32h37M35 17l15 15-15 15"/>',
  redo: '<path d="M43 15 53 27l-13 8m12-8C32 17 14 26 13 43"/>',
  up: '<path d="M32 51V13M17 28l15-15 15 15"/>',
  down: '<path d="M32 13v38M17 36l15 15 15-15"/>',
  left: '<path d="M51 32H13m15-15L13 32l15 15"/>',
  undo: '<path d="M21 15 11 27l13 8m-12-8c20-10 38-1 39 17"/>',
  keyboard: '<rect x="9" y="19" width="46" height="28" rx="4"/><path d="M16 27h4m5 0h4m5 0h4m5 0h5m-32 7h4m5 0h4m5 0h4m5 0h5m-26 7h20"/>',
  settings: '<path d="m27 11 10 0 2 7 7 3 6-3 5 9-5 5 0 7 4 5-6 8-7-3-7 3-3 5-10-2-2-7-6-4-7 2-4-9 6-5 1-7-4-5 7-7 6 3Z"/><circle cx="32" cy="33" r="8"/>',
  star: '<path d="m32 9 7 15 16 3-12 12 3 16-14-8-15 8 3-17L8 27l17-3Z"/>',
  home: '<path d="m10 29 22-19 23 19M16 26v25h32V26M27 51V36h11v15"/>',
  city: '<path d="M10 51h45M14 51V24h15v27m0 0V13h18v38m-28-20h5m-5 7h5m11-17h6m-6 8h6m-6 8h6"/>',
  rocket: '<path d="M23 39c-1-16 12-27 29-29-1 17-11 30-27 32Zm0-10-11 8 11 2m12 4-8 11-2-11m-6 0-8 9 12-4"/><circle cx="38" cy="24" r="5"/>',
  animal: '<path d="M16 25 13 12l13 7c4-2 9-2 14 0l12-7-3 14c5 7 3 21-5 25-7 4-18 4-25-2-7-6-8-17-3-24Z"/><path d="M22 32h3m14 0h3m-14 7 4 3 4-3m-13 5 9 4 9-4"/>',
  people: '<circle cx="23" cy="22" r="8"/><circle cx="43" cy="25" r="6"/><path d="M9 50c0-16 27-18 29 0Zm28-13c10-5 18 1 18 13H41"/>',
  rain: '<path d="M16 34c-10 0-10-14 0-16 3-11 20-13 26-3 12-2 19 17 7 19Zm5 6-4 9m16-9-4 9m16-9-4 9"/>',
  flower: '<path d="M32 23c-15-19-25 0-12 7-17 4-11 22 4 15 0 17 20 15 18-1 16 6 21-14 6-17 10-14-9-22-16-4Z"/><circle cx="32" cy="33" r="6"/>',
  fish: '<path d="M11 32c11-17 28-17 37 0-9 17-26 17-37 0Zm37 0 9-11v22Zm-25-9c5 5 5 14 0 19"/><circle cx="35" cy="28" r="2"/>',
  sun: '<circle cx="32" cy="32" r="13"/><path d="M32 7v7m0 36v7M7 32h7m36 0h7M14 14l5 5m26 26 5 5m0-36-5 5M19 45l-5 5"/>',
  moon: '<path d="M42 10c-17 4-22 25-8 35 6 5 13 4 20 2-10 13-31 11-39-3-9-15 0-32 16-35Z"/>',
  tree: '<path d="M27 37v15h11V37m-20 2c-12 0-12-13-4-18 1-10 12-14 18-8 10-7 21 1 19 11 8 8 2 17-8 17Z"/>',
  palm: '<path d="M29 52c5-13 6-23 5-35m5 35c0-13-1-24-5-35m0 0C25 7 13 12 10 20c10-3 17-2 24-3Zm0 0c9-12 22-9 27 0-12-2-20-1-27 0Zm0 0c-1-9 2-13 8-16"/>',
  cloud: '<path d="M16 43c-13-1-12-17-1-19 1-12 18-17 26-7 12-2 20 14 11 23-3 3-7 3-12 3Z"/>',
  bird: '<path d="M10 37c11 0 18-6 22-18 7 6 11 9 18 7l-4 10c-11 13-25 15-36 1Zm17 1 10-5"/>',
  snow: '<path d="M32 9v46M12 20l40 24m-40 0 40-24M24 13l8 6 8-6m-16 38 8-6 8 6"/>',
  boat: '<path d="m9 36 45 0-8 13H20Zm21-24v24m0-24 17 19H30Z"/>',
  beach: '<path d="M13 33c4-21 28-28 41-5-8-1-13 1-19 6-6-4-13-4-22-1Zm21 0-2 18m-20 1h42"/>',
  school: '<path d="m9 25 23-15 23 15M14 24v28h36V24m-23 28V36h11v16m-20-24h6m16 0h6"/><circle cx="32" cy="22" r="3"/>',
  cake: '<path d="M12 31h40v19H12Zm0 5c7 7 9-5 16 1s11-5 17 0 7 0 7 0M23 31V20m10 11V18m10 13V22m-20-5 2-5m8 2 2-5m8 10 2-5"/>',
  farm: '<path d="M9 41h46l-5-13H36V17H22v16H12Z"/><circle cx="21" cy="44" r="8"/><circle cx="46" cy="45" r="6"/>',
  castle: '<path d="M12 52V19h8v7h8v-7h8v7h8v-7h8v33Zm14 0V39a6 6 0 0 1 12 0v13"/>',
  rainbow: '<path d="M10 46a22 22 0 0 1 44 0m-36 0a14 14 0 0 1 28 0m-20 0a6 6 0 0 1 12 0"/>',
  water: '<path d="M32 9c-6 12-18 22-18 32a18 18 0 0 0 36 0c0-10-12-20-18-32Zm-10 29c-3 8 1 12 6 14"/>',
  target: '<circle cx="32" cy="32" r="22"/><circle cx="32" cy="32" r="14"/><circle cx="32" cy="32" r="5"/>',
};
const entries = [
  ['palette','🎨',0],['books','📚',3],['book','📖',4],['pencil','✏️',5],['brush','🖌️',0],
  ['pen','🖊️|🖋️',4],['crayon','🖍️',3],['eraser','🧽',1],['bucket','🪣',4],['spray','💨',7],
  ['hand','✋|👋',5],['mic','🎤',3],['bulb','💡',2],['save','💾',4],['image','🖼️',6],
  ['file','📄',1],['layers','🗂️|🗂|📁',7],['lock','🔒',7],['unlock','🔓',6],['trash','🗑️|🗑',1],
  ['play','▶️|▶',6],['pause','⏸️|⏸',4],['repeat','🔄|🔁|↻',7],['eye','👁️|👁',4],
  ['check','✅',6],['plus','➕|＋',6],['minus','➖',1],['arrow','➡️|➡',4],
  ['undo','↶',3],['redo','↷',3],['left','←|⬅️|⬅',4],['up','↑|⬆️|⬆',4],['down','↓|⬇️|⬇',4],['hidden','🚫',7],['help','❓',5],['clean','🧹',1],['next','⏭️',6],['record','⏺️',0],['fast','⏩|⏪',4],['file','🆕',1],['arrow','→',4],['keyboard','⌨️|⌨',7],['settings','⚙️|⚙',5],
  ['star','⭐|🌟',5],['home','🏠|🏡|🛖',1],['city','🏙️|🏙',4],['rocket','🚀',3],
  ['tiger','🐯',5],['turtle','🐢',6],['teacher','🧑‍🏫',3],['animal','🦁|🐶|🐱',5],['people','👨‍👩‍👧|👩|👨|👦|👧|🧒|👪',0],
  ['rain','🌧️|🌧',4],['flower','🌻|🌸|🪷',0],['fish','🐠|🐟',4],['sun','☀️|☀',5],
  ['moon','🌙',7],['tree','🌳|🌲|🎋',6],['palm','🌴',6],['cloud','☁️|☁',4],
  ['bird','🐦|🦆',5],['snow','⛄|❄️',4],['boat','🛶|⛵',4],['beach','🏖️',5],
  ['school','🏫',1],['cake','🎂',0],['farm','🚜',6],['castle','🏰',7],['rainbow','🌈',3],
  ['water','💧|🌊',4],['target','🎯',0],
];
const lookup = new Map();
for (const [name, glyphs, palette] of entries) {
  for (const glyph of glyphs.split('|')) lookup.set(glyph.replace(/\uFE0F/g, ''), { name, palette });
}
const segmenter = typeof Intl.Segmenter === 'function' ? new Intl.Segmenter(undefined, { granularity: 'grapheme' }) : null;

function sticker({ name, palette }) {
  const [background, ink] = palettes[palette];
  const span = document.createElement('span');
  span.className = 'sticker';
  span.dataset.icon = name;
  span.setAttribute('aria-hidden', 'true');
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 64 64');
  svg.setAttribute('focusable', 'false');
  svg.innerHTML = '<path fill="' + background + '" d="M9 16C13 6 23 4 33 6c10-4 22 2 24 12 6 9 5 19 2 28-4 11-13 15-25 13-11 4-23 1-28-8C1 42 2 29 9 16Z"/>' +
    '<g fill="none" stroke="' + ink + '" stroke-width="2.7" stroke-linecap="round" stroke-linejoin="round">' + art[name] + '</g>';
  span.append(svg);
  return span;
}

export function appendIllustratedText(parent, value) {
  if (!/[\p{Extended_Pictographic}\u2190-\u21ff\u2795-\u2797\uFF0B]/u.test(value)) { parent.append(document.createTextNode(value)); return; }
  const parts = segmenter ? Array.from(segmenter.segment(value), (s) => s.segment) : Array.from(value);
  let text = '';
  const flush = () => { if (text) { parent.append(document.createTextNode(text)); text = ''; } };
  let leading = true;
  for (const part of parts) {
    const icon = leading || !/^[←→↑↓]$/.test(part) ? lookup.get(part.replace(/\uFE0F/g, '')) : null;
    if (part.trim()) leading = false;
    if (icon) { flush(); parent.append(sticker(icon)); }
    else text += part;
  }
  flush();
}
export function setIllustratedText(parent, value) { parent.replaceChildren(); appendIllustratedText(parent, value); }
