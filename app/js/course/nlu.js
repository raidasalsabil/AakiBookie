// Understands what a child says or types. Rule-based and local: no network, no stored recordings.
// English + Bangla keywords (have a Bangla speaker review the Bangla word lists).
import { ELEMENTS, PERSON_WORDS } from './elements.js';

const BN_DIGITS = '০১২৩৪৫৬৭৮৯';
export function normalize(text = '') {
  return String(text).toLowerCase()
    .replace(/[’‘`]/g, "'")
    .replace(/[০-৯]/g, (d) => String(BN_DIGITS.indexOf(d)))
    .replace(/[^\p{L}\p{M}\p{N}\s']/gu, ' ')         // \p{M} keeps Bangla vowel signs
    .replace(/\s+/g, ' ').trim();
}
const isAscii = (w) => /^[\x20-\x7e]+$/.test(w);
const esc = (w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
// Does `norm` contain this word or phrase? (whole words for English; plain substring for Bangla)
export function has(norm, w) {
  if (w instanceof RegExp) return w.test(norm);
  return isAscii(w) ? new RegExp(`(^|[^a-z'])${esc(w)}($|[^a-z'])`).test(norm) : norm.includes(w);
}
const anyOf = (norm, list) => list.some((w) => has(norm, w));

export const COLOUR_WORDS = {
  red: ['red', 'লাল'], orange: ['orange', 'কমলা'], yellow: ['yellow', 'হলুদ'], lime: ['lime', 'lime green', 'light green', 'হালকা সবুজ'],
  green: ['green', 'সবুজ'], teal: ['teal', 'turquoise'], skyblue: ['sky blue', 'light blue', 'আকাশি', 'আকাশী'],
  blue: ['blue', 'নীল'], navy: ['navy', 'dark blue', 'গাঢ় নীল'], purple: ['purple', 'violet', 'বেগুনি'],
  pink: ['pink', 'গোলাপি', 'গোলাপী'], magenta: ['hot pink', 'magenta'], brown: ['brown', 'বাদামি', 'বাদামী'],
  peach: ['peach'], tan: ['sand', 'beige', 'tan'], gray: ['gray', 'grey', 'ধূসর'], lightgray: ['light gray', 'light grey', 'silver'],
  black: ['black', 'কালো'], white: ['white', 'সাদা'], maroon: ['dark red', 'maroon'],
};
export const AREA_WORDS = {
  sky: ['sky', 'আকাশ'], ground: ['ground', 'grass', 'land', 'earth', 'মাটি', 'ঘাস'],
  river: ['river', 'water', 'stream', 'নদী', 'নদি', 'জল', 'পানি'], hills: ['hills', 'hill', 'mountains', 'mountain', 'পাহাড়'],
};
const NUMBERS = { zero: 0, none: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, 'এক': 1, 'দুই': 2, 'দুটি': 2, 'দুটো': 2, 'তিন': 3, 'তিনটি': 3, 'চার': 4, 'পাঁচ': 5, 'নেই': 0 };

// Longest phrase first so "sky blue" beats "blue" and "rice field" beats "field".
const longestFirst = (pairs) => pairs.sort((a, b) => b[0].length - a[0].length);
const buildLookup = (map) => longestFirst(Object.entries(map).flatMap(([id, words]) => words.map((w) => [w, id])));
const ELEMENT_LOOKUP = longestFirst([
  ...Object.entries(ELEMENTS).flatMap(([id, d]) => (d.names || []).map((w) => [w, id])),
  ...Object.entries(PERSON_WORDS).flatMap(([id, ws]) => ws.map((w) => [w, id])),
]);
const COLOUR_LOOKUP = buildLookup(COLOUR_WORDS);
const AREA_LOOKUP = buildLookup(AREA_WORDS);

// Every match with its position, longest phrases first; overlapping matches are dropped.
function findAll(norm, lookup) {
  const found = [], taken = [];
  for (const [w, id] of lookup) {
    const re = isAscii(w) ? new RegExp(`(^|[^a-z'])(${esc(w)})(?=$|[^a-z'])`, 'g') : new RegExp(esc(w), 'g');
    let m;
    while ((m = re.exec(norm))) {
      const start = m.index + (isAscii(w) ? m[1].length : 0), end = start + w.length;
      if (taken.some(([a, b]) => start < b && end > a)) continue;
      taken.push([start, end]); found.push({ id, start, end, word: w });
    }
  }
  return found.sort((a, b) => a.start - b.start);
}

const VERB = {
  add: [/\b(add|put|place|insert|stick|bring|include|plant|build)\b/, /\bgive me\b/, /\bmake (me )?(a|an|some|more)\b/, /\bdraw me\b/,
    /\bcan (i|we|you) (have|add|get|put|see|make)\b/, /\bcould (i|we|you) (have|add|get|put|see|make)\b/,
    /\bi (want|wanna|would like|need|like) (a|an|some|more|my|the|to add|to put|to have|to see)\b/, /\bi('| a)?d like\b/,
    'যোগ', 'দাও', 'দিন', 'লাগাও', 'বসাও', 'আঁকো', 'চাই'],
  remove: [/\b(remove|delete|erase|take away|take out|get rid of|clear|wipe)\b/, 'মুছে', 'মুছ', 'সরাও', 'সরিয়ে', 'বাদ'],
  move: [/\b(move|shift|push|slide|drag)\b/, 'সরাও'],
  bigger: [/\b(bigger|larger|big|grow|increase|enlarge|huge)\b/, 'বড়'],
  smaller: [/\b(smaller|small|tiny|shrink|decrease|little)\b/, 'ছোট'],
  colourVerb: [/\b(colou?r|paint|colou?ring|make|turn|change|dye)\b/, 'রং', 'রঙ', 'করো', 'করে দাও'],
};
const INTENT = {
  quit: [/\b(i )?(do not|don't|dont|no longer|never) (want|wanna|like) to (draw|paint|colou?r|play|do|continue|go on)/, /\bi (want|wanna) to (stop|quit|go|leave|exit)\b/,
    /\b(stop|quit|exit|enough|give up|no more|leave)\b/, 'আঁকতে চাই না', 'আর না', 'থামো', 'বন্ধ করো', 'আর ভালো লাগছে না'],
  finish: [/\b(i'?m|i am|we are|we're|i have|i'?ve|all) (done|finished)\b/, /\bdone\b/, /\bfinish(ed)?\b/, /\bthat'?s (all|it|enough)\b/, /\bsave and (finish|exit|quit)\b/, 'শেষ', 'হয়ে গেছে'],
  undo: [/\b(undo|oops|mistake|take (that|it) back|go back one)\b/, 'ভুল হয়েছে', 'আগের মতো'],
  redo: [/\bredo\b/],
  save: [/\bsave\b/, 'সেভ', 'জমা'],
  colourMode: [/\b(i )?(want|wanna|would like|like|let'?s|lets|can (i|we)|could (i|we)|time to|ready to|start|begin) (to |now )?(start |begin )?(colou?r|colou?ring|paint|painting)\b/, /\bcolou?r now\b/, /\bpaint now\b/, 'রং করতে চাই', 'রং করি', 'রঙ করি', 'রং করব', 'রং দিই'],
  drawMode: [/\b(i )?(want|wanna|would like|let'?s|lets|can (i|we)) (to )?(draw|sketch|doodle)\b/, /\bback to (drawing|draw)\b/, 'আঁকতে চাই', 'আঁকি'],
  skip: [/\b(skip|pass|i don'?t know|not sure|next question|later|no thanks|no thank you)\b/, 'থাক', 'পরে'],
  next: [/\b(next|continue|go on|move on|ready|let'?s go|lets go|start|begin|keep going)\b/, 'পরের', 'শুরু', 'চলো'],
  yes: [/\b(yes|yeah|yep|yup|sure|ok|okay|please|of course|alright|sounds good|why not)\b/, 'হ্যাঁ', 'হ্যা', 'জি', 'ঠিক আছে', 'হাঁ'],
  no: [/\b(no|nope|nah|not really|not now)\b/, 'না', 'নাহ', 'নেই'],
  repeat: [/\b(again|repeat|say that|say it again|what did you say|pardon|sorry what)\b/, 'আবার বলো', 'আবার'],
  help: [/\b(help|what can i do|what should i do|what now|i'?m stuck|i don'?t understand|i do not understand|explain|how do i)\b/, 'সাহায্য', 'বুঝিনি', 'বুঝতে পারছি না'],
  suggest: [/\b(suggest|idea|ideas|what next|what else|what colou?rs?|any tips?|give me a hint)\b/, 'আইডিয়া', 'পরামর্শ'],
  changeMind: [/\b(change (my|the) mind|i changed my mind|actually|instead|wait|on second thought)\b/, 'মত বদলেছি', 'মন বদলেছি'],
  whatIsThis: [/\bwhat('?s| is) (this|that)\b/, /\bwhat did i (draw|make)\b/, /\bwhat does (this|that) look like\b/, 'এটা কী'],
  eraser: [/\b(eraser|rubber|rub out)\b/], bucket: [/\b(bucket|fill)\b/], brush: [/\b(brush|pencil|crayon|marker|spray)\b/],
};
const DIRECTIONS = { left: ['left', 'বামে', 'বাঁয়ে'], right: ['right', 'ডানে'], up: ['up', 'upward', 'higher', 'উপরে', 'ওপরে'], down: ['down', 'lower', 'downward', 'নিচে'] };

export function numberIn(norm) {
  const m = norm.match(/\b(\d{1,2})\b/); if (m) return parseInt(m[1], 10);
  for (const [w, n] of Object.entries(NUMBERS)) if (has(norm, w)) return n;
  return null;
}

// Where does the child want it? (here / left / top / in the sky / near the river / next to the house …)
function placeIn(norm, elements) {
  const place = {};
  if (anyOf(norm, [/\b(here|this spot|right there|over there|there)\b/, 'এখানে', 'ওখানে'])) place.ref = 'here';
  if (anyOf(norm, [/\b(left|west)\b/, 'বামে', 'বাঁয়ে'])) place.h = 'left';
  else if (anyOf(norm, [/\b(right|east)\b/, 'ডানে'])) place.h = 'right';
  else if (anyOf(norm, [/\b(middle|center|centre)\b/, 'মাঝে', 'মাঝখানে'])) place.h = 'middle';
  if (anyOf(norm, [/\b(top|above)\b/, 'উপরে'])) place.v = 'top';
  else if (anyOf(norm, [/\b(bottom|below)\b/, 'নিচে'])) place.v = 'bottom';
  if (anyOf(norm, [/\b(in the sky|sky)\b/, 'আকাশে'])) place.zone = 'sky';
  else if (anyOf(norm, [/\b(on the ground|on the grass|in the grass|ground|grass)\b/, 'মাটিতে'])) place.zone = 'ground';
  else if (anyOf(norm, [/\b(in the water|on the water|on the river|in the river|near the river|by the river|river|water)\b/, 'নদীতে', 'জলে', 'পানিতে'])) place.zone = 'water';
  const prep = norm.match(/\b(next to|near|beside|by|under|behind|in front of|close to)\b/);
  if (prep && elements.length > 1) place.near = elements[elements.length - 1].id;
  return Object.keys(place).length ? place : null;
}

export function parse(text) {
  const norm = normalize(text);
  const base = { text, norm };
  if (!norm) return { ...base, intent: 'unknown' };
  const elements = findAll(norm, ELEMENT_LOOKUP); let colours = findAll(norm, COLOUR_LOOKUP), areas = findAll(norm, AREA_LOOKUP);
  // "colour the sky blue" = the sky (area) + blue, not the colour "sky blue" — unless something else is being coloured.
  if (colours.some((c) => c.id === 'skyblue') && areas.every((a) => a.id === 'sky') && !elements.length && /\b(the|my) sky blue\b/.test(norm)) {
    colours = [{ id: 'blue' }]; areas = [{ id: 'sky', start: 0 }];
  }
  const kind = elements.length ? elements[0].id : null;
  const colour = colours.length ? colours[colours.length - 1].id : null;       // "make the tree green": the colour is said last
  const area = areas.length ? areas[0].id : null;
  const slots = { kind, colour, area, count: numberIn(norm), place: placeIn(norm, elements), direction: Object.keys(DIRECTIONS).find((d) => anyOf(norm, DIRECTIONS[d])) || null };
  const is = (name) => anyOf(norm, INTENT[name]);
  const verb = (name) => anyOf(norm, VERB[name]);
  const out = (intent, extra = {}) => ({ ...base, ...slots, intent, ...extra });

  if (is('quit') && !is('finish')) return out('quit');
  if (is('finish')) return out('finish');
  if (is('undo')) return out('undo');
  if (is('redo')) return out('redo');
  if (is('eraser')) return out('tool', { tool: 'eraser' });
  if (is('bucket')) return out('tool', { tool: 'bucket' });

  if (kind && verb('remove')) return out('remove');
  if (kind && verb('move') && (slots.direction || slots.place)) return out('move');
  if (!kind && verb('move') && slots.direction) return out('move');
  if ((verb('bigger') || verb('smaller')) && !colour) return out(verb('bigger') ? 'bigger' : 'smaller');
  if (verb('remove') && anyOf(norm, [/\b(it|that|this|them)\b/])) return out('remove');
  if (kind && verb('add')) return out('add');
  if ((kind || area) && colour) return out('colourThing');
  if (is('colourMode')) return out('colourMode');
  if (is('drawMode')) return out('drawMode');
  if (is('brush')) return out('tool', { tool: 'brush' });
  if (colour && norm.split(' ').length <= 4) return out('pickColour');
  if (is('whatIsThis')) return out('whatIsThis');
  if (is('save')) return out('save');
  if (is('changeMind')) return out('changeMind');
  if (is('suggest')) return out('suggest');
  if (is('help')) return out('help');
  if (is('repeat')) return out('repeat');
  if (is('skip')) return out('skip');
  if (is('no') && !is('yes')) return out('no');
  if (is('yes')) return out('yes');
  if (is('next')) return out('next');
  if (kind) return out('add');                              // just naming something ("a bird") means "add it"
  if (slots.count !== null) return out('number');
  return out('unknown');
}
