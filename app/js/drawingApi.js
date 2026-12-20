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
};
