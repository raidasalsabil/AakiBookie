// Device drafts remain available even if IndexedDB is blocked or stalled.
const DB = 'aakibookie-art';
const STORE = 'drawings';
const PREFIX = 'aaki.art.draft.';
const drafts = new Map();
const synced = new Map();
const SYNC_PREFIX = 'aaki.art.synced.';
const key = (childId, id) => PREFIX + encodeURIComponent(childId) + '.' + encodeURIComponent(id);
let opening;

function deadline(promise, ms = 1200) {
  let timer;
  return Promise.race([promise, new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error('Device storage timed out.')), ms);
  })]).finally(() => clearTimeout(timer));
}

function openStore() {
  if (!opening) {
    opening = new Promise((resolve, reject) => {
      const request = indexedDB.open(DB, 1);
      request.onupgradeneeded = () => {
        const store = request.result.createObjectStore(STORE, { keyPath: ['childId', 'id'] });
        store.createIndex('childId', 'childId');
      };
      request.onsuccess = () => {
        const db = request.result;
        db.onversionchange = () => { db.close(); opening = null; };
        resolve(db);
      };
      request.onerror = () => reject(request.error);
      request.onblocked = () => reject(new Error('Device storage is blocked.'));
    }).catch((e) => { opening = null; throw e; });
  }
  return opening;
}

async function transaction(mode, action) {
  const db = await openStore();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, mode);
    const request = action(tx.objectStore(STORE));
    tx.oncomplete = () => resolve(request.result);
    tx.onerror = tx.onabort = () => reject(tx.error || new Error('Device storage failed.'));
  });
}

function stage(p) {
  const row = { ...p, updated_at: new Date().toISOString(), duration_ms: p.durationMs };
  const k = key(p.childId, p.id);
  drafts.set(k, row);
  try { localStorage.setItem(k, JSON.stringify(row)); return true; } catch { return false; }
}

function readDrafts(childId) {
  const rows = new Map();
  const prefix = PREFIX + encodeURIComponent(childId) + '.';
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k?.startsWith(prefix)) {
        try { const row = JSON.parse(localStorage.getItem(k)); if (row) rows.set(row.id, row); } catch {}
      }
    }
  } catch {}
  for (const [k, row] of drafts) if (k.startsWith(prefix)) rows.set(row.id, row);
  return [...rows.values()];
}

export const artStore = {
  stage,
  async pending() {
    let stored = [];
    try { stored = await deadline(transaction('readonly', (s) => s.getAll())); } catch {}
    const rows = new Map(stored.map((r) => [key(r.childId, r.id), r]));
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k?.startsWith(PREFIX)) {
          const r = JSON.parse(localStorage.getItem(k));
          if (r && (!rows.has(k) || r.updated_at >= rows.get(k).updated_at)) rows.set(k, r);
        }
      }
    } catch {}
    for (const [k, r] of drafts) if (!rows.has(k) || r.updated_at >= rows.get(k).updated_at) rows.set(k, r);
    return [...rows.entries()].filter(([k, r]) => {
      let stamp = synced.get(k);
      try { stamp = localStorage.getItem(SYNC_PREFIX + k) || stamp; } catch {}
      return stamp !== r.updated_at;
    }).map(([, r]) => r);
  },
  markSynced(row) {
    const k = key(row.childId, row.id);
    synced.set(k, row.updated_at);
    try { localStorage.setItem(SYNC_PREFIX + k, row.updated_at); } catch {}
  },
  async put(p) {
    const durable = stage(p);
    try {
      const row = drafts.get(key(p.childId, p.id));
      await deadline(transaction('readwrite', (s) => s.put(row)));
    } catch (e) {
      if (!durable) throw e;
    }
  },
  async list(childId) {
    let stored = [];
    try { stored = await deadline(transaction('readonly', (s) => s.index('childId').getAll(childId))); } catch {}
    const rows = new Map(stored.map((r) => [r.id, r]));
    for (const r of readDrafts(childId)) if (!rows.has(r.id) || r.updated_at >= rows.get(r.id).updated_at) rows.set(r.id, r);
    return [...rows.values()];
  },
  async get(childId, id) {
    const draft = readDrafts(childId).find((r) => r.id === id);
    if (draft) return draft;
    try { return await deadline(transaction('readonly', (s) => s.get([childId, id]))); } catch { return undefined; }
  },
  async remove(childId, id) {
    try { await deadline(transaction('readwrite', (s) => s.delete([childId, id]))); } catch {}
    const k = key(childId, id);
    drafts.delete(k);
    synced.delete(k);
    try { localStorage.removeItem(k); localStorage.removeItem(SYNC_PREFIX + k); } catch {}
  },
};