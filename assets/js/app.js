/* AakiBookie — Round 1 static frontend mockup (Aethermind 2026)
   Vanilla JavaScript only. No backend, no database, no network requests, no AI/ML code.
   Voice commands are SIMULATED: the mic opens a list of scripted phrases and every answer is pre-written.
   Speech output uses the browser's own built-in voices (Web Speech API, speechSynthesis).
   Set ENABLE_SPEECH to false to turn spoken output off completely; captions still show. */
const ENABLE_SPEECH = true;
(() => {
const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const C = getComputedStyle(document.documentElement);
const tok = n => C.getPropertyValue(n).trim();
const INK = tok('--ink'), PAPER = tok('--paper');
const BN_DIG = '০১২৩৪৫৬৭৮৯';
const bnNum = n => String(n).replace(/\d/g, d => BN_DIG[d]);
const clamp = (v, a=0, b=1) => Math.max(a, Math.min(b, v));

const S = {screen:'home', voice:ENABLE_SPEECH, sound:true, feedback:'both', buzz:2, speed:1, lang:'bn', help:'lots',
  done:new Set(['h','v']), art:0, last:{en:'',bn:''}, curtain:false};

/* ---------- audio: one-shot tones ---------- */
let ac = null;
const soundOn = () => S.sound && S.feedback !== 'buzz';
function actx(){ try{ ac = ac || new (window.AudioContext || window.webkitAudioContext)(); if (ac.state === 'suspended') ac.resume(); }catch(e){} return ac; }
function tone(freq, dur=0.16, type='sine', vol=0.18){
  if (!soundOn() || !actx()) return;
  try{
    const o = ac.createOscillator(), g = ac.createGain();
    o.type = type; o.frequency.value = freq;
    g.gain.setValueAtTime(vol, ac.currentTime); g.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + dur);
    o.connect(g).connect(ac.destination); o.start(); o.stop(ac.currentTime + dur);
  }catch(e){}
}
const TII = () => { tone(1480, .2, 'triangle', .32); tone(2960, .12, 'sine', .08); };

/* ---------- audio: continuous proximity tone (the laptop stand-in for the buzz) ----------
   Smooth tone whose pitch rises as the finger nears the next dot ("tiiiiii").
   Drifting off the line adds a shaky tremolo and a low motor-like rattle that grows with distance,
   so the sound gets calmer exactly as the buzz gets smaller. Reaching the dot plays "TII!". */
const Sonar = {
  on:false,
  init(){
    if (this.g || !actx()) return !!this.g;
    const c = ac;
    this.master = c.createGain(); this.master.gain.value = 0; this.master.connect(c.destination);
    this.trem = c.createGain(); this.trem.gain.value = 1; this.trem.connect(this.master);
    this.osc = c.createOscillator(); this.osc.type = 'triangle'; this.osc.frequency.value = 440; this.osc.connect(this.trem);
    this.lfo = c.createOscillator(); this.lfo.frequency.value = 6; this.lfoG = c.createGain(); this.lfoG.gain.value = 0;
    this.lfo.connect(this.lfoG).connect(this.trem.gain);
    this.rat = c.createOscillator(); this.rat.type = 'sawtooth'; this.rat.frequency.value = 85;
    this.ratG = c.createGain(); this.ratG.gain.value = 0; this.rat.connect(this.ratG).connect(this.master);
    [this.osc, this.lfo, this.rat].forEach(o => o.start());
    this.g = true; return true;
  },
  start(){ if (!soundOn() || !this.init()) return; this.on = true; this.master.gain.setTargetAtTime(.13, ac.currentTime, .03); },
  update(prox, off){
    if (!this.on) return; const t = ac.currentTime;
    this.osc.frequency.setTargetAtTime(380 + 620*prox, t, .05);
    this.lfo.frequency.setTargetAtTime(5 + off*22, t, .05);
    this.lfoG.gain.setTargetAtTime(off*.55, t, .05);
    this.trem.gain.setTargetAtTime(1 - off*.5, t, .05);
    this.ratG.gain.setTargetAtTime(off*off*.35, t, .05);
  },
  stop(){ if (!this.g) return; this.on = false; this.master.gain.setTargetAtTime(0, ac.currentTime, .04); }
};

function buzz(ms){
  if (S.feedback === 'sound') return;
  try{ navigator.vibrate && navigator.vibrate(Array.isArray(ms) ? ms : Math.round(ms * (S.buzz/2))); }catch(e){}
}

/* ---------- speech ---------- */
let voices = [], warnedNoBn = false;
const bnVoice = () => voices.find(v => /^bn[-_]BD/i.test(v.lang)) || voices.find(v => /^bn/i.test(v.lang));
const enVoice = () => voices.find(v => /^en[-_]IN/i.test(v.lang)) || voices.find(v => /^en/i.test(v.lang));
function loadVoices(){
  try{ voices = speechSynthesis.getVoices() || []; }catch(e){ voices = []; }
  const v = bnVoice(), note = $('#voiceNote');
  if (note) note.textContent = v ? `বাংলা কণ্ঠ পাওয়া গেছে: ${v.name}` :
    'This browser has no Bangla voice yet, so Aaki speaks English here. Chrome on Android and Microsoft Edge have Bangla voices.';
}
try{ loadVoices(); speechSynthesis.onvoiceschanged = loadVoices; }catch(e){}

/* say(en, bn, heard?) — shows and speaks Bangla in Bangla mode, English otherwise */
function say(en, bn, heard){
  if (!ENABLE_SPEECH) S.voice = false;
  S.last = {en, bn: bn || en};
  const useBn = S.lang === 'bn' && bn;
  $('#said').textContent = useBn ? bn : en;
  $('#saidSub').textContent = useBn ? en : '';
  $('#heard').textContent = heard ? `তুমি বললে: “${heard}”` : '';
  if (!S.voice) return;
  try{
    speechSynthesis.cancel();
    let text = useBn ? bn : en, v = useBn ? bnVoice() : enVoice(), lang = useBn ? 'bn-BD' : 'en-IN';
    if (useBn && !v){ text = en; v = enVoice(); lang = 'en-IN';
      if (!warnedNoBn){ warnedNoBn = true; toast('No Bangla voice in this browser: speaking English'); } }
    const u = new SpeechSynthesisUtterance(text.replace(/[“”]/g,''));
    u.lang = lang; if (v) u.voice = v; u.rate = S.speed * (useBn ? .95 : 1);
    speechSynthesis.speak(u);
  }catch(e){}
}
const repeat = () => say(S.last.en, S.last.bn);
let toastT;
function toast(t){ const el=$('#toast'); el.textContent=t; el.hidden=false; clearTimeout(toastT); toastT=setTimeout(()=>el.hidden=true,2600); }

/* ---------- navigation ---------- */
const TITLES = {home:['Home','হোম'], learn:['Learn to Draw','আঁকা শিখি'], courses:['Courses','কোর্স'], lesson:['Draw','আঁকি'], free:['Freestyle','নিজের মতো আঁকি'],
  color:['Color by Sound','শব্দে রং করি'], progress:['My Stars','আমার তারা'], grownups:['Grown-ups','শিক্ষক ও অভিভাবক'], settings:['Voice & Buzz','কণ্ঠ ও কম্পন']};
const ANNOUNCE = {
  home:['Choose an activity.', 'একটি কাজ বেছে নাও।'],
  learn:['Choose a level.', 'একটি ধাপ বেছে নাও।'],
  courses:['Choose a course.', 'একটি কোর্স বেছে নাও।'],
  free:['Draw anything.', 'যা খুশি আঁকো।'],
  color:['Let’s colour a house. Pick a colour, then say a part: roof, wall, door, window, sun, sky or grass.',
         'চলো একটা বাড়ি রং করি। আগে একটা রং বেছে নাও, তারপর বলো কোন অংশ: চাল, দেয়াল, দরজা, জানালা, সূর্য, আকাশ বা ঘাস।'],
  grownups:['Grown-ups area. Here you can see how each learner is doing.','শিক্ষক ও অভিভাবকদের জায়গা। এখানে দেখা যাবে কে কেমন শিখছে।'],
  settings:['Sound and access settings.', 'শব্দ ও সুবিধার সেটিংস।']
};
function go(name, quiet){
  Sonar.stop();
  S.screen = name;
  $$('.screen').forEach(s => s.hidden = s.dataset.screen !== name);
  const [en, bn] = TITLES[name];
  $('#screenTitle').textContent = S.lang==='bn' ? bn : en;
  $('#backBtn').hidden = name === 'home';
  if (name === 'learn') renderLearn();
  if (name === 'progress') renderProgress();
  if (name === 'free') requestAnimationFrame(sizeFree);
  if (name === 'lesson') requestAnimationFrame(sizeLesson);
  if (!quiet){
    if (name === 'progress') say(`You have ${stars()} stars and ${S.done.size} shapes learned. Great work!`,
      `তোমার ${bnNum(stars())}টা তারা, আর ${bnNum(S.done.size)}টা আকার শেখা হয়েছে। দারুণ!`);
    else if (ANNOUNCE[name]) say(...ANNOUNCE[name]);
  }
}
$$('[data-go]').forEach(b => b.addEventListener('click', () => go(b.dataset.go)));
$('#backBtn').addEventListener('click', () => go(S.screen === 'lesson' ? 'learn' : 'home'));
$('#settingsBtn').addEventListener('click', () => go('settings'));
$('#repeatBtn').addEventListener('click', repeat);
$('#voiceToggle').addEventListener('click', () => { setVoice(!S.voice); if (S.voice) say('My voice is on.', 'আমার কণ্ঠ চালু।'); });
function setVoice(on){
  S.voice = on; S.sound = on; const b = $('#voiceToggle');
  b.setAttribute('aria-pressed', on); b.querySelector('use').setAttribute('href', on ? '#i-speaker' : '#i-speaker-off');
  b.querySelector('span').textContent = on ? 'Sound on' : 'Sound off';
  b.setAttribute('aria-label',on?'Turn sound off':'Turn sound on');
  if (!on) { try{ speechSynthesis.cancel(); }catch(e){} Sonar.stop(); }
}
$$('[data-course]').forEach(b=>b.addEventListener('click',()=>{
  toast('Course details coming soon');
}));

/* ---------- lessons ---------- */
function ring(n, r=.36, start=-Math.PI/2){ const p=[]; for(let i=0;i<=n;i++){const a=start+i*2*Math.PI/n; p.push([.5+r*Math.cos(a), .5+r*Math.sin(a)]);} return p; }
const LESSONS = [
  {id:'h', lv:1, name:'Straight line', bn:'শোয়ানো রেখা', closed:false, pts:[[.14,.5],[.38,.5],[.62,.5],[.86,.5]]},
  {id:'v', lv:1, name:'Standing line', bn:'খাড়া রেখা', closed:false, pts:[[.5,.14],[.5,.38],[.5,.62],[.5,.86]]},
  {id:'d', lv:1, name:'Slanted line', bn:'হেলানো রেখা', closed:false, pts:[[.18,.82],[.39,.61],[.61,.39],[.82,.18]]},
  {id:'sq', lv:2, name:'Square', bn:'বর্গ', closed:true, pts:[[.2,.2],[.5,.2],[.8,.2],[.8,.5],[.8,.8],[.5,.8],[.2,.8],[.2,.5],[.2,.2]]},
  {id:'tri', lv:2, name:'Triangle', bn:'ত্রিভুজ', closed:true, pts:[[.5,.14],[.68,.5],[.86,.84],[.5,.84],[.14,.84],[.32,.5],[.5,.14]]},
  {id:'ci', lv:2, name:'Circle', bn:'বৃত্ত', closed:true, pts:ring(12)},
  ...[
    ['wave','Wave','ঢেউ',[[.12,.52],[.3,.32],[.48,.52],[.66,.72],[.86,.5]]],
    ['zigzag','Zigzag','আঁকাবাঁকা রেখা',[[.14,.2],[.32,.78],[.5,.2],[.68,.78],[.86,.2]]],
    ['step','Steps','সিঁড়ি',[[.18,.78],[.18,.52],[.48,.52],[.48,.26],[.8,.26]]],
    ['arch','Arch','খিলান',[[.18,.78],[.18,.56],[.24,.38],[.38,.24],[.5,.2],[.66,.24],[.78,.4],[.82,.6],[.82,.78]]],
    ['diamond','Diamond','হীরা',[[.5,.14],[.82,.5],[.5,.86],[.18,.5],[.5,.14]]],
    ['house','House','বাড়ি',[[.16,.48],[.5,.16],[.84,.48],[.78,.48],[.78,.84],[.22,.84],[.22,.48],[.16,.48]]],
    ['spiral','Spiral','পাক',ring(16,.34)],
    ['heart','Heart','হৃদয়',[[.5,.82],[.2,.56],[.15,.38],[.24,.24],[.38,.22],[.5,.36],[.62,.22],[.76,.24],[.85,.38],[.8,.56],[.5,.82]]],
    ['star','Star','তারা',Array.from({length:11},(_,i)=>{const a=-Math.PI/2+i*Math.PI/5,r=i === 10 ? .34 : (i%2===0 ? .36 : .16);return [.5+r*Math.cos(a),.5+r*Math.sin(a)];})],
    ['loop','Loop','লুপ',[[.18,.72],[.2,.42],[.36,.24],[.58,.22],[.78,.38],[.8,.62],[.64,.78],[.42,.76],[.3,.58],[.38,.42],[.56,.4],[.68,.52]]],
    ['bridge','Bridge','সেতু',[[.14,.72],[.3,.52],[.48,.4],[.68,.38],[.86,.52],[.86,.74],[.14,.74],[.14,.72]]],
    ['flower','Flower','ফুল',ring(16,.34)],
    ['infinity','Infinity','অসীম চিহ্ন',[[.5,.5],[.38,.32],[.22,.32],[.14,.48],[.22,.66],[.38,.66],[.5,.5],[.62,.32],[.78,.32],[.86,.48],[.78,.66],[.62,.66],[.5,.5]]]
  ].map(([id,name,bn,pts],i)=>({id,lv:i+3,name,bn,pts,closed:false}))
];
const LEVEL_NAMES = ['Follow the Dots','Dots Make Shapes','Open Route','Turns and Corners','Long Routes','Curves','Closed Paths','Around and Back','Layered Shapes','Loops','Big Shapes','Long Journey','Complex Route','Creative Paths','Master Trace'];
const byId = id => LESSONS.find(l => l.id === id);
const hasDots = L => L.lv <= 2;
const stars = () => S.done.size * 3 + S.art;

function drawThumb(cv, L, done){
  const dpr = window.devicePixelRatio || 1, s = 140;
  cv.width = s*dpr; cv.height = s*dpr; const c = cv.getContext('2d'); c.scale(dpr,dpr);
  const P = L.pts.map(([x,y]) => [x*s, y*s]);
  c.lineCap = c.lineJoin = 'round';
  c.strokeStyle = done ? tok('--green') : 'rgba(43,33,64,.45)'; c.lineWidth = 6; c.setLineDash(done || !hasDots(L) ? [] : [4,8]);
  c.beginPath(); P.forEach((p,i) => i ? c.lineTo(...p) : c.moveTo(...p)); c.stroke(); c.setLineDash([]);
  if (hasDots(L)) P.forEach((p,i) => { if (L.closed && i === P.length-1) return;
    c.beginPath(); c.arc(p[0],p[1],6,0,7); c.fillStyle = i===0 ? tok('--pink') : (done ? tok('--green') : PAPER); c.fill(); c.lineWidth=2.5; c.strokeStyle=INK; c.stroke(); });
}
function renderLearn(){
  const root = $('#levelList'); root.innerHTML = '';
  Array.from({length:15},(_,i)=>i+1).forEach(lv => {
    const section=document.createElement('section'); section.className='level';
    section.innerHTML=`<div class="level-head"><span class="pill">Level ${lv}</span><h2>${LEVEL_NAMES[lv-1]}</h2></div><div class="lessons lessons-level" id="lv${lv}"></div>`;
    root.appendChild(section);
    const box = section.querySelector('.lessons');
    LESSONS.filter(l => l.lv === lv).forEach(L => {
      const done = S.done.has(L.id);
      const b = document.createElement('button'); b.className = 'lesson-btn' + (done?' completed':'');
      b.setAttribute('aria-label', `${L.bn}, ${L.name}, ${done ? 'finished' : 'not started'}`);
      b.innerHTML = `<canvas></canvas><b>${S.lang==='bn'?L.bn:L.name}</b>`;
      drawThumb(b.querySelector('canvas'), L, done);
      b.addEventListener('click', () => startLesson(L.id));
      box.appendChild(b);
    });
  });
}

/* lesson engine */
const lc = $('#lessonCanvas'), lx = lc.getContext('2d');
const T = {L:null, idx:0, trail:[], p:null, down:false, mode:'navigate', level:null, done:false, parts:[], w:0, h:0, s:0, ox:0, oy:0, lastGuide:0, lastBuzz:0};
function sizeLesson(){
  const r = lc.getBoundingClientRect(); if (!r.width) return;
  const dpr = window.devicePixelRatio || 1;
  lc.width = r.width*dpr; lc.height = r.height*dpr; lx.setTransform(dpr,0,0,dpr,0,0);
  T.w = r.width; T.h = r.height; T.s = Math.min(T.w, T.h) * .9; T.ox = (T.w - T.s)/2; T.oy = (T.h - T.s)/2;
}
const px = ([x,y]) => [T.ox + x*T.s, T.oy + y*T.s];
function where([x,y]){
  const h = x < .34 ? 'left' : x > .66 ? 'right' : 'mid', v = y < .34 ? 'top' : y > .66 ? 'bottom' : 'mid';
  const hb = {left:'বাঁ', right:'ডান'}, vb = {top:'উপরের', bottom:'নিচের'};
  if (h === 'mid' && v === 'mid') return ['right in the middle', 'একদম মাঝখানে'];
  if (h === 'mid') return [`at the ${v} middle`, `${vb[v]} মাঝখানে`];
  if (v === 'mid') return [`on the ${h} side, halfway down`, `${hb[h]} দিকের মাঝামাঝি`];
  return [`near the ${v} ${h} corner`, `${vb[v]} ${hb[h]} কোণে`];
}
/* short directions: "Go right", "A little left" / "ডানে যাও", "একটু বাঁয়ে" */
function dir(from, to, small){
  const dx = to[0]-from[0], dy = to[1]-from[1], d = Math.hypot(dx,dy) || 1;
  const en = [], bn = [];
  if (Math.abs(dx) > d*.55){ en.push(dx < 0 ? 'turn left' : 'turn right'); bn.push(dx < 0 ? 'বাঁয়ে ঘোরো' : 'ডানে ঘোরো'); }
  else if (Math.abs(dy) > d*.55){ en.push('go straight'); bn.push('সোজা যাও'); }
  else { en.push(dx < 0 ? 'turn left' : 'turn right'); bn.push(dx < 0 ? 'বাঁয়ে ঘোরো' : 'ডানে ঘোরো'); }
  if (small === undefined) small = d < T.s*.08;
  return small ? {en:`A little ${en.join(' and ')}`, bn:`একটু ${bn.join(' আর ')}`, verb:{en:en.join(' and '), bn:bn.join(' আর ')}}
               : {en:`Go ${en.join(' and ')}`, bn:`${bn.join(' আর ')} যাও`, verb:{en:en.join(' and '), bn:bn.join(' আর ')}};
}
function startLesson(id){
  T.L = byId(id); T.idx = 0; T.trail = []; T.done = false; T.parts = []; T.level = null; T.p = null; T.mode='navigate';
  go('lesson', true);
  $('#lessonName').textContent = S.lang==='bn' ? T.L.bn : T.L.name;
  $('#lessonNext').hidden = true;
  updateLessonUI();
  $('#modeToggle').textContent='Navigate · Q'; $('#modeToggle').setAttribute('aria-pressed','false');
  $('#modeCaption').textContent='Navigation mode';
  $('#dotRow').hidden = !hasDots(T.L); $('#dotCount').hidden = !hasDots(T.L);
  const [wen, wbn] = where(T.L.pts[0]), n = countDots();
  say(hasDots(T.L) ? `Let’s draw a ${T.L.name.toLowerCase()}. It has ${n} dots. The first dot is ${wen}. Switch to Draw when you are ready to trace.` : `Level ${T.L.lv}. Follow the route with navigation first. Switch to Draw when ready. There are no dots in this level.`,
      hasDots(T.L) ? `চলো একটা ${T.L.bn} আঁকি। এতে ${bnNum(n)}টা ফোঁটা। প্রথম ফোঁটাটা ${wbn}। আঁকতে প্রস্তুত হলে Draw চালু করো।` : `ধাপ ${bnNum(T.L.lv)}। আগে Navigate দিয়ে পথ খুঁজে নাও। প্রস্তুত হলে Draw চালু করো। এই ধাপে কোনো ফোঁটা নেই।`);
}
const countDots = () => T.L.closed ? T.L.pts.length - 1 : T.L.pts.length;
function updateLessonUI(){
  const n = countDots(), row = $('#dotRow'); row.innerHTML = '';
  row.hidden = !hasDots(T.L); $('#dotCount').hidden = !hasDots(T.L);
  for (let i=0;i<n;i++){ const d=document.createElement('i'); if (i < T.idx) d.className='on'; else if (i===T.idx && !T.done) d.className='next'; row.appendChild(d); }
  const shown = Math.min(T.idx+1, T.L.pts.length);
  $('#dotCount').textContent = T.done ? 'সব ফোঁটা পাওয়া গেছে! All dots found' :
    (T.L.closed && T.idx === T.L.pts.length-1 ? 'শুরুর ফোঁটায় ফিরে যাও · back to the start' : `ফোঁটা ${bnNum(shown)} / ${bnNum(n)} · Dot ${shown} of ${n}`);
  $$('#meter div').forEach((d,i) => d.classList.toggle('on', T.level === i));
  const words = ['ঠিক পথে আছো! On the line','হালকা কম্পন · close','মাঝারি কম্পন · coming back','জোরে কম্পন · off the line'];
  $('#hapticStatus').textContent = T.done ? 'আকার সম্পূর্ণ! Shape complete' : (T.level == null ? 'শুরু করতে স্ক্রিন ছোঁও · Touch to begin' : words[T.level]);
}
function foot(p,a,b){
  const vx=b[0]-a[0], vy=b[1]-a[1], l=vx*vx+vy*vy; const t = l ? clamp(((p[0]-a[0])*vx + (p[1]-a[1])*vy)/l) : 0;
  return [a[0]+t*vx, a[1]+t*vy];
}
function guide(en, bn, gap=1700){ const now = performance.now(); if (now - T.lastGuide > gap && bn !== S.last.bn){ T.lastGuide = now; say(en, bn); } }
function checkFinger(){
  if (!T.L || T.done || !T.p) return;
  const tgt = px(T.L.pts[T.idx]), dT = Math.hypot(T.p[0]-tgt[0], T.p[1]-tgt[1]);
  const reach = T.s * (S.help==='lots' ? .065 : S.help==='some' ? .05 : .04);
  if (dT < reach){
    if (T.mode==='draw') reached();
    else if (!hasDots(T.L)){ Sonar.stop(); if(T.level!==0){T.level=0;updateLessonUI();} }
    return;
  }
  let d, prox, closest;
  if (T.idx){
    const prev = px(T.L.pts[T.idx-1]); closest = foot(T.p, prev, tgt);
    d = Math.hypot(T.p[0]-closest[0], T.p[1]-closest[1]);
    prox = 1 - clamp(dT / (Math.hypot(tgt[0]-prev[0], tgt[1]-prev[1]) || 1));
  } else { d = dT * .55; prox = 1 - clamp(dT / (T.s*.7)); closest = tgt; }
  const r = d / T.s;
  const routeLevel = r < .04 ? 0 : r < .09 ? 1 : r < .16 ? 2 : 3;
  if (hasDots(T.L)) Sonar.update(prox, clamp((r - .025) / .15));
  else if (r < .04) Sonar.stop();
  else { Sonar.start(); Sonar.update(prox, clamp((r - .025) / .15)); }
  if (routeLevel !== T.level){ T.level = routeLevel; updateLessonUI(); }
  const now = performance.now();
  if (routeLevel > 0 && now - T.lastBuzz > (hasDots(T.L) ? 320 : Math.max(90,420-routeLevel*100))){ T.lastBuzz = now; buzz(routeLevel*18); }
  if (T.idx === 0){ const g = dir(T.p, tgt); guide(g.en, g.bn); }
  else if (routeLevel >= 1){ const g = dir(T.p, closest, routeLevel <= 2); guide(g.en, g.bn, routeLevel === 1 ? 2600 : 1700); }
}
function reached(){
  if (T.mode !== 'draw') return;
  T.idx++; if (hasDots(T.L)){ buzz([30,40,30]); TII(); }
  T.level = 0;
  if (T.idx >= T.L.pts.length){ complete(); return; }
  updateLessonUI();
  const left = T.L.pts.length - T.idx, g = dir(T.L.pts[T.idx-1], T.L.pts[T.idx], false);
  let en, bn;
  if (T.idx === 1){ en = hasDots(T.L) ? `Found it! ${g.verb.en}.` : `${g.verb.en}.`; bn = hasDots(T.L) ? `পেয়েছ! এবার ${g.verb.bn}।` : `${g.verb.bn}।`; }
  else if (left === 1 && T.L.closed){ en = 'Last one! Go back to where you started.'; bn = 'শেষটা! যেখান থেকে শুরু করেছিলে, সেখানে ফিরে যাও।'; }
  else if (left === 1 && hasDots(T.L)){ en = `Last dot! ${g.verb.en}.`; bn = `শেষ ফোঁটা! ${g.verb.bn}।`; }
  else if (left === 1){ en = `Finish the route. ${g.verb.en}.`; bn = `পথ শেষ করো। ${g.verb.bn}।`; }
  else { en = `Now ${g.verb.en}.`; bn = `এবার ${g.verb.bn}।`; }
  T.lastGuide = performance.now(); say(en, bn);
}
function complete(){
  T.done = true; T.level = null; S.done.add(T.L.id); Sonar.stop();
  buzz(55); tone(660,.14,'sine',.12);
  updateLessonUI();
  const nx = nextLesson();
  $('#lessonNext').hidden = !nx;
  say(`Amazing! You made a ${T.L.name.toLowerCase()}! 3 more stars.${nx ? ' Say “next” for the next one.' : ''}`,
      `দারুণ! তুমি একটা ${T.L.bn} আঁকলে! আরও তিনটা তারা পেলে।${nx ? ' পরেরটার জন্য বলো “পরেরটা”।' : ''}`);
}
const nextLesson = () => LESSONS[LESSONS.indexOf(T.L)+1];
function pos(e){ const r = lc.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; }
lc.addEventListener('pointerdown', e => { e.preventDefault(); lc.setPointerCapture(e.pointerId); T.down = true; T.p = pos(e); if(T.mode==='draw') T.trail.push([T.p]);
  if (!T.done) Sonar.start(); checkFinger(); });
lc.addEventListener('pointermove', e => { if (!T.down) return; T.p = pos(e); const s = T.mode==='draw' && T.trail[T.trail.length-1]; s && s.push(T.p); checkFinger(); });
const lift = () => { if (!T.down) return; T.down = false; Sonar.stop(); if (!T.done){ T.level = null; updateLessonUI(); } };
lc.addEventListener('pointerup', lift); lc.addEventListener('pointercancel', lift);

function renderLesson(t){
  requestAnimationFrame(renderLesson);
  if (S.screen !== 'lesson' || !T.L || !T.w) return;
  const c = lx; c.clearRect(0,0,T.w,T.h);
  if (hasDots(T.L)){
    c.fillStyle = 'rgba(43,33,64,.07)';
    for (let x=14;x<T.w;x+=28) for (let y=14;y<T.h;y+=28){ c.beginPath(); c.arc(x,y,2,0,7); c.fill(); }
  }
  const P = T.L.pts.map(px); c.lineCap = c.lineJoin = 'round';
  if (T.done){
    c.beginPath(); P.forEach((p,i)=> i?c.lineTo(...p):c.moveTo(...p));
    if (T.L.closed){ c.fillStyle = 'rgba(255,212,59,.45)'; c.fill(); }
    c.strokeStyle = INK; c.lineWidth = 14; c.stroke(); c.strokeStyle = tok('--green'); c.lineWidth = 8; c.stroke();
  } else if (!hasDots(T.L)){
    c.beginPath(); P.forEach((p,i)=>i?c.lineTo(...p):c.moveTo(...p));
    c.strokeStyle='rgba(62,139,255,.34)'; c.lineWidth=6; c.stroke();
  } else if (T.idx > 1){
    c.beginPath(); P.slice(0,T.idx).forEach((p,i)=> i?c.lineTo(...p):c.moveTo(...p)); c.strokeStyle = tok('--green'); c.lineWidth = 8; c.stroke();
  }
  c.strokeStyle = 'rgba(62,139,255,.75)'; c.lineWidth = 4;
  T.trail.forEach(s => { if (s.length < 2) return; c.beginPath(); s.forEach((p,i)=> i?c.lineTo(...p):c.moveTo(...p)); c.stroke(); });
  if (hasDots(T.L)) P.forEach((p,i) => {
    if (T.L.closed && i === P.length-1) return;
    const isNext = !T.done && (i === T.idx || (T.L.closed && T.idx === P.length-1 && i === 0));
    if (isNext){ const pr = 14 + Math.sin(t/180)*6; c.beginPath(); c.arc(p[0],p[1],pr+8,0,7); c.fillStyle='rgba(255,95,162,.18)'; c.fill(); }
    c.beginPath(); c.arc(p[0],p[1], isNext ? 13 : 10, 0, 7);
    c.fillStyle = i < T.idx || T.done ? tok('--green') : isNext ? tok('--pink') : PAPER; c.fill();
    c.lineWidth = 3; c.strokeStyle = i < T.idx || isNext || T.done ? INK : 'rgba(43,33,64,.35)'; c.stroke();
  });
  if (S.curtain && !T.done){
    c.fillStyle = 'rgba(43,33,64,.96)'; c.fillRect(0,0,T.w,T.h);
    c.fillStyle = '#FFFBEF'; c.textAlign = 'center';
    c.font = `700 ${Math.max(16, T.w/32)}px ${tok('--display')}`; c.fillText('পর্দা চালু · Screen curtain on', T.w/2, T.h/2 - 10);
    c.font = `500 ${Math.max(13, T.w/52)}px ${tok('--body')}`; c.fillText('কথা, শব্দ আর কম্পন ধরে আঁকো · Draw by voice, sound and buzz', T.w/2, T.h/2 + 20);
  }
  if (T.down && T.p && T.level != null){
    const col = [tok('--green'),'#E2A800',tok('--orange'),tok('--red')][T.level];
    const jit = T.level * 1.6, jx = (Math.random()-.5)*jit, jy = (Math.random()-.5)*jit;
    for (let k=0;k<=T.level;k++){ c.beginPath(); c.arc(T.p[0]+jx, T.p[1]+jy, 24 + k*10 + ((t/6)%10), 0, 7); c.strokeStyle = col; c.globalAlpha = .7 - k*.15; c.lineWidth = 3; c.stroke(); }
    c.globalAlpha = 1; c.beginPath(); c.arc(T.p[0],T.p[1],10,0,7); c.fillStyle = col; c.fill(); c.lineWidth=2.5; c.strokeStyle=INK; c.stroke();
  }
  T.parts = T.parts.filter(q => q.life-- > 0);
  T.parts.forEach(q => { q.x += q.vx; q.y += q.vy; q.vy += .18; c.fillStyle = q.c; c.fillRect(q.x, q.y, 8, 12); });
}
requestAnimationFrame(renderLesson);
$('#lessonRepeat').addEventListener('click', () => {
  if (T.done) return repeat();
  if (!T.idx){ const [wen, wbn] = where(T.L.pts[0]); return say(`The first dot is ${wen}.`, `প্রথম ফোঁটাটা ${wbn}।`); }
  const g = dir(T.L.pts[T.idx-1], T.L.pts[T.idx], false), n = T.L.pts.length - T.idx;
  say(`You are drawing a ${T.L.name.toLowerCase()}. ${g.verb.en}. ${n} left.`, `তুমি ${T.L.bn} আঁকছ। ${g.verb.bn}। আর ${bnNum(n)}টা বাকি।`);
});
$('#lessonRestart').addEventListener('click', () => startLesson(T.L.id));
$('#lessonNext').addEventListener('click', () => nextLesson() && startLesson(nextLesson().id));
function toggleLessonMode(){
  if (!T.L) return;
  T.mode = T.mode==='navigate' ? 'draw' : 'navigate';
  const draw = T.mode==='draw', b=$('#modeToggle');
  $('#modeCaption').textContent=draw?'Drawing mode':'Navigation mode';
  b.textContent = draw ? 'Draw · Q' : 'Navigate · Q'; b.setAttribute('aria-pressed',draw);
  b.setAttribute('aria-label',draw?'Switch to navigation mode':'Switch to drawing mode');
  say(draw?'Draw mode. Touch and trace the route now.':'Navigation mode. Your touch will guide you without drawing.',draw?'Draw চালু। এবার ছুঁয়ে পথ ধরে আঁকো।':'Navigate চালু। এখন আঙুলে পথ খুঁজবে, আঁকা হবে না।');
}
$('#modeToggle').addEventListener('click',toggleLessonMode);
$('#modePosition').addEventListener('click',e=>{
  const box=$('#lessonBox'), right=box.classList.toggle('mode-right');
  e.currentTarget.textContent=right?'Move button left':'Move button right';
  e.currentTarget.setAttribute('aria-label',right?'Move mode button to the left':'Move mode button to the right');
});
document.addEventListener('keydown',e=>{
  if(e.key.toLowerCase()==='q' && S.screen==='lesson' && !e.repeat && !/input|textarea|select/i.test(document.activeElement.tagName)) toggleLessonMode();
});
$('#curtainBtn').addEventListener('click', e => { S.curtain = !S.curtain; e.currentTarget.setAttribute('aria-pressed', S.curtain);
  if (S.curtain) say('Screen curtain on. The screen is dark, just like for a blind learner. Follow my voice, the sound and the buzz.',
    'পর্দা চালু। এখন স্ক্রিন অন্ধকার, ঠিক যেমন একজন দৃষ্টিহীন শিক্ষার্থীর জন্য। আমার কথা, শব্দ আর কম্পন ধরে আঁকো।');
  else say('Screen curtain off.', 'পর্দা বন্ধ।'); });

/* ---------- crayons ---------- */
const COLORS = [
  {id:'red', en:'Red', bn:'লাল', c:'#F2463A', f:262}, {id:'orange', en:'Orange', bn:'কমলা', c:'#FF8A2B', f:294},
  {id:'yellow', en:'Yellow', bn:'হলুদ', c:'#FFD43B', f:330, light:true}, {id:'green', en:'Green', bn:'সবুজ', c:'#4FBF3F', f:349},
  {id:'blue', en:'Blue', bn:'নীল', c:'#3E8BFF', f:392}, {id:'purple', en:'Purple', bn:'বেগুনি', c:'#8B5CF6', f:440},
  {id:'pink', en:'Pink', bn:'গোলাপি', c:'#FF5FA2', f:494}, {id:'sky', en:'Sky blue', bn:'আকাশি', c:'#9ED8FF', f:523, light:true},
  {id:'brown', en:'Brown', bn:'বাদামি', c:'#8A5A2B', f:220}, {id:'black', en:'Black', bn:'কালো', c:'#2B2140', f:196}
];
const colorBy = id => COLORS.find(c => c.id === id);
function buildCrayons(box, onPick){
  COLORS.forEach(col => {
    const b = document.createElement('button'); b.className = 'crayon' + (col.light ? ' light' : '');
    b.style.setProperty('--c', col.c); b.dataset.id = col.id; b.setAttribute('aria-pressed','false');
    b.setAttribute('aria-label', `${col.bn}, ${col.en}`); b.innerHTML = `<span>${col.bn}</span>`;
    b.addEventListener('click', () => onPick(col.id)); box.appendChild(b);
  });
}
function markCrayon(box, id){ box.querySelectorAll('.crayon').forEach(b => b.setAttribute('aria-pressed', b.dataset.id === id)); }

/* ---------- freestyle ---------- */
const fc = $('#freeCanvas'), fx = fc.getContext('2d');
const F = {color:'blue', eraser:false, guided:true, strokes:[], cur:null, w:0, h:0};
function sizeFree(){ const r = fc.getBoundingClientRect(); if (!r.width) return; const dpr = window.devicePixelRatio||1;
  fc.width = r.width*dpr; fc.height = r.height*dpr; fx.setTransform(dpr,0,0,dpr,0,0); F.w = r.width; F.h = r.height; redrawFree(); }
function redrawFree(){
  fx.fillStyle = PAPER; fx.fillRect(0,0,F.w,F.h); fx.lineCap = fx.lineJoin = 'round';
  F.strokes.forEach(s => { if (s.pts.length < 1) return; fx.strokeStyle = s.c; fx.lineWidth = s.wd; fx.beginPath();
    s.pts.forEach((p,i) => i ? fx.lineTo(p[0]*F.w, p[1]*F.h) : fx.moveTo(p[0]*F.w, p[1]*F.h)); if (s.pts.length===1) fx.lineTo(s.pts[0][0]*F.w+.1, s.pts[0][1]*F.h); fx.stroke(); });
}
function seedFree(){
  const sun = []; for (let i=0;i<=24;i++){ const a=i/24*Math.PI*2; sun.push([.18+.07*Math.cos(a)*.6, .3+.07*Math.sin(a)]); }
  const wave = []; for (let i=0;i<=40;i++){ wave.push([.08+i*.021, .78+Math.sin(i/3)*.05]); }
  F.strokes = [{c:'#FF8A2B', wd:10, pts:sun}, {c:'#3E8BFF', wd:10, pts:wave}];
}
function fpos(e){ const r = fc.getBoundingClientRect(); return [(e.clientX-r.left)/r.width, (e.clientY-r.top)/r.height]; }
fc.addEventListener('pointerdown', e => { e.preventDefault(); fc.setPointerCapture(e.pointerId);
  F.cur = {c: F.eraser ? PAPER : colorBy(F.color).c, wd: F.eraser ? 34 : 10, pts:[fpos(e)]}; F.strokes.push(F.cur); redrawFree(); tone(colorBy(F.color).f, .06, 'sine', .05); });
fc.addEventListener('pointermove', e => { if (!F.cur) return; F.cur.pts.push(fpos(e)); redrawFree(); });
const endStroke = () => { if (!F.cur) return; const s = F.cur; F.cur = null; if (F.guided && !F.eraser) describe(s.pts); };
fc.addEventListener('pointerup', endStroke); fc.addEventListener('pointercancel', endStroke);
function describe(p){
  const a = p[0], b = p[p.length-1]; let len = 0; for (let i=1;i<p.length;i++) len += Math.hypot((p[i][0]-p[i-1][0])*F.w, (p[i][1]-p[i-1][1])*F.h);
  const col = colorBy(F.color), en = col.en.toLowerCase();
  if (len < 14) return say(`A little ${en} dot!`, `ছোট্ট একটা ${col.bn} ফোঁটা!`);
  const gap = Math.hypot((a[0]-b[0])*F.w, (a[1]-b[1])*F.h);
  if (gap < len*.15 && len > 120) return say(`You made a closed ${en} loop. It could be a ball or a sun!`, `তুমি একটা গোল ${col.bn} রেখা বানিয়েছ। এটা বল বা সূর্য হতে পারে!`);
  const dx = b[0]-a[0], dy = b[1]-a[1]; const h = Math.abs(dx)*F.w > Math.abs(dy)*F.h;
  const way = h ? (dx>0 ? ['left to right','বাঁ থেকে ডানে'] : ['right to left','ডান থেকে বাঁয়ে']) : (dy>0 ? ['top to bottom','উপর থেকে নিচে'] : ['bottom to top','নিচ থেকে উপরে']);
  const long = len > 300;
  say(`Nice ${long ? 'long' : 'short'} ${en} line, from ${way[0]}.`, `সুন্দর ${long ? 'লম্বা' : 'ছোট'} ${col.bn} রেখা, ${way[1]}।`);
}
buildCrayons($('#freeCrayons'), id => { F.color = id; F.eraser = false; $('#eraserBtn').setAttribute('aria-pressed','false');
  markCrayon($('#freeCrayons'), id); const col = colorBy(id); tone(col.f, .25); say(`${col.en} selected.`, `${col.bn} রং নেওয়া হলো।`); });
markCrayon($('#freeCrayons'), 'blue');
$('#eraserBtn').addEventListener('click', e => { F.eraser = !F.eraser; e.currentTarget.setAttribute('aria-pressed', F.eraser);
  const col = colorBy(F.color);
  F.eraser ? say('Eraser on. Rub to clean.', 'রাবার চালু। ঘষে মুছে ফেলো।') : say(`Back to ${col.en.toLowerCase()}.`, `আবার ${col.bn} রঙে ফিরলাম।`); });
$('#clearBtn').addEventListener('click', () => { F.strokes = []; redrawFree(); say('Canvas cleared. A fresh page!', 'খাতা পরিষ্কার। নতুন পাতা!'); });
$('#saveBtn').addEventListener('click', () => { S.art++; toast('Saved to My Art · সংরক্ষণ হয়েছে'); tone(784,.2,'triangle');
  say('Saved! Your drawing is in My Art. You earned a star.', 'সংরক্ষণ হয়েছে! তোমার ছবি “আমার আঁকা”-তে রাখা হলো। একটা তারা পেলে।'); });
$('#guidedOn').addEventListener('click', () => setGuided(true)); $('#guidedOff').addEventListener('click', () => setGuided(false));
function setGuided(on){ F.guided = on; $('#guidedOn').setAttribute('aria-pressed', on); $('#guidedOff').setAttribute('aria-pressed', !on);
  on ? say('Guided freestyle. I will tell you about each line you draw.', 'নির্দেশনাসহ আঁকা। প্রতিটা রেখার কথা আমি তোমাকে বলব।')
     : say('Open freestyle. I will stay quiet unless you ask me.', 'মুক্তভাবে আঁকো। তুমি না চাইলে আমি চুপ থাকব।'); }

/* ---------- colour by sound ---------- */
const PARTS = [['roof','Roof','চাল'],['wall','Wall','দেয়াল'],['door','Door','দরজা'],['window','Window','জানালা'],['sun','Sun','সূর্য'],['sky','Sky','আকাশ'],['grass','Grass','ঘাস']];
let pick = null;
function pickColor(id){ pick = id; const col = colorBy(id); markCrayon($('#colorCrayons'), id); tone(col.f, .3);
  $('#colorNow').innerHTML = `<span class="swatch" style="background:${col.c}"></span> ${col.bn} · ${col.en}`;
  say(`${col.en} selected. Which part would you like to color?`, `${col.bn} রং নেওয়া হলো। কোন অংশে রং করবে?`); }
function paint(part){
  const P = PARTS.find(p => p[0] === part);
  if (!pick){ tone(180,.2,'square',.06); return say('Pick a colour first. Say a colour, or tap a crayon.', 'আগে একটা রং বেছে নাও। রঙের নাম বলো, বা একটা রং-পেন্সিলে চাপ দাও।'); }
  const col = colorBy(pick); document.querySelector(`.picture [data-part="${part}"]`).setAttribute('fill', col.c);
  tone(col.f, .2); setTimeout(()=>tone(col.f*1.5,.2), 140); buzz(25);
  say(`The ${P[1].toLowerCase()} is ${col.en.toLowerCase()} now.`, `${P[2]} এখন ${col.bn}।`);
}
buildCrayons($('#colorCrayons'), pickColor);
$$('.picture [data-part]').forEach(el => el.addEventListener('click', () => paint(el.dataset.part)));
PARTS.forEach(([id,en,bn]) => { const b = document.createElement('button'); b.className='chunky'; b.textContent = `${bn} · ${en}`; b.addEventListener('click', () => paint(id)); $('#parts').appendChild(b); });

/* ---------- progress ---------- */
function renderProgress(){
  $('#starCount').textContent = bnNum(stars());
  const days = ['শনি','রবি','সোম','মঙ্গল','বুধ','বৃহঃ','শুক্র'], on = [1,1,0,1,1,0,0];
  $('#week').innerHTML = days.map((d,i) => `<span><i class="${on[i]?'on':''}"></i>${d}</span>`).join('');
  $('#shapesLearned').innerHTML = LESSONS.map(l => `<span class="chip ${S.done.has(l.id)?'done':''}">${S.done.has(l.id)?'✓ ':''}${l.bn}</span>`).join('');
  const B = [
    ['প্রথম রেখা · First line','Finish any Level 1 lesson', ['h','v','d'].some(i=>S.done.has(i)), tok('--green')],
    ['কোণ-খোঁজা · Corner explorer','Draw a square or triangle', ['sq','tri'].some(i=>S.done.has(i)), tok('--blue')],
    ['পুরো বৃত্ত · Full circle','Go all the way round', S.done.has('ci'), tok('--pink')],
    ['ছোট্ট শিল্পী · Little artist','Save a freestyle drawing', S.art > 0, tok('--orange')]
  ];
  $('#badges').innerHTML = B.map(([n,d,ok,c]) => `<div class="badge ${ok?'':'locked'}"><span class="medal" style="background:${c}"><svg class="icon"><use href="#i-star"/></svg></span><div><b>${n}</b><small>${ok ? 'পেয়েছ! Earned' : 'Not yet · ' + d}</small></div></div>`).join('');
}

/* ---------- grown-ups ---------- */
const LEARNERS = [
  ['Rafi, 9', 14, 84, [58,63,70,74,80,84], 'Circle, with less help'],
  ['Mitu, 7', 9, 71, [49,55,60,64,69,71], 'Triangle'],
  ['Sabbir, 11', 12, 82, [66,70,73,77,80,82], 'Combining shapes: a house'],
  ['Nadia, 8', 6, 66, [52,50,57,60,63,66], 'Repeat slanted line, slower voice']
];
function spark(v){ const w=110,h=30,mn=40,mx=90; const pts = v.map((y,i)=>[i*(w-8)/(v.length-1)+4, h-4-(y-mn)/(mx-mn)*(h-8)]);
  const d = pts.map((p,i)=>(i?'L':'M')+p[0].toFixed(1)+' '+p[1].toFixed(1)).join(' '); const e = pts[pts.length-1];
  return `<svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" aria-label="from ${v[0]}% to ${v[v.length-1]}%"><path d="${d} L${e[0]} ${h} L4 ${h}Z" fill="rgba(62,139,255,.15)"/><path d="${d}" fill="none" stroke="${tok('--blue')}" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/><circle cx="${e[0]}" cy="${e[1]}" r="3.5" fill="${tok('--blue')}" stroke="${INK}" stroke-width="1.5"/></svg>`; }
$('#learnerRows').innerHTML = LEARNERS.map(([n,l,a,t,next]) => `<tr><td><b>${n}</b></td><td>${l}</td><td><div class="acc"><span class="bar"><i style="width:${a}%"></i></span>${a}%</div></td><td>${spark(t)}</td><td>${next}</td></tr>`).join('');
$('#reportBtn').addEventListener('click', () => { toast('Report ready: 4 learners, 41 lessons, +15 pts accuracy');
  say('Outcome report ready. It shows lessons finished and how accuracy grew, for your school, NGO or sponsor.',
      'ফলাফলের রিপোর্ট তৈরি। এতে আছে কতগুলো পাঠ শেষ হয়েছে আর নির্ভুলতা কতটা বেড়েছে, তোমার স্কুল, এনজিও বা স্পনসরের জন্য।'); });

/* ---------- settings ---------- */
const SET_MSG = {
  ptt:['I will listen while you hold the mic.','মাইক চেপে ধরে রাখলে আমি শুনব।'],
  wake:['Say “Hey Aaki” whenever you need me.','“হেই আকি” বললেই আমি শুনব।'],
  always:['I am always listening. Your voice stays on the phone and is not saved.','আমি সবসময় শুনছি। তোমার কণ্ঠ ফোনেই থাকে, কোথাও জমা হয় না।'],
  both:['You will hear the guide sound and feel the buzz.','তুমি শব্দ শুনবে আর কম্পন টের পাবে।'],
  buzz:['Buzz only.','শুধু কম্পন।'], sound:['Sound only. No buzzing.','শুধু শব্দ। কম্পন বন্ধ।'],
  bn:['I will speak Bangla now.','এখন থেকে আমি বাংলায় কথা বলব।'], en:['I will speak English now.','I will speak English now.'],
  lots:['Lots of help. Dots are easier to catch.','বেশি সাহায্য। ফোঁটা ধরা সহজ হবে।'], some:['Some help.','মাঝামাঝি সাহায্য।'],
  little:['A little help. The dots get smaller. You are getting good!','অল্প সাহায্য। ফোঁটাগুলো ছোট হবে। তুমি তো ভালোই পারছ!']
};
$$('[data-setting]').forEach(g => g.querySelectorAll('button').forEach(b => b.addEventListener('click', () => {
  g.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b)); S[g.dataset.setting] = b.dataset.v;
  if (g.dataset.setting === 'lang') go('settings', true);
  say(...SET_MSG[b.dataset.v]);
})));
const BUZZ_WORDS = ['','Gentle','Medium','Strong'], BUZZ_BN = ['','হালকা','মাঝারি','জোরে'];
$('#buzzRange').addEventListener('input', e => { S.buzz = +e.target.value; $('#buzzLabel').textContent = BUZZ_WORDS[S.buzz]; buzz(60); });
$('#buzzRange').addEventListener('change', () => say(`Buzz is ${BUZZ_WORDS[S.buzz].toLowerCase()} now.`, `কম্পন এখন ${BUZZ_BN[S.buzz]}।`));
$('#speedRange').addEventListener('input', e => { S.speed = +e.target.value; $('#speedLabel').textContent = S.speed.toFixed(1)+'×'; });
$('#speedRange').addEventListener('change', () => say('This is how fast I will talk.', 'আমি এত দ্রুত কথা বলব।'));
function setBuzz(v){ S.buzz = clamp(v,1,3); $('#buzzRange').value = S.buzz; $('#buzzLabel').textContent = BUZZ_WORDS[S.buzz]; buzz(80); }

