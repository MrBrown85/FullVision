// Answers the app's requests from the local database as Supabase does: its sign-in, and its database functions and
// tables (PostgREST). The database is the real thing, so what it refuses is refused here in its own words: a wrong
// argument name, a wrong type, a rule on a table, a row that isn't this teacher's. Only the web server before it is made
// up, and only as far as the app uses it: anything else is an error that fails the test (`unknown`).
import { createHmac, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';
import { fileForTeacher, linkForTeacher, uploadFromTeacher } from './files.js';
import { ask, quoted, Refused } from './local-database.js';
import { TEACHER } from './where.js';

const HOUR = 3600;
const secret = randomBytes(32);
const tokens = new Map(); // refresh token -> user id

const part = value => Buffer.from(JSON.stringify(value)).toString('base64url');
const sign = text => createHmac('sha256', secret).update(text).digest('base64url');

function signedToken(id, email) {
  const now = Math.floor(Date.now() / 1000);
  const claims = { sub: id, role: 'authenticated', aud: 'authenticated', email, iat: now, exp: now + HOUR };
  const text = `${part({ alg: 'HS256', typ: 'JWT' })}.${part(claims)}`;
  return `${text}.${sign(text)}`;
}

/** Who sent it. The publishable key alone is a visitor. */
function claimsOf(headers, key) {
  const token = (headers['authorization'] ?? '').replace(/^Bearer /, '');
  if (!token || token === key) return { role: 'anon' };
  const [head, body, mark] = token.split('.');
  const due = Buffer.from(sign(`${head}.${body}`));
  const given = Buffer.from(mark ?? '');
  if (due.length !== given.length || !timingSafeEqual(due, given)) return null;
  const claims = JSON.parse(Buffer.from(body, 'base64url').toString());
  return claims.exp * 1000 > Date.now() ? claims : null;
}

const answer = (status, body) => ({ status, body });

const emailOf = id => ask(`select email from auth.users where id = ${quoted(id)}`);

const names = new Map(); // user id -> the name they chose here

const userOf = (id, email) => ({
  id,
  aud: 'authenticated',
  role: 'authenticated',
  email,
  email_confirmed_at: '2026-09-01T00:00:00Z',
  app_metadata: { provider: 'email', providers: ['email'] },
  user_metadata: { display_name: names.get(id) ?? (email === TEACHER ? 'Ms. Saves' : 'Ms. Other') },
  identities: [],
  created_at: '2026-09-01T00:00:00Z',
});

async function sessionFor(id) {
  const email = await emailOf(id);
  const refresh = randomUUID();
  tokens.set(refresh, id);
  return answer(200, {
    access_token: signedToken(id, email),
    token_type: 'bearer',
    expires_in: HOUR,
    expires_at: Math.floor(Date.now() / 1000) + HOUR,
    refresh_token: refresh,
    user: userOf(id, email),
  });
}

async function signIn(where, path, params, body, claims) {
  if (path === 'token' && params.get('grant_type') === 'password') {
    const id = await ask(`select id from auth.users where email = ${quoted(String(body.email))}`);
    if (!id || body.password !== where.password)
      return answer(400, { code: 400, error_code: 'invalid_credentials', msg: 'Invalid login credentials' });
    return sessionFor(id);
  }
  if (path === 'token' && params.get('grant_type') === 'refresh_token') {
    const id = tokens.get(body.refresh_token);
    return id ? sessionFor(id) : answer(400, { code: 400, error_code: 'refresh_token_not_found', msg: 'Not found' });
  }
  if (path === 'user' && claims?.sub && body.data?.display_name) names.set(claims.sub, body.data.display_name);
  if (path === 'user')
    return claims?.sub ? answer(200, userOf(claims.sub, claims.email)) : answer(401, { msg: 'Not signed in' });
  if (path === 'logout') return answer(204, null);
  return null;
}

/** PostgREST's status for what the database said. */
function statusOf(code, role) {
  if (/^PT\d{3}$/.test(code)) return Number(code.slice(2));
  if (code === '42501') return role === 'anon' ? 401 : 403;
  if (code === '23503' || code === '23505') return 409;
  if (code === '42883' || code === '42P01') return 404;
  return /^(08|53|40|57|XX)/.test(code) ? 500 : 400;
}

/** Runs one statement as the person asking, in a transaction of its own, as PostgREST does. */
async function as(claims, headers, statement) {
  const sent = JSON.stringify(headers);
  try {
    const out = await ask(`begin;
      select set_config('request.jwt.claims', ${quoted(JSON.stringify(claims))}, true) \\g /dev/null
      select set_config('request.headers', ${quoted(sent)}, true) \\g /dev/null
      set local statement_timeout = '8s';
      set local role ${claims.role};
      ${statement};
      commit;`);
    return answer(200, out === '' ? null : JSON.parse(out));
  } catch (error) {
    if (!(error instanceof Refused)) throw error;
    const { code, message, details, hint } = error;
    return answer(statusOf(code, claims.role), { code, message, details, hint });
  }
}

/** The database's own rule on a stored file, asked as the person. */
async function mayRead(claims, headers, bucket, path) {
  if (!claims) return false;
  const holds = `bucket_id = ${quoted(bucket)} and name = ${quoted(path)}`;
  const { status, body } = await as(claims, headers, `select count(*) from storage.objects where ${holds}`);
  return status === 200 && body === 1;
}

/** A teacher's own file, up or down, only as the database's own rule lets them. Null when it is neither. */
export async function moveFile(where, { headers, ...file }) {
  const claims = claimsOf(headers, where.key);
  const putRow = async row => claims !== null && (await as(claims, headers, `${row};\nselect 'true'`)).status === 200;
  const isAgain = headers['x-upsert'] === 'true';
  return (
    (await uploadFromTeacher({ ...file, isAgain }, putRow)) ??
    fileForTeacher(file, (bucket, path) => mayRead(claims, headers, bucket, path))
  );
}

let functions;
/** The functions the API offers: every one in public, with its arguments. */
const known = () =>
  (functions ??= ask(`
    select json_agg(json_build_object('name', p.proname, 'set', p.proretset, 'isVoid', p.prorettype = 'void'::regtype,
             'least', p.pronargs - p.pronargdefaults,
             'args', coalesce((select json_agg(json_build_object('name', p.proargnames[i], 'type', format_type(t, null)) order by i)
                                 from unnest(p.proargtypes) with ordinality x(t, i)), '[]'::json)))
      from pg_proc p where p.pronamespace = 'public'::regnamespace and p.prokind = 'f'`).then(JSON.parse));

async function call(name, body, claims, headers) {
  const given = Object.keys(body);
  const fits = ({ args, least, ...each }) =>
    each.name === name &&
    given.every(arg => args.some(own => own.name === arg)) &&
    args.slice(0, least).every(own => given.includes(own.name));
  const found = (await known()).filter(fits);
  if (found.length !== 1) {
    const message = `Could not find the function public.${name}(${given.sort().join(', ')}) in the schema cache`;
    return answer(404, { code: 'PGRST202', message, details: null, hint: null });
  }
  const [{ args, set, isVoid }] = found;
  const sent = args.filter(own => given.includes(own.name));
  const typed = sent.map(own => `"${own.name}" ${own.type}`).join(', ');
  const list = sent.map(own => `"${own.name}" := sent."${own.name}"`).join(', ');
  const from = sent.length ? ` from json_to_record(${quoted(JSON.stringify(body))}::json) as sent(${typed})` : '';
  const run = `public."${name}"(${list})`;
  if (isVoid) {
    const done = await as(claims, headers, `select ${run}${from} \\g /dev/null\nselect null`);
    return done.status === 200 ? answer(204, null) : done;
  }
  if (set) {
    const rows = sent.length ? `${from}, lateral ${run} as t` : ` from ${run} as t`;
    return as(claims, headers, `select coalesce(json_agg(t), '[]') ${rows}`);
  }
  return as(claims, headers, `select to_json(${run})${from}`);
}

const NAME = /^[a-z_][a-z0-9_]*$/;
const TESTS = { eq: '=', neq: '<>', gt: '>', gte: '>=', lt: '<', lte: '<=' };

/** One filter of a read: "course_id=eq.…". Null for one this doesn't know. */
function filterOf(column, value) {
  const [, test, rest] = /^(\w+)\.(.*)$/s.exec(value) ?? [];
  if (!NAME.test(column)) return null;
  if (test in TESTS) return `"${column}" ${TESTS[test]} ${quoted(rest)}`;
  if (test === 'is' && /^(null|true|false)$/.test(rest)) return `"${column}" is ${rest}`;
  if (test === 'in') return `"${column}"::text in (${rest.slice(1, -1).split(',').map(quoted).join(', ') || 'null'})`;
  return null;
}

/** A read of one table: the plain columns, filters and order the app and these tests ask for. */
async function read(table, params, claims, headers) {
  const { select = '*', order, limit, ...filters } = Object.fromEntries(params);
  const columns = select.split(',');
  const where = Object.entries(filters).map(([column, value]) => filterOf(column, value));
  const by = order ? /^(\w+)(?:\.(asc|desc))?$/.exec(order) : null;
  if (!NAME.test(table) || (order && !by) || where.includes(null)) return null;
  if (select !== '*' && !columns.every(column => NAME.test(column))) return null;
  const rows = `select ${select === '*' ? '*' : columns.map(column => `"${column}"`).join(', ')} from public."${table}"
    ${where.length ? `where ${where.join(' and ')}` : ''} ${by ? `order by "${by[1]}" ${by[2] ?? 'asc'}` : ''}
    ${limit ? `limit ${Number(limit)}` : ''}`;
  const found = await as(claims, headers, `select coalesce(json_agg(t), '[]') from (${rows}) t`);
  if (found.status !== 200 || !(headers['accept'] ?? '').includes('vnd.pgrst.object')) return found;
  if (found.body.length === 1) return answer(200, found.body[0]);
  const message = 'JSON object requested, multiple (or no) rows returned';
  return answer(406, {
    code: 'PGRST116',
    message,
    details: `The result contains ${found.body.length} rows`,
    hint: null,
  });
}

/** What Supabase would answer. `unknown` hears of a request this doesn't know, which a test must not pass on.
    @param {{ url: string, key: string, password: string }} where
    @param {{ method: string, url: string, headers: Record<string, string>, body: string | null }} request
    @param {(what: string) => void} unknown */
export async function answerFor(where, { method, url, headers, body }, unknown) {
  const { pathname, searchParams } = new URL(url);
  const [, service, , ...rest] = pathname.split('/');
  const claims = claimsOf(headers, where.key);
  if (service === 'storage') {
    const link = await linkForTeacher({ method, url, body }, (bucket, path) => mayRead(claims, headers, bucket, path));
    if (link) return answer(link.status, JSON.parse(link.body));
  }
  // The rest of Supabase has nothing here: other files, the edge functions. The app says so and goes on.
  if (service === 'storage' || service === 'functions') return answer(404, { message: 'Not here' });
  const sent = body ? JSON.parse(body) : {};
  let found = null;
  if (service === 'auth') found = await signIn(where, rest.join('/'), searchParams, sent, claims);
  else if (!claims) found = answer(401, { code: 'PGRST301', message: 'JWT expired', details: null, hint: null });
  else if (service === 'rest' && rest[0] === 'rpc' && method === 'POST')
    found = await call(rest[1], sent, claims, headers);
  else if (service === 'rest' && method === 'GET') found = await read(rest[0], searchParams, claims, headers);
  if (found) return found;
  unknown(`${method} ${pathname}${new URL(url).search}`);
  return answer(501, {
    message: 'The local stand-in for Supabase does not know this request (e2e-saves/local-api.js)',
  });
}
