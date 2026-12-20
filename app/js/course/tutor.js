// The tutor: runs a scenario's conversation and reacts to what the child says and draws.
// It never forces an order or a "correct" picture. Any command works at any time, every question can be
// skipped, and an unusual drawing always gets a warm reply. All logic is local (no API calls).
//
// The screen (studio.js) provides a `host`: say, setChips, showGuide/clearGuide, scene, addElement, removeElement,
// moveElement, scaleElement, colourElement, setBackdrop, setTool, setColour, flashColour, undo, redo, openTray,
// awaitTap, select, save, exit, settings. Tests use a pretend host.
import { parse, has } from './nlu.js';
import { ELEMENTS, PERSON_WORDS } from './elements.js';
import { COLORS } from './colours.js';
import { resolvePosition } from './placement.js';
import { describePosition, matchesShape } from './recognize.js';

const PERSON = new Set(['boy', 'girl', 'man', 'woman']);
const colourById = (id) => COLORS.find((c) => c.id === id);
const nameOf = (kind) => (ELEMENTS[kind] ? ELEMENTS[kind].name.toLowerCase() : kind);
const aOrAn = (w) => (/^[aeiou]/i.test(w) ? 'an' : 'a');
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const AREA_KEY = { sky: 'sky', ground: 'ground', river: 'river', hills: 'hills' };
const AREA_NAME = { sky: 'sky', ground: 'grass', river: 'river', hills: 'hills' };
const SHAPE_IDEAS = {
  circle: 'A circle can be a sun, a pond or a wheel.', oval: 'An oval can be a pond or a leaf.',
  triangle: 'A triangle can be a roof or a hill.', square: 'A square can be a wall or a window.',
  rectangle: 'A rectangle can be a door or a tree trunk.', line: 'A line can be a path or a bamboo stick.',
  wave: 'A wavy line looks just like a river!', zigzag: 'A zigzag can be a fence or lightning.',
  curve: 'A curve can be a hill or a rainbow.', scribble: 'I love all that energy!', blob: 'What a one-of-a-kind shape!',
};
const MIX = ['Yellow and blue mixed together make green.', 'Red and yellow make orange.', 'Red and blue make purple.', 'White makes any colour lighter, like pink from red.'];

// Each path is a guide only. The child's brush strokes remain the artwork.
function sketchParts(kind) {
  if (kind === 'house') return [
    { label: 'the square wall', d: 'M-24 0H24V48H-24Z' },
    { label: 'the triangle roof', d: 'M-34 0L0 -32L34 0Z' },
    { label: 'the door', d: 'M-7 48V18Q-7 13 -3 13H3Q7 13 7 18V48Z' },
    { label: 'the left window', d: 'M-21 13H-11V24H-21Z' },
    { label: 'the right window', d: 'M11 13H21V24H11Z' },
  ];
  if (kind === 'tree' || kind === 'jackfruit' || kind === 'palm') {
    const canopy = ELEMENTS[kind].parts.filter((p) => /leaves|^f[0-9]/.test(p.key || p.id));
    return [
      { label: 'one curved side of the trunk', d: 'M0 -18Q-13 12 -7 42' },
      { label: 'the other curved side of the trunk', d: 'M0 -18Q8 12 -7 42' },
      ...canopy.map((p, i) => ({ label: kind === 'palm' ? 'leaf ' + (i + 1) : 'the leafy canopy', d: p.d })),
    ];
  }
  return (ELEMENTS[kind].parts || []).map((p) => ({
    label: 'the ' + (p.key || p.id).replace(/([a-z])([A-Z])/g, '$1 $2').replace(/[0-9]+$/, '').toLowerCase(),
    d: p.d,
  }));
}

function nearSegment(p, a, b, radius) {
  const dx = b[0] - a[0], dy = b[1] - a[1], len = dx * dx + dy * dy;
  const t = len ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / len)) : 0;
  return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy) <= radius;
}

export class Tutor {
  constructor({ scenario, host }) {
    this.sc = scenario; this.host = host;
    this.i = -1; this.answers = {}; this.built = {}; this.pending = null; this.pendingMisses = 0;
    this.strokes = 0; this.lastChat = -9; this.lastRec = null; this.buildState = null; this.askState = { picked: [] };
    this.game = null; this.ideaChips = []; this.tips = 0; this.nth = 0; this.lastAsked = null; this.colourTips = 0; this.mixIdx = 0;
    this.sketch = null; this.sketchPositions = [];
  }

