/* What the page's outbox holds, read from where it keeps it (docs/plans/outbox-indexeddb-plan.md, slice 2): the
   IndexedDB database fv-outbox (entries in order, failed entries, and `version`, how many writes it has ever committed),
   the notes in localStorage (fv-oq-j:<id>), and the old localStorage values, which a page on IndexedDB never writes.
   Reading never makes the database: a page that has none answers with nothing. Tests only. */

export function outboxHeld(page) {
  return page.evaluate(
    () =>
      new Promise(resolve => {
        const notes = [];
        for (let i = 0; i < localStorage.length; i++) {
          const k = localStorage.key(i);
          if (k && k.indexOf('fv-oq-j:') === 0) notes.push(k.slice('fv-oq-j:'.length));
        }
        const old = localStorage.getItem('fv-sync-queue-v1');
        const out = { version: 0, entries: [], dead: [], notes, old: old && JSON.parse(old) };
        const req = indexedDB.open('fv-outbox', 1);
        req.onupgradeneeded = () => req.transaction.abort(); // none yet: leave it so
        req.onerror = () => resolve(out);
        req.onsuccess = () => {
          const db = req.result;
          const t = db.transaction(['q', 'dead', 'meta'], 'readonly');
          const q = t.objectStore('q').getAll();
          const d = t.objectStore('dead').getAll();
          const v = t.objectStore('meta').get('v');
          t.oncomplete = () => {
            out.entries = q.result.map(r => r.entry);
            out.dead = d.result.sort((x, y) => x.at - y.at).map(r => r.entry);
            out.version = v.result || 0;
            db.close();
            resolve(out);
          };
          t.onerror = t.onabort = () => (db.close(), resolve(out));
        };
      }),
  );
}

/* Nothing ever went through the outbox on this device: no write committed, none waiting, no note, no old value. */
export async function outboxNeverWritten(page) {
  const held = await outboxHeld(page);
  return held.version === 0 && !held.entries.length && !held.dead.length && !held.notes.length && held.old === null;
}
