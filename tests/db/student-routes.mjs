/*
 * The student page's routes, run through the student-submit edge function's
 * own handler against the rebuilt database, as its login fv_student_submit.
 * See docs/database-rebuild.md, "The student routes".
 *
 * Dec 10 2026: students could not hand in revisions or typed work, because
 * fv_student_submit had no EXECUTE on four functions it calls. The security
 * rule tests could not see it: the rebuilt database had no such login. Here
 * it has both logins, with exactly the grants the migrations gave them
 * (tests/db/login-grants.mjs), and:
 *
 *   1. Least privilege. Neither login may read or write an app table or run
 *      a teacher's function; fv_student_submit may run exactly the
 *      student_submit functions the edge function calls, and no other.
 *   2. Journeys. The teacher-cards handler issues two students their cards
 *      (as fv_teacher_cards), and the student-submit handler
 *      (supabase/functions/student-submit/handler.ts) runs the student's
 *      routes: sign in with the card, read the page, send work, unsend,
 *      replace, revise, write and send the Word file, hand in a .doc, reflect
 *      and reply, take a quiz and send a fix, answer a questionnaire, read
 *      bulletins and handouts, work in a group, record and send a link, save
 *      a take; and the teacher's Word file and Sweep. Its database calls go
 *      to the rebuilt database as fv_student_submit, statement for
 *      statement: what the handler sends is what runs, with the session
 *      token hashed and the address keyed as the function makes them.
 *      Storage is a stand-in in memory. Each step must succeed, and the
 *      teacher's side must read back what it wrote.
 *   3. Coverage. Every student_submit.<fn>( in supabase/functions/
 *      student-submit/*.ts must be called by a journey or named in
 *      NOT_COVERED below with the reason. A new route needs a test.
 *
 * Run by tests/db/run.mjs after the security rule tests. To run it alone
 * against a database the rule tests left behind (KEEP_DB=1):
 *   DATABASE_URL=postgresql://postgres@127.0.0.1:5432/<kept db> node tests/db/student-routes.mjs
 */
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { testLeftOut } from './left-out-routes.mjs';
import { loginGrantsSql } from './login-grants.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '..', '..');
const fnDir = join(root, 'supabase', 'functions');
export const TEACHER_A = '00000000-0000-4000-8000-00000000000a';

/* student_submit functions the edge function calls that no journey runs, and why. Keep it short: a route that can
   be run here should be. */
export const NOT_COVERED = {};

/* ---------- talking to the database ---------- */

