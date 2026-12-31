// All that a browser holds for the page's address, as JSON (localStorage, and IndexedDB with its files), and the same put
// back. Both run in the page. A file's bytes are { $bytes: in base64 }.
export const readBrowser = async () => {
  const done = ask => new Promise((yes, no) => Object.assign(ask, { onsuccess: () => yes(ask.result), onerror: no }));
  const base64 = bytes => btoa(Array.from(new Uint8Array(bytes), byte => String.fromCharCode(byte)).join(''));
  const plain = async value => {
    if (value instanceof ArrayBuffer) return { $bytes: base64(value) };
    if (Array.isArray(value)) return Promise.all(value.map(plain));
    if (!value || typeof value !== 'object') return value;
    return Object.fromEntries(
      await Promise.all(Object.entries(value).map(async ([name, each]) => [name, await plain(each)])),
    );
  };
  const databases = {};
  for (const { name, version } of await indexedDB.databases()) {
    const database = await done(indexedDB.open(name));
    const stores = {};
    for (const each of database.objectStoreNames) {
      const store = database.transaction(each).objectStore(each);
      const { keyPath, autoIncrement } = store;
      const [keys, rows] = await Promise.all([done(store.getAllKeys()), done(store.getAll())]);
      const indexes = [...store.indexNames].map(index => {
        const { name, keyPath, unique, multiEntry } = store.index(index);
        return { name, keyPath, unique, multiEntry };
      });
      const kept = await plain(rows.map((row, i) => (keyPath ? [row] : [row, keys[i]])));
      stores[each] = { keyPath, autoIncrement, indexes, rows: kept };
    }
    database.close();
    databases[name] = { version, stores };
  }
  return { localStorage: { ...localStorage }, databases };
};

export const fillBrowser = async ({ localStorage: kept, databases }) => {
  const done = ask => new Promise((yes, no) => Object.assign(ask, { onsuccess: () => yes(ask.result), onerror: no }));
  const real = value => {
    if (!value || typeof value !== 'object') return value;
    if ('$bytes' in value) return Uint8Array.from(atob(value.$bytes), c => c.charCodeAt(0)).buffer;
    if (Array.isArray(value)) return value.map(real);
    return Object.fromEntries(Object.entries(value).map(([name, each]) => [name, real(each)]));
  };
  for (const [name, text] of Object.entries(kept)) localStorage.setItem(name, text);
  for (const [name, { version, stores }] of Object.entries(databases)) {
    const ask = indexedDB.open(name, version);
    ask.onupgradeneeded = () => {
      for (const [each, { keyPath, autoIncrement, indexes }] of Object.entries(stores)) {
        const store = ask.result.createObjectStore(each, { ...(keyPath && { keyPath }), autoIncrement });
        for (const { name, keyPath, ...how } of indexes) store.createIndex(name, keyPath, how);
      }
    };
    const database = await done(ask);
    for (const [each, { rows }] of Object.entries(stores))
      for (const row of rows)
        await done(
          database
            .transaction(each, 'readwrite')
            .objectStore(each)
            .put(...row.map(real)),
        );
    database.close();
  }
};
