import assert from 'node:assert/strict';
import { Tutor } from '../js/course/tutor.js';
import village from '../js/course/scenarios/village.js';

class Host {
  constructor(tutorMode = 'chatty') { this.elements = []; this.backdrop = {}; this.said = []; this.chips = []; this.tool = null; this.lastTouch = null; this.selected = null;
    this.guide = null; this.tapMode = false; this.saved = []; this.exited = false; this.n = 0; this.log = []; this.mode = tutorMode; }
  settings() { return { tutor: this.mode }; }
  say(t, o) { this.said.push({ t, major: o && o.major }); }
  get last() { return this.said[this.said.length - 1].t; }
  setChips(c) { this.chips = c; }
  showGuide(g) { this.guide = g; } clearGuide() { this.guide = null; }
  scene() { return { elements: this.elements, backdrop: this.backdrop, hasRiver: !!this.backdrop.river, lastTouch: this.lastTouch, selected: this.selected }; }
  addElement(e) { const id = 'E' + (++this.n); this.elements.push({ id, kind: e.kind, x: e.x, y: e.y, s: e.s || 1, colors: e.colors || {} }); return id; }
  removeElement(id) { this.elements = this.elements.filter((e) => e.id !== id); }
  moveElement(id, x, y) { Object.assign(this.elements.find((e) => e.id === id), { x, y }); }
  scaleElement(id, s) { this.elements.find((e) => e.id === id).s = s; }
  colourElement(id, key, hex) { this.log.push(['colourElement', id, key, hex]); }
  colourBackdrop(k, hex) { this.backdrop[k] = hex; this.log.push(['colourBackdrop', k, hex]); }
  setBackdrop(spec) { Object.assign(this.backdrop, spec); }
  setTool(t) { this.tool = t; } setColour(id) { this.colour = id; } flashColour(id) { this.flashed = id; }
  undo() { this.log.push(['undo']); } redo() { this.log.push(['redo']); }
  openTray() { this.trayOpen = true; } awaitTap(b) { this.tapMode = b; } select(id) { this.selected = id; }
  async save(o) { this.saved.push(o); } exit() { this.exited = true; } celebrate() { this.celebrated = true; }
}
const kinds = (h) => h.elements.map((e) => e.kind);
const rec = (shape, cx, cy, w = 0.2, h = 0.2) => ({ shape, center: [cx, cy], bbox: { x0: cx - w / 2, y0: cy - h / 2, x1: cx + w / 2, y1: cy + h / 2, w, h } });
const mk = (mode) => { const host = new Host(mode); const t = new Tutor({ scenario: village, host }); host.setBackdrop(village.initial.backdrop); return { host, t }; };

// ---------- the whole opening conversation, personalised ----------
{
  const { host, t } = mk(); t.start();
  assert.equal(t.phase.id, 'intro'); assert.ok(host.chips.some((c) => c.id === 'next'));
  t.chip('next'); assert.equal(t.phase.id, 'q-time');
  assert.ok(host.chips.some((c) => c.id === 'skip'), 'every question can be skipped');
  t.input('it is night');
  assert.equal(host.backdrop.sky, '#2B3A7A'); assert.deepEqual(kinds(host).sort(), ['moon', 'star', 'star', 'star']);
  assert.equal(t.phase.id, 'q-river');
  t.input('yes there is a river');
  assert.equal(host.backdrop.river, '#2D5DA8', 'a night river is darker');
  assert.equal(t.phase.id, 'build-house'); assert.equal(host.guide.shape, 'square'); assert.equal(host.tool, 'brush');
  // the child draws a square somewhere else on the page: the tutor adapts and puts the roof guide above THEIR square
  t.strokeDone(rec('square', 0.6, 0.7, 0.18, 0.16));
  assert.equal(host.guide.shape, 'triangle'); assert.ok(Math.abs(host.guide.cx - 0.6) < 1e-9, 'roof guide follows the child\'s square');
  assert.ok(host.guide.cy < 0.7 - 0.08 + 0.01);
  t.strokeDone(rec('triangle', 0.6, 0.55, 0.2, 0.12));
  assert.equal(t.built['build-house'], true); assert.equal(t.phase.id, 'q-houses');
  t.input('two');
  assert.equal(host.elements.filter((e) => e.kind === 'house' || e.kind === 'hut').length, 2);
  assert.equal(t.phase.id, 'build-tree');
  t.chip('skip'); assert.equal(t.phase.id, 'q-life');
  t.input('cow and duck'); t.input('done');
  assert.ok(kinds(host).includes('cow') && kinds(host).includes('duck'));
  const duck = host.elements.find((e) => e.kind === 'duck'); assert.ok(duck.y > 0.7, 'the duck is placed on the river');
  assert.equal(t.phase.id, 'scene');
}

