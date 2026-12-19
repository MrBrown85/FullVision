/**
 * student-submit on this Mac, for trying the app's real sign-in in the simulator. The function's own handler and grade
 * math answer; a stand-in holds Demo Mode's two classes where the database would be, so nothing live is touched.
 *
 *   node ios/local-server.mjs
 *   SIMCTL_CHILD_FV_SERVER=http://localhost:8392/student-submit xcrun simctl launch booted ca.fullvision.student
 *
 * Every handout there is the sample poster checklist, and its links stop working after 60 seconds, as real ones do.
 * Work handed in is kept in memory by the send tests' stand-in, after the function's own check of every photo. Science
 * 8's microscope lab is asked for again.
 *
 * Science 8 has the web page's four sample bulletins (`post` adds another) and its reflections.
 *
 * Cards: P3R8WDK4 (Science 8) and P3R8WDK5 (Humanities 8), student number 1234567. Type a word and press Return: `down`
 * turns everything off, `full` has the storage take no photo, `stop` replaces the cards, `up` puts it all right.
 */
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { createInterface } from 'node:readline';
import { readCardKey } from '../supabase/functions/_shared/card-key.ts';
import { makeHandler } from '../supabase/functions/student-submit/handler.ts';
import { FAKE_KEY } from '../tests/helpers/card-key-fake.js';
import { PAGE_JPEG, THUMB_JPEG, fakeWorld } from '../tests/helpers/fake-send-world.js';
import { packedMath } from '../tests/helpers/student-math.js';
import { openStudentPage } from '../tests/helpers/student-page-context.js';

const PORT = 8392;
const key = await readCardKey(FAKE_KEY);
const { T, ctx } = openStudentPage();
const ids = {};
const uuid = v => (ids[v] ??= '7e570000-0000-4000-8000-' + String(Object.keys(ids).length + 1).padStart(12, '0'));
const uuids = v => JSON.parse(JSON.stringify(v).replace(/"(demo-[^"]*)"/g, (_, x) => `"${uuid(x)}"`));
const pageOf = name => uuids(T.demoPage('both', name));
const cards = new Map();
for (const [code, name] of [
  ['P3R8WDK4', 'demo-cece'],
  ['P3R8WDK5', 'demo-cece-hum'],
])
  cards.set(await key.codeTag(code), pageOf(name));

const { bulletins } = uuids(ctx.StudentBulletinsDemo.demoAnswer('bulletins', {}, 'demo-cece'));
const SCIENCE = [...cards.values()][0].student.enrollment_id;
const post = () =>
  bulletins.push({
    ...bulletins[1],
    id: uuid('bulletin ' + bulletins.length),
    body: `Bulletin ${bulletins.length + 1}, just posted.`,
    posted_at: new Date().toISOString(),
    seen_at: null,
  });

// Reflect: the web page's list, and the two that are open.
globalThis.window ??= globalThis; // the templates file still hands itself to the page's window
const { QUESTIONNAIRE_TEMPLATES } = await import('../shared/questionnaire-templates.ts');
Object.assign(ctx, { QUESTIONNAIRE_TEMPLATES });
const isoDay = n => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);
const reflections = uuids(
  ctx.StudentPage.demoFormList(isoDay).questionnaires.map(q => ({
    ...q,
    form: q.state === 'open' && ctx.StudentPage.demoData(ctx.StudentPage.demoFormKind(q.id)),
  })),
);

const sessions = new Map(); // the token's hash -> the enrollments it has opened
const seen = new Set();
let state = 'up';
let wrong = 0;
const no = (error, more) => ({ ok: false, error, ...more });
const classesOf = hash =>
  [...cards.values()]
    .filter(p => sessions.get(hash)?.has(p.student.enrollment_id))
    .map(p => ({ enrollment_id: p.student.enrollment_id, student: p.student, course: p.course, to_do: 1 }));

