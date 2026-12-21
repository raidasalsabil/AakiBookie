// One place for all backend calls. If config.js is not filled in, the app runs in DEMO MODE
// (everything saved on this device only), so you can test the flow before Supabase is ready.
import { SUPABASE_URL, SUPABASE_ANON_KEY, TERMS_VERSION } from './config.js';
import { enqueue, drain, allQueued } from './offlineQueue.js';
import { withCorner } from './ui.js';
import { blobToBase64 } from './voice.js';

export const isConfigured = SUPABASE_URL.startsWith('https://') && !SUPABASE_ANON_KEY.startsWith('PASTE');

const ls = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const lsSet = (k, v) => localStorage.setItem(k, JSON.stringify(v));

// ---- local progress cache (also the only store in demo mode) ---------------------------
const progKey = (childId) => `aaki.progress.${childId}`;
const localProgress = (childId) => ls(progKey(childId), {});
function bumpLocalProgress({ childId, levelId, accuracy, completed }) {
  const all = localProgress(childId);
  const cur = all[levelId] || { status: 'started', best: 0, attempts: 0 };
  all[levelId] = {
    status: completed || cur.status === 'completed' ? 'completed' : 'started',
    best: Math.max(cur.best || 0, accuracy || 0),
    attempts: (cur.attempts || 0) + 1,
  };
  lsSet(progKey(childId), all);
}
function mergeProgress(local, remoteRows) {
  const out = { ...local };
  for (const r of remoteRows) {
    const l = out[r.level_id] || {};
    out[r.level_id] = {
      status: r.status === 'completed' || l.status === 'completed' ? 'completed' : 'started',
      best: Math.max(Number(r.best_accuracy) || 0, l.best || 0),
      attempts: Math.max(r.attempts || 0, l.attempts || 0),
    };
  }
  return out;
}

// ---- Supabase implementation ----------------------------------------------------------
let sbPromise = null;

// Bound both module loading and network calls so a blocked CDN or API cannot lock the UI.
export function connectionTimeout(task, ms = 12000) {
  let timer;
  return Promise.race([task, new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error('Connection timed out. Check your internet connection and try again.')), ms);
  })]).finally(() => clearTimeout(timer));
}

async function timedFetch(input, init = {}) {
  const controller = new AbortController();
  const signal = init.signal || (input instanceof Request ? input.signal : null);
  const abort = () => controller.abort();
  if (signal?.aborted) abort();
  else signal?.addEventListener('abort', abort, { once: true });
  const timer = setTimeout(abort, 12000);
  try { return await fetch(input, { ...init, signal: controller.signal }); }
  finally { clearTimeout(timer); signal?.removeEventListener('abort', abort); }
}

export function sb() {
  if (!sbPromise) {
    sbPromise = connectionTimeout(import('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/+esm'), 10000)
      .then(({ createClient }) => createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
        auth: { persistSession: true, autoRefreshToken: true }, global: { fetch: timedFetch },
      }))
      .catch(() => {
        sbPromise = null;
        throw new Error('Could not load the sign-in service. Check your connection to cdn.jsdelivr.net and refresh the page.');
      });
  }
  return sbPromise;
}
export const must = ({ data, error }) => { if (error) throw error; return data; };

const supabaseApi = {
  async getUser() {
    const { data, error } = await connectionTimeout((await sb()).auth.getSession());
    if (error) throw error;
    return data.session?.user ?? null;
  },
  async signUp(email, password) {
    const c = await sb();
    const { data, error } = await connectionTimeout(c.auth.signUp({ email, password }));
    if (error) throw error;
    if (!data.session) throw Object.assign(new Error('Check your email to confirm your account, then sign in.'), { code: 'confirm_email' });
    return data.user;
  },
  async signIn(email, password) {
    const { data, error } = await connectionTimeout((await sb()).auth.signInWithPassword({ email, password }));
    if (error) throw error;
    return data.user;
  },
  async signOut() { await (await sb()).auth.signOut(); },
  async recordConsent(consent) {
    if (!consent) return;
    const c = await sb();
    must(await connectionTimeout(c.from('consents').insert({ terms_version: consent.terms || TERMS_VERSION, mic_consent: !!consent.mic })));
  },
  async listChildren() {
    try {
      const c = await sb();
      const rows = must(await connectionTimeout(c.from('children').select('*').order('created_at')));
      lsSet('aaki.cache.children', rows);
      return rows;
    } catch (e) {
      if (!navigator.onLine) return ls('aaki.cache.children', []);   // offline: use the last known list
      throw e;
    }
  },
  async createChild({ nickname, avatar, settings }) {
    const c = await sb();
    return must(await c.from('children').insert({ nickname, avatar, settings }).select().single());
  },
  async updateChild(id, patch) {
    const c = await sb();
    return must(await c.from('children').update(patch).eq('id', id).select().single());
  },
  async deleteChild(id) {
    const c = await sb();
    must(await c.from('children').delete().eq('id', id));       // cascades to progress + drawings
    localStorage.removeItem(progKey(id));
  },
  async fetchProgress(childId) {
    const c = await sb();
    return must(await c.from('progress').select('level_id,status,best_accuracy,attempts').eq('child_id', childId));
  },
  async pushResult(p) {
    const c = await sb();
    must(await c.rpc('record_level_result', {
      p_child: p.childId, p_level: p.levelId, p_accuracy: p.accuracy, p_completed: p.completed,
      p_strokes: p.strokes?.length ? p.strokes : null, p_duration_ms: p.durationMs ?? null,
    }));
  },
  async transcribe(blob, language) {
    const audio = await blobToBase64(blob);
    const c = await sb();
    const { data, error } = await c.functions.invoke('transcribe', { body: { audio, mimeType: blob.type, language } });
    if (error) throw error;
    return data?.text || '';
  },
};