// ---------- unusual drawings are welcomed, never judged ----------
{
  const { host, t } = mk(); t.start(); t.chip('next'); t.chip('skip'); t.chip('skip');          // intro, skip time, skip river
  assert.equal(t.phase.id, 'build-house');
  t.strokeDone(rec('circle', 0.5, 0.3));
  assert.match(host.last, /circle/); assert.match(host.last, /lovely|sun|pond|wheel/i); assert.doesNotMatch(host.last, /wrong|bad|incorrect|no\b/i);
  assert.equal(host.guide.shape, 'square', 'still on the square: nothing was forced or lost');
  t.strokeDone(rec('blob', 0.5, 0.3));
  assert.match(host.last, /place one for you/i, 'after two tries it offers another way');
  t.chip('place');                                           // the alternative way to finish: have the tutor place a house
  assert.deepEqual(kinds(host), ['house']); assert.equal(t.phase.id, 'q-houses');
}

// ---------- commands at any time (from the brief) ----------
{
  const { host, t } = mk(); t.start(); t.go('scene');
  host.lastTouch = [0.4, 0.62]; t.input('Put a tree here.');
  const tree = host.elements.find((e) => e.kind === 'tree'); assert.deepEqual([tree.x, tree.y], [0.4, 0.62]);
  t.input('I want to add my sister.');
  assert.equal(t.pending.type, 'placeAt'); assert.equal(host.tapMode, true); assert.match(host.last, /your sister/);
  assert.ok(t.tapCanvas(0.7, 0.66)); assert.equal(host.elements.at(-1).kind, 'girl'); assert.equal(host.tapMode, false);
  t.input('Can I add a bird?');
  const bird = host.elements.at(-1); assert.equal(bird.kind, 'bird'); assert.ok(bird.y < 0.35, 'birds go in the sky');
  t.input('add three cows'); assert.equal(host.elements.filter((e) => e.kind === 'cow').length, 3);
  t.input('make the tree green'); assert.deepEqual(host.log.at(-1).slice(2), ['leaves', '#2F9E44']);
  t.input('colour the sky blue'); assert.equal(host.backdrop.sky, '#1C7ED6');
  t.input('make the cow bigger'); assert.ok(host.elements.filter((e) => e.kind === 'cow').at(-1).s > 1);
  t.input('remove the bird'); assert.ok(!kinds(host).includes('bird'));
  t.input('undo'); assert.equal(host.log.at(-1)[0], 'undo');
  t.input('I want to colour now.'); assert.equal(t.phase.id, 'colour'); assert.equal(host.tool, 'bucket');
  t.input('I want to draw'); assert.equal(host.tool, 'brush');
}

// ---------- adapts to the picture: a boat needs water ----------
{
  const { host, t } = mk(); t.start(); t.go('scene');
  t.input('add a boat');
  assert.equal(t.pending.type, 'needWater'); assert.deepEqual(kinds(host), []); assert.ok(host.chips.some((c) => c.id === 'addRiver'));
  t.input('a river please');
  assert.ok(host.backdrop.river); assert.deepEqual(kinds(host), ['nouka']); assert.equal(t.pending, null);
  // a duck chosen with no water: the tutor adds a pond for it instead of refusing
  const b = mk(); b.t.start(); b.t.go('q-life'); b.t.chip('choice-duck'); b.t.chip('askDone');
  assert.ok(kinds(b.host).includes('pond') && kinds(b.host).includes('duck'));
}

