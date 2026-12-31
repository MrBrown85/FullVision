/** What the app before Dec 29 2026 left in this browser: its database `name`, with these stores and rows in it. */
export function leftBehind(databases, name, stores) {
  return new Promise(resolve => {
    const request = databases.open(name, 1);
    request.onupgradeneeded = () => {
      for (const [store, { rows, ...how }] of Object.entries(stores)) request.result.createObjectStore(store, how);
    };
    request.onsuccess = () => {
      const work = request.result.transaction(Object.keys(stores), 'readwrite');
      for (const [store, { rows }] of Object.entries(stores)) rows.forEach(row => work.objectStore(store).add(row));
      work.oncomplete = () => resolve(request.result.close());
    };
  });
}

/** Its outbox: what waited, and what the server had turned down. */
export const outboxLeft = (databases, waiting, refused) =>
  leftBehind(databases, 'fv-outbox', {
    q: { keyPath: 'seq', autoIncrement: true, rows: waiting.map(entry => ({ id: entry.id, entry })) },
    dead: { keyPath: 'id', rows: refused.map((entry, at) => ({ id: entry.id, at, entry })) },
    meta: { rows: [] },
  });
