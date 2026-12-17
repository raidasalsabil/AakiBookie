// Teacher screens: sign in, set up, dashboard, class page (roster, homework, seats).
import { h, mount, bigButton, aaki, loadingScreen, busyClick } from './ui.js';
import { api, isConfigured } from './api.js';
import { classApi, friendly } from './classApi.js';
import { state } from './state.js';
import { stopSpeaking } from './audio.js';
import { drawingsScreen } from './replay.js';

const EMOJI = { star: '⭐', tiger: '🐯', fish: '🐠', rocket: '🚀', rainbow: '🌈', turtle: '🐢' };
const field = (label, id, input) => h('div', { class: 'field' }, h('label', { for: id }, label), input);
const back = (fn, label = '← Back') => bigButton(label, fn, 'ghost');
const loading = (message = 'Loading…') => loadingScreen(message);
const fail = (e, retry) => mount(h('div', { class: 'page' }, h('h1', {}, 'Something went wrong'),
  h('p', { class: 'msg', role: 'alert' }, friendly(e)), bigButton('Try again', retry, 'primary')));

export async function teacherStart(onBack) {
  stopSpeaking();
  if (!isConfigured) {
    return mount(h('div', { class: 'center' }, aaki(), h('h1', {}, 'Teacher tools need the backend'),
      h('p', {}, 'Fill in js/config.js with your Supabase keys, then reload.'), bigButton('Back', onBack)));
  }
  loading();
  try {
    const user = await api.getUser();
    if (!user) return teacherAuth(onBack);
    const t = await classApi.getTeacher();
    return t ? dashboard(t, onBack) : teacherSetup(onBack);
  } catch (e) { fail(e, () => teacherStart(onBack)); }
}

function teacherAuth(onBack) {
  const email = h('input', { id: 'temail', type: 'email', autocomplete: 'email' });
  const pw = h('input', { id: 'tpw', type: 'password', autocomplete: 'current-password' });
  const msg = h('p', { class: 'msg', role: 'alert' }, '');
  const run = async (kind) => {
    msg.textContent = '';
    if (!email.value || pw.value.length < 6) { msg.textContent = 'Enter an email and a password of at least 6 characters.'; return; }
    try {
      if (kind === 'up') await api.signUp(email.value.trim(), pw.value); else await api.signIn(email.value.trim(), pw.value);
      state.user = await api.getUser();
      teacherStart(onBack);
    } catch (e) { msg.textContent = friendly(e); }
  };
  mount(h('div', { class: 'page' }, h('h1', {}, 'Teacher sign in'),
    field('Email', 'temail', email), field('Password', 'tpw', pw), msg,
    h('div', { class: 'row' }, bigButton('Sign in', busyClick(() => run('in'), 'Signing in…'), 'primary'), bigButton('Create account', busyClick(() => run('up'), 'Creating…'))),
    back(onBack)));
}

function teacherSetup(onBack) {
  const name = h('input', { id: 'tname', type: 'text', maxlength: 60, autocomplete: 'name' });
  const msg = h('p', { class: 'msg', role: 'alert' }, '');
  mount(h('div', { class: 'page' }, h('h1', {}, 'Welcome, teacher'),
    h('p', {}, 'Your account includes 50 student seats.'),
    field('Your name (shown on your dashboard)', 'tname', name), msg,
    h('div', { class: 'row' }, back(onBack),
      bigButton('Continue', busyClick(async () => {
        if (!name.value.trim()) { msg.textContent = 'Please enter your name.'; return; }
        try { const t = await classApi.createTeacher(name.value.trim()); dashboard(t, onBack); }
        catch (e) { msg.textContent = friendly(e); }
      }, 'Saving…'), 'primary'))));
}

const seatCard = (used, limit) =>
  h('div', { class: 'card' }, h('h2', {}, 'Seats'),
    h('p', {}, `${used} of ${limit} seats used`),
    h('div', { class: 'bar', role: 'progressbar', 'aria-label': 'Seats used', 'aria-valuemin': 0, 'aria-valuemax': limit, 'aria-valuenow': used },
      h('span', { style: `width:${Math.min(100, (used / limit) * 100)}%` })));

async function dashboard(t, onBack) {
  loading();
  let classes, used;
  try {
    classes = await classApi.listClasses();
    used = await classApi.seatUsage(classes.map((c) => c.id));
  } catch (e) { return fail(e, () => dashboard(t, onBack)); }
  const cname = h('input', { id: 'cname', type: 'text', maxlength: 60, placeholder: 'e.g. Class 3B' });
  const msg = h('p', { class: 'msg', role: 'alert' }, '');
  mount(h('div', { class: 'page' }, h('h1', {}, `Hi ${t.display_name}`),
    seatCard(used, t.seat_limit),
    classes.length
      ? h('div', { class: 'levels' }, classes.map((c) =>
        h('button', { class: 'level-card', type: 'button', onClick: () => classScreen(t, c, onBack) },
          h('span', { class: 'num' }, '🏫'), h('span', { class: 'ttl' }, c.name), h('span', { class: 'tag' }, c.join_code))))
      : h('p', {}, 'No classes yet. Create your first one below.'),
    h('div', { class: 'card' }, h('h2', {}, 'New class'), field('Class name', 'cname', cname), msg,
      bigButton('Create class', busyClick(async () => {
        if (!cname.value.trim()) { msg.textContent = 'Please enter a class name.'; return; }
        try { const c = await classApi.createClass(cname.value.trim()); classScreen(t, c, onBack); }
        catch (e) { msg.textContent = friendly(e); }
      }, 'Creating…'), 'primary')),
    h('div', { class: 'row' },
      bigButton('Sign out', async () => { await api.signOut(); state.user = null; onBack(); }, 'ghost'),
      back(onBack, '← Home'))));
}

