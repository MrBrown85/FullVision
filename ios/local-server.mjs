/**
 * student-submit on this Mac, for trying the app's real sign-in in the simulator. The function's own handler and grade
 * math answer; a stand-in holds Demo Mode's two classes where the database would be, so nothing live is touched.
 *
 *   node ios/local-server.mjs
 *   SIMCTL_CHILD_FV_SERVER=http://localhost:8392/student-submit xcrun simctl launch booted ca.fullvision.student
 *
 * Every handout there is the sample poster checklist, and its links stop working after 60 seconds, as real ones do.
 *
 * Cards: P3R8WDK4 (Science 8) and P3R8WDK5 (Humanities 8), student number 1234567. Type `down`, `stop` or `up` and
 * press Return to turn the database off, replace the cards, or put both right.
 */
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { createInterface } from 'node:readline';
import { readCardKey } from '../supabase/functions/_shared/card-key.ts';
import { makeHandler } from '../supabase/functions/student-submit/handler.ts';
import { FAKE_KEY } from '../tests/helpers/card-key-fake.js';
import { packedMath } from '../tests/helpers/student-math.js';
import { openStudentPage } from '../tests/helpers/student-page-context.js';

const PORT = 8392;
const key = await readCardKey(FAKE_KEY);
const { T } = openStudentPage();
const ids = {};
const uuid = v => (ids[v] ??= '7e570000-0000-4000-8000-' + String(Object.keys(ids).length + 1).padStart(12, '0'));
const pageOf = name =>
  JSON.parse(JSON.stringify(T.demoPage('both', name)).replace(/"(demo-[^"]*)"/g, (_, v) => `"${uuid(v)}"`));
const cards = new Map();
for (const [code, name] of [
  ['P3R8WDK4', 'demo-cece'],
  ['P3R8WDK5', 'demo-cece-hum'],
])
  cards.set(await key.codeTag(code), pageOf(name));

const sessions = new Map(); // the token's hash -> the enrollments it has opened
const seen = new Set();
let state = 'up';
let wrong = 0;
const no = (error, more) => ({ ok: false, error, ...more });
const classesOf = hash =>
  [...cards.values()]
    .filter(p => sessions.get(hash)?.has(p.student.enrollment_id))
    .map(p => ({ enrollment_id: p.student.enrollment_id, student: p.student, course: p.course, to_do: 1 }));

const ANSWERS = {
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
    signDownloads: async (paths, seconds) =>
      Object.fromEntries(
        paths.map(p => [p, `http://localhost:${PORT}/files/${p}?until=${Date.now() + seconds * 1000}`]),
      ),
  },
  db: {
    async call(sql, params) {
      if (state === 'down') throw new Error('down');
      return ANSWERS[/student_submit\.(\w+)/.exec(sql)[1]](params, sql);
    },
  },
});

createServer(async (req, res) => {
  const file = /^\/files\/.*\/(\d)\.jpg\?until=(\d+)$/.exec(req.url);
  if (file) {
    if (state === 'down' || Date.now() > Number(file[2])) return res.writeHead(400).end();
    const picture = new URL(`../assets/sample-handouts/poster-checklist-${file[1]}.jpg`, import.meta.url);
    return res.writeHead(200, { 'Content-Type': 'image/jpeg' }).end(await readFile(picture));
  }
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  const url = 'http://localhost' + req.url;
  const answer = await handle(new Request(url, { method: req.method, body: Buffer.concat(chunks) || undefined }));
  res.writeHead(answer.status, Object.fromEntries(answer.headers)).end(await answer.text());
}).listen(PORT, 'localhost', () => console.log(`student-submit is on http://localhost:${PORT}/student-submit`));

createInterface({ input: process.stdin }).on('line', line => {
  if (['up', 'down', 'stop'].includes(line.trim())) console.log((state = line.trim()));
});
