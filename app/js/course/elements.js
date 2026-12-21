// Vector illustration library for the Picture Adventures course.
// Every object is a list of coloured parts drawn in a 100×100 box centred on (0,0). Parts that share a
// `key` change colour together. Children can move, resize, recolour and delete these objects, and because
// they are vectors the time-lapse can replay them exactly.
const f = (n) => Math.round(n * 10) / 10;
const circ = (cx, cy, r) => `M${f(cx - r)} ${f(cy)}A${r} ${r} 0 1 0 ${f(cx + r)} ${f(cy)}A${r} ${r} 0 1 0 ${f(cx - r)} ${f(cy)}Z`;
const ell = (cx, cy, rx, ry) => `M${f(cx - rx)} ${f(cy)}A${rx} ${ry} 0 1 0 ${f(cx + rx)} ${f(cy)}A${rx} ${ry} 0 1 0 ${f(cx - rx)} ${f(cy)}Z`;
const poly = (pts) => 'M' + pts.map(([x, y]) => `${f(x)} ${f(y)}`).join('L') + 'Z';
const rect = (x0, y0, x1, y1) => poly([[x0, y0], [x1, y0], [x1, y1], [x0, y1]]);
const star5 = (cx, cy, ro, ri) => poly(Array.from({ length: 10 }, (_, i) => {
  const a = -Math.PI / 2 + (i * Math.PI) / 5, r = i % 2 ? ri : ro; return [cx + r * Math.cos(a), cy + r * Math.sin(a)];
}));
const rays = (n, r1, r2, hw) => Array.from({ length: n }, (_, i) => {
  const a = (i * 2 * Math.PI) / n, c = Math.cos(a), s = Math.sin(a), px = -s * hw, py = c * hw;
  return poly([[r1 * c + px, r1 * s + py], [r2 * c, r2 * s], [r1 * c - px, r1 * s - py]]);
}).join('');
const BLOB = 'M-32 -4A14 14 0 0 1 -26 -26A18 18 0 0 1 8 -34A16 16 0 0 1 32 -14A14 14 0 0 1 30 8Q0 18 -32 -4Z';
const CLOUD = 'M-36 12A14 14 0 0 1 -30 -12A18 18 0 0 1 2 -20A16 16 0 0 1 30 -8A13 13 0 0 1 34 12Z';

const person = ({ name, icon, skin = '#C68642', hair = '#2B2140', shirt, pants = '#3B5BA5', long = false, dress = false, sq = 1 }) => ({
  name, icon, size: 0.13 * sq, zone: 'ground', main: 'shirt',
  parts: [
    ...(long ? [{ id: 'hairBack', key: 'hair', d: poly([[-13, -38], [13, -38], [14, -8], [-14, -8]]), fill: hair }] : []),
    { id: 'legL', key: dress ? 'skin' : 'pants', d: rect(-9, 8, -2, 38), fill: dress ? skin : pants },
    { id: 'legR', key: dress ? 'skin' : 'pants', d: rect(2, 8, 9, 38), fill: dress ? skin : pants },
    { id: 'shirt', d: dress ? poly([[-12, -22], [12, -22], [24, 18], [-24, 18]]) : poly([[-12, -22], [12, -22], [15, 10], [-15, 10]]), fill: shirt },
    { id: 'armL', key: 'skin', line: true, lw: 6, d: 'M-12 -19L-23 -2', fill: skin },
    { id: 'armR', key: 'skin', line: true, lw: 6, d: 'M12 -19L23 -2', fill: skin },
    { id: 'head', key: 'skin', d: circ(0, -34, 12), fill: skin },
    { id: 'hairTop', key: 'hair', d: 'M-12.5 -35Q-12 -49 0 -49Q12 -49 12.5 -35Q0 -42 -12.5 -35Z', fill: hair },
    { id: 'eyeL', key: 'face', noStroke: true, d: circ(-4.5, -33, 1.6), fill: '#2B2140' },
    { id: 'eyeR', key: 'face', noStroke: true, d: circ(4.5, -33, 1.6), fill: '#2B2140' },
    { id: 'smile', key: 'face', line: true, lw: 1.6, d: 'M-4 -28Q0 -24 4 -28', fill: '#2B2140' },
  ],
});