  // ---------- speaking helpers ----------
  get calm() { return (this.host.settings() || {}).tutor === 'calm'; }
  say(text, major = false, key) { this.host.say(text, { major: major || !this.calm, key }); }
  get phase() { return this.sc.phases[this.i]; }
  sceneInfo() {
    const s = this.host.scene();
    return { ...s, count: (k) => s.elements.filter((e) => e.kind === k).length, any: (...ks) => ks.some((k) => s.elements.some((e) => e.kind === k)) };
  }

  // ---------- phases ----------
  start(saved) {
    if (saved) {                                       // coming back to a picture: skip the lesson, keep the answers
      this.answers = saved.answers || {};
      this.go('scene'); this.say(this.sc.welcomeBack || 'Welcome back! Keep drawing, or tell me what to change.', true);
      return;
    }
    this.next();
  }
  go(id) { const idx = this.sc.phases.findIndex((p) => p.id === id); if (idx >= 0) { this.i = idx; this.enter(); } }
  next() {
    this.i = Math.min(this.i + 1, this.sc.phases.length - 1);
    while (this.phase.when && !this.phase.when(this.answers) && this.i < this.sc.phases.length - 1) this.i++;
    this.enter();
  }
  enter() {
    const p = this.phase; this.pending = null; this.ideaChips = []; this.host.clearGuide(); this.host.awaitTap(false);
    if (p.type === 'say') this.say(p.lines.join(' '), true);
    else if (p.type === 'ask') { this.askState = { picked: [] }; this.say(p.question.text, true); }
    else if (p.type === 'build') {
      this.buildState = { step: 0, attempts: 0, prev: null }; this.host.setTool('brush');
      const st = p.steps[0]; this.say(`${p.intro} ${st.say}`, true); this.host.showGuide(st.guide({ prev: null }));
    } else if (p.type === 'free') this.say(p.text, true);
    else if (p.type === 'colour') { this.host.setTool('bucket'); this.say(p.text, true); }
    else if (p.type === 'finish') this.say(p.text, true);
    this.refresh();
  }
  refresh() { this.host.setChips(this.chips()); }

  chips() {
    if (this.sketch) return [
      { id: 'sketchNext', label: 'Next part', emoji: '▶️' },
      { id: 'sketchStop', label: 'Finish guide', emoji: '✅' },
    ];
    const pe = this.pending;
    if (pe) {
      if (pe.type === 'confirmQuit') return [{ id: 'quitSave', label: 'Save & leave', emoji: '💾' }, { id: 'quitKeep', label: 'Keep drawing', emoji: '✏️' }];
      if (pe.type === 'needWater') return [{ id: 'addRiver', label: 'Add a river', emoji: '🌊' }, { id: 'addPond', label: 'Add a pond', emoji: '💧' }, { id: 'cancel', label: 'No thanks', emoji: '🙅' }];
      if (pe.type === 'placeAt') return [{ id: 'pos-left', label: 'Left', emoji: '⬅️' }, { id: 'pos-middle', label: 'Middle', emoji: '⏺️' }, { id: 'pos-right', label: 'Right', emoji: '➡️' }, { id: 'cancel', label: 'Never mind', emoji: '🙅' }];
      if (pe.type === 'whichPerson') return ['boy', 'girl', 'man', 'woman'].map((k) => ({ id: 'person-' + k, label: ELEMENTS[k].name, emoji: { boy: '👦', girl: '👧', man: '👨', woman: '👩' }[k] }));
    }
    if (this.ideaChips.length) return [...this.ideaChips, { id: 'cancel', label: 'Not now', emoji: '🙅' }];
    const p = this.phase; if (!p) return [];
    if (p.type === 'say') return [{ id: 'next', label: p.button || "Let's go!", emoji: '▶️' }];
    if (p.type === 'ask') {
      const q = p.question, picked = this.askState.picked;
      const list = q.choices.map((c) => ({ id: 'choice-' + c.id, label: c.label, emoji: c.emoji, on: picked.includes(c.id) }));
      return [...list, ...(q.multi ? [{ id: 'askDone', label: 'Done', emoji: '✅' }] : []), { id: 'skip', label: 'Skip', emoji: '⏭️' }];
    }
    if (p.type === 'build') return [{ id: 'how', label: 'How?', emoji: '❓' }, { id: 'skip', label: 'Skip', emoji: '⏭️' }];
    if (p.type === 'free') return [{ id: 'tray', label: 'Add things', emoji: '➕' }, { id: 'ideas', label: 'Ideas', emoji: '💡' }, { id: 'colour', label: 'Colour now', emoji: '🎨' }, { id: 'done', label: "I'm done", emoji: '✅' }];
    if (p.type === 'colour') return [{ id: 'suggest', label: 'Suggest colours', emoji: '💡' }, { id: 'game', label: 'Colour game', emoji: '🎯' }, { id: 'draw', label: 'Back to drawing', emoji: '✏️' }, { id: 'done', label: "I'm done", emoji: '✅' }];
    if (p.type === 'finish') return [{ id: 'finishSave', label: 'Finish & save', emoji: '✅' }, { id: 'keep', label: 'Keep drawing', emoji: '✏️' }];
    return [];
  }