// What the sample's pieces take (s/send.ts, DEMO_TAKES), and the lab returned for revision (s/feedback.ts).
const LAB = uuid('demo-lab');
const CLASS = uuid('course');
const takes = files => ({ photos: true, files, writing: true, recording: false, link: false });
const piece = (students_send, open = true) => ({
  course: CLASS,
  students_send,
  open,
  takes: takes(students_send === 'photos_files'),
});
const world = fakeWorld({
  enrollments: Object.fromEntries([...cards.values()].map(p => [p.student.enrollment_id, { course: CLASS }])),
  assessments: {
    [uuid('demo-fair')]: piece('photos_files'),
    [uuid('demo-poster')]: piece('photos'),
    [uuid('demo-quick')]: piece('photos', false),
    [LAB]: piece('photos'),
  },
  sessionError: (hash, enrollment) =>
    !sessions.has(hash) ? no('signed_out') : sessions.get(hash).has(enrollment) ? null : no('not_found'),
  storeBase: `http://localhost:${PORT}/storage`,
  now: Date.now,
});
const FIRST = { submission_id: uuid('first'), file_id: uuid('first-page') };
const firstPath = `${CLASS}/${LAB}/${[...cards.values()][0].student.enrollment_id}/${FIRST.submission_id}/${FIRST.file_id}`;
world.objects.set(firstPath + '.jpg', { bytes: PAGE_JPEG, type: 'image/jpeg' });
world.objects.set(firstPath + '-thumb.jpg', { bytes: THUMB_JPEG, type: 'image/jpeg' });
const revised = () => [...world.subs.values()].find(s => s.assessment === LAB && s.state === 'sent');
const daysOn = n => new Date(Date.now() + n * 864e5).toISOString();
const drafts = new Map(); // the piece -> { body, rev, chars, saved_at }
const charsOf = body => JSON.stringify(body).length;
const version = a => (a === LAB ? 2 : 1);

