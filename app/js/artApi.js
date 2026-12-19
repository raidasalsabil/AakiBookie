// Saving and loading freestyle drawings ("artworks").
import { sb, must, isConfigured, pushArtwork } from './api.js';
import { enqueue } from './offlineQueue.js';

const key = (childId) => `aaki.demo.artworks.${childId}`;           // demo mode keeps a few on this device
const read = (childId) => { try { return JSON.parse(localStorage.getItem(key(childId))) || []; } catch { return []; } };

export const artApi = {
  // Newest first, WITHOUT the (large) drawing data.
  async list(childId) {
    if (!isConfigured) {
      return read(childId).map(({ doc, ...row }) => row).sort((a, b) => String(b.updated_at).localeCompare(String(a.updated_at)));
    }
    const c = await sb();
    return must(await c.from('artworks').select('id, title, thumb, duration_ms, updated_at')
      .eq('child_id', childId).order('updated_at', { ascending: false }).limit(40));
  },
  async get(childId, id) {
    if (!isConfigured) {
      const row = read(childId).find((r) => r.id === id);
      if (!row) throw new Error('Drawing not found.');
      return row;
    }
    const c = await sb();
    return must(await c.from('artworks').select('id, title, doc, thumb, duration_ms, updated_at').eq('id', id).single());
  },
  // p = { id, childId, title, doc, thumb, durationMs }
  async save(p) {
    if (!isConfigured) {
      const all = read(p.childId).filter((r) => r.id !== p.id);
      all.unshift({ id: p.id, title: p.title, doc: p.doc, thumb: p.thumb, duration_ms: p.durationMs, updated_at: new Date().toISOString() });
      try { localStorage.setItem(key(p.childId), JSON.stringify(all.slice(0, 6))); }
      catch { throw new Error('This device is out of space. Delete an old drawing and try again.'); }
      return { queued: false };
    }
    try { await pushArtwork(p); return { queued: false }; }
    catch { await enqueue({ type: 'artwork', payload: p }); return { queued: true }; }      // offline: send later
  },
  async remove(childId, id) {
    if (!isConfigured) { localStorage.setItem(key(childId), JSON.stringify(read(childId).filter((r) => r.id !== id))); return; }
    const c = await sb();
    must(await c.from('artworks').delete().eq('id', id));
  },
};