  // ---------- input: a chip was tapped ----------
  chip(id) {
    if (id === 'sketchNext' && this.sketch) return this.nextSketchPart();
    if (id === 'sketchStop' && this.sketch) return this.finishSketch();
    const p = this.phase;
    if (id.startsWith('choice-')) return this.chooseById(id.slice(7));
    if (id.startsWith('idea:')) { this.ideaChips = []; const idea = this.sc.ideas.find((x) => x.id === id.slice(5)); if (idea) this.applyIdea(idea); return; }
    if (id.startsWith('person-')) { const kind = id.slice(7); const pe = this.pending; this.pending = null; return this.addKind(kind, null, 1, pe && pe.text ? pe.text : null); }
    if (id.startsWith('pos-')) return this.handlePending({ intent: 'place', place: { h: id.slice(4) } });
    switch (id) {
      case 'next': return this.next();
      case 'skip': return this.skipPhase();
      case 'askDone': return this.finishMulti();
      case 'how': return this.say(p.steps[this.buildState.step].how, true);
      case 'place': return this.placeForMe();
      case 'tray': this.host.openTray(true); return this.say('Pick something from the tray. Then drag it where you like!', false);
      case 'ideas': case 'suggest': return p.type === 'colour' ? this.suggestColours() : this.suggestIdeas();
      case 'colour': return this.go('colour');
      case 'draw': this.host.setTool('brush'); return this.go('scene');
      case 'done': return this.go('finish');
      case 'game': return this.startGame();
      case 'finishSave': return this.finishAndSave();
      case 'keep': return this.go('scene');
      case 'quitSave': return this.handlePending({ intent: 'yes' });
      case 'quitKeep': case 'cancel': return this.cancelPending();
      case 'addRiver': return this.handlePending({ intent: 'yes', norm: 'river' });
      case 'addPond': return this.handlePending({ intent: 'yes', norm: 'pond' });
      default: return undefined;
    }
  }

  // ---------- input: the child said or typed something ----------
  input(text) {
    const p = parse(text);
    if (this.sketch && p.intent === 'next') return this.nextSketchPart();
    if (this.sketch && (p.intent === 'quit' || p.intent === 'skip')) return this.finishSketch();
    return this.dispatch(p);
  }
  dispatch(p) {
    if (this.pending && this.handlePending(p)) return;
    this.pending = null;
    if (p.intent === 'quit') return this.askQuit();
    const ph0 = this.phase;
    if (p.intent === 'finish' && ph0 && ph0.type === 'ask' && ph0.question.multi) return this.finishMulti();   // "done" = done choosing
    if (p.intent === 'finish') return this.go('finish');
    const ph = this.phase;
    if (ph && ph.type === 'ask' && this.handleAsk(p)) return;
    if (ph && ph.type === 'say' && (p.intent === 'next' || p.intent === 'yes')) return this.next();
    if (ph && ph.type === 'finish') {
      if (p.intent === 'yes' || p.intent === 'save') return this.finishAndSave();
      if (p.intent === 'no' || p.intent === 'drawMode') return this.go('scene');
    }
    return this.handleGlobal(p);
  }

