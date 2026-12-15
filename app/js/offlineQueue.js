// Tiny IndexedDB queue: results that couldn't be sent wait here and sync when back online.
const DB = 'aaki', STORE = 'queue';

function open() {
  return new Promise((res, rej) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE, { keyPath: 'id', autoIncrement: true });
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}
async function tx(mode, fn) {
  const db = await open();
  return new Promise((res, rej) => {
    const t = db.transaction(STORE, mode);
    const out = fn(t.objectStore(STORE));
    t.oncomplete = () => { db.close(); res(out.result); };
    t.onerror = () => rej(t.error);
    t.onabort = () => rej(t.error);
  });
}
export const enqueue = (item) => tx('readwrite', (s) => s.add({ ...item, tries: 0, at: Date.now() }));
export const allQueued = () => tx('readonly', (s) => s.getAll());
const remove = (id) => tx('readwrite', (s) => s.delete(id));
const update = (item) => tx('readwrite', (s) => s.put(item));

let draining = false;
export async function drain(handler) {
  if (draining) return 0;
  draining = true;
  let sent = 0;
  try {
    for (const item of await allQueued()) {
      try { await handler(item); await remove(item.id); sent++; }
      catch {
        item.tries = (item.tries || 0) + 1;
        if (item.tries >= 10) await remove(item.id); else await update(item);
        break;                                   // stop at the first failure, retry later
      }
    }
  } finally { draining = false; }
  return sent;
}