export const ELEMENTS = {
  house: { name: 'House', icon: '🏠', size: 0.26, zone: 'ground', main: 'roof',
    names: ['house', 'houses', 'home', 'homes', 'tin house', 'ঘর', 'বাড়ি', 'বাড়ী'],
    parts: [
      { id: 'wall', d: rect(-34, -2, 34, 38), fill: '#F2D7A6' },
      { id: 'roof', d: poly([[-46, -2], [-26, -32], [26, -32], [46, -2]]), fill: '#C8553D' },
      { id: 'door', d: 'M-9 38V12Q-9 8 -5 8H5Q9 8 9 12V38Z', fill: '#8D5524' },
      { id: 'winR', key: 'window', d: rect(15, 10, 28, 24), fill: '#9ED8FF' },
      { id: 'winL', key: 'window', d: rect(-28, 10, -15, 24), fill: '#9ED8FF' },
    ] },
  hut: { name: 'Hut', icon: '🛖', size: 0.24, zone: 'ground', main: 'roof',
    names: ['hut', 'huts', 'thatched hut', 'cottage', 'খড়ের ঘর', 'কুঁড়েঘর', 'কুড়েঘর'],
    parts: [
      { id: 'wall', d: rect(-28, 4, 28, 38), fill: '#D9A86C' },
      { id: 'roof', d: 'M-44 8Q-40 -28 0 -36Q40 -28 44 8Z', fill: '#E8C24A' },
      { id: 'thatch1', key: 'thatch', line: true, lw: 2, d: 'M-26 -6Q0 -14 26 -6', fill: '#B8902A' },
      { id: 'thatch2', key: 'thatch', line: true, lw: 2, d: 'M-34 2Q0 -6 34 2', fill: '#B8902A' },
      { id: 'door', d: 'M-8 38V16Q-8 12 -4 12H4Q8 12 8 16V38Z', fill: '#7A4A22' },
    ] },
  tree: { name: 'Mango tree', icon: '🌳', size: 0.24, zone: 'ground', main: 'leaves',
    names: ['tree', 'trees', 'mango tree', 'mango', 'গাছ', 'আমগাছ', 'আম গাছ'],
    parts: [
      { id: 'trunk', d: poly([[-7, 44], [-3.5, 4], [3.5, 4], [7, 44]]), fill: '#8D5524' },
      { id: 'leaves', d: BLOB, fill: '#4CAF50' },
    ] },
  jackfruit: { name: 'Jackfruit tree', icon: '🌲', size: 0.24, zone: 'ground', main: 'leaves',
    names: ['jackfruit', 'jackfruit tree', 'kathal', 'কাঁঠাল', 'কাঁঠাল গাছ'],
    parts: [
      { id: 'trunk', d: poly([[-7, 44], [-3.5, 4], [3.5, 4], [7, 44]]), fill: '#7A4A22' },
      { id: 'leaves', d: BLOB, fill: '#2F9E44' },
      { id: 'fruit1', key: 'fruit', d: ell(-10, 20, 5.5, 8), fill: '#C9B037' },
      { id: 'fruit2', key: 'fruit', d: ell(10, 28, 5.5, 8), fill: '#C9B037' },
    ] },
  palm: { name: 'Coconut palm', icon: '🌴', size: 0.27, zone: 'ground', main: 'leaves',
    names: ['palm', 'palm tree', 'coconut', 'coconut tree', 'coconut palm', 'নারকেল গাছ', 'নারকেল', 'তাল গাছ'],
    parts: [
      { id: 'trunk', d: 'M-6 46Q-11 12 -3 -18L5 -18Q-1 12 6 46Z', fill: '#A0703A' },
      { id: 'f1', key: 'leaves', d: 'M0 -20Q-20 -46 -48 -30Q-26 -28 0 -20Z', fill: '#3FA34D' },
      { id: 'f2', key: 'leaves', d: 'M0 -20Q20 -46 48 -30Q26 -28 0 -20Z', fill: '#3FA34D' },
      { id: 'f3', key: 'leaves', d: 'M0 -20Q-32 -28 -46 -2Q-22 -12 0 -20Z', fill: '#3FA34D' },
      { id: 'f4', key: 'leaves', d: 'M0 -20Q32 -28 46 -2Q22 -12 0 -20Z', fill: '#3FA34D' },
      { id: 'f5', key: 'leaves', d: 'M0 -18Q-9 -44 0 -50Q9 -44 0 -18Z', fill: '#3FA34D' },
      { id: 'nutL', key: 'coconuts', d: circ(-4, -17, 4.5), fill: '#7A4A22' },
      { id: 'nutR', key: 'coconuts', d: circ(5, -16, 4.5), fill: '#7A4A22' },
    ] },
  banana: { name: 'Banana plant', icon: '🍌', size: 0.2, zone: 'ground', main: 'leaves',
    names: ['banana', 'banana tree', 'banana plant', 'কলা গাছ', 'কলাগাছ', 'কলা'],
    parts: [
      { id: 'stem', d: poly([[-5, 46], [-3, -2], [3, -2], [5, 46]]), fill: '#8BC34A' },
      { id: 'l1', key: 'leaves', d: 'M0 0Q-26 -22 -48 -2Q-22 -8 0 8Z', fill: '#2F9E44' },
      { id: 'l2', key: 'leaves', d: 'M0 0Q26 -22 48 -2Q22 -8 0 8Z', fill: '#2F9E44' },
      { id: 'l3', key: 'leaves', d: 'M0 -2Q-14 -34 -30 -40Q-12 -22 0 6Z', fill: '#43A047' },
      { id: 'l4', key: 'leaves', d: 'M0 -2Q14 -34 30 -40Q12 -22 0 6Z', fill: '#43A047' },
      { id: 'bunch', key: 'bananas', d: 'M4 8Q16 8 18 22Q10 26 4 16Z', fill: '#FFD43B' },
    ] },
  bamboo: { name: 'Bamboo', icon: '🎋', size: 0.2, zone: 'ground', main: 'stalks',
    names: ['bamboo', 'bamboos', 'বাঁশ', 'বাঁশঝাড়'],
    parts: [
      { id: 's1', key: 'stalks', d: rect(-16, -34, -9, 46), fill: '#8BC34A' },
      { id: 's2', key: 'stalks', d: rect(-3.5, -46, 3.5, 46), fill: '#7CB342' },
      { id: 's3', key: 'stalks', d: rect(9, -28, 16, 46), fill: '#8BC34A' },
      { id: 'n1', key: 'nodes', line: true, lw: 2, d: 'M-16 0H-9M-16 22H-9M-3.5 -14H3.5M-3.5 10H3.5M-3.5 32H3.5M9 6H16M9 28H16', fill: '#4E7A1E' },
      { id: 'lf1', key: 'leaves', d: 'M-9 -30Q-26 -34 -32 -22Q-18 -22 -9 -30Z', fill: '#2F9E44' },
      { id: 'lf2', key: 'leaves', d: 'M3.5 -42Q22 -48 30 -36Q14 -34 3.5 -42Z', fill: '#2F9E44' },
    ] },
  sun: { name: 'Sun', icon: '☀️', size: 0.17, zone: 'sky', main: 'sun',
    names: ['sun', 'suns', 'সূর্য', 'সুয্যি', 'রোদ'],
    parts: [
      { id: 'rays', d: rays(10, 20, 36, 6), fill: '#FFB703' },
      { id: 'sun', d: circ(0, 0, 19), fill: '#FFD43B' },
    ] },
  moon: { name: 'Moon', icon: '🌙', size: 0.13, zone: 'sky', main: 'moon',
    names: ['moon', 'half moon', 'crescent', 'চাঁদ'],
    parts: [{ id: 'moon', d: 'M30 -30A40 40 0 1 0 30 30A30 30 0 1 1 30 -30Z', fill: '#FFF3B0' }] },
  star: { name: 'Star', icon: '⭐', size: 0.075, zone: 'sky', main: 'star',
    names: ['star', 'stars', 'তারা', 'তারকা'],
    parts: [{ id: 'star', d: star5(0, 0, 40, 17), fill: '#FFE066' }] },
  cloud: { name: 'Cloud', icon: '☁️', size: 0.22, zone: 'sky', main: 'cloud',
    names: ['cloud', 'clouds', 'মেঘ'],
    parts: [{ id: 'cloud', d: CLOUD, fill: '#FFFFFF' }] },
  bird: { name: 'Bird', icon: '🐦', size: 0.1, zone: 'sky', main: 'bird',
    names: ['bird', 'birds', 'পাখি', 'পাখী'],
    parts: [{ id: 'bird', d: 'M-34 2Q-18 -22 0 -2Q18 -22 34 2Q18 -6 0 10Q-18 -6 -34 2Z', fill: '#4A3F5C' }] },
  cow: { name: 'Cow', icon: '🐄', size: 0.22, zone: 'ground', main: 'body',
    names: ['cow', 'cows', 'cattle', 'ox', 'bull', 'গরু'],
    parts: [
      { id: 'tail', key: 'tail', line: true, lw: 3, d: 'M-34 -4Q-46 4 -42 22', fill: '#8D6E63' },
      { id: 'leg1', key: 'legs', d: rect(-28, 18, -20, 44), fill: '#C9A77C' },
      { id: 'leg2', key: 'legs', d: rect(-14, 18, -6, 44), fill: '#C9A77C' },
      { id: 'leg3', key: 'legs', d: rect(8, 18, 16, 44), fill: '#C9A77C' },
      { id: 'leg4', key: 'legs', d: rect(22, 18, 30, 44), fill: '#C9A77C' },
      { id: 'body', d: 'M-30 -12H26Q36 -12 36 -2V14Q36 22 28 22H-28Q-36 22 -36 14V-2Q-36 -12 -30 -12Z', fill: '#EADBC4' },
      { id: 'spot1', key: 'spots', d: ell(-12, 2, 9, 7), fill: '#8D5524' },
      { id: 'spot2', key: 'spots', d: ell(14, 8, 7, 6), fill: '#8D5524' },
      { id: 'head', key: 'head', d: 'M28 -18Q46 -26 50 -8Q50 6 38 10Q26 8 28 -18Z', fill: '#EADBC4' },
      { id: 'horn', key: 'horns', d: poly([[32, -20], [30, -32], [38, -22]]), fill: '#F5F0E6' },
      { id: 'eye', key: 'face', noStroke: true, d: circ(40, -10, 2), fill: '#2B2140' },
    ] },
  duck: { name: 'Duck', icon: '🦆', size: 0.11, zone: 'water', main: 'body',
    names: ['duck', 'ducks', 'duckling', 'হাঁস', 'হাস'],
    parts: [
      { id: 'body', d: 'M-30 6Q-30 -10 -10 -10H8Q28 -10 28 6Q28 22 0 22Q-30 22 -30 6Z', fill: '#FFFFFF' },
      { id: 'wing', key: 'wing', d: 'M-14 4Q0 -4 14 6Q0 16 -14 4Z', fill: '#E3E8EF' },
      { id: 'head', key: 'body', d: circ(20, -16, 11), fill: '#FFFFFF' },
      { id: 'beak', d: poly([[29, -17], [42, -13], [29, -9]]), fill: '#FF9F1C' },
      { id: 'eye', key: 'face', noStroke: true, d: circ(22, -19, 1.8), fill: '#2B2140' },
    ] },
  nouka: { name: 'Nouka boat', icon: '🛶', size: 0.3, zone: 'water', main: 'hull',
    names: ['boat', 'boats', 'nouka', 'noka', 'ship', 'sailboat', 'নৌকা', 'নৌকো'],
    parts: [
      { id: 'mast', d: rect(-1.5, -40, 1.5, 6), fill: '#6D4C41' },
      { id: 'sail', d: poly([[3, -38], [3, 0], [30, 0]]), fill: '#F8F9FA' },
      { id: 'hull', d: 'M-48 4Q-42 32 -10 32H10Q42 32 48 4Q0 14 -48 4Z', fill: '#8D5524' },
      { id: 'stripe', key: 'stripe', line: true, lw: 2.5, d: 'M-40 12Q0 20 40 12', fill: '#E8C24A' },
    ] },
  shapla: { name: 'Shapla (water lily)', icon: '🪷', size: 0.13, zone: 'water', main: 'flower',
    names: ['shapla', 'water lily', 'lily', 'lotus', 'শাপলা', 'পদ্ম'],
    parts: [
      { id: 'pad', d: ell(0, 14, 30, 11), fill: '#3FA34D' },
      { id: 'p1', key: 'flower', d: 'M0 8Q-22 -6 -18 -24Q-6 -16 0 8Z', fill: '#FFFFFF' },
      { id: 'p2', key: 'flower', d: 'M0 8Q22 -6 18 -24Q6 -16 0 8Z', fill: '#FFFFFF' },
      { id: 'p3', key: 'flower', d: 'M0 8Q-10 -22 0 -34Q10 -22 0 8Z', fill: '#FFE3EE' },
      { id: 'core', key: 'centre', noStroke: true, d: circ(0, 4, 4), fill: '#FFD43B' },
    ] },
  fish: { name: 'Fish', icon: '🐟', size: 0.1, zone: 'water', main: 'body',
    names: ['fish', 'fishes', 'মাছ', 'ইলিশ'],
    parts: [
      { id: 'tail', key: 'fins', d: poly([[18, 0], [36, -16], [36, 16]]), fill: '#FF7043' },
      { id: 'body', d: 'M-34 0Q-10 -22 18 0Q-10 22 -34 0Z', fill: '#FFA94D' },
      { id: 'eye', key: 'face', noStroke: true, d: circ(-20, -3, 2.4), fill: '#2B2140' },
    ] },
  flower: { name: 'Flower', icon: '🌸', size: 0.08, zone: 'ground', main: 'petals',
    names: ['flower', 'flowers', 'ফুল'],
    parts: [
      { id: 'stem', d: rect(-2, 0, 2, 46), fill: '#43A047' },
      { id: 'p1', key: 'petals', d: circ(0, -16, 9), fill: '#F783AC' },
      { id: 'p2', key: 'petals', d: circ(15, -4, 9), fill: '#F783AC' },
      { id: 'p3', key: 'petals', d: circ(-15, -4, 9), fill: '#F783AC' },
      { id: 'p4', key: 'petals', d: circ(9, 12, 9), fill: '#F783AC' },
      { id: 'p5', key: 'petals', d: circ(-9, 12, 9), fill: '#F783AC' },
      { id: 'core', key: 'centre', d: circ(0, -2, 8), fill: '#FFD43B' },
    ] },
  pond: { name: 'Pond', icon: '💧', size: 0.3, zone: 'ground', main: 'water',
    names: ['pond', 'ponds', 'lake', 'puddle', 'পুকুর', 'দীঘি', 'ডোবা'],
    parts: [
      { id: 'bank', key: 'bank', d: ell(0, 2, 48, 24), fill: '#C9B28A' },
      { id: 'water', d: ell(0, 2, 42, 19), fill: '#4DABF7' },
    ] },
  paddy: { name: 'Paddy field', icon: '🌾', size: 0.34, zone: 'ground', main: 'field',
    names: ['paddy', 'rice', 'field', 'rice field', 'paddy field', 'crop', 'crops', 'ধান', 'ধানক্ষেত', 'মাঠ', 'ক্ষেত'],
    parts: [
      { id: 'field', d: poly([[-48, 16], [-30, -18], [48, -18], [30, 16]]), fill: '#A5D86B' },
      { id: 'rows', key: 'rows', line: true, lw: 2.2, d: 'M-38 6L-22 -10M-20 6L-4 -10M-2 6L14 -10M16 6L32 -10M34 6L42 -4', fill: '#6FB04A' },
    ] },
  boy: person({ name: 'Boy', icon: '👦', shirt: '#4DABF7', hair: '#2B2140' }),
  girl: person({ name: 'Girl', icon: '👧', shirt: '#F783AC', hair: '#2B2140', long: true, dress: true }),
  man: person({ name: 'Man', icon: '👨', shirt: '#2F9E44', pants: '#5C4B8A', sq: 1.12 }),
  woman: person({ name: 'Woman', icon: '👩', shirt: '#12B886', hair: '#2B2140', long: true, dress: true, sq: 1.08 }),
};
export const KINDS = Object.keys(ELEMENTS);