const ANSWERS = {
  work(params) {
    const reply = world.fns.work(params);
    for (const a of reply.assessments || []) {
      const sub = world.subs.get(a.sent?.submission_id);
      if (sub) a.sent.writing = sub.writing?.chars ?? null;
      if (a.id !== LAB || sub) continue;
      const first = { sent_at: daysOn(-14), sent_by: 'student', on_paper: false, is_late: false, note: null, pages: 1 };
      a.sent = { submission_id: FIRST.submission_id, ...first, grading: true, can_change: false };
    }
    return reply;
  },
  feedback([session]) {
    if (!sessions.has(session)) return no('signed_out');
    const sub = revised();
    const revision = {
      state: sub ? 'sent' : 'open',
      what_to_fix: 'Write the magnification beside each drawing, then send it again.',
      revise_by: daysOn(3).slice(0, 10),
      criterion_ids: [uuid('demo-crit-drawing')],
      first_version: 1,
      revision_version: sub ? 2 : null,
      revision_sent_at: sub?.sent_at ?? null,
    };
    return { ok: true, v: 1, assessments: [{ id: LAB, marks: null, revision, reflection: null }], last_plan: null };
  },
  send_paths(params) {
    const reply = world.fns.send_paths(params);
    return reply.ok ? { ...reply, version: version(reply.assessment_id) } : reply;
  },
  revision_start: ([s, e, a, pages, note, request]) => ({
    ...world.fns.begin('new', [s, e, a, pages, note, null, request]),
    version: 2,
  }),
  revision_finish: params => ({ ...world.fns.send_finish(params), version: 2 }),
  revision_unsend: params => ANSWERS.unsend(params),
  unsend(params) {
    const sub = [...world.subs.values()].find(s => s.assessment === params[2] && s.state === 'sent');
    if (sub?.writing && !drafts.has(params[2])) drafts.set(params[2], { ...sub.writing, rev: sub.writing.rev + 1 });
    return world.fns.unsend(params);
  },
  file_links(params) {
    const reply = world.fns.file_links(params);
    if (params[2] !== LAB || !reply.ok) return reply;
    const files = reply.files.map(f => ({ ...f, version: 2 }));
    const paths = { path: firstPath + '.jpg', thumb_path: firstPath + '-thumb.jpg' };
    files.push({ ...FIRST, ...paths, version: 1, page: 1, width: 900, height: 1200, rotation: 0 });
    return { ...reply, files };
  },
  writing([, , a]) {
    const sent = [...world.subs.values()].filter(s => s.assessment === a && s.state === 'sent' && s.writing);
    const told = s => ({ submission_id: s.id, version: version(a), sent_at: s.sent_at, ...s.writing, comments: [] });
    return { ok: true, draft: drafts.get(a) ?? null, sent: sent.map(told) };
  },
  writing_save([, , a, text, base]) {
    const draft = drafts.get(a);
    if ((draft?.rev ?? 0) !== Number(base)) return { ...no('changed'), draft: draft ?? null };
    const body = JSON.parse(text);
    const next = { body, rev: Number(base) + 1, chars: charsOf(body), saved_at: new Date().toISOString() };
    drafts.set(a, next);
    return { ok: true, rev: next.rev, chars: next.chars, saved_at: next.saved_at };
  },
  writing_start([s, e, a, intent, pages, rev, note, plan, request]) {
    const draft = drafts.get(a);
    const again = [...world.subs.values()].some(x => x.request_id === request);
    if (!again && draft?.rev !== Number(rev)) return { ...no('draft_changed'), rev: draft?.rev ?? 0 };
    const alone = pages === '[]';
    const way = intent === 'replace' ? 'replace' : 'new';
    const reply = world.fns.begin(way, [s, e, a, alone ? '[{}]' : pages, note, plan, request]);
    const sub = world.subs.get(reply.submission_id);
    if (!sub || reply.replayed) return reply;
    sub.writing = draft;
    if (!alone) return { ...reply, version: version(a) };
    if (sub.target) world.subs.delete(sub.target);
    drafts.delete(a);
    Object.assign(sub, { state: 'sent', files: [], sent_at: new Date().toISOString() });
    return { ...reply, state: 'sent', files: [], version: version(a), sent_at: sub.sent_at, pages: 0 };
  },
  send_finish(params) {
    const reply = world.fns.send_finish(params);
    const sub = world.subs.get(params[2]);
    if (reply.ok && sub.writing) drafts.delete(sub.assessment);
    return reply;
  },
  card([tag]) {
    const p = cards.get(tag);
    if (!p) return no('not_found');
    if (state === 'stop') return no('card_stopped');
    if (wrong >= 5) return no('card_locked');
    return { ok: true, kind: 'card', student: p.student, course: p.course, check: 'identity', also_password: false };
  },
  verify_card([tag, , , number, , session, , fresh], sql) {
    const p = cards.get(tag);
    if (!p) return no('not_found');
    if (number !== '1234567') return ++wrong >= 5 ? no('card_locked') : no('wrong_identity', { tries_left: 5 - wrong });
    wrong = 0;
    const joins = sql.includes('p_add => true') && sessions.has(session);
    if (!joins) sessions.delete(session);
    const hash = joins ? session : fresh;
    sessions.set(hash, (sessions.get(hash) || new Set()).add(p.student.enrollment_id));
    const enrollment_id = p.student.enrollment_id;
    return { ok: true, new_session: !joins, expires_at: null, enrollment_id, classes: classesOf(hash) };
  },
  page([session, enrollment]) {
    if (!sessions.has(session)) return no('signed_out');
    if (state === 'stop') return no('card_stopped');
    const p = [...cards.values()].find(x => x.student.enrollment_id === enrollment);
    if (!p || !sessions.get(session).has(enrollment)) return no('not_found');
    const assessments = p.assessments.map(a => (seen.has(a.id) ? { ...a, seen_at: new Date().toISOString() } : a));
    return { ...p, assessments, classes: classesOf(session) };
  },
  seen([, , list]) {
    const opened = list.slice(1, -1).split(',');
    opened.forEach(id => seen.add(id));
    return { ok: true, seen: opened.length };
  },
  handout_links([session, , id]) {
    if (!sessions.has(session)) return no('signed_out');
    const pages = [1, 2].map(page => ({ page, path: `${uuid('course')}/handouts/${id}/${page}.jpg` }));
    return { ok: true, bucket: 'student-photos', pages };
  },
  bulletins([session, enrollment]) {
    if (!sessions.has(session)) return no('signed_out');
    const unseen = bulletins.filter(b => !b.seen_at).length;
    const count = e => ({ enrollment_id: e, count: e === SCIENCE ? unseen : 0 });
    const list = enrollment === SCIENCE ? bulletins.map(({ ...b }) => b) : [];
    return { ok: true, bulletins: list, new: [...sessions.get(session)].map(count) };
  },
  forms([session, enrollment]) {
    if (!sessions.has(session)) return no('signed_out');
    return { ok: true, v: 1, questionnaires: enrollment === SCIENCE ? reflections : [] };
  },
  form([, , id]) {
    const q = reflections.find(x => x.id === id);
    if (!q?.form) return no('not_found');
    return q.state === 'sent' ? no('already_sent') : { ok: true, parts: q.form.parts, context: q.form.context };
  },
  answer([, , id, answers]) {
    const q = reflections.find(x => x.id === id);
    if (!q?.form) return no('not_found');
    if (q.state === 'sent') return no('already_sent');
    console.log(answers);
    Object.assign(q, { state: 'sent', sent_at: new Date().toISOString() });
    return { ok: true, submitted_at: q.sent_at };
  },
  bulletin_seen([, , list]) {
    const news = bulletins.filter(b => !b.seen_at && list.includes(b.id));
    news.forEach(b => (b.seen_at = new Date().toISOString()));
    return { ok: true, seen: news.length };
  },
  bulletin_react([, , id, word]) {
    const b = bulletins.find(x => x.id === id);
    if (!b?.reactions_on) return no(b ? 'reactions_off' : 'not_found');
    return { ok: true, reaction: (b.reaction = word) };
  },
  bulletin_file_links([session, , id]) {
    const b = bulletins.find(x => x.files.some(f => f.id === id));
    if (!b || !sessions.has(session)) return no('not_found');
    const { kind, title, page_count } = b.files.find(f => f.id === id);
    const pages = Array.from({ length: page_count }, (_, n) => ({ page: n + 1, path: `${CLASS}/${id}/${n + 1}.jpg` }));
    return { ok: true, bucket: 'bulletin-files', file_id: id, bulletin_id: b.id, kind, title, page_count, pages };
  },
  handout_original: () => ({ ok: true, has_original: false }),
  done([session]) {
    sessions.delete(session);
    return { ok: true };
  },
};