const tmp = mkdtempSync(join(tmpdir(), 'fv-routes-'));
let step = 0;
function psql(url, sql) {
  const file = join(tmp, `q${++step}.sql`);
  writeFileSync(file, sql);
  try {
    return execFileSync(
      process.env.PSQL || 'psql',
      [url, '-X', '-q', '-A', '-t', '-v', 'ON_ERROR_STOP=1', '-f', file],
      { encoding: 'utf-8', maxBuffer: 64 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'] },
    );
  } catch (e) {
    const err = new Error(String(e.stderr || e.message).trim());
    err.psql = true;
    throw err;
  }
}
const lastJson = out => {
  const lines = out.trim().split('\n');
  return JSON.parse(lines[lines.length - 1]);
};
const lit = v => (v === null || v === undefined ? 'null' : `'${String(v).replace(/'/g, "''")}'`);

/* One statement as an edge function's login runs it: SET ROLE to the login, the statement prepared with its
   parameters as text, as postgres.js sends them, and its one column r back as JSON. */
function asLogin(url, login, sql, params) {
  const out = psql(
    url,
    `set role ${login};\nprepare q as select to_jsonb(t.r)::text from (${sql}) t;\n` +
      `execute q${params.length ? `(${params.map(lit).join(', ')})` : ''};\n`,
  );
  return JSON.parse(out.trim());
}

/* ---------- Storage, in memory ---------- */

/* A stand-in for the Storage service: the bytes in memory, and each object's row in storage.objects (bucket,
   name, size and type), which the database's functions read to see that a file is there. `row` runs SQL as
   postgres, as Storage's own service writes that table. */
const MIME = {
  jpg: 'image/jpeg',
  webp: 'image/webp',
  pdf: 'application/pdf',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
};
function fakeStore(row) {
  const objects = new Map();
  const key = (bucket, path) => `${bucket || 'student-photos'}|${path}`;
  const write = (bucket, path, bytes, mime) => {
    bucket = bucket || 'student-photos';
    objects.set(key(bucket, path), bytes);
    row(
      `insert into storage.buckets (id, name) values (${lit(bucket)}, ${lit(bucket)}) on conflict do nothing;
       delete from storage.objects where bucket_id = ${lit(bucket)} and name = ${lit(path)};
       insert into storage.objects (bucket_id, name, metadata)
       values (${lit(bucket)}, ${lit(path)}, jsonb_build_object('size', ${bytes.length}, 'mimetype',
               ${lit(mime || MIME[path.split('.').pop()] || 'audio/webm')}));`,
    );
  };
  return {
    objects,
    // What the phone does with an upload link: puts the bytes at the path it names.
    put(url, bytes, mime) {
      const m = /^https:\/\/store\.test\/upload\/([^/]+)\/(.+)$/.exec(url);
      if (!m) throw new Error(`not an upload link: ${url}`);
      write(m[1], m[2], bytes, mime);
    },
    store: {
      signUpload: async (path, bucket) => `https://store.test/upload/${bucket || 'student-photos'}/${path}`,
      signDownloads: async (paths, seconds, bucket) =>
        Object.fromEntries(paths.map(p => [p, `https://store.test/get/${bucket || 'student-photos'}/${p}`])),
      read: async (path, max, bucket, head) => {
        const b = objects.get(key(bucket, path));
        if (!b) return 'missing';
        if (head) return { bytes: b.slice(0, max) };
        return b.length > max ? 'too_large' : { bytes: b };
      },
      overwrite: async (path, bytes) => write(null, path, bytes),
      remove: async (paths, bucket) => {
        for (const p of paths) objects.delete(key(bucket, p));
        row(
          `delete from storage.objects where bucket_id = ${lit(bucket || 'student-photos')}
             and name = any (array[${paths.map(lit).join(', ')}]::text[]);`,
        );
      },
    },
  };
}

/* A WAV file of silence, `ms` long: the smallest audio the server's check (_shared/audio-check.ts) takes. */
function wavFile(ms) {
  const rate = 8000;
  const n = Math.round((rate * ms) / 1000);
  const b = Buffer.alloc(44 + n);
  b.write('RIFF', 0);
  b.writeUInt32LE(36 + n, 4);
  b.write('WAVEfmt ', 8);
  b.writeUInt32LE(16, 16);
  b.writeUInt16LE(1, 20); // PCM
  b.writeUInt16LE(1, 22); // one channel
  b.writeUInt32LE(rate, 24);
  b.writeUInt32LE(rate, 28);
  b.writeUInt16LE(1, 32);
  b.writeUInt16LE(8, 34);
  b.write('data', 36);
  b.writeUInt32LE(n, 40);
  b.fill(128, 44);
  return new Uint8Array(b);
}

/* The student_submit functions an edge function's code names. */
function calledIn(fn) {
  const names = new Set();
  for (const f of readdirSync(join(fnDir, fn)).filter(f => f.endsWith('.ts')))
    for (const m of readFileSync(join(fnDir, fn, f), 'utf-8').matchAll(/student_submit\.(\w+)\(/g)) names.add(m[1]);
  return names;
}

/* Least privilege, read from the catalogs: each login signs in, is no superuser, inherits nothing and belongs to
   no role; it may use the schema student_submit and no other app schema, create nothing, read or write no table,
   view or sequence, run no function in public or fv_private (a teacher's), and run exactly the student_submit
   functions its edge function calls. */
function leastPrivilege(url, named, fail, say) {
  const LOGINS = Object.keys(named);
  const got = lastJson(
    psql(
      url,
      `select jsonb_object_agg(l, jsonb_build_object(
         'role', (select jsonb_build_object('login', rolcanlogin, 'super', rolsuper, 'inherit', rolinherit,
                                            'createrole', rolcreaterole, 'createdb', rolcreatedb, 'bypassrls', rolbypassrls)
                    from pg_roles where rolname = l),
         'member_of', (select coalesce(jsonb_agg(r.rolname), '[]') from pg_auth_members m
                         join pg_roles r on r.oid = m.roleid join pg_roles u on u.oid = m.member where u.rolname = l),
         'schemas', (select coalesce(jsonb_agg(s || case when has_schema_privilege(l, s, 'create') then ' (create)' else '' end), '[]')
                       from unnest(array['public', 'student_submit', 'fv_private', 'storage', 'auth']) s
                      where has_schema_privilege(l, s, 'usage') or has_schema_privilege(l, s, 'create')),
         'tables', (select coalesce(jsonb_agg(c.oid::regclass::text order by 1), '[]') from pg_class c
                      join pg_namespace n on n.oid = c.relnamespace
                     where n.nspname in ('public', 'student_submit', 'fv_private', 'storage', 'auth')
                       and (c.relkind in ('r', 'p', 'v', 'm', 'f')
                              and has_table_privilege(l, c.oid, 'select, insert, update, delete, truncate, references, trigger')
                            or c.relkind = 'S' and has_sequence_privilege(l, c.oid, 'usage, select, update'))),
         'teacher_functions', (select coalesce(jsonb_agg(p.oid::regprocedure::text order by 1), '[]') from pg_proc p
                                 join pg_namespace n on n.oid = p.pronamespace
                                where n.nspname in ('public', 'fv_private') and has_function_privilege(l, p.oid, 'execute')),
         'student_functions', (select coalesce(jsonb_agg(distinct p.proname), '[]') from pg_proc p
                                 where p.pronamespace = 'student_submit'::regnamespace and has_function_privilege(l, p.oid, 'execute'))))::text
         from unnest(array[${LOGINS.map(lit).join(', ')}]) l`,
    ),
  );
  for (const l of LOGINS) {
    const g = got[l];
    const r = g.role;
    if (!r.login || r.super || r.inherit || r.createrole || r.createdb || r.bypassrls)
      fail('least privilege', `${l} is not a plain login: ${JSON.stringify(r)}`);
    if (g.member_of.length) fail('least privilege', `${l} is a member of ${g.member_of.join(', ')}`);
    if (JSON.stringify(g.schemas) !== '["student_submit"]')
      fail('least privilege', `${l} may use ${g.schemas.join(', ')}; it needs only student_submit, and no create`);
    for (const t of g.tables) fail('least privilege', `${l} may read or write ${t} directly`);
    for (const f of g.teacher_functions) fail('least privilege', `${l} may run ${f}, which is not its edge function's`);
    for (const f of g.student_functions.filter(f => !named[l].has(f)))
      fail('least privilege', `${l} may run student_submit.${f}, which its edge function never calls`);
    for (const f of [...named[l]].filter(f => !g.student_functions.includes(f)).sort())
      fail(
        'least privilege',
        `${l} may not run student_submit.${f}, which its edge function calls: a migration must grant it ` +
          `(docs/migrations.md)`,
      );
  }
  say(
    `  Least privilege: each login may use only the schema student_submit, may read or write no table and run no ` +
      `teacher's function, and may run exactly the student_submit functions its edge function calls ` +
      `(${LOGINS.map(l => `${l} ${got[l].student_functions.length}`).join(', ')}).`,
  );
}

/* ---------- the run ---------- */

export async function testStudentRoutes(url, { fail, say }) {
  const started = Date.now();
  const calls = new Map(); // function name -> { runs, errors: [] }
  const dbErrors = [];
  const called = (sql, error) => {
    const fn = /student_submit\.(\w+)\(/.exec(sql);
    if (error) dbErrors.push(`${fn ? `student_submit.${fn[1]}` : `"${sql}"`}: ${error}`);
    for (const m of sql.matchAll(/student_submit\.(\w+)\(/g)) {
      const c = calls.get(m[1]) || { runs: 0, errors: [] };
      c.runs++;
      if (error) c.errors.push(error);
      calls.set(m[1], c);
    }
  };
  const viaLogin = login => async (sql, params) => {
    try {
      const r = asLogin(url, login, sql, params);
      called(sql, null);
      return r;
    } catch (e) {
      const msg =
        String(e.message)
          .split('\n')
          .find(l => /ERROR:/.test(l)) || String(e.message);
      called(sql, msg.replace(/^.*ERROR:\s*/, ''));
      throw e;
    }
  };

  // 1. The logins, with what the migrations gave them, and no more than each needs.
  const grants = lastJson(psql(url, loginGrantsSql(join(root, 'migrations'))));
  say(
    `Student routes: made fv_student_submit and fv_teacher_cards with the grants the migrations give them ` +
      `(${grants.granted.fv_student_submit} and ${grants.granted.fv_teacher_cards} functions; ` +
      `${grants.gone.length} granted on functions since dropped).`,
  );
  const named = {
    fv_student_submit: calledIn('student-submit'),
    fv_teacher_cards: calledIn('teacher-cards'),
  };
  leastPrivilege(url, named, fail, say);

  /* ---------- the handlers ---------- */
  // Node's notes that a .ts file is read as a module with its types stripped; any other warning is still shown.
  const typesNote = w =>
    w.code === 'MODULE_TYPELESS_PACKAGE_JSON' || (w.name === 'ExperimentalWarning' && /type strip/i.test(w.message));
  process.removeAllListeners('warning');
  process.on('warning', w => typesNote(w) || console.warn(w));
  const { readCardKey } = await import(pathToFileURL(join(fnDir, '_shared', 'card-key.ts')).href);
  const student = await import(pathToFileURL(join(fnDir, 'student-submit', 'handler.ts')).href);
  const teacher = await import(pathToFileURL(join(fnDir, 'teacher-cards', 'handler.ts')).href);
  const hex = [...crypto.getRandomValues(new Uint8Array(32))].map(b => b.toString(16).padStart(2, '0')).join('');
  const cardKey = await readCardKey(hex);
  psql(url, `update student_submit.card_key set key_id = ${lit(cardKey.id)};`);

  const files = fakeStore(text => psql(url, text));
  const quiet = () => {}; // the handlers' log lines: nothing in them is checked here
  const callStudent = viaLogin('fv_student_submit');
  const handleStudent = student.makeHandler({
    region: 'ca-central-1',
    ipKey: 'route-test-ip-key',
    cardKey,
    store: files.store,
    whoIs: async () => TEACHER_A,
    sweepSecret: null,
    log: quiet,
    db: { call: callStudent },
  });
  const callCards = viaLogin('fv_teacher_cards');
  const handleCards = teacher.makeHandler({
    region: 'ca-central-1',
    cardKey,
    whoIs: async () => TEACHER_A,
    log: quiet,
    db: {
      // teacher-cards/index.ts's one statement, with the items as postgres.js sends sql.json().
      issue: (t, c, items, keyId, req) =>
        callCards('select student_submit.issue_cards($1::uuid, $2::uuid, $3::jsonb, $4::text, $5::uuid) as r', [
          t,
          c,
          JSON.stringify(items),
          keyId,
          req,
        ]),
    },
  });

  let n = 0;
  const post = async (handle, body, headers = {}) => {
    // Each request from its own address, so the per-address limits are never what a step meets.
    const ip = `198.51.100.${(n++ % 250) + 1}`;
    const res = await handle(
      new Request('https://x.supabase.co/functions/v1/route-test', {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'cf-connecting-ip': ip, ...headers },
        body: JSON.stringify(body),
      }),
    );
    return { status: res.status, body: await res.json() };
  };
  const steps = [];
  let refused = 0;
  /* One route, which must answer ok. On a failure the database's own error, if one came, is in the message. */
  const route = async (what, body) => {
    const before = dbErrors.length;
    const r = await post(handleStudent, body);
    const fresh = dbErrors.slice(before);
    steps.push(what);
    if (r.status !== 200 || r.body.ok !== true) {
      refused++;
      fail(
        'student routes',
        `${what} (route ${body.route}) answered ${r.status} ${JSON.stringify(r.body)}` +
          (fresh.length ? `; the database said: ${fresh.join('; ')}` : ''),
      );
    }
    return r.body;
  };
  /* What the teacher's side reads back: `read` answers something truthy (returned) when it holds. */
  const check = (what, read) => {
    let got;
    try {
      got = read();
    } catch (e) {
      got = null;
      fail('student routes', `${what}: the teacher's read failed: ${String(e.message).split('\n')[0]}`);
      return null;
    }
    if (!got) fail('student routes', `${what}: not so`);
    return got;
  };
  const sql = text => lastJson(psql(url, text));
  /* A teacher's read, as teacher A signed in: what the app's own screens would show. */
  const asTeacher = expr =>
    lastJson(
      psql(
        url,
        `begin;\nset local role authenticated;\n` +
          `set local request.jwt.claims = '{"sub":"${TEACHER_A}","role":"authenticated"}';\n` +
          `select to_jsonb(${expr})::text;\ncommit;\n`,
      ),
    );

  // 2. The class.
  psql(url, readFileSync(join(here, 'student-routes.sql'), 'utf-8'));
  const ids = sql(`select rls_test.seed_student_page('${TEACHER_A}')::text`);

  // Cards, as the teacher's Make Cards button asks for them.
  const made = await post(
    handleCards,
    {
      course_id: ids.course,
      request_id: crypto.randomUUID(),
      items: [
        { enrollment_id: ids.e1, replaces: null },
        { enrollment_id: ids.e2, replaces: null },
      ],
    },
    { authorization: 'Bearer ' + 'teacher-a-sign-in-token-0123456789' },
  );
  const codes = Object.fromEntries((made.body.results || []).map(r => [r.enrollment_id, r.code]));
  if (made.status !== 200 || !codes[ids.e1] || !codes[ids.e2])
    fail('student routes', `teacher-cards made no cards: ${made.status} ${JSON.stringify(made.body)}`);

  /* ---------- journeys ---------- */
  const S1 = { e: ids.e1, code: codes[ids.e1], birthday: '2011-02-03' };
  const S2 = { e: ids.e2, code: codes[ids.e2], birthday: '2011-04-05' };
  for (const s of [S1, S2]) {
    await route('a card scanned', { route: 'card', code: s.code });
    const v = await route('the card verified with a birthday', { route: 'verify', code: s.code, birthday: s.birthday });
    s.session = v.session_token;
  }
  const me = { session: S1.session, enrollment_id: S1.e };
  await route('the page read', { route: 'page', ...me });
  await route('what the page shows about sending read', { route: 'work', ...me });

  // Send Work: start, the phone's uploads, finish; Unsend; send again and Replace.
  const jpeg = name => new Uint8Array(readFileSync(join(root, 'assets', 'sample-work', name)));
  const PAGE = jpeg('cell-lab-cece-1.jpg');
  const THUMB = jpeg('cell-lab-cece-1-thumb.jpg');
  const page = { width: 800, height: 1000, bytes: PAGE.length, thumb_bytes: THUMB.length, from: 'photo' };
  const send = async (what, start, finish, extra) => {
    const s = await route(`${what}: started`, {
      route: start,
      ...me,
      request_id: crypto.randomUUID(),
      pages: [page],
      ...extra,
    });
    if (!s.ok) return s;
    for (const f of s.files || []) {
      files.put(f.upload_url, PAGE);
      files.put(f.thumb_upload_url, THUMB);
    }
    return route(`${what}: finished`, {
      route: finish,
      ...me,
      submission_id: s.submission_id,
      files: (s.files || []).map(f => f.file_id),
    });
  };
  const photo = { assessment_id: ids.a_photo };
  await send('Send Work', 'send-start', 'send-finish', { ...photo, note: 'My lab' });
  await route('the sent pages linked', { route: 'file-links', ...me, ...photo });
  await route('Unsend', { route: 'unsend', ...me, ...photo });
  await send('Send Work again', 'send-start', 'send-finish', photo);
  await send('Replace', 'replace', 'send-finish', photo);
  await route("the group's pages linked", { route: 'group-links', ...me, ...photo });
  const submissions = () => asTeacher(`public.list_course_submissions('${ids.course}')`).submissions;
  const sentTo = a =>
    submissions().filter(x => x.assessment_id === a && x.enrollment_id === S1.e && x.state === 'sent');
  check('the teacher sees the replaced work, one page, sent by the student', () => {
    const s = sentTo(ids.a_photo);
    return s.length === 1 && s[0].sent_by === 'student' && s[0].files.length === 1 && s[0];
  });

  // A revision: the teacher asks for one; the student sends, unsends and sends it again.
  asTeacher(
    `public.return_for_revision('${ids.a_photo}', '${S1.e}', '{"what_to_fix": "Label the diagram"}', gen_random_uuid())`,
  );
  await route('the revision request read', { route: 'feedback', ...me });
  await send('Send My Revision', 'revise-start', 'revise-finish', { ...photo, note: 'Labelled' });
  await route('the revision unsent', { route: 'revise-unsend', ...me, ...photo });
  await send('Send My Revision again', 'revise-start', 'revise-finish', photo);
  check('the teacher sees the revision, version 2', () => sentTo(ids.a_photo).some(x => x.version === 2));

  // Write Your Work: read, save a draft, send the writing alone.
  const write = { assessment_id: ids.a_write };
  const body = { v: 1, blocks: [{ t: 'p', c: [{ x: 'My essay begins here.' }] }] };
  await route('the writing read', { route: 'writing', ...me, ...write });
  const saved = await route('the draft saved', { route: 'writing-save', ...me, ...write, body, base_rev: 0 });
  const handedIn = await route('the writing handed in', {
    route: 'writing-send',
    ...me,
    ...write,
    intent: 'new',
    pages: [],
    draft_rev: saved.rev,
    request_id: crypto.randomUUID(),
  });
  check('the teacher reads the writing the student sent', () => {
    const w = asTeacher(`public.get_submission_writing('${handedIn.submission_id}')`);
    return JSON.stringify(w).includes('My essay begins here.') && w;
  });

  // Feedback: the returned piece, its marks, a reflection, the teacher's answer, the student's reply.
  const graded = { assessment_id: ids.a_graded };
  await route('the marks on a piece read', { route: 'markup', ...me, ...graded });
  await route('a reflection sent', {
    route: 'reflect',
    ...me,
    ...graded,
    reflection: { makes_sense: 'not_sure', question: 'Why an 8?' },
  });
  const reflection = () =>
    asTeacher(`public.list_course_feedback('${ids.course}')`).reflections.find(r => r.assessment_id === ids.a_graded);
  const asked = check('the teacher sees the reflection', () => reflection()?.question === 'Why an 8?' && reflection());
  asTeacher(`public.answer_reflection('${asked?.id}', 'Add a conclusion next time.', gen_random_uuid())`);
  await route('the answer marked seen', { route: 'answer-seen', ...me, assessment_ids: [ids.a_graded] });
  await route('a reply sent', { route: 'reply', ...me, ...graded, reply: { sense_now: 'yes', plan: 'Add one' } });
  check('the teacher sees the reply', () => JSON.stringify(reflection()).includes('Add one'));
  await route('the pieces marked opened', { route: 'seen', ...me, assessment_ids: [ids.a_graded] });

  // Take Back (2026121701, 2026121702): the piece, its revision and its reflection go; the next Return brings them back.
  const pieceOf = r => (r.assessments || []).find(x => x.id === ids.a_graded) || null;
  const before = pieceOf(await route('the feedback read', { route: 'feedback', ...me }));
  asTeacher(`public.take_back_return('${ids.a_graded}', array['${S1.e}']::uuid[], gen_random_uuid())`);
  const hidden = await route('the feedback read, the piece taken back', { route: 'feedback', ...me });
  check('a piece taken back sends no feedback', () => before?.reflection && !pieceOf(hidden));
  await route('the marks on a piece taken back read', { route: 'markup', ...me, ...graded });
  asTeacher(`public.return_grades('${ids.a_graded}', array['${S1.e}']::uuid[], gen_random_uuid())`);
  const again = await route('the feedback read, returned again', { route: 'feedback', ...me });
  check('returned again, the reflection is back', () => pieceOf(again)?.reflection);

  // A quiz: listed, opened, its picture opened, answered (the True or False one wrongly), sent; the teacher marks
  // and returns it; the student reads the result and sends a fix.
  const quiz = { assessment_id: ids.a_quiz };
  await route('the quizzes listed', { route: 'quiz-list', ...me });
  const opened = await route('the quiz opened', { route: 'quiz', ...me, ...quiz });
  await route("a question's picture opened", { route: 'quiz-picture', ...me, ...quiz, picture_id: ids.picture });
  for (const [question_id, answer] of [
    [ids.quiz_q, 'Because of photosynthesis'],
    [ids.quiz_tf, false],
  ])
    await route('an answer saved', {
      route: 'quiz-save',
      ...me,
      ...quiz,
      question_id,
      answer,
      version: opened.versions?.[question_id] ?? null,
    });
  await route('the quiz sent', { route: 'quiz-send', ...me, ...quiz });
  const tries = check('the teacher sees the try', () => {
    const t = asTeacher(`public.list_quiz_tries('${ids.a_quiz}')`);
    return JSON.stringify(t).includes('photosynthesis') && t;
  });
  const attempt = tries?.students?.find(x => x.enrollment_id === S1.e)?.tries?.[0]?.attempt_id;
  const marked = {
    earned: 1,
    possible: 3,
    questions: { [ids.quiz_q]: { earned: 1, result: 'partly' }, [ids.quiz_tf]: { earned: 0, result: 'wrong' } },
  };
  asTeacher(
    `public.confirm_quiz('${ids.a_quiz}', ${lit(JSON.stringify([{ attempt_id: attempt, marked }]))}::jsonb, gen_random_uuid())`,
  );
  asTeacher(`public.upsert_score('${S1.e}', '${ids.a_quiz}', 1, null)`);
  asTeacher(`public.return_grades('${ids.a_quiz}', array['${S1.e}']::uuid[], gen_random_uuid())`);
  const result = await route('the quiz result read', { route: 'quiz-result', ...me, ...quiz });
  check(
    'the result is returned, with the True or False question to fix',
    () => result.returned === true && result.questions?.some(x => x.id === ids.quiz_tf && x.can_fix),
  );
  await route('a fix sent', {
    route: 'quiz-fix',
    ...me,
    ...quiz,
    fixes: [{ question_id: ids.quiz_tf, answer: true, why: 'I misread it' }],
  });
  check('the teacher sees the fix', () =>
    JSON.stringify(asTeacher(`public.list_quiz_tries('${ids.a_quiz}')`)).includes('I misread it'),
  );

  // A questionnaire: listed, opened, answered.
  await route('the questionnaires listed', { route: 'forms', ...me });
  await route('the questionnaire opened', { route: 'form', ...me, questionnaire_id: ids.q });
  await route('the questionnaire answered', {
    route: 'answer',
    ...me,
    questionnaire_id: ids.q,
    answers: { [ids.qq]: 'Drawing' },
  });
  check('the teacher sees the answer', () =>
    JSON.stringify(asTeacher(`public.list_course_responses('${ids.course}')`)).includes('Drawing'),
  );

  // Bulletins: read, the photo's link, Seen and a reaction.
  await route('the bulletins read', { route: 'bulletins', ...me });
  await route('the bulletin photo linked', { route: 'bulletin-files', ...me, bulletin_file_id: ids.bulletin_file });
  await route('the bulletin marked seen', { route: 'bulletin-seen', ...me, bulletin_ids: [ids.bulletin] });
  await route('a reaction', { route: 'bulletin-react', ...me, bulletin_id: ids.bulletin, word: 'got_it' });
  check('the teacher sees who saw and reacted', () => {
    const s = JSON.stringify(asTeacher(`public.list_bulletin_seen('${ids.bulletin}')`));
    return s.includes(S1.e) && s.includes('got_it');
  });

  // Handouts: a PDF's pages, its original, and a file.
  await route('a handout read', { route: 'handout-links', ...me, resource_id: ids.h_pdf });
  await route('a handout original read', { route: 'handout-original', ...me, resource_id: ids.h_pdf });
  await route('a handout file read', { route: 'handout-file', ...me, resource_id: ids.h_file });

  // Work Together: the first student starts a group, the second joins with its code and leaves, joins again
  // and is taken out by the first.
  const team = { assessment_id: ids.a_team };
  const you = { session: S2.session, enrollment_id: S2.e };
  await route('the group read', { route: 'team', ...me, ...team });
  const group = await route('a group started', { route: 'team-start', ...me, ...team });
  const code = group.team?.code;
  await route('the group joined', { route: 'team-join', ...you, ...team, code });
  check('the teacher sees the group of two', () => {
    const s = JSON.stringify(asTeacher(`public.list_team_requests('${ids.course}')`));
    return s.includes(S1.e) && s.includes(S2.e);
  });
  await route('the group left', { route: 'team-leave', ...you, ...team });
  await route('the group joined again', { route: 'team-join', ...you, ...team, code });
  await route('a member taken out', { route: 'team-remove', ...me, ...team, member_id: S2.e });
  await route('the group work counted', { route: 'group-work', ...me });

  // Recordings: a part recorded and finished, split in two, renamed, moved, one deleted; the recording sent,
  // unsent, and a link sent in its place.
  const rec = { assessment_id: ids.a_rec };
  const wav = wavFile(3000);
  await route('the recordings listed', { route: 'rec-list', ...me });
  await route('the recording read', { route: 'rec', ...me, ...rec });
  const part = await route('a part started', {
    route: 'rec-part-start',
    ...me,
    ...rec,
    name: 'Part 1',
    ms: 3000,
    peaks: [10, 50, 20],
    mime: 'audio/wav',
    bytes: wav.length,
    request_id: crypto.randomUUID(),
  });
  if (part.upload_url) files.put(part.upload_url, wav, 'audio/wav');
  const p1 = { ...me, part_id: part.part_id };
  await route('the part finished', { route: 'rec-part-finish', ...p1 });
  const split = await route('the part split', {
    route: 'rec-part-split',
    ...p1,
    at: 1500,
    request_id: crypto.randomUUID(),
  });
  const p2 = { ...me, part_id: split.second?.id };
  await route('a part renamed', { route: 'rec-part-update', ...p1, patch: { name: 'Intro' } });
  await route('a part moved', { route: 'rec-part-move', ...p2, before_id: part.part_id });
  await route('a part deleted', { route: 'rec-part-delete', ...p2 });
  await route('the parts linked', { route: 'rec-links', ...me, ...rec });
  await route('the recording sent', { route: 'rec-send', ...me, ...rec, request_id: crypto.randomUUID() });
  const recordings = () => asTeacher(`public.list_course_recordings('${ids.course}')`);
  check('the teacher sees the recording, one part', () => {
    const r = recordings().recordings.filter(x => x.assessment_id === ids.a_rec);
    return r.length === 1 && r[0].parts?.length === 1 && r;
  });
  await route('the recording unsent', { route: 'rec-unsend', ...me, ...rec });
  await route('a link sent', {
    route: 'rec-link',
    ...me,
    ...rec,
    url: 'https://example.com/my-report',
    request_id: crypto.randomUUID(),
  });
  check('the teacher sees the link', () =>
    recordings().links.some(l => l.url === 'https://example.com/my-report' && l.enrollment_id === S1.e),
  );
  await route("the teacher's comments read", { route: 'rec-feedback', ...me, ...rec });

  // A take saved as it is recorded: started, a piece's upload link and the piece, listed, read back, dropped.
  const device = { ...me, device: 'route-test-device-1' };
  const take = { take_id: crypto.randomUUID() };
  await route('a take started', { route: 'rec-take-start', ...device, ...rec, ...take, mime: 'audio/webm' });
  const pieces = await route("a take's upload links", {
    route: 'rec-take-links',
    ...device,
    ...take,
    from: 0,
    count: 1,
  });
  for (const l of pieces.links || []) files.put(l.url, wav.slice(0, 4000), 'application/octet-stream');
  await route("the take's lengths reported", {
    route: 'rec-take-links',
    ...device,
    ...take,
    from: 1,
    count: 0,
    ms: [[0, 500]],
  });
  await route('the takes listed', { route: 'rec-take-list', ...device, ...rec });
  const back = await route('the take read back', { route: 'rec-take-read', ...device, ...take });
  check('the take read back holds the piece that landed', () => back.pieces?.length === 1);
  await route('the take dropped', { route: 'rec-take-drop', ...me, ...take });

  // The Word file the typed work came from: the student's, then one the teacher adds to the second student's
  // typed work, and the teacher's download link.
  const DOCX = new Uint8Array(readFileSync(join(root, 'tests', 'fixtures', 'docx', 'mac-word-letter.docx')));
  const original = await route('a Word original started', {
    route: 'original-start',
    ...me,
    submission_id: handedIn.submission_id,
    bytes: DOCX.length,
  });
  if (original.upload_url) files.put(original.upload_url, DOCX);
  await route('the Word original finished', { route: 'original-finish', ...me, submission_id: handedIn.submission_id });
  const theirs = { session: S2.session, enrollment_id: S2.e, ...write };
  const draft2 = await route('a second draft saved', { route: 'writing-save', ...theirs, body, base_rev: 0 });
  const handedIn2 = await route('the second writing handed in', {
    route: 'writing-send',
    ...theirs,
    intent: 'new',
    pages: [],
    draft_rev: draft2.rev,
    request_id: crypto.randomUUID(),
  });
  const signedIn = { access_token: 'teacher-a-sign-in-token-0123456789' };
  const added = await route("the teacher's Word original started", {
    route: 'teacher-original-start',
    ...signedIn,
    submission_id: handedIn2.submission_id,
    bytes: DOCX.length,
  });
  if (added.upload_url) files.put(added.upload_url, DOCX);
  await route("the teacher's Word original finished", {
    route: 'teacher-original-finish',
    ...signedIn,
    submission_id: handedIn2.submission_id,
  });
  await route('the Word original downloaded', {
    route: 'teacher-original-link',
    ...signedIn,
    submission_id: handedIn.submission_id,
  });

  // The teacher's Sweep: the removal worker, run from a signed-in teacher's browser.
  await route('the Sweep', { route: 'sweep', ...signedIn });

  // Send Just the File: a .doc handed in as it is.
  const DOC = new Uint8Array(readFileSync(join(root, 'tests', 'fixtures', 'doc', 'textutil-letter.doc')));
  const kept = await route('a .doc file started', {
    route: 'file-start',
    session: S2.session,
    enrollment_id: S2.e,
    ...photo,
    intent: 'new',
    kind: 'doc',
    bytes: DOC.length,
    request_id: crypto.randomUUID(),
  });
  if (kept.upload_url) files.put(kept.upload_url, DOC, 'application/msword');
  await route('the .doc file handed in', {
    route: 'file-finish',
    session: S2.session,
    enrollment_id: S2.e,
    submission_id: kept.submission_id,
  });
  check('the teacher sees the .doc kept', () =>
    submissions().some(
      x => x.enrollment_id === S2.e && x.assessment_id === ids.a_photo && x.state === 'sent' && x.kept,
    ),
  );

  // A PowerPoint file handed in as it is (2026121901), by the other student on the recording piece: kept whole.
  const PPTX = new Uint8Array(readFileSync(join(root, 'tests', 'fixtures', 'pptx', 'two-slides.pptx')));
  const slides = await route('a PowerPoint file started', {
    route: 'file-start',
    session: S2.session,
    enrollment_id: S2.e,
    assessment_id: ids.a_rec,
    intent: 'new',
    kind: 'pptx',
    bytes: PPTX.length,
    request_id: crypto.randomUUID(),
  });
  if (slides.upload_url)
    files.put(slides.upload_url, PPTX, 'application/vnd.openxmlformats-officedocument.presentationml.presentation');
  await route('the PowerPoint file handed in', {
    route: 'file-finish',
    session: S2.session,
    enrollment_id: S2.e,
    submission_id: slides.submission_id,
  });
  check('the teacher sees the PowerPoint file kept', () =>
    submissions().some(x => x.id === slides.submission_id && x.state === 'sent' && x.kept && x.kept.kind === 'pptx'),
  );

  // Recently Deleted (2026121711 to 16): a piece the teacher deletes leaves the student's page and its routes, and a
  // restore brings it back.
  asTeacher(`public.delete_assessment('${ids.a_photo}')`);
  const hiddenReads = {};
  for (const r of ['page', 'work', 'feedback'])
    hiddenReads[r] = await route(`${r} read with a piece in Recently Deleted`, { route: r, ...me });
  check('the page, the work list and the feedback leave out a piece in Recently Deleted', () =>
    Object.values(hiddenReads).every(x => !JSON.stringify(x).includes(ids.a_photo)),
  );
  const sendHidden = await post(handleStudent, {
    route: 'send-start',
    ...me,
    ...photo,
    request_id: crypto.randomUUID(),
    pages: [page],
  });
  check('sending work to it is refused, as for a piece not there', () => sendHidden.body.ok === false);
  asTeacher(`public.restore_assessment('${ids.a_photo}')`);
  const shownAgain = await route('the page read after the restore', { route: 'page', ...me });
  check('restored, it is on the page again', () => JSON.stringify(shownAgain).includes(ids.a_photo));

  // A student left out by Choose Students, once 2026122402 is applied (until then nothing asks who was left out).
  if (sql(`select to_jsonb(to_regproc('student_submit._left_out') is not null)::text`))
    await testLeftOut({
      ids,
      page,
      pageBytes: PAGE,
      thumb: THUMB,
      body,
      files,
      post: ask => post(handleStudent, ask),
      cards: async enrollments => {
        const items = enrollments.map(enrollment_id => ({ enrollment_id, replaces: null }));
        const { body: answer } = await post(
          handleCards,
          { course_id: ids.course, request_id: crypto.randomUUID(), items },
          { authorization: 'Bearer ' + 'teacher-a-sign-in-token-0123456789' },
        );
        return Object.fromEntries(answer.results.map(r => [r.enrollment_id, r.code]));
      },
      asTeacher,
      sql,
      psql: text => psql(url, text),
      check,
      say,
    });

  await route('signed out', { route: 'done', session: S2.session });

  // 3. Coverage.
  const routes = named.fv_student_submit;
  const ran = [...routes].filter(f => calls.get(f)?.runs > (calls.get(f)?.errors.length || 0));
  // A step that failed leaves the functions after it unrun: those failures are the ones to read.
  const missing = refused ? [] : [...routes].filter(f => !ran.includes(f) && !NOT_COVERED[f]).sort();
  for (const f of missing)
    fail(
      'student routes',
      `student_submit.${f} is called by the edge function but no journey ran it. Add a step to ` +
        `tests/db/student-routes.mjs, or name it in NOT_COVERED with the reason.`,
    );
  for (const f of Object.keys(NOT_COVERED).filter(f => !routes.has(f)))
    fail('student routes', `NOT_COVERED names student_submit.${f}, which the edge function no longer calls`);
  for (const f of Object.keys(NOT_COVERED).filter(f => ran.includes(f)))
    fail('student routes', `NOT_COVERED names student_submit.${f}, which a journey now runs: take it off the list`);
  say(
    `  ${steps.length} route calls; ${ran.length} of the ${routes.size} student_submit functions the edge function calls ` +
      `ran as fv_student_submit; ${Object.keys(NOT_COVERED).length} not covered, each with its reason` +
      (refused ? ` (coverage not judged: ${refused} steps failed)` : '') +
      '.',
  );
  say(`  Took ${Math.round((Date.now() - started) / 1000)} s.`);
  return { calls: Object.fromEntries(calls), steps };
}

/* Alone, against a kept database. */
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const failures = [];
  await testStudentRoutes(process.env.DATABASE_URL, {
    fail: (area, what) => failures.push(`${area}: ${what}`),
    say: l => console.log(l),
  });
  for (const f of failures) console.error('  ' + f);
  process.exit(failures.length ? 1 : 0);
}
