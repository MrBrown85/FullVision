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

  it('page: what a returned grade counts by, the day undated work was first graded and their own total under Missing', async () => {
    const sample = page('both');
    const returned = sample.assessments.find(({ grade, status }) => grade && !status);
    Object.assign(returned, { date: null, first_graded_on: '2026-11-02' });
    const missing = { ...returned, id: id(2), status: 'NS', grade: null, previous: null, missing_out_of: 9 };
    sample.assessments.push(missing);
    const { body } = await ask('/page', { session: SESSION, enrollment_id: id(1), shape: 2 }, sample);
    const sent = Object.fromEntries(body.assessments.map(each => [each.id, each]));
    expect([sent[returned.id].first_graded_on, sent[missing.id].missing_out_of]).toEqual(['2026-11-02', 9]);
    check('PageReply', body);
  });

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
    const page = {
      bucket: 'handout-files',
      path: `${id(4)}/${id(3)}.html`,
      bytes: 120,
      title: 'Reading',
      kind: 'html',
    };
    const opened = await ask('/handout-file', sent, { ok: true, ...page });
    expect(opened.body.url).toMatch(/\.html$/);
    check('HandoutFileReply', opened.body);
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

  it('quizzes: the list, a try with every kind, saving, sending, a picture and what comes back', async () => {
    const me = { session: SESSION, enrollment_id: id(1) };
    const quiz = { ...me, assessment_id: id(30) };
    const row = { assessment_id: id(30), tries_left: 1, can_answer: true, closed: false, has_open_try: true };
    const list = { ok: true, quizzes: [{ ...row, opens_on: null, writes_on: null }] };
    check('QuizListReply', (await ask('/quiz-list', me, list)).body);
    // Every kind, with every body, a passage and a picture, as the database sends them.
    const ch = n => [0, 1].map(k => ({ id: id(n * 10 + k), text: 'Choice ' + k }));
    const kinds = [
      { kind: 'choice', multiple: true, choices: ch(40) },
      { kind: 'true_false', body: { picture: id(39) } },
      { kind: 'number', body: { unit: 'cm', fractions: true } },
      { kind: 'number', body: { unit_hidden: true } },
      { kind: 'text', body: { long: false, levels: ['One', 'Two', 'Three', 'Four'] } },
      { kind: 'short', passage: { id: id(38), title: 'The Trial', text: 'Two trays of beans.' } },
      { kind: 'blanks', body: { parts: ['Plants make food by ', { id: id(37) }, '.'], bank: ['photosynthesis'] } },
      {
        kind: 'match',
        choices: ch(41),
        body: { items: [0, 1].map(k => ({ id: id(36 - k), text: 'Item' })), reuse: false },
      },
      { kind: 'order', choices: ch(42) },
    ];
    const base = { prompt: 'Which?', points: 1, multiple: false, choices: null };
    const questions = kinds.map((k, n) => ({ id: id(60 + n), number: n + 1, ...base, ...k }));
    const tried = { number: 1, sent: false, started_at: '2026-12-18T17:00:00Z', sent_at: null, reopened: false };
    const info = { tries: 2, tries_left: 1, closed: false, closes_on: null, opens_on: null, writes_on: null };
    const answers = { [id(60)]: [id(400)], [id(61)]: true, [id(62)]: '2 1/4 cm', [id(66)]: { [id(37)]: 'photo' } };
    const open = { ok: true, quiz: info, try: tried, sent_tries: 0, can_answer: true, can_try_again: false };
    const versions = { [id(60)]: 2 };
    const got = (await ask('/quiz', quiz, { ...open, questions, answers, versions, changed: [id(60)] })).body;
    check('QuizReply', got);
    expect(got.questions.map(q => q.kind)).toEqual(kinds.map(k => k.kind));
    expect(got.questions[1].picture).toBe(id(39));
    check('QuizReply', (await ask('/quiz', { ...quiz, new_try: true }, { ...open, try: null, questions: [] })).body);
    const saving = { ...quiz, question_id: id(62), answer: '2 1/4 cm', version: 1 };
    const saved = { ok: true, question_id: id(62), saved_at: '2026-12-18T17:01:00Z', version: 1, changed: [] };
    check('QuizSaveReply', (await ask('/quiz-save', saving, saved)).body);
    check('QuizSaveReply', (await ask('/quiz-save', { ...saving, answer: null }, saved)).body);
    check('Error', (await ask('/quiz-save', saving, { ok: false, error: 'bad_answer', question_id: id(62) })).body);
    const sent = { ok: true, try: 1, sent_at: '2026-12-18T17:05:00Z', tries_left: 1, can_try_again: true };
    check('QuizSendReply', (await ask('/quiz-send', quiz, sent)).body);
    // Back: the answers shown, with a note, a level and Corrections; waiting for a classmate; not back.
    const marked = questions.map((q, n) => ({
      ...q,
      your_answer: answers[q.id] ?? null,
      result: n === 4 ? 'level' : 'right',
      level: n === 4 ? 3 : undefined,
      note: n ? null : 'Read it again.',
      answer: q.kind === 'short' ? ['cm'] : null,
      why: null,
      accepted: null,
      can_fix: n === 0,
      fix: null,
    }));
    const total = { earned: 7.5, possible: 9 };
    const back = { ok: true, returned: true, shows: 'answers', total, questions: marked };
    const fixing = { back: 'half', sent: false, closed: false };
    check('QuizResultReply', (await ask('/quiz-result', quiz, back)).body);
    check('QuizResultReply', (await ask('/quiz-result', quiz, { ...back, corrections: fixing })).body);
    check('QuizResultReply', (await ask('/quiz-result', quiz, { ...back, wait: true })).body);
    check('QuizResultReply', (await ask('/quiz-result', quiz, { ok: true, returned: false })).body);
    const fixes = { ...quiz, fixes: [{ question_id: id(60), answer: [id(401)], why: 'I misread it.' }] };
    check('QuizFixReply', (await ask('/quiz-fix', fixes, { ok: true, sent_at: '2026-12-19T17:00:00Z' })).body);
    check('Error', (await ask('/quiz-fix', fixes, { ok: false, error: 'not_fixable' })).body);
    const pic = { ...quiz, picture_id: id(39) };
    const path = `${id(2)}/${id(30)}/${id(39)}.webp`;
    const file = { bucket: 'quiz-pictures', picture_id: id(39), assessment_id: id(30), mime: 'image/webp', bytes: 900 };
    const shown = (await ask('/quiz-picture', pic, { ok: true, ...file, description: 'A graph', path })).body;
    check('QuizPictureReply', shown);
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
      const group = await say('/group-links', lab, 'FileLinksReply', (sql, params) => {
        const own = world.fns.file_links(params);
        return { ...own, files: own.files.map(f => ({ ...f, mine: true })) };
      });
      expect(group.files[0].mine).toBe(true);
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

    it('the Word file typed work came from, kept for the teacher', async () => {
      const sub = id(62);
      const path = `${id(63)}/${sub}.docx`;
      const docx = new Uint8Array(readFileSync(resolve(import.meta.dirname, '../ios/StudentAppTests/lab.docx')));
      const store = {
        signUpload: async p => 'https://files.example/upload/' + p,
        read: async () => ({ bytes: docx }),
        remove: async () => {},
      };
      const kept = { ...me, submission_id: sub };
      const where = { ok: true, bucket: 'work-originals', path, finish_by: '2026-12-18T22:00:00Z' };
      const started = await ask('/original-start', { ...kept, bytes: docx.length }, where, store);
      check('OriginalStartReply', started.body);
      const done = await ask(
        '/original-finish',
        kept,
        sql => (/original_where/.test(sql) ? where : { ok: true, bytes: docx.length }),
        store,
      );
      check('OriginalFinishReply', done.body);
      expect(done.body.bytes).toBe(docx.length);
    });

    it('a PowerPoint file handed in as it is', async () => {
      const sub = id(64);
      const path = `${id(65)}/${sub}.pptx`;
      const pptx = new Uint8Array(readFileSync(resolve(import.meta.dirname, 'fixtures/pptx/two-slides.pptx')));
      const store = {
        signUpload: async p => 'https://files.example/upload/' + p,
        read: async () => ({ bytes: pptx }),
        remove: async () => {},
      };
      const begin = { ...lab, intent: 'new', kind: 'pptx', bytes: pptx.length, note: null, request_id: id(66) };
      const where = { ok: true, bucket: 'work-originals', path, kind: 'pptx' };
      const started = await ask(
        '/file-start',
        begin,
        { ...where, submission_id: sub, state: 'sending', late: false, finish_by: '2026-12-19T22:00:00Z' },
        store,
      );
      check('FileStartReply', started.body);
      expect(started.body.upload_url).toContain('.pptx');
      const done = await ask(
        '/file-finish',
        { ...me, submission_id: sub },
        sql =>
          /file_where/.test(sql) ? where : { ok: true, replayed: false, sent_at: '2026-12-19T20:00:00Z', late: false },
        store,
      );
      check('FileFinishReply', done.body);
      const again = await ask('/file-start', begin, { ok: true, submission_id: sub, state: 'sent' }, store);
      check('FileStartReply', again.body);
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
      const { assessments } = await say('/feedback', { ...me, shape: 2 }, 'FeedbackReply', {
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

  it('feedback with a returned revision: its Compare Versions, worked out by the server', async () => {
    const sample = page('both');
    const graded = sample.assessments.find(a => a.grade && a.tag_ids?.length);
    const first = { v: 1, value: null, modifier: 0, comment: null, tags: {}, criteria: {}, checks: [] };
    for (const tag of graded.tag_ids) first.tags[tag] = { value: 2, modifier: 0, comment: null };
    const revision = { state: 'returned', criterion_ids: [], first_grade: first, first_version: 1 };
    const feedback = { ok: true, v: 1, assessments: [{ id: graded.id, marks: null, revision, reflection: null }] };
    const asked = { session: SESSION, enrollment_id: id(1), shape: 2 };
    const { body } = await ask('/feedback', asked, sql => (/student_page|\bpage\(/.test(sql) ? sample : feedback));
    check('FeedbackReply', body);
    expect(body.results.before[graded.id].rows.length).toBeGreaterThan(0);
  });

  it('markup: the marks given on a piece, as the student sees them', async () => {
    const sent = { session: SESSION, enrollment_id: id(1), assessment_id: id(2) };
    const marks = [
      { id: 'm1', type: 'tick', x: 0.1, y: 0.2, color: 'green' },
      { id: 'm2', type: 'note', x: 0.5, y: 0.5, text: 'Label it.' },
      {
        id: 'm3',
        type: 'pen',
        color: 'red',
        width: 0.004,
        points: [
          [0.1, 0.2],
          [0.3, 0.2],
        ],
      },
      {
        id: 'm4',
        type: 'highlight',
        color: 'blue',
        points: [
          [0.1, 0.8],
          [0.5, 0.8],
        ],
      },
      { id: 'm5', type: 'cross', x: 0.9, y: 0.9 },
    ];
    const files = [
      { file_id: id(5), given_at: '2026-12-10T20:15:00Z', marks: { v: 1, marks } },
      { file_id: id(6), given_at: null, marks: null },
    ];
    const { body } = await ask('/markup', sent, { ok: true, files });
    expect(body.files[0].marks.marks).toHaveLength(5);
    check('MarkupReply', body);
  });

  it('group work: the pieces done One per Group, and Work Together', async () => {
    const me = { session: SESSION, enrollment_id: id(1) };
    const piece = { ...me, assessment_id: id(30) };
    const groups = {
      ok: true,
      assessments: [
        { id: id(30), members: 3, sent: true, pages: 4, you_sent: false, first_sent_at: '2026-12-18T17:00:00Z' },
      ],
    };
    check('GroupWorkReply', (await ask('/group-work', me, groups)).body);
    const member = (n, started) => ({
      id: id(n),
      name: 'Student ' + n,
      joined_at: '2026-12-18T17:00:00Z',
      started_it: started,
    });
    const team = (state, code, members) => ({
      ok: true,
      team: {
        state,
        code,
        members,
        can_start: state === 'none',
        needs_ok: true,
        max: 4,
        by_teacher: false,
        already_sent: false,
      },
    });
    check('TeamReply', (await ask('/team', piece, team('none', null, []))).body);
    check('TeamReply', (await ask('/team-start', piece, team('asking', 'KTVM', [member(1, true)]))).body);
    const joined = team('ok', 'KTVM', [member(2, true), member(1, false)]);
    check('TeamReply', (await ask('/team-join', { ...piece, code: 'k-tvm' }, joined)).body);
    check(
      'TeamReply',
      (await ask('/team-remove', { ...piece, member_id: id(2) }, team('ok', 'KTVM', [member(1, false)]))).body,
    );
    check('TeamReply', (await ask('/team-leave', piece, team('none', null, []))).body);
    check('Error', (await ask('/team-join', { ...piece, code: 'ZZZZ' }, { ok: false, error: 'wrong_code' })).body);
  });

  it('reflect on feedback: a plan, a question, the answer and it seen', async () => {
    const piece = { session: SESSION, enrollment_id: id(1), assessment_id: id(30) };
    const at = '2026-12-18T17:00:00Z';
    const kept = { makes_sense: 'yes', question: null, plan: 'Next time I’ll label it.', went_well: null, sent_at: at };
    const plan = { makes_sense: 'yes', plan: 'Next time I’ll label it.' };
    check('ReflectReply', (await ask('/reflect', { ...piece, reflection: plan }, { ok: true, reflection: kept })).body);
    const asked = { ...piece, reflection: { makes_sense: 'not_sure', question: 'What does focus mean?' } };
    check('Error', (await ask('/reflect', asked, { ok: false, error: 'already_answered' })).body);
    const answered = {
      sense_now: 'not_sure',
      follow_up: 'Why?',
      plan: null,
      answer: 'Look again.',
      follow_up_answer: null,
    };
    const reply = { ...piece, reply: { sense_now: 'not_sure', follow_up: 'Why?' } };
    check('ReflectReply', (await ask('/reply', reply, { ok: true, reflection: answered })).body);
    const seen = { session: SESSION, enrollment_id: id(1), assessment_ids: [id(30)] };
    check('AnswerSeenReply', (await ask('/answer-seen', seen, { ok: true, seen: 1 })).body);
  });

  it('recordings: the list, a recording, a part uploaded, renamed and thrown away, links, send, unsend and a link', async () => {
    const me = { session: SESSION, enrollment_id: id(1) };
    const piece = { ...me, assessment_id: id(30) };
    const settings = {
      takes_recording: true,
      takes_link: true,
      minutes: 3,
      per: 'all',
      open: true,
      closes_on: null,
      late_now: false,
      self_groups: false,
      self_group_max: null,
    };
    const summary = { status: 'draft', parts: 1, ms: 4200, last_at: '2026-12-18T17:00:00Z', new_from_partner: 0 };
    const listed = { ok: true, recordings: [{ assessment_id: id(30), settings, summary }] };
    check('RecListReply', (await ask('/rec-list', me, listed)).body);
    const path = `${id(5)}/${id(30)}/${id(1)}/${id(40)}`;
    const part = {
      id: id(40),
      name: 'Opening',
      by: id(1),
      speakers: [],
      ms: 4200,
      keep: [[0, 4200]],
      peaks: [10, 80],
      mime: 'audio/mp4',
      at: '2026-12-18T17:00:00Z',
      state: 'ready',
      bytes: 33000,
    };
    const rec = {
      ok: true,
      assessment_id: id(30),
      me: id(1),
      status: 'draft',
      sent_at: null,
      sent_by: null,
      can_unsend: false,
      target_ms: 180000,
      target_per: 'all',
      parts: [part],
      members: [{ id: id(1), name: 'Cece A.', initials: 'CA' }],
      link: null,
      revise: null,
      transcript: null,
      settings,
    };
    check('RecReply', (await ask('/rec', piece, rec)).body);
    const start = {
      ...piece,
      name: null,
      ms: 4200,
      peaks: [10, 80],
      mime: 'audio/mp4',
      bytes: 33000,
      request_id: id(41),
    };
    const started = {
      ok: true,
      replayed: false,
      part_id: id(40),
      finish_by: null,
      part,
      bucket: 'student-audio',
      path,
    };
    const store = { signUpload: async p => 'https://files.example/up/' + p };
    check('RecPartStartReply', (await ask('/rec-part-start', start, started, store)).body);
    const named = { ...me, part_id: id(40), patch: { name: 'Opening', keep: [[0, 4000]] } };
    check('RecPartReply', (await ask('/rec-part-update', named, { ok: true, part })).body);
    check(
      'RecDeleteReply',
      (await ask('/rec-part-delete', { ...me, part_id: id(40) }, { ok: true, deleted: true })).body,
    );
    const where = { ok: true, bucket: 'student-audio', parts: [{ id: id(40), path }] };
    check('RecLinksReply', (await ask('/rec-links', piece, where)).body);
    const sent = {
      ok: true,
      replayed: false,
      submission_id: id(42),
      sent_at: '2026-12-18T17:05:00Z',
      late: false,
      parts: 1,
      ms: 4200,
    };
    check('RecSendReply', (await ask('/rec-send', { ...piece, request_id: id(43) }, sent)).body);
    check('RecUnsendReply', (await ask('/rec-unsend', piece, { ok: true, unsent: true })).body);
    const link = { ...piece, url: 'https://example.com/my-talk', request_id: id(44) };
    const linked = { ok: true, replayed: false, submission_id: id(45), url: link.url, at: '2026-12-18T17:06:00Z' };
    check('RecLinkReply', (await ask('/rec-link', link, linked)).body);
    check('Error', (await ask('/rec-send', { ...piece, request_id: id(43) }, { ok: false, error: 'no_parts' })).body);
    const moved = { ...me, part_id: id(40), before_id: null };
    check('RecOrderReply', (await ask('/rec-part-move', moved, { ok: true, order: [id(46), id(40)] })).body);
    const split = { ...me, part_id: id(40), at: 2000, request_id: id(47) };
    const halves = { ok: true, replayed: false, part, second: { ...part, id: id(48) }, order: [id(40), id(48)] };
    check('RecSplitReply', (await ask('/rec-part-split', split, halves)).body);
    const who = { ...me, part_id: id(40), patch: { speakers: [id(1), id(2)] } };
    check('RecPartReply', (await ask('/rec-part-update', who, { ok: true, part })).body);
    const lines = [{ at: 0, part: id(40), text: 'In 1917 the government brought in conscription.' }];
    const withWords = { ...piece, request_id: id(49), transcript: { lang: 'en', lines } };
    check('RecSendReply', (await ask('/rec-send', withWords, sent)).body);
    const feedback = {
      ok: true,
      returned: true,
      comments: [
        { id: 'c1', at: 1200, crit: id(50), text: 'Clear opening.', mark: false },
        { id: 'mk-1', at: 3000, crit: id(50), text: '', mark: true },
      ],
      criteria: [{ id: id(50), name: 'Communicating', level: 3, modifier: 0 }],
    };
    check('RecFeedbackReply', (await ask('/rec-feedback', piece, feedback)).body);
  });

  it('a take kept on the server as it is recorded: started, its links, the list, read back and dropped', async () => {
    const device = 'd0d0d0d0-0000-4000-8000-000000000001';
    const me = { session: SESSION, enrollment_id: id(1) };
    const at = seq => ({ seq, path: `${id(5)}/${id(30)}/${id(1)}/${id(60)}/${seq}` });
    const take = {
      take_id: id(60),
      assessment_id: id(30),
      mime: 'audio/mp4',
      started_at: '2026-12-19T18:00:00+00:00',
      last_at: '2026-12-19T18:00:20+00:00',
      pieces: 2,
      ms: 20000,
      landed: 2,
      bytes: 160000,
      elsewhere: false,
    };
    const store = {
      signUpload: async path => 'https://up.example/' + path,
      signDownloads: async paths => Object.fromEntries(paths.map(p => [p, 'https://dl.example/' + p])),
    };
    const start = { ...me, device, assessment_id: id(30), take_id: id(60), mime: 'audio/mp4' };
    check('TakeStartReply', (await ask('/rec-take-start', start, { ok: true, replayed: false, take })).body);
    const exists = { ok: false, error: 'take_exists', take_id: id(61), started_at: '2026-12-19T17:00:00+00:00' };
    check('Error', (await ask('/rec-take-start', start, exists)).body);
    check('TakeStartRequest', { ...start, replace_take: id(61) });
    const links = { ...me, device, take_id: id(60), from: 0, count: 2, ms: [[0, 10000]] };
    const named = { ok: true, take, bucket: 'student-takes', paths: [at(0), at(1)], landed: [[0, 80000]] };
    const linked = (await ask('/rec-take-links', links, named, store)).body;
    check('TakeLinksReply', linked);
    expect(linked.links.map(l => l.seq)).toEqual([0, 1]);
    check(
      'TakeListReply',
      (await ask('/rec-take-list', { ...me, device, assessment_id: id(30) }, { ok: true, takes: [take] })).body,
    );
    const pieces = [
      { ...at(0), bytes: 80000 },
      { ...at(1), bytes: 80000 },
    ];
    const read = { ok: true, take, bucket: 'student-takes', pieces, more: false };
    check(
      'TakeReadReply',
      (await ask('/rec-take-read', { ...me, device, take_id: id(60), from: 0 }, read, store)).body,
    );
    check('TakeDropReply', (await ask('/rec-take-drop', { ...me, take_id: id(60) }, { ok: true, dropped: true })).body);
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
