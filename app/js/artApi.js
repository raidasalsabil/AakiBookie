// Saving and loading freestyle drawings. Keep a device copy before scheduling cloud sync.
import { sb, must, isConfigured, syncQueue, pushArtwork } from './api.js';
import { artStore } from './artStore.js';

function bounded(promise, ms = 4000) {
  let timer;
  return Promise.race([
    promise,
    new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('Cloud connection timed out.')), ms); }),
  ]).finally(() => clearTimeout(timer));
}

const legacyKey = (childId) => 'aaki.demo.artworks.' + childId;
function legacyRows(childId) {
  try { return JSON.parse(localStorage.getItem(legacyKey(childId))) || []; } catch { return []; }
}

async function remoteList(childId) {
  const c = await sb();
  return must(await c.from('artworks').select('id, title, thumb, duration_ms, updated_at')
    .eq('child_id', childId).order('updated_at', { ascending: false }).limit(40));
}

let flushing = null;
async function syncDrafts() {
  if (!isConfigured || !navigator.onLine) return;
  if (flushing) return flushing;
  flushing = (async () => {
    for (const row of await artStore.pending()) {
      try {
        await bounded(pushArtwork(row), 8000);
        artStore.markSynced(row);
      } catch { break; }
    }
  })().finally(() => { flushing = null; });
  return flushing;
}

export const artApi = {
  syncDrafts,
  stage: (p) => artStore.stage(p),
  async list(childId) {
    const local = [...legacyRows(childId), ...await artStore.list(childId)];
    let remote = [];
    if (isConfigured && navigator.onLine) {
      try { remote = await bounded(remoteList(childId), 1000); } catch { /* show device copies */ }
    }
    const rows = new Map(remote.map((r) => [r.id, r]));
    for (const r of local) {
      const old = rows.get(r.id);
      if (!old || r.updated_at >= old.updated_at) rows.set(r.id, r);
    }
    return [...rows.values()].sort((a, b) => String(b.updated_at).localeCompare(String(a.updated_at)))
      .map(({ doc, ...row }) => row);
  },
  async get(childId, id) {
    const local = await artStore.get(childId, id);
    if (local) return local;
    const legacy = legacyRows(childId).find((r) => r.id === id);
    if (legacy) return legacy;
    if (!isConfigured) throw new Error('Drawing not found.');
    return bounded((async () => {
      const c = await sb();
      return must(await c.from('artworks').select('id, title, doc, thumb, duration_ms, updated_at')
        .eq('child_id', childId).eq('id', id).single());
    })());
  },
  async save(p) {
    await artStore.put(p);
    if (isConfigured) void syncQueue().then(syncDrafts).catch(() => {});
    return { queued: isConfigured };
  },
  async remove(childId, id) {
    if (isConfigured) {
      const local = await artStore.get(childId, id);
      if (!local) {
        await bounded((async () => {
          const c = await sb();
          must(await c.from('artworks').delete().eq('child_id', childId).eq('id', id));
        })());
      } else if (navigator.onLine) {
        try {
          await bounded((async () => {
            const c = await sb();
            must(await c.from('artworks').delete().eq('child_id', childId).eq('id', id));
          })());
        } catch { throw new Error('Could not delete the cloud copy. Try again when connected.'); }
      } else {
        throw new Error('Connect to the internet to delete this synced drawing.');
      }
    }
    await artStore.remove(childId, id);
    const legacy = legacyRows(childId);
    if (legacy.some((r) => r.id === id)) {
      localStorage.setItem(legacyKey(childId), JSON.stringify(legacy.filter((r) => r.id !== id)));
    }
  },
};