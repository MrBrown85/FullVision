/**
 * The student app's contract (docs/api/student-app.json, OpenAPI 3.1) against what student-submit really answers.
 *
 * The iPhone app's calls are written from that file, so a key the function sends and the file lacks, or the other way
 * about, fails here. Each reply goes through the function's real handler with a stand-in database.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import Ajv from 'ajv';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { readCardKey } from '../supabase/functions/_shared/card-key.ts';
import { makeHandler } from '../supabase/functions/student-submit/handler.ts';
import { FAKE_KEY } from './helpers/card-key-fake.js';
import { CECE, LAB, PAGE_JPEG, THUMB_JPEG, fakeWorld } from './helpers/fake-send-world.js';
import { packedMath } from './helpers/student-math.js';
import { openStudentPage } from './helpers/student-page-context.js';

const doc = JSON.parse(readFileSync(resolve(import.meta.dirname, '../docs/api/student-app.json'), 'utf8'));
const id = n => '7e570000-0000-4000-8000-' + String(n).padStart(12, '0');
const SESSION = 'a'.repeat(64);
const CLASSES = [{ enrollment_id: id(1), student: { first_name: 'Cece' }, course: { name: 'Science 8', block: 'B' } }];

/* The file's schemas, strict: an object that names its keys takes no other. The file itself says an app ignores a key
   it does not know; here one is a change to the contract nobody wrote down. */
const strict = v => {
  if (Array.isArray(v)) return v.map(strict);
  if (!v || typeof v !== 'object') return v;
  const out = Object.fromEntries(Object.entries(v).map(([k, x]) => [k, strict(x)]));
  if ([out.type].flat().includes('object') && out.properties && typeof out.properties === 'object')
    out.additionalProperties = false;
  return out;
};
const ajv = new Ajv({ allErrors: true, unknownFormats: 'ignore' });
ajv.addSchema({ $id: 'doc', components: strict(doc.components) });
const check = (name, value) => {
  const ok = ajv.validate({ $ref: 'doc#/components/schemas/' + name }, value);
  expect(ok ? null : ajv.errorsText(ajv.errors, { separator: '\n' })).toBeNull();
};

let math;
let key;
let T;
beforeAll(async () => {
  math = await packedMath();
  key = await readCardKey(FAKE_KEY);
  T = openStudentPage().T;
});