function saveDemoDrawing(p) {
  if (!p.strokes || !p.strokes.length) return;
  const key = `aaki.demo.drawings.${p.childId}`;
  const all = ls(key, []);
  all.unshift({ id: crypto.randomUUID(), level_id: p.levelId, created_at: new Date().toISOString(), duration_ms: p.durationMs, strokes: p.strokes, completed: p.completed });
  lsSet(key, all.slice(0, 8));                       // keep it small
}

// ---- Demo-mode implementation (no backend) ---------------------------------------------
const demoApi = {
  async getUser() { return { id: 'demo', email: 'demo@local' }; },
  async signUp() {}, async signIn() {}, async signOut() {},
  async recordConsent(c) { lsSet('aaki.demo.consent', c); },
  async listChildren() { return ls('aaki.demo.children', []); },
  async createChild({ nickname, avatar, settings }) {
    const kids = ls('aaki.demo.children', []);
    const row = { id: crypto.randomUUID(), nickname, avatar, settings, created_at: new Date().toISOString() };
    lsSet('aaki.demo.children', [...kids, row]);
    return row;
  },
  async updateChild(id, patch) {
    const kids = ls('aaki.demo.children', []).map((k) => (k.id === id ? { ...k, ...patch } : k));
    lsSet('aaki.demo.children', kids);
    return kids.find((k) => k.id === id);
  },
  async deleteChild(id) {
    lsSet('aaki.demo.children', ls('aaki.demo.children', []).filter((k) => k.id !== id));
    localStorage.removeItem(progKey(id));
  },
  async fetchProgress() { return []; },
  async pushResult() {},
  async transcribe() { throw new Error('Voice needs the Supabase backend (demo mode).'); },
};

const impl = isConfigured ? supabaseApi : demoApi;

// ---- Public API used by the screens ---------------------------------------------------------
export const api = {
  ...impl,
  async getProgress(childId) {
    let remote = [];
    if (isConfigured) { try { remote = await impl.fetchProgress(childId); } catch { /* offline: local cache only */ } }
    return mergeProgress(localProgress(childId), remote);
  },
  // Saves locally first (so the next level unlocks instantly), then tries the server, else queues.
  async saveResult(p) {
    bumpLocalProgress(p);
    if (!isConfigured) { saveDemoDrawing(p); return { queued: false }; }
    try { await impl.pushResult(p); return { queued: false }; }
    catch { await enqueue({ type: 'result', payload: p }); return { queued: true }; }
  },
};

// Saves (or updates) a freestyle drawing. Safe to call twice: the id makes it an upsert.
export async function pushArtwork(p) {
  const c = await sb();
  must(await c.from('artworks').upsert({
    id: p.id, child_id: p.childId, title: p.title, doc: p.doc, thumb: p.thumb,
    duration_ms: p.durationMs ?? null, updated_at: new Date().toISOString(),
  }));
}

// Saves (or updates) a paid-course drawing. The id makes it safe to send twice.
export async function pushCourseArtwork(p) {
  const c = await sb();
  must(await c.from('course_artworks').upsert({
    id: p.id, child_id: p.childId, course_id: p.courseId, scenario_id: p.scenarioId, title: p.title, status: p.status,
    doc: p.doc, meta: p.meta || {}, thumb: p.thumb, duration_ms: p.durationMs ?? null,
    updated_at: new Date().toISOString(), completed_at: p.status === 'completed' ? new Date().toISOString() : null,
  }));
}

function syncDeadline(task, ms = 8000) {
  let timer;
  return Promise.race([task, new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error('Sync timed out.')), ms);
  })]).finally(() => clearTimeout(timer));
}
export async function syncQueue() {
  if (!isConfigured || !navigator.onLine) return 0;
  if (!(await allQueued().catch(() => [])).length) return 0;
  return withCorner('Syncing…', () => drain(async (item) => {
    if (item.type === 'result') await syncDeadline(impl.pushResult(item.payload));
    else if (item.type === 'artwork') await syncDeadline(pushArtwork(item.payload));
    else if (item.type === 'courseArtwork') await syncDeadline(pushCourseArtwork(item.payload));
  }));
}
