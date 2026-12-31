// What the app gives the phone page's files, beside window.mjs's stand-ins: the Supabase client they ask for
// (shared/supabase.ts, getSupabase), standing in for the browser's supabase-js; the connection coming and going; and
// the curriculum bank.
//
// The client: Every request goes to the app (FullVisionHost.request), which adds the signed-in teacher's token, sends
// it and answers; the app keeps the session, so sign-in is the app's own screen and this only reads it.
//
// FullVisionHost, from the app:
//   request(json, done, file)
//                         json: { method, path, query, headers, body } → done(status, text). Status 0: no answer.
//                         file: the name of the app's file to send as the body (files.mjs), or null.
//   fetch(json, done, file)
//                         json: { url, method, headers, text } → done(status, name, size, type): the answer's body is
//                         one of the app's files. Only FullVision's own server, with no token but what `headers` has,
//                         or a file of the sample class (/assets/sample-…), which the app carries.
//   changed(from, to)     what the screens show has changed. When the server gave a new item its own id: from the local
//                         id, to the server's. Otherwise both are ''.
//   session()             the session as JSON text, { access_token, expires_at, user: { id, email } }, or null.
//   refresh(done)         a fresh session: done(json text or null).
//   signOut()             forget the session.
//   signInAgain(password, done)
//                         a new session for the same teacher, if the password is theirs.
//   changeAccount(json, done)
//                         json: { email }, { password, current_password } or { data: { display_name } }.
//                         Both: done(''), the session changed, or done(json): why not, { name, code } as supabase-js says it.
//   curriculum()          the curriculum bank (curriculum_by_course.json) as JSON text, read the first time it is
//                         asked for, as the web page fetches it.
const g = globalThis;
const host = () => g.FullVisionHost;

function send(req, file = null) {
  return new Promise(resolve => host().request(JSON.stringify(req), (status, text) => resolve({ status, text }), file));
}

/* An answer as supabase-js gives it: { data, error }. No answer at all is the browser's failed fetch, which the
   outbox reads as offline and keeps the save. */
function answer({ status, text }) {
  if (!status) return { data: null, error: { message: 'TypeError: Failed to fetch', status: 0 } };
  let body = null;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    body = text;
  }
  if (status >= 200 && status < 300) return { data: body, error: null, status };
  const e = body && typeof body === 'object' ? body : { message: String(body || 'Request failed') };
  return {
    data: null,
    error: {
      message: e.message || e.error || 'Request failed',
      code: e.code,
      details: e.details,
      hint: e.hint,
      status,
    },
    status,
  };
}

/* fetch, for the few files that ask for a picture or an edge function themselves. The bytes stay with the app. */
g.fetch = async (address, { method = 'GET', headers = {}, body } = {}) => {
  const isFile = body instanceof g.Blob;
  const json = JSON.stringify({ url: String(address), method, headers, text: isFile || body == null ? null : body });
  const [status, name, size, type] = await new Promise(resolve =>
    host().fetch(json, (...got) => resolve(got), isFile ? body.name() : null),
  );
  if (!status) throw new TypeError('Failed to fetch');
  const text = async () => {
    const words = host().files.text(name) || '';
    host().files.release(name);
    return words;
  };
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: { get: key => (String(key).toLowerCase() === 'content-type' ? type : null) },
    blob: async () => g.FullVisionTeacher.file(name, size, type),
    text,
    json: async () => JSON.parse(await text()),
  };
};

const run = (req, file) => send(req, file).then(answer);

/* from(table).select(columns).in(column, values): the only table reads the data layer makes (shared/data-rubrics.ts). */
function query(table, headers) {
  const filters = [];
  let columns = '*';
  const q = {
    select(cols) {
      columns = cols || '*';
      return q;
    },
    in(column, values) {
      filters.push([column, 'in.(' + values.map(v => JSON.stringify(String(v))).join(',') + ')']);
      return q;
    },
    eq(column, value) {
      filters.push([column, 'eq.' + value]);
      return q;
    },
    then(ok, bad) {
      const query = [['select', columns]].concat(filters);
      return run({ method: 'GET', path: '/rest/v1/' + table, query, headers }).then(ok, bad);
    },
  };
  return q;
}