// Asks the address the contract names, with a body its request schema takes. `answer`: the database's, or a function
// of its statement.
async function ask(path, body, answer, store) {
  const op = doc.paths[path].post;
  const request = op.requestBody.content['application/json'].schema;
  if (request.$ref) check(request.$ref.split('/').pop(), body);
  const handle = makeHandler({
    region: 'ca-central-1',
    ipKey: 'test-key',
    cardKey: key,
    log: () => {},
    math,
    db: {
      call: async (sql, params) =>
        JSON.parse(JSON.stringify(typeof answer === 'function' ? await answer(sql, params) : answer)),
    },
    store: store || {
      signDownloads: async paths => Object.fromEntries(paths.map(p => [p, 'https://files.example/' + p])),
    },
  });
  const res = await handle(
    new Request('https://x.supabase.co/functions/v1/student-submit' + path, {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  );
  return { status: res.status, body: await res.json() };
}

// The sample class as a real one: uuids for its made-up ids.
function page(system, second) {
  const known = {};
  let n = 900;
  const text = JSON.stringify(T.demoPage(system, second ? 'demo-cece-hum' : undefined));
  return JSON.parse(text.replace(/"(demo-[^"]*)"/g, (_, v) => '"' + (known[v] = known[v] || id(++n)) + '"'));
}

describe('what student-submit answers is what the contract says', () => {
  it('card', async () => {
    const card = {
      ok: true,
      kind: 'card',
      student: { first_name: 'Cece' },
      course: { name: 'Science 8', block: 'B' },
      check: 'identity',
      also_password: false,
    };
    check('CardReply', (await ask('/card', { code: 'P3R8-WD4K' }, card)).body);
  });

  it('verify, with no browser origin, as an app sends it', async () => {
    const { body, status } = await ask(
      '/verify',
      { code: 'P3R8-WD4K', birthday: '2012-05-15' },
      { ok: true, new_session: true, expires_at: null, enrollment_id: id(1), classes: CLASSES },
    );
    expect(status).toBe(200);
    expect(body.session_token).toMatch(/^[0-9a-f]{64}$/);
    check('VerifyReply', body);
  });

  it('add-card joins the session, and done ends it', async () => {
    const { body } = await ask(
      '/add-card',
      { code: 'P3R8-WD4K', student_number: '1234567', session: SESSION },
      { ok: true, new_session: false, expires_at: null, enrollment_id: id(1), classes: CLASSES },
    );
    expect(body.session_token).toBeNull();
    check('VerifyReply', body);
    check('DoneReply', (await ask('/done', { session: SESSION }, { ok: true })).body);
  });

  for (const system of ['proficiency', 'both', 'letter']) {
    it(`page, both sample classes: ${system}`, async () => {
      for (const second of [false, true]) {
        const { body } = await ask('/page', { session: SESSION, enrollment_id: id(1), shape: 2 }, page(system, second));
        expect(body.results).toBeTruthy();
        check('PageReply', body);
      }
    });
  }

  it('seen and version', async () => {
    const sent = { session: SESSION, enrollment_id: id(1), assessment_ids: [id(2)] };
    check('SeenReply', (await ask('/seen', sent, { ok: true, seen: 1 })).body);
    check('VersionReply', (await ask('/version', {}, null)).body);
  });

  it('a handout: its pages, and its original when one was kept', async () => {
    const sent = { session: SESSION, enrollment_id: id(1), resource_id: id(3) };
    const pages = [2, 1].map(n => ({ page: n, path: `${id(4)}/handouts/${id(3)}/${n}.jpg` }));
    const { body } = await ask('/handout-links', sent, { ok: true, bucket: 'student-photos', pages });
    expect(body.pages.map(p => p.page)).toEqual([1, 2]);
    check('HandoutLinksReply', body);
    const file = {
      has_original: true,
      bucket: 'handout-files',
      path: `${id(4)}/${id(3)}.pdf`,
      bytes: 9,
      title: 'Guide',
    };
    const original = await ask('/handout-original', sent, { ok: true, ...file });
    expect(original.body.url).toMatch(/\.pdf$/);
    check('HandoutOriginalReply', original.body);
    check('HandoutOriginalReply', (await ask('/handout-original', sent, { ok: true, has_original: false })).body);
  });

  it('bulletins: the list, Seen, a reaction and a file’s pages', async () => {
    const me = { session: SESSION, enrollment_id: id(1) };
    const file = { id: id(8), kind: 'pdf', title: 'Cell Theory', page_count: 2, position: 1 };
    const plain = { kind: 'announcement', body: 'Bring a question.', link_url: null, link_title: null, files: [file] };
    const when = { posted_at: '2026-12-18T17:00:00Z', edited_at: null, seen_at: null };
    const rest = { pinned: false, pinned_until: null, assessment_id: null, reactions_on: true, reaction: 'got_it' };
    const list = { ok: true, bulletins: [{ id: id(7), ...plain, ...when, ...rest }], new: [{ ...me, count: 1 }] };
    check('BulletinsReply', (await ask('/bulletins', me, list)).body);
    check('SeenReply', (await ask('/bulletin-seen', { ...me, bulletin_ids: [id(7)] }, { ok: true, seen: 1 })).body);
    const one = { ...me, bulletin_id: id(7) };
    check(
      'BulletinReactReply',
      (await ask('/bulletin-react', { ...one, word: 'done' }, { ok: true, reaction: 'done' })).body,
    );
    check(
      'BulletinReactReply',
      (await ask('/bulletin-react', { ...one, word: null }, { ok: true, reaction: null })).body,
    );
    const pages = [2, 1].map(page => ({ page, path: `${id(4)}/${id(8)}/${page}.jpg` }));
    const { body } = await ask(
      '/bulletin-files',
      { ...me, bulletin_file_id: id(8) },
      { ok: true, bucket: 'bulletin-files', file_id: id(8), bulletin_id: id(7), ...file, pages },
    );
    expect(body.pages.map(p => p.page)).toEqual([1, 2]);
    check('BulletinFilesReply', body);
  });

  it('reflections: the list, the questions and the answers', async () => {
    const me = { session: SESSION, enrollment_id: id(1) };
    const row = { id: id(7), title: 'Exit Reflection', description: 'The unit', minutes: null };
    const when = { opens_on: '2026-12-01', closes_on: null, sent_at: null };
    const list = { ok: true, v: 1, questionnaires: [{ ...row, state: 'open', ...when }], reports: [] };
    check('ReflectionsReply', (await ask('/forms', me, list)).body);
    // Every kind's options, as Demo Mode's teacher-built reflection and a ready-made one have them.
    const options = [
      { required: true, subtitle: 'One line', long: false },
      { levels: 5, low: 'Not Yet', high: 'Could Teach It' },
      { choices: ['Labs', 'Notes'], multiple: false, other: true, shuffle: true, dropdown: true },
      { statements: ['I asked questions'], choices: ['Never', 'Always'] },
      { labels: ['A goal'], optional: true, starters: ['Next time I’ll…'] },
      { steps: ['Beginning', 'Growing', 'Confident', 'Leading'], why: 'Why?' },
    ];
    const question = { kind: 'text', prompt: 'How did it go?', prompt_translations: null, teacher_only: false };
    const questions = options.map((o, n) => ({ id: id(20 + n), ...question, options: o, core_ids: ['PAR'] }));
    const part = { id: id(7), kind: 'custom', title: 'Exit', theme: null, closes_on: null, grade: null, questions };
    const context = { course_goal: { text: 'Hand in labs on time', at: '2026-09-15T12:00:00Z' } };
    const one = { ...me, questionnaire_id: id(7) };
    const form = (await ask('/form', one, { ok: true, parts: [part], context })).body;
    check('ReflectionReply', form);
    expect(form.parts[0].questions.map(q => q.options)).toEqual(options);
    check('ReflectionReply', (await ask('/form', one, { ok: true, parts: [part], context: {} })).body);
    const sent = { ...one, answers: { [id(20)]: 'Well' } };
    check('AnswersReply', (await ask('/answer', sent, { ok: true, submitted_at: '2026-12-18T20:00:00Z' })).body);
    check('Error', (await ask('/answer', sent, { ok: false, error: 'invalid', question_id: id(20) })).body);
    check('Error', (await ask('/form', one, { ok: false, error: 'not_open_yet', opens_on: '2027-01-11' })).body);
  });

  describe('handing in, with the stand-in database and storage of the send tests', () => {
    const me = { session: SESSION, enrollment_id: CECE };
    const lab = { ...me, assessment_id: LAB };
    const size = { width: 900, height: 1200, bytes: PAGE_JPEG.length, thumb_bytes: THUMB_JPEG.length, from: 'photo' };
    const start = { ...lab, request_id: id(50), pages: [size], note: 'My lab' };
    const put = (world, files) =>
      files.forEach(f => {
        world.phoneUpload(f.upload_url, PAGE_JPEG);
        world.phoneUpload(f.thumb_upload_url, THUMB_JPEG);
      });
    let world;
    const say = async (path, body, reply, answer) => {
      const got = await ask(path, body, answer || world.db.call, world.store);
      check(reply, got.body);
      return got.body;
    };
    beforeEach(() => {
      world = fakeWorld({ sessionError: () => null });
      world.assessments[LAB].takes = { photos: true, files: false, writing: true, recording: false, link: false };
    });

    it('photos: start, finish, see them, replace, unsend', async () => {
      const begun = await say('/send-start', { ...start, followed_plan: 'yes' }, 'StartReply');
      expect(begun.state).toBe('sending');
      const finish = { ...me, submission_id: begun.submission_id, files: begun.files.map(f => f.file_id) };
      expect((await say('/send-finish', finish, 'Error')).missing).toEqual(finish.files);
      put(world, begun.files);
      expect((await say('/work', me, 'WorkReply')).assessments[0].sending).toBeTruthy();
      await say('/send-finish', finish, 'FinishReply');
      const work = await say('/work', me, 'WorkReply');
      expect(work.assessments[0]).toMatchObject({ takes: { photos: true }, sent: { pages: 1 }, sending: null });
      expect((await say('/file-links', lab, 'FileLinksReply')).files).toHaveLength(1);
      await say('/send-start', { ...start, request_id: id(51) }, 'Error');
      await say('/replace', { ...start, request_id: id(52) }, 'StartReply');
      expect((await say('/unsend', lab, 'UnsendReply')).unsent).toBe(true);
    });

    it('a revision, on its own routes', async () => {
      const begun = world.fns.send_start([SESSION, CECE, LAB, '[{}]', null, null, id(53), '']);
      const started = await say('/revise-start', start, 'StartReply', () => ({ ...begun, version: 2 }));
      put(world, started.files);
      const finish = { ...me, submission_id: started.submission_id, files: started.files.map(f => f.file_id) };
      const done = { ok: true, replayed: false, version: 2, sent_at: '2026-12-18T20:00:00Z', late: false, pages: 1 };
      await say('/revise-finish', finish, 'FinishReply', (sql, params) =>
        /send_paths/.test(sql)
          ? { ...world.fns.send_paths(params), version: 2 }
          : { ...done, submission_id: started.submission_id },
      );
      await say('/revise-unsend', lab, 'UnsendReply', { ok: true, unsent: true, cancelled: false, pages: 1 });
    });

    it('typed work: every kind of block, a save, another device’s draft, and handing it in alone', async () => {
      const body = {
        v: 1,
        blocks: [
          { t: 'h1', c: [{ x: 'Lab', b: true, i: true, u: true }] },
          {
            t: 'p',
            c: [
              { x: '2', sup: true },
              { x: 'a', h: 'y', a: 'https://example.com/' },
              { x: 'b', sub: true },
            ],
          },
          { t: 'ul', items: [{ c: [{ x: 'one' }], lvl: 1 }] },
          { t: 'table', rows: [[{ c: [{ x: 'cell' }] }]] },
        ],
      };
      const draft = { body, rev: 3, chars: 20, saved_at: '2026-12-18T20:00:00Z' };
      const sent = { submission_id: id(60), version: 1, sent_at: draft.saved_at, body, chars: 20 };
      const open = { ok: true, draft, sent: [{ ...sent, comments: [{ start: 0, end: 3, text: 'Good' }] }] };
      await say('/writing', lab, 'WritingReply', open);
      await say('/writing', lab, 'WritingReply', { ok: true, draft: null, sent: [] });
      const save = { ...lab, body, base_rev: 3 };
      await say('/writing-save', save, 'WritingSaveReply', { ok: true, rev: 4, chars: 20, saved_at: draft.saved_at });
      const { draft: theirs } = await say('/writing-save', save, 'Error', { ok: false, error: 'changed', draft });
      expect(theirs.body).toEqual(body);
      const done = {
        ok: true,
        replayed: false,
        submission_id: id(61),
        state: 'sent',
        version: 1,
        late: false,
        pages: 0,
      };
      const send = { ...start, pages: [], intent: 'new', draft_rev: 4 };
      await say('/writing-send', send, 'StartReply', { ...done, finish_by: null, sent_at: draft.saved_at, files: [] });
      await say('/writing-send', send, 'Error', { ok: false, error: 'draft_changed', rev: 5 });
    });

    it('what the teacher wants revised', async () => {
      const revision = {
        state: 'open',
        what_to_fix: 'Label each drawing.',
        revise_by: '2026-12-21',
        keep_grade: true,
        grade_hidden: false,
        first_version: 1,
        first_sent_at: '2026-12-10T20:00:00Z',
        revision_version: null,
        revision_sent_at: null,
        revision_note: null,
        revision_late: null,
        asked_at: '2026-12-17T20:00:00Z',
        criterion_ids: [id(70)],
        first_grade: { v: 1, value: 3, modifier: 0, comment: null, tags: {}, criteria: {}, checks: [] },
      };
      const marks = { pages: 1, work_pages: 2, notes: 1 };
      const reflection = {
        makes_sense: 'yes',
        question: null,
        plan: 'Label.',
        sent_at: '2026-12-11',
        answer_new: false,
      };
      const { assessments } = await say('/feedback', me, 'FeedbackReply', {
        ok: true,
        v: 1,
        reflect_on_feedback: true,
        show_my_learning: true,
        assessments: [
          { id: LAB, marks, revision, reflection },
          { id: id(71), marks: null, revision: null, reflection: null },
        ],
        last_plan: { assessment_id: LAB, plan: 'Label.', sent_at: '2026-12-11' },
      });
      expect(assessments[0].revision.what_to_fix).toBe(revision.what_to_fix);
    });
  });

  it('a refusal, with the tries left, and a malformed request', async () => {
    const wrong = { ok: false, error: 'wrong_identity', tries_left: 3 };
    const { body } = await ask('/verify', { code: 'P3R8-WD4K', birthday: '2012-05-15' }, wrong);
    expect(body).toEqual(wrong);
    check('Error', body);
    const bad = await ask('/seen', { session: SESSION, enrollment_id: id(1), assessment_ids: [] }, { ok: false });
    check('Error', bad.body);
  });

  // Apple's OpenAPI generator leaves out a key written as anyOf (or oneOf) with null and only warns: the Swift types
  // then have no `results` at all.
  it('a part that may be null says so in its own type', () => {
    const bad = [];
    const walk = (v, path) => {
      if (!v || typeof v !== 'object') return;
      if ([v.anyOf, v.oneOf].some(list => Array.isArray(list) && list.some(x => x.type === 'null'))) bad.push(path);
      Object.entries(v).forEach(([k, x]) => walk(x, path + '/' + k));
    };
    walk(doc, '');
    expect(bad).toEqual([]);
    expect(doc.components.schemas.Results.type).toEqual(['object', 'null']);
  });

  it('a key nobody wrote down fails', () => {
    expect(() => check('SeenReply', { ok: true, seen: 1, extra: 1 })).toThrow(/additional/);
  });
});