async function classScreen(t, cls, onBack) {
  loading();
  let roster, homework, used;
  try {
    const classes = await classApi.listClasses();
    [roster, homework, used] = await Promise.all([
      classApi.roster(cls.id), classApi.listAssignments(cls.id), classApi.seatUsage(classes.map((c) => c.id)),
    ]);
  } catch (e) { return fail(e, () => classScreen(t, cls, onBack)); }

  const again = () => classScreen(t, cls, onBack);
  const total = state.levels.length;
  const msg = h('p', { class: 'msg', role: 'alert', 'aria-live': 'polite' }, '');

  const rosterEl = roster.length
    ? h('div', { class: 'scroll-x' }, h('table', { class: 'roster' },
      h('thead', {}, h('tr', {}, h('th', {}, 'Child'), h('th', {}, 'Levels done'), h('th', {}, h('span', { class: 'sr-only' }, 'Actions')))),
      h('tbody', {}, roster.map((r) => h('tr', {},
        h('td', {}, `${EMOJI[r.avatar] || '⭐'} ${r.nickname}`),
        h('td', {}, `${r.done} / ${total}`),
        h('td', {}, h('button', {
          class: 'btn small', type: 'button', 'aria-label': `Watch ${r.nickname}'s drawings`,
          onClick: () => drawingsScreen({ id: r.childId, nickname: r.nickname }, again),
        }, '▶ Watch'), ' ', h('button', {
          class: 'btn small ghost', type: 'button', 'aria-label': `Remove ${r.nickname} from class`,
          onClick: async () => {
            if (!confirm(`Remove ${r.nickname} from ${cls.name}? Their drawings stay with their family.`)) return;
            try { await classApi.removeMember(cls.id, r.childId); again(); } catch (e) { msg.textContent = friendly(e); }
          },
        }, 'Remove')))))))
    : h('p', {}, 'No students yet. Share the class code above.');

  // homework form
  const levelSel = h('select', { id: 'hwlevel' }, state.levels.map((l) => h('option', { value: l.id }, l.title)));
  const title = h('input', { id: 'hwtitle', type: 'text', maxlength: 80, placeholder: 'Leave blank to use "Draw: <level>"' });
  const due = h('input', { id: 'hwdue', type: 'date' });
  const hwList = homework.length
    ? h('ul', { class: 'terms' }, homework.map((a) => {
      const lvl = state.levels.find((l) => l.id === a.level_id);
      const dueTxt = a.due_at ? ` · due ${new Date(a.due_at).toLocaleDateString()}` : '';
      return h('li', {}, h('strong', {}, a.title), ` (${lvl ? lvl.title : a.level_id})${dueTxt} `,
        h('button', {
          class: 'btn small ghost', type: 'button', 'aria-label': `Delete homework ${a.title}`,
          onClick: async () => { try { await classApi.deleteAssignment(a.id); again(); } catch (e) { msg.textContent = friendly(e); } },
        }, 'Delete'));
    }))
    : h('p', {}, 'No homework yet.');

  mount(h('div', { class: 'page' }, h('h1', {}, cls.name),
    h('div', { class: 'card' }, h('h2', {}, 'Class code'),
      h('div', { class: 'code-box', 'aria-label': `Class code ${cls.join_code.split('').join(' ')}` }, cls.join_code),
      h('p', {}, 'Students enter this on "Child with a class code". Parents use Parent corner, then Join a class.'),
      bigButton('Copy code', async () => {
        try { await navigator.clipboard.writeText(cls.join_code); msg.textContent = 'Code copied.'; }
        catch { msg.textContent = 'Could not copy. Select the code and copy it by hand.'; }
      })),
    seatCard(used, t.seat_limit),
    h('div', { class: 'card' }, h('h2', {}, `Students (${roster.length})`), rosterEl),
    h('div', { class: 'card' }, h('h2', {}, 'Homework'), hwList,
      field('Level', 'hwlevel', levelSel), field('Title (optional)', 'hwtitle', title), field('Due date (optional)', 'hwdue', due),
      bigButton('Assign homework', busyClick(async () => {
        const lvl = state.levels.find((l) => l.id === levelSel.value);
        try {
          await classApi.createAssignment({
            classId: cls.id, levelId: levelSel.value,
            title: title.value.trim() || `Draw: ${lvl ? lvl.title : levelSel.value}`,
            dueAt: due.value ? new Date(`${due.value}T23:59:00`).toISOString() : null,
          });
          again();
        } catch (e) { msg.textContent = friendly(e); }
      }, 'Assigning…'), 'primary')),
    msg,
    h('div', { class: 'row' },
      bigButton('🗑 Delete class', async () => {
        if (!confirm(`Delete ${cls.name}, its homework and its roster? Children's own data is kept.`)) return;
        try { await classApi.deleteClass(cls.id); dashboard(t, onBack); } catch (e) { msg.textContent = friendly(e); }
      }, 'danger'),
      back(() => dashboard(t, onBack), '← All classes'))));
}