/* ---------- simulated voice ---------- */
const inLesson = () => S.screen === 'lesson' && T.L;
const R = (en, bn) => ({en, bn});
const CMDS = [
  {ctx:1, bn:'আমি কী আঁকছি?', en:'What am I drawing?', run:()=> T.L.closed
     ? R(`You are drawing a ${T.L.name.toLowerCase()}. It is a closed shape, so you finish where you started.`, `তুমি একটা ${T.L.bn} আঁকছ। এটা বন্ধ আকার, তাই যেখান থেকে শুরু, সেখানেই শেষ।`)
     : R(`You are drawing a ${T.L.name.toLowerCase()}, with ${countDots()} dots.`, `তুমি একটা ${T.L.bn} আঁকছ। এতে ${bnNum(countDots())}টা ফোঁটা।`)},
  {ctx:1, bn:'এবার কোন দিকে যাব?', en:'Where should I go next?', run:()=>{
     if (T.done) return R('You finished! Say “next”.', 'শেষ! বলো “পরেরটা”।');
     if (!T.idx){ const [wen, wbn] = where(T.L.pts[0]); return R(`The first dot is ${wen}.`, `প্রথম ফোঁটাটা ${wbn}।`); }
     const from = T.p ? [(T.p[0]-T.ox)/T.s, (T.p[1]-T.oy)/T.s] : T.L.pts[T.idx-1], g = dir(from, T.L.pts[T.idx], false);
     return R(`${g.en} to the next dot.`, `পরের ফোঁটার জন্য ${g.bn}।`); }},
  {ctx:1, bn:'আর কয়টা ফোঁটা বাকি?', en:'How many dots are left?', run:()=> T.done ? R('None! You found every dot.', 'একটাও না! সব ফোঁটা পেয়ে গেছ।')
     : R(`${T.L.pts.length - T.idx} left.`, `আর ${bnNum(T.L.pts.length - T.idx)}টা বাকি।`)},
  {ctx:1, bn:'বুঝতে পারছি না', en:'I don’t understand', run:()=> R(
     'That’s okay. Put one finger on the screen and slide it slowly. When the buzz gets softer and the sound gets smooth, you are close. When you hear TII, you found a dot.',
     'কোনো সমস্যা নেই। স্ক্রিনে একটা আঙুল রেখে আস্তে আস্তে সরাও। কম্পন যত কমবে আর শব্দ যত মসৃণ হবে, তুমি তত কাছে। “টিইই” শুনলে বুঝবে ফোঁটা পেয়ে গেছ।')},
  {ctx:1, bn:'পরেরটা', en:'Next', run:()=>{ if (nextLesson() && T.done){ startLesson(nextLesson().id); return null; }
     return R('Finish this shape first, then we will go on.', 'আগে এটা শেষ করো, তারপর পরেরটায় যাব।'); }},
  {bn:'হোমে নিয়ে যাও', en:'Take me home', run:()=>{ go('home'); return null; }},
  {bn:'আঁকা শিখব', en:'Learn to draw', run:()=>{ go('learn'); return null; }},
  {bn:'কোর্স দেখাও', en:'Show courses', run:()=>{ go('courses'); return null; }},
  {bn:'ত্রিভুজ আঁকা শেখাও', en:'Teach me a triangle', run:()=>{ startLesson('tri'); return null; }},
  {bn:'নিজের মতো আঁকব', en:'Take me to Freestyle', run:()=>{ go('free'); return null; }},
  {bn:'রং করব', en:'I want to color', run:()=>{ go('color'); return null; }},
  {bn:'নীল রং দাও', en:'Give me blue', run:()=>{ if (S.screen === 'free'){ $('#freeCrayons [data-id="blue"]').click(); return null; }
     if (S.screen !== 'color') go('color', true); pickColor('blue'); return null; }},
  {bn:'আমার তারা দেখাও', en:'Show my stars', run:()=>{ go('progress'); return null; }},
  {bn:'আবার বলো', en:'Repeat that', run:()=> R(S.last.en, S.last.bn)},
  {bn:'কম্পন বাড়াও', en:'Make the buzz stronger', run:()=>{ setBuzz(S.buzz+1); return R(`Okay, the buzz is ${BUZZ_WORDS[S.buzz].toLowerCase()} now.`, `ঠিক আছে, কম্পন এখন ${BUZZ_BN[S.buzz]}।`); }},
  {bn:'ইংরেজিতে বলো', en:'Speak English', run:()=>{ $('[data-setting="lang"] [data-v="en"]').click(); return null; }},
  {bn:'বাংলায় বলো', en:'Speak Bangla', run:()=>{ $('[data-setting="lang"] [data-v="bn"]').click(); return null; }},
  {bn:'কথা বলো', en:'Turn on your voice', run:()=>{ setVoice(true); return R('My voice is on. Can you hear me?', 'আমার কণ্ঠ চালু। শুনতে পাচ্ছ?'); }},
  {bn:'চুপ করো', en:'Turn off the sound', run:()=>{ setVoice(false); return R('Voice off. My words will stay written here.', 'কণ্ঠ বন্ধ। আমার কথা এখানে লেখা থাকবে।'); }}
];
function openSheet(){
  const list = CMDS.filter(c => !c.ctx || inLesson());
  const bnMode = S.lang === 'bn';
  $('#phrases').innerHTML = '';
  list.forEach(c => { const b = document.createElement('button'); b.className = 'phrase' + (c.ctx ? ' ctx' : '');
    b.innerHTML = `<b>“${bnMode ? c.bn : c.en}”</b><small>${bnMode ? c.en : c.bn}${c.ctx ? ' · knows your lesson' : ''}</small>`;
    b.addEventListener('click', () => { closeSheet(); const heard = bnMode ? c.bn : c.en; const out = c.run();
      if (out) say(out.en, out.bn, heard); else $('#heard').textContent = `তুমি বললে: “${heard}”`; });
    $('#phrases').appendChild(b); });
  $('#sheetTitle').textContent = bnMode ? 'আকির সাহায্য' : 'Aaki · Help';
  $('#sheet').hidden = false; $('#micBtn').classList.add('listening'); tone(880,.08); buzz(20);
  $('#phrases button')?.focus();
}
function closeSheet(){ $('#sheet').hidden = true; $('#micBtn').classList.remove('listening'); $('#micBtn').focus({preventScroll:true}); }
$('#micBtn').addEventListener('click', openSheet);
$('#sheetClose').addEventListener('click', closeSheet);
$('#sheet').addEventListener('click', e => { if (e.target.id === 'sheet') closeSheet(); });
document.addEventListener('keydown', e => { if (e.key === 'Escape' && !$('#sheet').hidden) closeSheet(); });

window.addEventListener('resize', () => { if (S.screen === 'lesson') sizeLesson(); if (S.screen === 'free') sizeFree(); });
seedFree();
document.querySelector('.picture [data-part="sky"]').setAttribute('fill', '#9ED8FF');
document.querySelector('.picture [data-part="grass"]').setAttribute('fill', '#4FBF3F');
go('home', true);
})();