// Words children use for family members → which figure to place. Nobody is assumed: any figure can stand
// for anyone ("my aunt", "my friend"), and children choose who to draw.
export const PERSON_WORDS = {
  boy: ['boy', 'brother', 'little brother', 'bhai', 'ভাই', 'ভাইয়া', 'ছেলে'],
  girl: ['girl', 'sister', 'little sister', 'daughter', 'bon', 'বোন', 'আপু', 'মেয়ে'],
  man: ['man', 'father', 'dad', 'daddy', 'baba', 'grandfather', 'grandpa', 'uncle', 'farmer', 'বাবা', 'দাদা', 'দাদু', 'চাচা', 'কৃষক'],
  woman: ['woman', 'mother', 'mom', 'mum', 'mummy', 'ma', 'grandmother', 'grandma', 'aunt', 'মা', 'আম্মু', 'দিদা', 'নানী', 'দাদি', 'খালা'],
};

const cache = new Map();
function partsOf(kind) {
  let c = cache.get(kind);
  if (!c) { c = ELEMENTS[kind].parts.map((p) => ({ ...p, path: new Path2D(p.d) })); cache.set(kind, c); }
  return c;
}
const keyOf = (p) => p.key || p.id;

export function drawElement(ctx, el, N) {
  const def = ELEMENTS[el.kind]; if (!def) return;
  const k = (N * def.size * (el.s || 1)) / 100;
  ctx.save();
  ctx.translate(el.x * N, el.y * N); ctx.scale(el.flip ? -k : k, k);
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  for (const p of partsOf(el.kind)) {
    const color = (el.colors && el.colors[keyOf(p)]) || p.fill;
    if (p.line) { ctx.strokeStyle = color; ctx.lineWidth = p.lw || 3; ctx.stroke(p.path); continue; }
    ctx.fillStyle = color; ctx.fill(p.path);
    if (!p.noStroke) { ctx.strokeStyle = '#2B2140'; ctx.lineWidth = 2.4; ctx.stroke(p.path); }
  }
  ctx.restore();
}

