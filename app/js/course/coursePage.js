// The Picture Adventures course page: introduction, all 15 adventures, progress, saved art, and the unlock info.
import { h, mount, bigButton, loadingScreen, logo } from '../ui.js';
import { state } from '../state.js';
import { stopSpeaking } from '../audio.js';
import { artReplayScreen, artCard } from '../artReplay.js';
import { friendly } from '../classApi.js';
import { COURSE, SCENARIOS, scenarioMeta } from './catalog.js';
import { courseApi, progressOf } from './courseApi.js';
import { studioScreen, newCourseSession } from './studio.js';

const isFree = (meta) => COURSE.freePreview.includes(meta.id);

export async function coursePage({ onExit }) {
  stopSpeaking(); loadingScreen('Opening Picture Adventures…');
  let access, rows;
  try { [access, rows] = await Promise.all([courseApi.hasAccess(), courseApi.list(state.child.id)]); }
  catch (e) {
    return mount(h('div', { class: 'page' }, h('h1', {}, 'Could not open the course'), h('p', { class: 'msg', role: 'alert' }, friendly(e)),
      bigButton('Try again', () => coursePage({ onExit }), 'primary'), bigButton('← Back', onExit, 'ghost')));
  }
  const prog = progressOf(rows);
  const done = SCENARIOS.filter((m) => prog[m.id] && prog[m.id].status === 'completed').length;
  const back = () => coursePage({ onExit });

  const card = (m) => {
    const p = prog[m.id], locked = !access.ok && !isFree(m);
    const label = !m.ready ? 'Coming soon' : locked ? '🔒 Unlock' : p ? (p.status === 'completed' ? 'Done ✓' : 'Continue') : isFree(m) && !access.ok ? 'Free try' : 'New';
    const cls = 'scn' + (!m.ready ? ' soon' : '') + (locked ? ' locked' : '') + (p && p.status === 'completed' ? ' done' : '') + (p && p.status !== 'completed' ? ' going' : '');
    return h('button', {
      class: cls, type: 'button', disabled: !m.ready, 'aria-label': `Adventure ${m.n}: ${m.title}. ${label}`,
      onClick: () => (locked ? unlockScreen(back) : scenarioScreen(m, p, back)),
    }, h('span', { class: 'scn-n' }, m.n), h('span', { class: 'scn-e' }, m.emoji),
      h('span', { class: 'scn-t' }, m.title), h('span', { class: 'scn-s' }, m.focus), h('span', { class: 'scn-tag' }, label));
  };

  const art = rows.slice(0, 12);
  mount(h('div', { class: 'page course' },
    h('div', { class: 'course-hero' }, logo({ small: true }),
      h('div', {}, h('h1', {}, `📚 ${COURSE.title}`), h('p', {}, COURSE.tagline))),
    h('div', { class: 'card' },
      h('p', {}, h('strong', {}, access.ok ? (access.demo ? 'All adventures are open in demo mode.' : 'Unlocked: all adventures are yours!') : `Free try: ${SCENARIOS.filter(isFree).map((m) => m.title).join(', ')}`),
        access.ok ? '' : ` Unlock all 15 adventures for ${COURSE.price}.`),
      h('p', { class: 'skills' }, `You will practise: ${COURSE.skills.join(' · ')}.`),
      access.ok ? null : bigButton(`🔓 Unlock for ${COURSE.price}`, () => unlockScreen(back), 'primary')),
    h('div', { class: 'card' }, h('h2', {}, `${done} of ${SCENARIOS.length} adventures finished`),
      h('div', { class: 'bar', role: 'progressbar', 'aria-label': 'Adventures finished', 'aria-valuemin': 0, 'aria-valuemax': SCENARIOS.length, 'aria-valuenow': done },
        h('span', { style: `width:${(done / SCENARIOS.length) * 100}%` }))),
    h('div', { class: 'scn-grid' }, SCENARIOS.map(card)),
    h('h2', {}, '🖼 My adventure pictures'),
    art.length ? h('div', { class: 'art-grid' }, art.map((r) => artCard({ ...r, title: `${(scenarioMeta(r.scenario_id) || {}).emoji || ''} ${r.title}${r.status === 'completed' ? ' ✓' : ''}` }, () => artOptions(r, back))))
      : h('p', {}, 'Your pictures will appear here. Start an adventure and tap Save.'),
    bigButton('← Back to levels', onExit, 'ghost')));
}

