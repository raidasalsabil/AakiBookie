// Loading saved drawings (strokes) for the time-lapse.
import { sb, must, isConfigured } from './api.js';

const demoKey = (childId) => `aaki.demo.drawings.${childId}`;   // demo mode keeps the last few on this device
const demoRows = (childId) => { try { return JSON.parse(localStorage.getItem(demoKey(childId))) || []; } catch { return []; } };

export const drawingApi = {
  // Newest first, without the (large) strokes.
  async list(childId) {
    if (!isConfigured) return demoRows(childId).map(({ id, level_id, created_at, duration_ms }) => ({ id, level_id, created_at, duration_ms }));
    const c = await sb();
    return must(await c.from('drawings').select('id, level_id, created_at, duration_ms')
      .eq('child_id', childId).order('created_at', { ascending: false }).limit(30));
  },
  async get(childId, id) {
    if (!isConfigured) {
      const row = demoRows(childId).find((r) => r.id === id);
      if (!row) throw new Error('Drawing not found.');
      return row;
    }
    const c = await sb();
    return must(await c.from('drawings').select('id, level_id, strokes, duration_ms, created_at').eq('id', id).single());
  },
    // Levels with at least one finished attempt, and how many.
  async levelsWithAttempts(childId) {
    let rows;
    if (!isConfigured) rows = demoRows(childId).filter((r) => r.completed !== false);
    else {
      const c = await sb();
      rows = must(await c.from('drawings').select('level_id')
        .eq('child_id', childId).eq('completed', true).order('created_at', { ascending: false }).limit(300));
    }
    const counts = new Map();
    for (const r of rows) counts.set(r.level_id, (counts.get(r.level_id) || 0) + 1);
    return [...counts].map(([level_id, count]) => ({ level_id, count }));
  },
  // One level's finished attempts, oldest first (latest 12), with strokes for the thumbnails.
  async attemptsForLevel(childId, levelId) {
    if (!isConfigured) return demoRows(childId).filter((r) => r.level_id === levelId && r.completed !== false).reverse();
    const c = await sb();
    const rows = must(await c.from('drawings').select('id, created_at, duration_ms, strokes')
      .eq('child_id', childId).eq('level_id', levelId).eq('completed', true)
      .order('created_at', { ascending: false }).limit(12));
    return rows.reverse();
  },
  // Parent corner: delete this child's level drawings. Progress (completed levels) is not touched.
  async clear(childId) {
    if (!isConfigured) { localStorage.removeItem(demoKey(childId)); return; }
    const c = await sb();
    must(await c.from('drawings').delete().eq('child_id', childId));
  },
};