function storage(bucket, headers) {
  const object = path => '/storage/v1/object/' + bucket + '/' + path;
  return {
    upload(path, body, opts) {
      const type = (opts && opts.contentType) || 'application/octet-stream';
      const h = Object.assign({}, headers, {
        'content-type': type,
        'x-upsert': opts && opts.upsert ? 'true' : 'false',
      });
      const file = new g.Blob([body], { type });
      return run({ method: 'POST', path: object(path), headers: h }, file.name()).then(r => {
        // Bytes JavaScript made were only with the app to be sent; a file of the app's own stays.
        if (file.held) host().files.release(file.name());
        return r.error ? r : { data: { path }, error: null };
      });
    },
    /** The new layer's files, which only a teacher of the class may have. The app keeps the bytes. */
    async download(path) {
      const get = async () => {
        const headers_ = {
          ...headers,
          apikey: g.__ENV.SUPABASE_KEY,
          authorization: 'Bearer ' + session()?.access_token,
        };
        return g.fetch(host().origin() + object(path), { headers: headers_ });
      };
      try {
        let answer = await get();
        // The token had run out.
        if (!answer.ok && (await new Promise(done => host().refresh(done)))) answer = await get();
        return answer.ok
          ? { data: await answer.blob(), error: null }
          : { data: null, error: { message: 'The file did not come', status: answer.status } };
      } catch (error) {
        return { data: null, error };
      }
    },
    createSignedUrl(path, expiresIn) {
      return run({
        method: 'POST',
        path: '/storage/v1/object/sign/' + bucket + '/' + path,
        headers,
        body: { expiresIn },
      }).then(r =>
        r.error ? r : { data: { signedUrl: host().origin() + '/storage/v1' + r.data.signedURL }, error: null },
      );
    },
    remove(paths) {
      return run({ method: 'DELETE', path: '/storage/v1/object/' + bucket, headers, body: { prefixes: paths } });
    },
  };
}

function session() {
  const text = host().session();
  return text ? JSON.parse(text) : null;
}

/* Who is signed in, where supabase-js would keep its session (sb-<project>-auth-token): the outbox reads it to send
   only this teacher's saves (shared/offline-queue.ts, currentOwner). Only the teacher's id is written; the token
   stays in the app's Keychain. */
const OWNER_KEY = 'sb-app-auth-token';
function noteOwner() {
  const s = host() && session();
  if (s && s.user) g.localStorage.setItem(OWNER_KEY, JSON.stringify({ user: { id: s.user.id } }));
  else g.localStorage.removeItem(OWNER_KEY);
}
noteOwner();

const authListeners = new Set();
/** The app calls this when the session changes: signed in, refreshed or signed out. */
g.FullVisionTeacher = Object.assign(g.FullVisionTeacher || {}, {
  sessionChanged(event) {
    noteOwner();
    const now = session();
    authListeners.forEach(fn => fn(event, now));
  },
  /** The phone's connection came or went: what the browser says with navigator.onLine and its online event, on which
      a sync paused because the server couldn't be reached tries again (shared/data.ts, _revalidateActiveClass). */
  setOnline(online) {
    g.navigator.onLine = !!online;
    g.dispatchEvent(new g.Event(online ? 'online' : 'offline'));
  },
});

const notHere = () =>
  Promise.resolve({ data: null, error: { message: "The app signs in on its own screen, not the web page's." } });

/* What the app asks Supabase Auth itself (Account.swift). */
const askAuth = ask =>
  new Promise(resolve =>
    ask(problem => {
      const now = session();
      resolve({ data: { session: now, user: now?.user ?? null }, error: problem ? JSON.parse(problem) : null });
    }),
  );

function createClient(url, key, options) {
  const headers = (options && options.global && options.global.headers) || {};
  return {
    rpc: (name, args) => run({ method: 'POST', path: '/rest/v1/rpc/' + name, headers, body: args || {} }),
    from: table => query(table, headers),
    storage: { from: bucket => storage(bucket, headers) },
    channel() {
      // No realtime on the phone (it holds no line open): the app reads a class again when it opens and when the teacher pulls to refresh.
      const ch = { on: () => ch, subscribe: () => ch, unsubscribe: () => Promise.resolve('ok') };
      return ch;
    },
    removeChannel: () => Promise.resolve('ok'),
    auth: {
      getSession: () => Promise.resolve({ data: { session: session() }, error: null }),
      getUser: () => {
        const s = session();
        return Promise.resolve(
          s
            ? { data: { user: s.user }, error: null }
            : { data: { user: null }, error: { message: 'Auth session missing!' } },
        );
      },
      refreshSession: () =>
        new Promise(resolve =>
          host().refresh(text => {
            const s = text ? JSON.parse(text) : null;
            resolve(
              s
                ? { data: { session: s, user: s.user }, error: null }
                : { data: { session: null }, error: { message: 'Refresh failed' } },
            );
          }),
        ),
      onAuthStateChange(fn) {
        authListeners.add(fn);
        return { data: { subscription: { unsubscribe: () => authListeners.delete(fn) } } };
      },
      signOut: () => {
        host().signOut();
        return Promise.resolve({ error: null });
      },
      // The app knows who is signed in, so this can't put another teacher in their place.
      signInWithPassword: ({ password }) => askAuth(done => host().signInAgain(password, done)),
      signInWithOAuth: notHere,
      signUp: notHere,
      resend: notHere,
      updateUser: change => askAuth(done => host().changeAccount(JSON.stringify(change), done)),
    },
  };
}

g.supabase = { ...g.supabase, createClient };

// The bank, as shared/data-curriculum-index.ts looks for it first (window._CURRICULUM_DATA), read only when asked.
let bank;
Object.defineProperty(g, '_CURRICULUM_DATA', {
  configurable: true,
  get: () => (bank = bank || (host() && host().curriculum ? JSON.parse(host().curriculum()) : undefined)),
  set: value => (bank = value),
});