// ---------- no assumptions about families; people are always the child's choice ----------
{
  const { host, t } = mk(); t.start(); t.go('scene');
  t.chip('ideas'); assert.ok(host.chips.some((c) => c.id.startsWith('idea:')));
  const ideas = ['people']; t.ideaChips = []; t.applyIdea(village.ideas.find((i) => i.id === ideas[0]));
  assert.equal(t.pending.type, 'whichPerson'); assert.deepEqual(host.chips.filter((c) => c.id.startsWith('person-')).map((c) => c.label), ['Boy', 'Girl', 'Man', 'Woman']);
  t.input('my friend'); assert.notEqual(t.pending && t.pending.type, 'whichPerson');
}

// ---------- changing your mind, skipping, leaving ----------
{
  const { host, t } = mk(); t.start(); t.chip('next'); t.input('morning');
  assert.equal(t.phase.id, 'q-river'); t.input('no');
  assert.equal(t.phase.id, 'build-house');
  t.input('I changed my mind'); assert.equal(t.phase.id, 'q-river', 'goes back to the last question');
  t.input('yes'); assert.ok(host.backdrop.river);
  t.go('scene');
  t.input("I don't want to draw anymore.");
  assert.equal(t.pending.type, 'confirmQuit'); assert.match(host.last, /save/i);
  t.input('no'); assert.equal(t.pending, null); assert.equal(host.exited, false);
  t.input('stop'); t.input('yes');
  await Promise.resolve(); await Promise.resolve();
  assert.deepEqual(host.saved.at(-1), { completed: false }); assert.equal(host.exited, true);
}

// ---------- finishing ----------
{
  const { host, t } = mk(); t.start(); t.go('scene');
  t.input("I'm done"); assert.equal(t.phase.id, 'finish');
  t.input('yes'); await Promise.resolve(); await Promise.resolve();
  assert.deepEqual(host.saved.at(-1), { completed: true }); assert.equal(host.celebrated, true);
  // finish can also be undone: "keep drawing"
  const x = mk(); x.t.start(); x.t.go('finish'); x.t.chip('keep'); assert.equal(x.t.phase.id, 'scene');
}

// ---------- chatty vs calm; colour game; revisiting a saved picture ----------
{
  const { host, t } = mk('chatty'); t.start(); t.go('scene');
  const before = host.said.length;
  t.strokeDone(rec('circle', 0.5, 0.2)); t.strokeDone(rec('line', 0.5, 0.5)); t.strokeDone(rec('wave', 0.5, 0.8));
  assert.ok(host.said.length > before, 'chatty tutor comments on drawings sometimes');
  const calm = mk('calm'); calm.t.start(); calm.t.go('scene'); const n0 = calm.host.said.length;
  for (let i = 0; i < 6; i++) calm.t.strokeDone(rec('circle', 0.5, 0.2));
  assert.equal(calm.host.said.length, n0, 'calm mode stays quiet while the child draws');
  t.go('colour'); t.chip('game'); assert.ok(t.game); const target = t.game.targets[0];
  t.colourPicked(target === 'red' ? 'blue' : 'red'); assert.match(host.last, /lovely colour/i);   // a wrong guess is met kindly
  t.colourPicked(target); assert.ok(host.said.slice(-2).some((m) => /Yes!/.test(m.t)), 'a right guess is celebrated');
  t.input('what is this'); assert.match(host.last, /circle|line|wave/);
  const r = mk(); r.t.start({ answers: { time: 'night' } }); assert.equal(r.t.phase.id, 'scene'); assert.match(r.host.last, /Welcome back/);
}
console.log('Tutor tests passed');
