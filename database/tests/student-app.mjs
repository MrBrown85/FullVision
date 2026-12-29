// A student's phone, for the tests: the page's own server (supabase/functions/student-submit) over the new database, signed
// in as it will be there, with the files it links to in memory. The cards are made by the cards' own server.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { dataOf } from '../../supabase/functions/_shared/which-data.ts';
import { readCardKey } from '../../supabase/functions/_shared/card-key.ts';
import { makeHandler as makeStudentServer } from '../../supabase/functions/student-submit/handler.ts';
import { makeHandler as makeCardServer } from '../../supabase/functions/teacher-cards/handler.ts';
import { ask, quoted } from '../throwaway.mjs';

const REGION = 'ca-central-1';
const SWEEP = '5e'.repeat(32);
const cardKey = await readCardKey('5a'.repeat(32));

/** One statement as a server's login runs it: its parameters as text, as they are sent. */
async function asLogin(login, sql, params) {
  const given = params.map(put =>
    Array.isArray(put) ? quoted(`{${put.map(each => `"${each}"`).join(',')}}`) : quoted(put),
  );
  const statement = `set role ${login}; prepare q as select to_jsonb(t.r)::text from (${sql}) t; execute q(${given.join(', ')});`;
  const said = await ask(statement).catch(error => {
    // The page is told only that something went wrong. What it was is the test's to show.
    if (!error.message.includes('22023')) console.error(error.message);
    throw error;
  });
  return said ? JSON.parse(said) : null;
}

const files = new Map();
/** Where a file is linked to: by its name alone in the one bucket nearly everything is in. */
const linkTo = (path, bucket) => `https://store.test/${bucket === 'work' ? '' : `${bucket}/`}${path}`;
/** Storage, reached with the key that opens everything. */
const bucket = {
  signUpload: async (path, bucket) => linkTo(path, bucket),
  signDownloads: async (paths, _seconds, bucket) => Object.fromEntries(paths.map(path => [path, linkTo(path, bucket)])),
  async read(path, most, bucket, head) {
    const bytes = files.get(linkTo(path, bucket));
    if (!bytes) return 'missing';
    if (head) return { bytes: bytes.slice(0, most) };
    return bytes.length > most ? 'too_large' : { bytes };
  },
  overwrite: async (path, bytes) => putFile(linkTo(path, 'work'), bytes, 'image/jpeg'),
  async remove(paths, bucket) {
    for (const path of paths) files.delete(linkTo(path, bucket));
    await ask(`delete from storage.objects where bucket_id = '${bucket}' and name = any ('{${paths.join(',')}}')`);
  },
};
/** What is in storage. */
export const storedNames = () => [...files.keys()].map(url => url.replace('https://store.test/', '')).sort();

/** What a link to put a file up does. */
export async function putFile(url, bytes, type = 'image/jpeg') {
  const [, bucket = 'work', name] = /^https:\/\/store\.test\/(?:(student-takes)\/)?(.+)$/.exec(url);
  files.set(url, bytes);
  await ask(`delete from storage.objects where bucket_id = '${bucket}' and name = ${quoted(name)};
    insert into storage.objects (bucket_id, name, metadata)
      values ('${bucket}', ${quoted(name)}, jsonb_build_object('size', ${bytes.length}, 'mimetype', ${quoted(type)}))`);
}
/** What a link to a file opens. */
export const fileAt = url => files.get(url);

/** As the servers are once they are switched over. Here the new schema has the name it takes in the end. */
const data = dataOf(
  'new',
  { call: (sql, params) => asLogin('fv_student_submit', sql.replaceAll('student_new.', 'student_submit.'), params) },
  bucket,
);

const studentServer = makeStudentServer({
  region: REGION,
  ipKey: 'a-test-address-key',
  cardKey,
  store: data.store,
  whoIs: async () => null,
  sweepSecret: SWEEP,
  log: () => undefined,
  db: data.db,
});

async function post(serve, body, headers = {}) {
  const answer = await serve(
    new Request('https://page.test/', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'cf-connecting-ip': '198.51.100.7', ...headers },
      body: JSON.stringify(body),
    }),
  );
  return { status: answer.status, ...(await answer.json()) };
}

/** What the clock asks of the page's server: to take out of storage what is to be removed. */
export async function sweep() {
  assert.equal((await post(studentServer, { route: 'scheduled-sweep', secret: SWEEP })).ok, true);
}

/** Prints a card for a student, in place of the one they have. Answers with its code and its id. */
export async function printCard(room, student, replaces = null, teacher = room.owner) {
  const issue = (person, classId, items, keyId, request) =>
    asLogin(
      'fv_teacher_cards',
      'select student_submit.issue_cards($1::uuid, $2::uuid, $3::jsonb, $4::text, $5::uuid) as r',
      [person, classId, JSON.stringify(items), keyId, request],
    );
  const serve = makeCardServer({
    region: REGION,
    cardKey,
    whoIs: async () => teacher,
    log: () => undefined,
    db: { issue },
  });
  const items = [{ enrollment_id: student, replaces }];
  const { results } = await post(
    serve,
    { course_id: room.id, request_id: randomUUID(), items },
    { authorization: 'Bearer a-teachers-sign-in-0123456789' },
  );
  return results?.[0] ?? null;
}

/** A phone with no page open yet. `send` is any route of the page's server; once in, for the student it is in as. */
export function phone() {
  let session = null;
  const send = (route, body = {}) => post(studentServer, { route, session, ...body });
  return {
    send,
    async open(code, answer) {
      const said = await send('verify', { code, ...answer });
      if (said.session_token) session = said.session_token;
      return said;
    },
    async addCard(code, answer) {
      return send('add-card', { code, ...answer });
    },
    /** The same, as one of the students this phone is open for. */
    as: student => (route, body) => send(route, { enrollment_id: student, ...body }),
  };
}

/** A student with their page open, by a card printed for them. */
export async function openPage(room, student, answer) {
  const { code } = await printCard(room, student);
  const device = phone();
  await device.open(code, answer);
  return device.as(student);
}