  // ----- questions -----
  handleAsk(p) {
    const q = this.phase.question, norm = p.norm || '';
    if (p.intent === 'skip') { this.skipPhase(); return true; }
    if (['add', 'remove', 'move', 'bigger', 'smaller', 'colourThing', 'colourMode', 'undo', 'redo', 'help', 'repeat', 'changeMind', 'whatIsThis', 'tool', 'drawMode'].includes(p.intent) && !this.matchChoices(q, norm).length) return false;
    if (q.multi) {
      const m = this.matchChoices(q, norm);
      if (m.length) { for (const c of m) { if (!this.askState.picked.includes(c.id)) this.askState.picked.push(c.id); } this.say(`${m.map((c) => c.label).join(' and ')}! Anything else? Say done when you are ready.`, false); this.refresh(); return true; }
      if (['no', 'next', 'yes'].includes(p.intent) || /\b(done|that'?s all)\b/.test(norm)) { this.finishMulti(); return true; }
    } else {
      let c = this.matchChoices(q, norm)[0];
      if (!c && q.type === 'number' && p.count !== null) c = q.choices.find((x) => x.value === clamp(p.count, 0, 3)) || q.choices[q.choices.length - 1];
      if (!c && q.type === 'yesno') c = p.intent === 'yes' ? q.choices.find((x) => x.id === 'yes') : p.intent === 'no' ? q.choices.find((x) => x.id === 'no') : null;
      if (c) { this.chooseById(c.id); return true; }
    }
    this.say("I'm not sure I got that. You can tap one of the choices, say it again, or skip. There is no hurry!", true);
    return true;
  }
  matchChoices(q, norm) { return q.choices.filter((c) => (c.words || [c.label]).some((w) => has(norm, w.toLowerCase()))); }
  chooseById(id) {
    const ph = this.phase; if (!ph || ph.type !== 'ask') return;
    const q = ph.question, c = q.choices.find((x) => x.id === id); if (!c) return;
    if (q.multi) {
      const i = this.askState.picked.indexOf(id);
      if (i >= 0) this.askState.picked.splice(i, 1); else this.askState.picked.push(id);
      this.refresh(); return;
    }
    this.answers[q.key] = id; this.lastAsked = this.i;
    if (q.apply) this.applySetup(q.apply(id, this.answers));
    this.say(c.reply || 'Lovely!', false);
    this.next();
  }
  finishMulti() {
    const ph = this.phase, q = ph.question, picked = this.askState.picked.slice();
    this.answers[q.key] = picked; this.lastAsked = this.i;
    if (q.apply) this.applySetup(q.apply(picked, this.answers));
    this.say(picked.length ? (q.replyMany || 'What a lively village!') : (q.replyNone || 'A quiet village. That is nice too!'), false);
    this.next();
  }
  skipPhase() {
    const ph = this.phase; if (!ph) return;
    if (ph.type === 'ask') this.say('No problem, we can skip that!', false);
    if (ph.type === 'build') { this.say(`Okay, we will skip the ${ph.id.replace('build-', '')}. You can still add one from the tray.`, false); this.host.clearGuide(); }
    this.next();
  }
  reask() {
    for (let k = this.i - 1; k >= 0; k--) if (this.sc.phases[k].type === 'ask') { this.say('Of course! Let us ask again.', false); this.i = k; this.enter(); return; }
    this.say('Of course! You can change anything. Tell me what to change, or tap Undo.', true);
  }

  // ----- setup from answers: backdrop + placed objects -----
  applySetup(s) {
    if (!s) return;
    if (s.backdrop) this.host.setBackdrop(s.backdrop);
    for (const it of s.place || []) this.placeOne(it.kind, it.place, it.x !== undefined ? { x: it.x, y: it.y } : null, { auto: true, colors: it.colors, s: it.s });
  }
  placeOne(kind, place, fixed, opts = {}) {
    const scene = this.sceneInfo(); let pos = fixed;
    if (!pos) {
      pos = resolvePosition(kind, place, scene, this.nth++);
      if (pos.need === 'water' && opts.auto) {                           // a duck with no water gets a pond first
        const pond = resolvePosition('pond', { zone: 'ground' }, scene, this.nth++);
        this.host.addElement({ kind: 'pond', ...pond, s: 1 });
        pos = resolvePosition(kind, place, this.sceneInfo(), this.nth++);
      }
    }
    if (pos.need) return pos;
    return { eid: this.host.addElement({ kind, x: pos.x, y: pos.y, s: opts.s || 1, colors: opts.colors }) };
  }

  // ----- global commands (any phase) -----
  handleGlobal(p) {
    const scene = this.sceneInfo();
    switch (p.intent) {
      case 'add': return this.addKind(p.kind, p.place, p.count || 1, p.norm);
      case 'remove': return this.doRemove(p, scene);
      case 'move': return this.doMove(p, scene);
      case 'bigger': case 'smaller': return this.doResize(p, scene);
      case 'colourThing': return this.doColourThing(p, scene);
      case 'pickColour': return this.pickColour(p.colour, true);
      case 'colourMode': this.say("Let's add colour! Pick a colour, then tap what you want to paint.", true); return this.go('colour');
      case 'drawMode': this.host.setTool('brush'); return this.say("Okay! Use your finger to draw anything you like.", true);
      case 'tool': this.host.setTool(p.tool); return this.say({ eraser: 'The eraser is ready. Rub out anything you like.', bucket: 'The bucket is ready. Tap an area or an object to fill it with colour.', brush: 'Brush ready. Draw away!' }[p.tool], false);
      case 'undo': this.host.undo(); return this.say('Undone. You can change your mind any time!', false);
      case 'redo': this.host.redo(); return this.say('Done again.', false);
      case 'save': this.host.save({ completed: false }).catch(() => {}); return this.say('Saved! Your picture is safe.', false);
      case 'skip': case 'next': return this.phase && this.phase.type !== 'free' && this.phase.type !== 'colour' ? this.skipPhase() : this.say('We can keep going whenever you like. What would you like to do?', false);
      case 'repeat': return this.repeat();
      case 'help': return this.say(this.phase.help || this.sc.help || 'You can draw with your finger, add things from the tray, or tell me what to do.', true);
      case 'suggest': return this.phase.type === 'colour' ? this.suggestColours() : this.suggestIdeas();
      case 'changeMind': return this.reask();
      case 'whatIsThis': return this.describeLast();
      case 'yes': case 'no': case 'number': case 'unknown': default:
        return this.say(this.phase && this.phase.type === 'ask' ? "I'm not sure I got that. You can tap a choice or skip." : "I didn't catch that, but that's okay! You can say things like 'add a tree', 'colour the sky blue' or 'I'm done'.", true);
    }
  }
  repeat() {
    const p = this.phase;
    if (p.type === 'say') this.say(p.lines.join(' '), true);
    else if (p.type === 'ask') this.say(p.question.text, true);
    else if (p.type === 'build') this.say(p.steps[this.buildState.step].say, true);
    else this.say(p.text, true);
  }

  // ----- adding things -----
  addKind(kind, place, count = 1, said = null) {
    if (!kind) return this.say("What would you like to add? Try 'a tree', 'a boat' or 'a bird'.", true);
    if ((this.sc.blockedKinds || []).includes(kind)) return this.say('That option is not available in this adventure. Choose something from Add things.', true);
    if (PERSON.has(kind) && !place) {
      const word = this.whoWord(said, kind);
      this.pending = { type: 'placeAt', kind, text: said, word }; this.pendingMisses = 0; this.host.awaitTap(true);
      this.say(`Let's add ${word ? 'your ' + word : 'someone'}! Where should they stand? Tap the picture, or say left, middle or right.`, true); this.refresh(); return;
    }
    return this.startSketch(kind, place, clamp(count, 1, 6));
  }

  startSketch(kind, place, count = 1, fixed = null) {
    if (!ELEMENTS[kind]) return;
    const parts = sketchParts(kind);
    if (!parts.length) return;
    const scene = this.sceneInfo();
    let pos = fixed || resolvePosition(kind, place, scene, this.nth++);
    if (pos.need) pos = { x: 0.55, y: 0.7 };
    const size = Math.max(0.26, Math.min(0.4, ELEMENTS[kind].size * 1.25));
    if (!fixed) {
      for (let i = 0; i < 12 && this.sketchPositions.some((q) => Math.hypot(q.x - pos.x, q.y - pos.y) < (q.size + size) * 0.35); i++) {
        const candidate = resolvePosition(kind, place, scene, this.nth++);
        if (!candidate.need) pos = candidate;
      }
    }
    pos = { x: Math.max(size / 2, Math.min(1 - size / 2, pos.x)), y: Math.max(size / 2, Math.min(1 - size / 2, pos.y)) };
    this.sketch = { kind, parts, pos, size, index: 0, covered: [], remaining: count };
    this.host.openTray(false); this.host.awaitTap(false); this.host.select(null); this.host.setTool('brush');
    this.showSketchPart();
  }
  showSketchPart() {
    const s = this.sketch, part = s.parts[s.index];
    const guide = { d: part.d, x: s.pos.x, y: s.pos.y, size: s.size };
    s.covered = [];
    this.host.showGuide(guide);
    this.say('Trace ' + part.label + ' for the ' + nameOf(s.kind) + '. Choose any colour you like.', true);
    this.refresh();
  }
  sketchStroke(points) {
    const s = this.sketch;
    if (!points || !points.length) return;
    s.covered.push(points);
    const samples = this.host.guideSamples({ d: s.parts[s.index].d, x: s.pos.x, y: s.pos.y, size: s.size });
    const radius = s.size * 0.075;
    const hits = samples.filter((p) => s.covered.some((stroke) => stroke.some((a, i) =>
      nearSegment(p, a, stroke[Math.min(i + 1, stroke.length - 1)], radius)))).length;
    if (samples.length && hits / samples.length >= 0.65) this.nextSketchPart();
  }
  nextSketchPart() {
    const s = this.sketch; if (!s) return;
    if (++s.index < s.parts.length) return this.showSketchPart();
    this.sketchPositions.push({ ...s.pos, size: s.size });
    if (s.remaining > 1) return this.startSketch(s.kind, null, s.remaining - 1);
    this.finishSketch();
  }
  finishSketch() {
    if (!this.sketch) return;
    this.sketch = null; this.host.clearGuide(); this.host.setTool('brush');
    const p = this.phase;
    if (p && p.type === 'build' && this.buildState) {
      const b = this.buildState, step = p.steps[b.step];
      this.host.showGuide(step.guide({ prev: b.prev })); this.say(step.say, true);
    } else this.say('Your drawing is yours! Pick a colour to paint it, or continue the lesson.', true);
    this.refresh();
  }
  whoWord(said, kind) {
    const norm = (said || '').toLowerCase();
    for (const w of PERSON_WORDS[kind] || []) if (/^[a-z ]+$/.test(w) && has(norm, w) && w.length > 2) return w;
    return null;
  }
  placeMany(kind, place, n) {
    return this.startSketch(kind, place, n);
  }
  placeForMe() {
    const p = this.phase; if (p.type !== 'build' || !p.place) return;
    return this.startSketch(p.place.kind, null, 1, { x: p.place.x, y: p.place.y });
  }
  applyIdea(idea) {
    if (idea.add && idea.add.ask === 'person') {                      // never assume who is in the picture: ask
      this.pending = { type: 'whichPerson' }; this.say('Who would you like to add? Tap someone, or tell me who.', true); this.refresh(); return;
    }
    if (idea.add) this.addKind(idea.add.kind, idea.add.place || null, 1);
  }

  // ----- changing things -----
  target(p, scene) {
    if (p.kind) { const list = scene.elements.filter((e) => e.kind === p.kind); return list[list.length - 1] || null; }
    if (scene.selected) return scene.elements.find((e) => e.id === scene.selected) || null;
    return scene.elements[scene.elements.length - 1] || null;
  }
  doRemove(p, scene) {
    const t = this.target(p, scene);
    if (!t) return this.say("I couldn't find that. Tap the thing you want to remove, then say remove.", true);
    this.host.removeElement(t.id); this.say(`Removed the ${nameOf(t.kind)}. You can undo if you change your mind.`, false);
  }
  doMove(p, scene) {
    const t = this.target(p, scene); if (!t) return this.say('Tap the thing you want to move first.', true);
    const d = { left: [-0.1, 0], right: [0.1, 0], up: [0, -0.08], down: [0, 0.08] }[p.direction || 'left'];
    this.host.moveElement(t.id, clamp(t.x + d[0], 0.04, 0.96), clamp(t.y + d[1], 0.04, 0.96)); this.say('Moved!', false);
  }
  doResize(p, scene) {
    const t = this.target(p, scene); if (!t) return this.say('Tap the thing you want to resize first.', true);
    const f = p.intent === 'bigger' ? 1.3 : 0.77;
    this.host.scaleElement(t.id, clamp((t.s || 1) * f, 0.3, 3)); this.say(p.intent === 'bigger' ? 'Bigger!' : 'Smaller!', false);
  }
  doColourThing(p, scene) {
    const c = colourById(p.colour); if (!c) return;
    if (p.kind) {
      const t = this.target(p, scene); if (!t) return this.say(`I don't see ${aOrAn(nameOf(p.kind))} ${nameOf(p.kind)} yet. Shall we add one first?`, true);
      this.host.colourElement(t.id, ELEMENTS[t.kind].main, c.hex); this.say(`${c.name} ${nameOf(t.kind)}! How creative.`, false); return;
    }
    if (p.area) {
      if (p.area === 'river' && !scene.hasRiver) return this.say('There is no river yet. Say "add a river" or tap Add things.', true);
      this.host.colourBackdrop(AREA_KEY[p.area], c.hex); this.say(`A ${c.name.toLowerCase()} ${AREA_NAME[p.area]}! Beautiful.`, false);
    }
  }
  pickColour(id, speak) {
    const c = colourById(id); if (!c) return;
    this.host.setColour(id);
    if (this.game) return this.gameGuess(id);
    if (speak) this.say(`${c.name}. Now tap something to paint it.`, false);
  }
  // The child tapped a colour swatch on screen (the screen already says the colour's name aloud).
  colourPicked(id) { if (this.game) this.gameGuess(id); }

  // ----- pending questions (river? where? quit?) -----
  handlePending(p) {
    const pe = this.pending; if (!pe) return false;
    if (pe.type === 'confirmQuit') {
      if (p.intent === 'yes') { this.pending = null; this.say('Saved! See you next time. You did great!', true); this.host.save({ completed: false }).then(() => this.host.exit(), () => this.say("I couldn't save, so I'll keep your picture open.", true)); return true; }
      if (p.intent === 'no' || p.intent === 'next' || p.intent === 'drawMode') { this.cancelPending(); return true; }
      return this.pendingMiss('Shall I save your picture and leave? Or keep drawing?');
    }
    if (pe.type === 'needWater') {
      const norm = p.norm || '';
      if (has(norm, 'pond') || /\bpond\b/.test(norm) || p.kind === 'pond') return this.resolveWater('pond');
      if (p.intent === 'yes' || has(norm, 'river') || p.area === 'river') return this.resolveWater('river');
      if (p.intent === 'no' || p.intent === 'skip') { this.cancelPending(); return true; }
      return this.pendingMiss('Would you like a river, a pond, or neither?');
    }
    if (pe.type === 'placeAt') {
      if (p.intent === 'no' || p.intent === 'skip') { this.cancelPending(); return true; }
      if (p.place) { const kind = pe.kind; this.pending = null; this.host.awaitTap(false); this.placeMany(kind, p.place, 1); return true; }
      return this.pendingMiss('Tap the picture where they should stand, or say left, middle or right.');
    }
    if (pe.type === 'whichPerson') return false;
    return false;
  }
  pendingMiss(text) {
    this.pendingMisses++;
    if (this.pendingMisses >= 2) { this.cancelPending(); return true; }
    this.say(text, true); return true;
  }
  cancelPending() { this.pending = null; this.host.awaitTap(false); this.say('No problem! Carry on whenever you like.', false); this.refresh(); }
  resolveWater(kind) {
    const pe = this.pending; this.pending = null;
    if (kind === 'river') this.host.setBackdrop({ river: this.sc.riverColour ? this.sc.riverColour(this.answers) : '#4DABF7' });
    else { const pos = resolvePosition('pond', { zone: 'ground' }, this.sceneInfo(), this.nth++); this.host.addElement({ kind: 'pond', ...pos, s: 1 }); }
    this.placeMany(pe.kind, pe.place, pe.n); return true;
  }
  // The child tapped the picture while we were waiting to place someone.
  tapCanvas(x, y) {
    const pe = this.pending; if (!pe || pe.type !== 'placeAt') return false;
    this.pending = null; this.host.awaitTap(false);
    this.startSketch(pe.kind, null, 1, { x, y });
    return true;
  }
  askQuit() {
    this.pending = { type: 'confirmQuit' }; this.pendingMisses = 0;
    this.say("That's okay! You can stop whenever you like. Would you like me to save your picture first?", true); this.refresh();
  }

  // ----- suggestions -----
  suggestIdeas() {
    const s = this.sceneInfo(), ok = (this.sc.ideas || []).filter((i) => i.when(s));
    if (!ok.length) { this.say('Your village looks full of life! Try colouring now, or add anything you imagine.', true); return; }
    const pick = ok.slice(0, 3);
    this.say(pick[0].text, true);
    this.ideaChips = pick.map((i) => ({ id: 'idea:' + i.id, label: i.label, emoji: i.emoji }));
    this.refresh();
  }
  suggestColours() {
    const s = this.sceneInfo(), list = (this.sc.colourIdeas || []).filter((c) => !c.when || c.when(s));
    const text = list.length ? list[this.colourTips++ % list.length].text : MIX[this.mixIdx++ % MIX.length];
    this.say(text + ' ' + MIX[this.mixIdx++ % MIX.length], true);
  }
  startGame() {
    const order = ['red', 'blue', 'green', 'yellow', 'orange', 'purple', 'pink'];
    const start = this.nth++ % order.length;
    this.game = { targets: [0, 1, 2].map((i) => order[(start + i * 2) % order.length]), idx: 0, misses: 0 };
    this.askColour();
  }
  askColour() { const t = this.game.targets[this.game.idx]; this.say(`Can you find the colour ${colourById(t).name.toLowerCase()}? Tap it in the colour palette.`, true); }
  gameGuess(id) {
    const g = this.game, t = g.targets[g.idx];
    if (id === t) {
      g.idx++; g.misses = 0;
      if (g.idx >= g.targets.length) { this.game = null; this.say(`Yes! That's ${colourById(id).name.toLowerCase()}. You know your colours so well! Shall we paint something with them?`, true); return; }
      this.say(`Yes! That's ${colourById(id).name.toLowerCase()}!`, false); this.askColour(); return;
    }
    g.misses++;
    this.say(`That one is ${colourById(id).name.toLowerCase()}. It's a lovely colour! Let's look for ${colourById(t).name.toLowerCase()}.`, false);
    if (g.misses >= 2) this.host.flashColour(t);
  }
  describeLast() {
    const r = this.lastRec; if (!r) return this.say("Draw something and I'll tell you what I see!", true);
    this.say(`I see ${aOrAn(r.shape)} ${r.shape} ${describePosition(r.center).phrase}. ${SHAPE_IDEAS[r.shape] || ''}`, true);
  }

  // ---------- reacting to the child's drawing ----------
  strokeDone(rec, points) {
    this.strokes++; this.lastRec = rec;
    if (this.sketch) return this.sketchStroke(points);
    const ph = this.phase; if (!ph) return;
    if (ph.type === 'build') return this.onBuildStroke(rec);
    if (this.calm || rec.shape === 'dot' || ph.type === 'ask' || ph.type === 'say') return;
    if (this.strokes - this.lastChat < 3) return;
    this.lastChat = this.strokes;
    this.say(`${aOrAn(rec.shape)[0].toUpperCase()}${aOrAn(rec.shape).slice(1)} ${rec.shape} ${describePosition(rec.center).phrase}! ${SHAPE_IDEAS[rec.shape] || 'I love it!'}`, false);
  }
  onBuildStroke(rec) {
    const ph = this.phase, b = this.buildState, st = ph.steps[b.step];
    if (rec.shape === 'dot') return;
    if (matchesShape(st.shape, rec.shape) || (['curve', 'wave'].includes(st.shape) && ['curve', 'wave', 'line'].includes(rec.shape))) {
      b.prev = rec; b.step++; b.attempts = 0; this.host.clearGuide();
      if (b.step >= ph.steps.length) { this.built[ph.id] = true; this.say(`${st.praise} ${ph.done}`, true); this.next(); return; }
      const nx = ph.steps[b.step];
      this.say(`${st.praise} ${nx.say}`, true); this.host.showGuide(nx.guide({ prev: rec })); this.refresh(); return;
    }
    b.attempts++;
    const pos = describePosition(rec.center).phrase;
    const idea = SHAPE_IDEAS[rec.shape] || 'It is yours, and I like it!';
    const more = b.attempts >= 2 ? ' Try following the faint guide again, or tap Skip to move on.' : ` Want to try ${aOrAn(st.shape)} ${st.shape} too? Tap How? if you'd like help.`;
    this.say(`I see ${aOrAn(rec.shape)} ${rec.shape} ${pos}. ${idea}${more}`, true);
  }

  // ---------- finishing ----------
  async finishAndSave() {
    try { await this.host.save({ completed: true }); }
    catch { this.say("I couldn't save just now. Your picture is still here. Please tap Save to try again.", true); return; }
    this.say(this.sc.doneText || 'Your picture is saved!', true);
    this.host.celebrate();
  }
  export() { return { answers: this.answers, phase: this.phase ? this.phase.id : null }; }
}
