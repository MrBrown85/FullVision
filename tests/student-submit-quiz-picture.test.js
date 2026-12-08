/**
 * Picture on a Question through the student-submit edge function (migrations/2026120804_quiz_pictures.sql; Quiz
 * Answers Board, slice T6), with a stand-in database and Storage.
 *
 * - quiz and quiz-result: a question of any kind whose body names a picture carries its id as picture, and nothing
 *   else of the body that its kind does not pass on; one with none, or with a body.picture that is not an id, carries
 *   none.
 * - quiz-picture: student_submit.quiz_picture names one file in the bucket quiz-pictures; it is signed for 10 minutes
 *   in that bucket only after its name is checked to be this quiz's and this picture's, with the extension of the type
 *   the database named; the reply is the link, the description and the type; a refusal passes on by its code; a
 *   request of the wrong shape asks nothing; anything else from the database is a server error.
 * - Storage: a picture's name is its own shape, taken by signDownloads and remove in quiz-pictures only.
 * - The SQL builds exactly the keys the route reads (the function as the migration writes it).
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { makeHandler as makeRealHandler } from '../supabase/functions/student-submit/handler.ts';
import { tokensAtTheDatabase } from './helpers/session-hash.js';
import { SQL } from '../supabase/functions/student-submit/quiz-routes.ts';
import {
  MAX_PICTURE_BYTES,
  PICTURE_KEYS,
  PICTURE_LINK_SECONDS,
  PICTURE_SENT,
  PICTURE_SQL,
} from '../supabase/functions/student-submit/quiz-picture-route.ts';
import {
  BUCKET,
  FILE_BUCKET,
  QUIZ_PICTURE_BUCKET,
  QUIZ_PICTURE_PATH,
  handoutFilePathParts,
  pathParts,
  quizPicturePathParts,
  storageRest,
} from '../supabase/functions/_shared/storage-rest.ts';

const makeHandler = tokensAtTheDatabase(makeRealHandler);

const URL_ = 'https://x.supabase.co/functions/v1/student-submit?forceFunctionRegion=ca-central-1';
const PHONE = 's'.repeat(64);
const ME = 'e1e1e1e1-0000-4000-8000-000000000001';
const QZ = 'a1a1a1a1-0000-4000-8000-000000000001';
const QZ2 = 'a2a2a2a2-0000-4000-8000-000000000002';
const COURSE = 'c1c1c1c1-0000-4000-8000-000000000001';
const PIC = 'b1b1b1b1-0000-4000-8000-000000000001';
const PIC2 = 'b2b2b2b2-0000-4000-8000-000000000002';
const Q1 = '91919191-0000-4000-8000-000000000001';
const FILE = `${COURSE}/${QZ}/${PIC}.webp`;
const DESC = 'Line graph of plant height over six weeks for Trays A to D.';

function setup(answer) {
  const calls = [];
  const storeCalls = [];
  const logs = [];
  const handle = makeHandler({
    region: 'ca-central-1',
    ipKey: 'k',
    db: {
      check: async () => ({}),
      submit: async () => ({}),
      call: async (sql, params) => {
        calls.push([sql, params]);
        if (sql !== PICTURE_SQL && !Object.values(SQL).includes(sql)) throw new Error('unknown statement');
        return answer(params, sql);
      },
    },
    store: {
      signUpload: async () => 'x',
      read: async () => 'missing',
      remove: async () => {},
      signDownloads: async (paths, seconds, bucket) => {
        storeCalls.push(['signDownloads', paths, seconds, bucket]);
        return Object.fromEntries(paths.map(p => [p, 'https://x.supabase.co/sign/' + p + '?token=t']));
      },
    },
    log: e => logs.push(e),
  });
  const send = async body => {
    const res = await handle(
      new Request(URL_, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'cf-connecting-ip': '203.0.113.7' },
        body: JSON.stringify(body),
      }),
    );
    return { status: res.status, body: await res.json() };
  };
  return { send, calls, storeCalls, logs };
}

const QUIZ = {
  ok: true,
  quiz: { tries: 1, tries_left: 1, closed: false, closes_on: null, opens_on: null, writes_on: null },
  try: { number: 1, sent: false, started_at: '2026-12-08T16:04:11+00:00', sent_at: null, reopened: false },
  sent_tries: 0,
  can_answer: true,
  can_try_again: false,
  answers: {},
};
const OPEN = { route: 'quiz', session: PHONE, enrollment_id: ME, assessment_id: QZ };
const RESULT = { route: 'quiz-result', session: PHONE, enrollment_id: ME, assessment_id: QZ };
const base = (kind, n, extra = {}) => ({
  id: Q1.slice(0, -1) + n,
  number: n,
  kind,
  prompt: 'Which tray grew the fastest?',
  points: 1,
  multiple: false,
  choices: null,
  ...extra,
});
const CH = [
  { id: 'c1c1c1c1-0000-4000-8000-00000000000a', text: 'Tray A' },
  { id: 'c1c1c1c1-0000-4000-8000-00000000000b', text: 'Tray B' },
];

describe('a question with a picture', () => {
  const kinds = [
    base('choice', 1, { choices: CH }),
    base('true_false', 2),
    base('number', 3),
    base('text', 4),
    base('short', 5),
    base('order', 6, { choices: CH }),
  ];

  it('quiz passes on the picture’s id on every kind, and nothing else of a body its kind does not pass on', async () => {
    const said = {
      ...QUIZ,
      questions: kinds.map(q => ({ ...q, body: { picture: PIC.toUpperCase(), rules: 'ZQX-KEY-MARKER' } })),
    };
    const r = (await setup(() => said).send(OPEN)).body;
    expect(r.questions).toEqual(kinds.map(q => ({ ...q, picture: PIC })));
    expect(JSON.stringify(r)).not.toMatch(/ZQX|rules/);
  });

  it('a number question keeps its unit beside its picture; a Text question its descriptors', async () => {
    const levels = ['Is beginning to.', 'Partly.', 'Consistently.', 'With depth.'];
    const said = {
      ...QUIZ,
      questions: [
        { ...base('number', 1), body: { unit: 'cm', picture: PIC } },
        { ...base('text', 2), body: { levels, picture: PIC2 } },
      ],
    };
    const r = (await setup(() => said).send(OPEN)).body;
    expect(r.questions).toEqual([
      { ...base('number', 1), body: { unit: 'cm' }, picture: PIC },
      { ...base('text', 2), body: { levels }, picture: PIC2 },
    ]);
  });

  it('no picture, a null body, or a picture that is not an id: no picture key', async () => {
    const said = {
      ...QUIZ,
      questions: [
        base('true_false', 1),
        { ...base('true_false', 2), body: null },
        { ...base('true_false', 3), body: { picture: '../x.webp' } },
        { ...base('true_false', 4), body: { picture: 42 } },
        { ...base('true_false', 5), body: 'picture' },
      ],
    };
    const r = (await setup(() => said).send(OPEN)).body;
    for (const q of r.questions) expect(q).not.toHaveProperty('picture');
  });

  it('quiz-result passes on the picture with the answer, and while the answers wait too', async () => {
    const q = { ...base('true_false', 1), body: { picture: PIC } };
    const view = {
      ok: true,
      returned: true,
      shows: 'right',
      questions: [{ ...q, your_answer: true, result: 'right', note: null }],
    };
    const r = (await setup(() => view).send(RESULT)).body;
    expect(r.questions).toEqual([
      { ...base('true_false', 1), picture: PIC, your_answer: true, result: 'right', note: null },
    ]);
    const held = { ok: true, returned: true, shows: 'right', wait: true, questions: [{ ...q, your_answer: true }] };
    const w = (await setup(() => held).send(RESULT)).body;
    expect(w.questions).toEqual([{ ...base('true_false', 1), picture: PIC, your_answer: true }]);
  });
});

describe('quiz-picture', () => {
  const ASK = { route: 'quiz-picture', session: PHONE, enrollment_id: ME, assessment_id: QZ, picture_id: PIC };
  const one = (over = {}) => ({
    ok: true,
    bucket: 'quiz-pictures',
    picture_id: PIC,
    assessment_id: QZ,
    description: DESC,
    mime: 'image/webp',
    bytes: 182000,
    path: FILE,
    ...over,
  });

  it('asks quiz_picture, then signs the one file for 10 minutes in quiz-pictures', async () => {
    const t = setup(() => one());
    const r = await t.send(ASK);
    expect(r).toEqual({
      status: 200,
      body: { ok: true, url: 'https://x.supabase.co/sign/' + FILE + '?token=t', description: DESC, mime: 'image/webp' },
    });
    expect(Object.keys(r.body)).toEqual(PICTURE_SENT);
    expect(t.calls).toHaveLength(1);
    expect(t.calls[0][0]).toBe(PICTURE_SQL);
    expect(t.calls[0][1].slice(0, 4)).toEqual([PHONE, ME, QZ, PIC]);
    expect(t.calls[0][1][4]).toMatch(/^[0-9a-f]{64}$/);
    expect(t.storeCalls).toEqual([['signDownloads', [FILE], 600, 'quiz-pictures']]);
    expect(PICTURE_LINK_SECONDS).toBe(600);
    // The log line names nothing of the student, the picture or its words.
    expect(JSON.stringify(t.logs)).not.toMatch(/\.webp|[0-9a-f]{8}-0000|Tray/);
  });

  it('a JPEG is named .jpg', async () => {
    const path = `${COURSE}/${QZ}/${PIC}.jpg`;
    const t = setup(() => one({ mime: 'image/jpeg', path }));
    const r = await t.send(ASK);
    expect(r.body.mime).toBe('image/jpeg');
    expect(t.storeCalls).toEqual([['signDownloads', [path], 600, 'quiz-pictures']]);
  });

  it('the SQL types each parameter as text, uuid, uuid, uuid, text', () => {
    expect(PICTURE_SQL).toBe(
      'select student_submit.quiz_picture($1::text, $2::uuid, $3::uuid, $4::uuid, $5::text) as r',
    );
  });

  it.each([
    ['no session', { session: undefined }],
    ['no enrolment', { enrollment_id: undefined }],
    ['no quiz', { assessment_id: undefined }],
    ['no picture id', { picture_id: undefined }],
    ['a picture id that is not one', { picture_id: '../x.webp' }],
  ])('%s asks nothing', async (_name, over) => {
    const t = setup(() => one());
    expect(await t.send({ ...ASK, ...over })).toEqual({ status: 400, body: { ok: false, error: 'bad_request' } });
    expect(t.calls).toEqual([]);
  });

  it('a refusal passes on by its code; nothing is signed', async () => {
    for (const [error, said] of [
      ['signed_out', 'signed_out'],
      ['card_stopped', 'card_stopped'],
      ['not_found', 'not_found'],
      ['quiz_closed', 'not_found'],
    ]) {
      const t = setup(() => ({ ok: false, error }));
      expect((await t.send(ASK)).body).toEqual({ ok: false, error: said });
      expect(t.storeCalls).toEqual([]);
    }
  });

  it.each([
    ['the handouts bucket', { bucket: 'handout-files' }],
    ['no bucket', { bucket: undefined }],
    ['another picture', { path: `${COURSE}/${QZ}/${PIC2}.webp` }],
    ['another quiz', { path: `${COURSE}/${QZ2}/${PIC}.webp` }],
    ['another picture id in the answer', { picture_id: PIC2 }],
    ['another quiz in the answer', { assessment_id: QZ2 }],
    ['a type not its name’s', { mime: 'image/jpeg' }],
    ['a type not allowed', { mime: 'image/png', path: `${COURSE}/${QZ}/${PIC}.png` }],
    ['a path out of the folder', { path: '../' + FILE }],
    ['no size', { bytes: undefined }],
    ['over 2 MB', { bytes: MAX_PICTURE_BYTES + 1 }],
    ['no description', { description: '' }],
    ['a description over 300 characters', { description: 'x'.repeat(301) }],
  ])('%s is a server error, and nothing is signed', async (_name, over) => {
    const t = setup(() => one(over));
    expect(await t.send(ASK)).toEqual({ status: 500, body: { ok: false, error: 'server' } });
    expect(t.storeCalls).toEqual([]);
  });

  it('a description of 300 characters is passed on whole', async () => {
    const d = 'é'.repeat(300);
    expect((await setup(() => one({ description: d })).send(ASK)).body.description).toBe(d);
  });
});

describe('a picture’s name in Storage', () => {
  const C = COURSE;

  it('is its own shape: lower-case ids, .webp or .jpg, nothing else', () => {
    expect(QUIZ_PICTURE_BUCKET).toBe('quiz-pictures');
    expect(quizPicturePathParts(FILE)).toEqual({ course: C, assessment: QZ, picture: PIC, mime: 'image/webp' });
    expect(quizPicturePathParts(`${C}/${QZ}/${PIC}.jpg`)).toMatchObject({ mime: 'image/jpeg' });
    for (const bad of [
      `${C}/${QZ}/${PIC}.png`,
      `${C}/${QZ}/${PIC}.jpeg`,
      `${C}/${QZ}/${PIC}.WEBP`,
      `${C}/${QZ}/${PIC}.webp.js`,
      `${C}/${PIC}.webp`,
      `${C}/${QZ}/../${PIC}.webp`,
      FILE.toUpperCase(),
      `/${FILE}`,
      FILE + '?x',
      null,
    ]) {
      expect(quizPicturePathParts(bad), String(bad)).toBe(null);
    }
    expect(QUIZ_PICTURE_PATH.source.startsWith('^')).toBe(true);
    expect(pathParts(FILE)).toBe(null);
    expect(handoutFilePathParts(FILE)).toBe(null);
  });

  function fakeFetch(answer) {
    const sent = [];
    const fetcher = async (url, init) => {
      sent.push({ url, method: init.method, body: init.body });
      return answer(url, init);
    };
    return { fetcher, sent };
  }
  const json = (status, body) =>
    new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

  it('signDownloads and remove take one in quiz-pictures, by that bucket’s address', async () => {
    const f = fakeFetch((url, init) =>
      init.method === 'POST'
        ? json(
            200,
            JSON.parse(init.body).paths.map(p => ({ path: p, signedURL: `/object/sign/quiz-pictures/${p}?t=1` })),
          )
        : json(200, []),
    );
    const store = storageRest(f.fetcher, 'https://proj.supabase.co/', 'k');
    expect(await store.signDownloads([FILE], 600, QUIZ_PICTURE_BUCKET)).toEqual({
      [FILE]: `https://proj.supabase.co/storage/v1/object/sign/quiz-pictures/${FILE}?t=1`,
    });
    expect(f.sent[0]).toMatchObject({
      url: 'https://proj.supabase.co/storage/v1/object/sign/quiz-pictures',
      body: JSON.stringify({ expiresIn: 600, paths: [FILE] }),
    });
    await store.remove([FILE], QUIZ_PICTURE_BUCKET);
    expect(f.sent[1]).toMatchObject({
      url: 'https://proj.supabase.co/storage/v1/object/quiz-pictures',
      method: 'DELETE',
      body: JSON.stringify({ prefixes: [FILE] }),
    });
  });

  it('a picture is never taken in another bucket, nor another bucket’s file in quiz-pictures', async () => {
    const f = fakeFetch(() => json(200, []));
    const store = storageRest(f.fetcher, 'https://proj.supabase.co/', 'k');
    for (const step of [
      () => store.signDownloads([FILE], 600),
      () => store.signDownloads([FILE], 600, FILE_BUCKET),
      () => store.remove([FILE], BUCKET),
      () => store.signDownloads([`${C}/${QZ}.html`], 600, QUIZ_PICTURE_BUCKET),
      () => store.remove([`${C}/${QZ}/${PIC}.png`], QUIZ_PICTURE_BUCKET),
      () => store.signUpload(FILE, QUIZ_PICTURE_BUCKET),
      () => store.read(FILE, 10, QUIZ_PICTURE_BUCKET),
      () => store.overwrite(FILE, new Uint8Array(1)),
    ]) {
      await expect(step()).rejects.toThrow('storage path');
    }
    expect(f.sent).toEqual([]);
  });
});

describe('the SQL builds exactly the keys the route reads', () => {
  const file = readFileSync(new URL('../migrations/2026120804_quiz_pictures.sql', import.meta.url), 'utf-8');
  const at = file.indexOf('create or replace function student_submit.quiz_picture(');
  const fn = file.slice(at, file.indexOf('$function$;', at));

  it('quiz_picture answers a refusal or exactly the route’s keys, in that order', () => {
    const built = [...fn.matchAll(/jsonb_build_object\(([\s\S]*?)\)(?:;|\s*$)/g)].map(m =>
      [...m[1].matchAll(/'([a-z_]+)',/g)].map(x => x[1]),
    );
    expect(built).toEqual([['ok', 'error'], ['ok', 'error'], ['ok', 'error'], PICTURE_KEYS]);
  });

  it('the bucket and the path come from the one place each is made', () => {
    expect(fn).toContain("'bucket', public._quiz_picture_bucket()");
    expect(fn).toContain("'path', public._quiz_picture_path(_p.course_id, _p.assessment_id, _p.id, _p.mime)");
    expect(file).toContain("select 'quiz-pictures'::text;");
    expect(file).toContain("case p_mime when 'image/webp' then '.webp' else '.jpg' end");
  });
});
