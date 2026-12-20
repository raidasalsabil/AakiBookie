// Backend for the paid course: who has access, and saving/loading the pictures (kept private to the family).
import { sb, must, isConfigured, pushCourseArtwork } from '../api.js';
import { enqueue } from '../offlineQueue.js';
import { COURSE } from './catalog.js';

const key = (childId) => `aaki.demo.course.${childId}`;           // demo mode keeps a few on this device
const read = (childId) => { try { return JSON.parse(localStorage.getItem(key(childId))) || []; } catch { return []; } };
const ACCESS = (id) => `aaki.access.${id}`;

export const courseApi = {
  // { ok, demo?, offline? }: demo mode is open so the course can be tried without a backend.
  async hasAccess(courseId = COURSE.id) {
    if (!isConfigured) return { ok: true, demo: true };
    try {
      const c = await sb();
      const ok = must(await c.rpc('has_course_access', { p_course: courseId })) === true;
      localStorage.setItem(ACCESS(courseId), ok ? '1' : '0');
      return { ok };
    } catch {
      return { ok: localStorage.getItem(ACCESS(courseId)) === '1', offline: true };      // offline: use the last known answer
    }
  },
  // Newest first, WITHOUT the (large) drawing data.
  async list(childId, courseId = COURSE.id) {
    if (!isConfigured) return read(childId).map(({ doc, ...row }) => row).sort((a, b) => String(b.updated_at).localeCompare(String(a.updated_at)));
    const c = await sb();
    return must(await c.from('course_artworks').select('id, scenario_id, title, status, thumb, meta, duration_ms, updated_at, completed_at')
      .eq('child_id', childId).eq('course_id', courseId).order('updated_at', { ascending: false }).limit(60));
  },
  async get(childId, id) {
    if (!isConfigured) { const row = read(childId).find((r) => r.id === id); if (!row) throw new Error('Drawing not found.'); return row; }
    const c = await sb();
    return must(await c.from('course_artworks').select('id, scenario_id, title, status, doc, meta, thumb, duration_ms, updated_at').eq('id', id).single());
  },
  // p = { id, childId, courseId, scenarioId, title, doc, meta, thumb, status, durationMs }
  async save(p) {
    if (!isConfigured) {
      const all = read(p.childId).filter((r) => r.id !== p.id);
      all.unshift({ id: p.id, scenario_id: p.scenarioId, title: p.title, status: p.status, doc: p.doc, meta: p.meta, thumb: p.thumb, duration_ms: p.durationMs, updated_at: new Date().toISOString() });
      try { localStorage.setItem(key(p.childId), JSON.stringify(all.slice(0, 12))); }
      catch { throw new Error('This device is out of space. Delete an old drawing and try again.'); }
      return { queued: false };
    }
    try { await pushCourseArtwork(p); return { queued: false }; }
    catch { await enqueue({ type: 'courseArtwork', payload: p }); return { queued: true }; }
  },
  async remove(childId, id) {
    if (!isConfigured) { localStorage.setItem(key(childId), JSON.stringify(read(childId).filter((r) => r.id !== id))); return; }
    const c = await sb();
    must(await c.from('course_artworks').delete().eq('id', id));
  },
};

// rows → { [scenarioId]: { status, latest, completed:n, rows:[...] } }
export function progressOf(rows) {
  const out = {};
  for (const r of rows) {
    const p = out[r.scenario_id] || (out[r.scenario_id] = { status: 'in_progress', latest: r, completed: 0, rows: [] });
    p.rows.push(r); if (r.status === 'completed') { p.completed++; p.status = 'completed'; }
  }
  return out;
}