// Which colour-key of the object is under the point (nx, ny in 0..1)? null if none. `ctx` is any 2D context.
export function hitElement(ctx, el, N, nx, ny) {
  const def = ELEMENTS[el.kind]; if (!def) return null;
  const k = (N * def.size * (el.s || 1)) / 100;
  let lx = (nx * N - el.x * N) / k; const ly = (ny * N - el.y * N) / k;
  if (el.flip) lx = -lx;
  if (Math.abs(lx) > 62 || Math.abs(ly) > 62) return null;
  ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0);
  let hit = null;
  const ps = partsOf(el.kind);
  for (let i = ps.length - 1; i >= 0 && !hit; i--) {
    const p = ps[i];
    if (p.line) continue;
    if (ctx.isPointInPath(p.path, lx, ly)) hit = keyOf(p);
  }
  ctx.restore();
  return hit;
}

// Half-size of an object as a fraction of the canvas (for selection boxes).
export const elementRadius = (el) => ELEMENTS[el.kind].size * (el.s || 1) * 0.55;

export function iconCanvas(kind, px = 56) {
  const c = document.createElement('canvas'); c.width = c.height = px;
  const def = ELEMENTS[kind], N = (px * 0.92) / def.size;
  drawElement(c.getContext('2d'), { kind, x: px / 2 / N, y: px / 2 / N, s: 1, colors: {} }, N);
  return c;
}