// ---- one adventure: introduction + start / continue / watch ----
function scenarioScreen(m, p, back) {
  const latest = p && p.latest;
  mount(h('div', { class: 'page' }, h('div', { class: 'scn-hero' }, h('span', { class: 'big-emoji' }, m.emoji), h('h1', {}, m.title)),
    h('p', {}, m.summary),
    h('div', { class: 'card' }, h('h2', {}, 'What we will do'), h('p', {}, m.focus + '. Aaki will chat with you as you draw. You can talk, tap or type, skip anything, and change your mind any time. There is no timer and no wrong answer.')),
    p && p.status === 'in_progress' ? bigButton('✏️ Continue my picture', () => launch(m, latest, back), 'primary') : null,
    p && p.status === 'completed' ? bigButton('▶ Watch my time-lapse', () => openReplay(latest, back, () => scenarioScreen(m, p, back))) : null,
    p && p.status === 'completed' ? bigButton('✏️ Keep working on it', () => launch(m, latest, back), 'primary') : null,
    bigButton(p ? '🆕 Start a new picture' : '🎨 Start', () => launch(m, null, back), p ? '' : 'primary'),
    bigButton('← Back', back, 'ghost')));
}

async function launch(m, art, back) {
  loadingScreen(art ? 'Opening your picture…' : 'Getting the paints ready…');
  try {
    const [mod, full] = await Promise.all([m.load(), art ? courseApi.get(state.child.id, art.id) : null]);
    studioScreen({ scenario: mod.default, meta: m, session: newCourseSession(m, full), onExit: back });
  } catch (e) {
    mount(h('div', { class: 'page' }, h('h1', {}, 'Could not open it'), h('p', { class: 'msg', role: 'alert' }, friendly(e)), bigButton('Back', back, 'primary')));
  }
}

async function openReplay(row, back, again) {
  loadingScreen('Opening the time-lapse…');
  try { const d = await courseApi.get(state.child.id, row.id); artReplayScreen({ title: d.title, doc: d.doc, filename: `${state.child.nickname}-${d.scenario_id || 'adventure'}`, onBack: again || back }); }
  catch (e) { mount(h('div', { class: 'page' }, h('h1', {}, 'Could not open it'), h('p', { class: 'msg', role: 'alert' }, friendly(e)), bigButton('Back', back, 'primary'))); }
}

// ---- a saved picture: keep drawing / watch / delete ----
function artOptions(row, back) {
  const m = scenarioMeta(row.scenario_id);
  mount(h('div', { class: 'page' }, h('h1', {}, row.title),
    row.thumb ? h('img', { class: 'art-big', src: row.thumb, alt: '' }) : null,
    m && m.ready ? bigButton('✏️ Keep drawing', () => launch(m, row, back), 'primary') : null,
    bigButton('▶ Watch time-lapse', () => openReplay(row, back, () => artOptions(row, back))),
    bigButton('🗑 Delete', async () => {
      if (!confirm(`Delete "${row.title}"? This cannot be undone.`)) return;
      try { await courseApi.remove(state.child.id, row.id); } catch { /* the list shows what is left */ }
      back();
    }, 'danger'),
    bigButton('← Back', back, 'ghost')));
}

// ---- locked: what it is, what it costs, how to unlock (payments are not connected yet) ----
function unlockScreen(back) {
  mount(h('div', { class: 'page' }, h('h1', {}, '🔓 Unlock Picture Adventures'),
    h('div', { class: 'card' }, h('h2', {}, COURSE.price),
      h('ul', { class: 'terms' },
        h('li', {}, '15 drawing adventures with Aaki the voice tutor'),
        h('li', {}, 'Your pictures are saved, and you can watch each one as a time-lapse'),
        h('li', {}, 'Made for every child: voice, touch, no timers, flexible pace'),
        h('li', {}, 'Answers about your family and voice stay private to you'))),
    h('p', { class: 'msg' }, 'Online payment is not connected yet. For now, ask your teacher or the AakiBookie team to unlock your account.'),
    bigButton('← Back', back, 'primary')));
}