const handle = makeHandler({
  region: 'ca-central-1',
  ipKey: 'local',
  cardKey: key,
  math: await packedMath(),
  store: {
    ...world.store,
    signDownloads: async (paths, seconds) =>
      Object.fromEntries(
        paths.map(p => [p, `http://localhost:${PORT}/files/${p}?until=${Date.now() + seconds * 1000}`]),
      ),
  },
  db: {
    async call(sql, params) {
      if (state === 'down') throw new Error('down');
      const name = /student_submit\.(\w+)/.exec(sql)[1];
      return (ANSWERS[name] || world.fns[name])(params, sql);
    },
  },
});

createServer(async (req, res) => {
  const file = /^\/files\/(.*\/(\d|[\w-]+)\.jpg)\?until=(\d+)$/.exec(req.url);
  if (file) {
    if (state === 'down' || Date.now() > Number(file[3])) return res.writeHead(400).end();
    const picture = new URL(`../assets/sample-handouts/poster-checklist-${file[2]}.jpg`, import.meta.url);
    const bytes = world.objects.get(file[1])?.bytes ?? (await readFile(picture).catch(() => null));
    return bytes ? res.writeHead(200, { 'Content-Type': 'image/jpeg' }).end(bytes) : res.writeHead(404).end();
  }
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  if (req.method === 'PUT') {
    if (state === 'down') return res.writeHead(503).end();
    if (state === 'full') return res.writeHead(403).end();
    const bytes = new Uint8Array(Buffer.concat(chunks));
    return res.writeHead(world.phoneUpload(`http://localhost${req.url}`, bytes, req.headers['content-type'])).end();
  }
  const url = 'http://localhost' + req.url;
  const answer = await handle(new Request(url, { method: req.method, body: Buffer.concat(chunks) || undefined }));
  res.writeHead(answer.status, Object.fromEntries(answer.headers)).end(await answer.text());
}).listen(PORT, 'localhost', () => console.log(`student-submit is on http://localhost:${PORT}/student-submit`));

createInterface({ input: process.stdin }).on('line', line => {
  if (line.trim() === 'post') post();
  if (['up', 'down', 'full', 'stop'].includes(line.trim())) console.log((state = line.trim()));
});
