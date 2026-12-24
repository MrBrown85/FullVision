/**
 * A picture on a quiz question (Quiz Answers Board, Stage 4, slice T6; docs/plans/quizzes-plan.md;
 * docs/decisions/2026-12-08-quiz-pictures.md; migrations/2026120804_quiz_pictures.sql).
 *
 * - shared/quiz-picture-shrink.ts: 1600 px on the long side, never enlarged; WebP, or a JPEG (its metadata cut)
 *   where the canvas cannot make WebP; the quality steps down to 2 MB; HEIC this browser cannot open, and a file
 *   that is not a picture, refused in plain words.
 * - shared/data-quiz-kinds.ts: a picture's id in any kind's body, as save_quiz takes it.
 * - teacher/quiz-creator-picture.ts: the question's picture in and out of the card's model; a picture with no
 *   Description holds the save.
 * - shared/data-quiz-pictures*.js, signed in: held until the save, then kept in the photo queue; started once the
 *   save has answered, with the Description; uploaded to its one name in quiz-pictures with its type, never over a
 *   file; finished under the batch's key; a Description changed later through the outbox; the server's list read in;
 *   a start refused (its shape, an id already removed, the quiz gone, another teacher's, no such function) let go
 *   once with the sync dot saying so, and one with no answer tried again; a copy's pictures under new ids, their
 *   Description and type read from the server's record even when this device never opened them, and a source that
 *   cannot be read tried again, then let go on the sync dot, never sent with made-up words. Demo Mode keeps them and
 *   sends nothing. A picture that cannot be shown says so in words.
 * - s/quiz-picture.ts and the student's model and view: the picture from a reply, under the question's words, its
 *   Description as alt text through esc, and Demo Mode's sample.
 */
import { newQuestion, newQuiz } from '../data-api/quizMade.ts';
import { saveMadeQuiz } from '../data-api/quizMaking.ts';
import { describePicture } from '../data-api/quizPictures.ts';
import { appSource } from './helpers/app-source.js';
import './setup.js';
import { parseHTML } from 'linkedom';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';
import { runInThisContext } from 'vm';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { U, signIn, seedClass, clearClass, settle, serverSaysStudentPageOn } from './helpers/pin-save-paths.js';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
runInThisContext(appSource(resolve(root, 'shared/offline-queue.ts')), {
  filename: 'shared/offline-queue.ts',
});
const queueSource = '{' + appSource(resolve(root, 'shared/photo-queue.ts')) + '\n}';
runInThisContext(appSource(resolve(root, 's/quiz-model.ts')) + '\nglobalThis.StudentQuizModel = StudentQuizModel;');
const V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

const CID = U(1);
const AID = U(31);
const T1 = U(41);
const C1 = '11111111-1111-4111-8111-111111111111';
const C2 = '22222222-2222-4222-8222-222222222222';

/* ── Made ready in the browser ─────────────────────────────────── */

/** A canvas stand-in: what was asked of it, and the blobs it gives back. */
function surface({ webp = true, sizes = [], fail = false } = {}) {
  const asked = [];
  let n = 0;
  return {
    asked,
    decode: async () => {
      if (fail) throw new Error('cannot read');
      return { width: 4000, height: 3000, source: {}, close: () => asked.push('closed') };
    },
    encode: async (pic, w, h, type, q) => {
      asked.push({ w, h, type, q });
      const out = type === 'image/webp' && !webp ? 'image/png' : type;
      const size = sizes[n++] ?? 1000;
      return new Blob([new Uint8Array(size)], { type: out });
    },
  };
}
const jpegFile = () => new File([new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0])], 'photo.jpg');

describe('a picture made ready on the device', () => {
  it('is drawn 1600 px on its long side and saved as WebP', async () => {
    const s = surface();
    const out = await QuizPictureShrink.prepare(jpegFile(), { surface: s });
    expect(out).toMatchObject({ ok: true, mime: 'image/webp', width: 1600, height: 1200 });
    expect(s.asked[0]).toEqual({ w: 1600, h: 1200, type: 'image/webp', q: 0.85 });
    expect(s.asked).toContain('closed');
  });

  it('is never made larger', () => {
    expect(QuizPictureShrink.sizeFor(800, 300)).toEqual({ width: 800, height: 300 });
    expect(QuizPictureShrink.sizeFor(1200, 4800)).toEqual({ width: 400, height: 1600 });
  });

  it('is a JPEG where the canvas cannot make WebP (Safari)', async () => {
    const s = surface({ webp: false });
    const out = await QuizPictureShrink.prepare(jpegFile(), { surface: s });
    expect(out).toMatchObject({ ok: true, mime: 'image/jpeg' });
    expect(out.blob.type).toBe('image/jpeg');
    expect(s.asked.filter(x => x.type).map(x => x.type)).toEqual(['image/webp', 'image/jpeg']);
  });

  it('steps its quality down to 2 MB, and is refused when even the lowest is over', async () => {
    const big = 2097153;
    const fits = await QuizPictureShrink.prepare(jpegFile(), { surface: surface({ sizes: [big, big, 2097152] }) });
    expect(fits).toMatchObject({ ok: true });
    expect(fits.blob.size).toBe(2097152);
    const over = await QuizPictureShrink.prepare(jpegFile(), { surface: surface({ sizes: [big, big, big, big] }) });
    expect(over).toEqual({ ok: false, reason: 'too_large' });
  });

  it('a HEIC this browser cannot open, a file that is not a picture, and an empty one, each in plain words', async () => {
    const heic = new File([new Uint8Array([0, 0, 0, 24, ...new TextEncoder().encode('ftypheic'), 0, 0])], 'IMG.HEIC');
    expect(await QuizPictureShrink.prepare(heic, { surface: surface({ fail: true }) })).toEqual({
      ok: false,
      reason: 'heic',
    });
    expect(QuizPictureShrink.WORDS.heic).toBe(
      "This picture type can't be opened here. Save it as JPEG or PNG and try again.",
    );
    const doc = new File([new TextEncoder().encode('%PDF-1.4')], 'handout.pdf');
    expect(await QuizPictureShrink.prepare(doc, { surface: surface() })).toEqual({ ok: false, reason: 'type' });
    expect(await QuizPictureShrink.prepare(new File([], 'x.png'), { surface: surface() })).toEqual({
      ok: false,
      reason: 'empty',
    });
    const broken = await QuizPictureShrink.prepare(jpegFile(), { surface: surface({ fail: true }) });
    expect(broken).toEqual({ ok: false, reason: 'unreadable' });
  });
});

/* ── The key's check, and the Quiz Creator's model ─────────────── */

describe('a picture in a question’s body', () => {
  const pic = 'e3b1f6c2-5d4a-4f8e-9a71-2c6d8b0f4a13';
  const q = (kind, body, key) => ({ kind, body, key: { answer: null, tolerance: null, why: null, ...key } });

  it('is taken on every kind, beside the kind’s own body', () => {
    expect(quizKeyProblem(q('true_false', { picture: pic }, { answer: true }))).toBeNull();
    expect(quizKeyProblem(q('text', { picture: pic }))).toBeNull();
    expect(quizKeyProblem(q('number', { picture: pic, unit: 'cm' }, { answer: 2 }))).toBeNull();
    expect(quizKeyProblem(q('number', { picture: pic }, { answer: 2 }))).toBeNull();
  });

  it('must be a version-4 UUID, and the kind’s own body is still checked', () => {
    expect(quizKeyProblem(q('true_false', { picture: 'not-a-uuid' }, { answer: true }))).toBe('body');
    expect(quizKeyProblem(q('true_false', { picture: pic, extra: 1 }, { answer: true }))).toBe('body');
  });

  it('goes in and out of the Quiz Creator’s model, and a picture with no Description holds the save', () => {
    const card = { k: 'n1' };
    QuizCreatorPicture.fromSaved(card, { body: { picture: pic } }, CID);
    expect(card.picture).toBe(pic);
    expect(card.alt).toBeNull(); // not read on this device yet: not asked for
    const out = { kind: 'true_false', body: undefined };
    QuizCreatorPicture.toSave(card, out);
    expect(out.body).toEqual({ picture: pic });
    const unit = { body: { unit: 'cm' } };
    QuizCreatorPicture.toSave(card, unit);
    expect(unit.body).toEqual({ unit: 'cm', picture: pic });
    const problems = [];
    QuizCreatorPicture.problems({ ...card, alt: null }, problems);
    expect(problems).toEqual([]);
    QuizCreatorPicture.problems({ ...card, alt: '   ' }, problems);
    expect(problems).toEqual([{ field: 'alt', text: 'Write a Description for Screen Readers.' }]);
    expect(QuizCreatorPicture.stateOf({ picture: pic, alt: ' A graph ' })).toEqual([pic, 'A graph']);
    const none = { kind: 'choice' };
    QuizCreatorPicture.toSave({ picture: null }, none);
    expect(none.body).toBeUndefined();
  });
});

/* ── The student's page ──────────────────────────────────────── */

describe('the student’s picture', () => {
  const pic = StudentQuizPicture.SAMPLE.id;

  it('is read from the route’s question or the teacher’s body, only as a version-4 UUID', () => {
    expect(StudentQuizPicture.from({ picture: pic })).toBe(pic);
    expect(StudentQuizPicture.from({ body: { picture: pic.toUpperCase() } })).toBe(pic);
    expect(StudentQuizPicture.from({ picture: '../x' })).toBeNull();
    expect(StudentQuizPicture.from({})).toBeNull();
    const q = StudentQuizModel.fromReply({
      ok: true,
      quiz: { tries: 1, tries_left: 1 },
      try: { number: 1, sent: false },
      questions: [{ id: 'q1', number: 1, kind: 'true_false', prompt: 'Is it?', points: 1, picture: pic }],
      answers: {},
    }).questions[0];
    expect(q.picture).toBe(pic);
  });

  it('goes just under the question’s words, its Description through esc', () => {
    StudentQuizPicture.known[pic] = { url: 'blob:x', description: 'A graph <b>"of</b> trays' };
    const body = '<div class="sp-q" id="p1">Which tray?</div><div role="radiogroup"></div>';
    const html = StudentQuizPicture.under(body, pic);
    expect(html.indexOf('</div><figure')).toBe(body.indexOf('</div>'));
    expect(html).toContain('alt="A graph &lt;b&gt;&quot;of&lt;/b&gt; trays"');
    expect(html).toContain('aria-label="View Full Size"');
    expect(html).not.toContain('<b>');
    const label = '<label class="sp-q" id="p2" for="box">How tall?</label><input id="box">';
    expect(StudentQuizPicture.under(label, pic)).toMatch(/<\/label><figure[^>]*>.*<\/figure><input/);
    expect(StudentQuizPicture.under(body, null)).toBe(body);
    delete StudentQuizPicture.known[pic];
  });

  it('one that cannot be shown says so in words, with no View Full Size, and is not busy', async () => {
    const lost = '66666666-6666-4666-8666-666666666666';
    StudentQuizPicture.setSource(async () => null);
    const was = globalThis.document;
    globalThis.document = parseHTML('<!DOCTYPE html><html><body></body></html>').document;
    document.body.innerHTML = StudentQuizPicture.figure(lost) + '<span>' + StudentQuizPicture.thumb(lost) + '</span>';
    expect(document.querySelector('.sp-quiz-pic').getAttribute('aria-busy')).toBe('true');
    await settle();
    await settle();
    const box = document.querySelector('.sp-quiz-pic');
    expect(box.textContent).toBe('Picture Not Loaded');
    expect(box.hasAttribute('aria-busy')).toBe(false);
    expect(box.querySelector('[data-pic-zoom], img')).toBeNull();
    expect(document.querySelector('.sp-quiz-pic-thumb').hidden).toBe(true);
    // Drawn again: the words at once, and no small picture.
    expect(StudentQuizPicture.figure(lost)).toContain('Picture Not Loaded');
    expect(StudentQuizPicture.figure(lost)).not.toContain('View Full Size');
    expect(StudentQuizPicture.thumb(lost)).toContain('<span class="sp-quiz-pic-thumb" hidden>');
    // Asked again 30 s on, and there: drawn as the picture, with View Full Size; the small one shown.
    document.body.innerHTML += StudentQuizPicture.thumb(lost);
    StudentQuizPicture.failed[lost] = Date.now() - 31000;
    StudentQuizPicture.setSource(async () => ({ url: 'blob:back', description: 'Back again.' }));
    StudentQuizPicture.ask(lost, '', '');
    await settle();
    await settle();
    const again = document.querySelector('.sp-quiz-pic');
    expect(again.classList.contains('is-none')).toBe(false);
    expect(again.querySelector('img').getAttribute('src')).toBe('blob:back');
    expect(again.querySelector('img').getAttribute('alt')).toBe('Back again.');
    expect(again.querySelector('[data-pic-zoom]').getAttribute('aria-label')).toBe('View Full Size');
    expect([...document.querySelectorAll('.sp-quiz-pic-thumb')].every(t => !t.hidden)).toBe(true);
    delete StudentQuizPicture.known[lost];
    StudentQuizPicture.setSource(null);
    delete StudentQuizPicture.failed[lost];
    globalThis.document = was;
  });

  it('Demo Mode answers the route with the sample only', () => {
    expect(StudentQuizPicture.demo({ picture_id: pic })).toMatchObject({
      ok: true,
      url: '/assets/sample-quiz/bean-trial.svg',
    });
    expect(StudentQuizPicture.demo({ picture_id: C1 })).toEqual({ ok: false, error: 'not_found' });
  });
});

/* ── Kept and sent ─────────────────────────────────────────────── */

function memoryStore() {
  const metas = new Map();
  const files = new Map();
  const copy = v => JSON.parse(JSON.stringify(v));
  return {
    async list() {
      return [...metas.values()].map(copy);
    },
    async putAll(items) {
      items.forEach(i => {
        metas.set(i.meta.id, copy(i.meta));
        files.set(i.meta.id, { photo: i.photo, thumb: i.thumb });
      });
    },
    async update(key, patch) {
      if (metas.has(key)) metas.set(key, window.PhotoQueue.applyPatch(copy(metas.get(key)), copy(patch)));
    },
    async blobs(key) {
      return files.get(key) || null;
    },
    async remove(keys) {
      keys.forEach(k => {
        metas.delete(k);
        files.delete(k);
      });
    },
    async clear() {
      metas.clear();
      files.clear();
    },
    count: () => metas.size,
  };
}

/** A quiz of one True or False question naming `pid`. */
const quizWith = pid => ({
  updated_at: null,
  ...QuizData.defaults(),
  questions: [
    {
      kind: 'true_false',
      prompt: 'Tray A grew more.',
      multiple: false,
      points: 1,
      tag_id: T1,
      key: { answer: true, tolerance: null, why: null },
      ...(pid ? { body: { picture: pid } } : {}),
    },
  ],
});

function seed() {
  seedClass(CID, {
    students: [{ id: U(11), firstName: 'Ava', lastName: 'Adams' }],
    learningMaps: {
      subjects: [],
      sections: [{ id: U(51), name: 'Question', tags: [{ id: T1, label: 'Question', text: 'Ask questions' }] }],
      _customized: true,
      _version: 1,
      _flatVersion: 2,
    },
    assessments: [{ id: AID, title: 'Bean Trial', tagIds: [T1], date: '2026-11-10', isDraft: true }],
    courseConfigs: { student_page_enabled: true, return_grades: 'on_return' },
  });
}

describe('signed in: kept and sent', () => {
  let session;
  let teacher;
  let store;
  let uploads;
  let rows;
  let fetchWas;
  let startRow;
  const callsTo = name => session.fake.calls.filter(c => c.name === name).map(c => c.params);
  async function quiet() {
    for (let i = 0; i < 8; i++) {
      await window.v2Queue.flush();
      await settle();
      await window.PhotoQueue.send();
      await settle();
    }
  }

  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-08T18:00:00.000Z'));
    localStorage.clear();
    _quizProbe = {};
    _quizHeld = {};
    Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => true });
    teacher = _teacherId;
    _teacherId = 'teacher-a';
    window.isDemoMode = () => false;
    session = signIn();
    seed();
    serverSaysStudentPageOn(CID, true);
    localStorage.setItem('fv-build-quizzes', '1');
    window.v2Queue.clear();
    uploads = [];
    rows = new Map();
    session.fake.on('list_quiz', () => ({ data: null, error: { code: 'P0002', message: 'not found' } }));
    session.fake.on('save_quiz', p => ({
      data: { quiz: { updated_at: '2026-12-08T18:00:00Z' }, questions: [] },
      error: null,
    }));
    startRow = p => {
      const ext = p.p_mime === 'image/webp' ? 'webp' : 'jpg';
      const row = rows.get(p.p_picture_id) || {
        id: p.p_picture_id,
        assessment_id: p.p_assessment_id,
        description: p.p_description,
        mime: p.p_mime,
        bytes: p.p_bytes,
        status: 'uploading',
        path: `${CID}/${p.p_assessment_id}/${p.p_picture_id}.${ext}`,
      };
      rows.set(row.id, row);
      return { data: { ...row, bucket: 'quiz-pictures' }, error: null };
    };
    session.fake.on('start_quiz_picture_upload', startRow);
    session.fake.on('finish_quiz_picture_upload', p => {
      const row = rows.get(p.p_picture_id);
      if (!row) return { data: { id: p.p_picture_id, status: 'gone' }, error: null };
      if (uploads.some(u => u.path === row.path)) row.status = 'ready';
      return { data: { ...row, ...(row.status === 'ready' ? {} : { missing: true }) }, error: null };
    });
    session.fake.on('set_quiz_picture_description', p => {
      const row = rows.get(p.p_picture_id);
      row.description = p.p_description;
      return { data: { ...row }, error: null };
    });
    session.fake.on('list_quiz_pictures', () => ({ data: { pictures: [...rows.values()] }, error: null }));
    session.fake.storage = {
      from: bucket => ({
        upload: async (path, blob, opts) => {
          uploads.push({ bucket, path, type: opts.contentType, blobType: blob.type, upsert: opts.upsert });
          return { data: { path }, error: null };
        },
        createSignedUrl: async (path, seconds) => ({
          data: { signedUrl: 'https://x.supabase.co/' + path + '?' + seconds },
          error: null,
        }),
      }),
    };
    fetchWas = globalThis.fetch;
    globalThis.fetch = vi.fn(async () => ({ ok: true, blob: async () => new Blob(['bytes from the bucket']) }));
    runInThisContext(queueSource, { filename: 'shared/photo-queue.ts' });
    store = memoryStore();
    window.PhotoQueue.configure({ store });
    _workQueueWired = false;
    await probeQuizzes(CID);
  });

  afterEach(() => {
    window.v2Queue.clear();
    window.PhotoQueue.release();
    serverSaysStudentPageOn(CID, false);
    session.signOut();
    _teacherId = teacher;
    globalThis.fetch = fetchWas;
    clearClass(CID);
    localStorage.clear();
    vi.useRealTimers();
  });

  it('held until the save; then started with its Description, uploaded to its one name, finished under the batch’s key', async () => {
    const pid = QuizPictures.hold(new Blob(['webp bytes'], { type: 'image/webp' }), 'image/webp');
    expect(pid).toMatch(V4);
    QuizPictures.describe(CID, pid, '  Bar graph of two trays.  ');
    expect(QuizPictures.description(CID, pid)).toBe('Bar graph of two trays.');
    expect(callsTo('start_quiz_picture_upload')).toEqual([]);
    QuizData.save(CID, AID, quizWith(pid), [T1]);
    await quiet();
    const names = session.fake.calls.map(c => c.name);
    expect(names.indexOf('save_quiz')).toBeLessThan(names.indexOf('start_quiz_picture_upload'));
    expect(callsTo('start_quiz_picture_upload')).toEqual([
      {
        p_assessment_id: AID,
        p_picture_id: pid,
        p_description: 'Bar graph of two trays.',
        p_mime: 'image/webp',
        p_bytes: 10,
        p_idempotency_key: expect.stringMatching(V4),
      },
    ]);
    expect(uploads).toEqual([
      {
        bucket: 'quiz-pictures',
        path: `${CID}/${AID}/${pid}.webp`,
        type: 'image/webp',
        blobType: 'image/webp',
        upsert: false,
      },
    ]);
    const [finish] = callsTo('finish_quiz_picture_upload');
    expect(finish).toEqual({ p_picture_id: pid, p_idempotency_key: expect.stringMatching(V4) });
    expect(store.count()).toBe(0);
    expect(rows.get(pid).status).toBe('ready');
    // Shown on the teacher's pages through a 10-minute link at its own name.
    const blob = await QuizPictures.open(CID, pid);
    expect(await blob.text()).toBe('bytes from the bucket');
    expect(blob.type).toBe('image/webp');
    expect(globalThis.fetch.mock.calls[0][0]).toBe(`https://x.supabase.co/${CID}/${AID}/${pid}.webp?600`);
  });

  it('a Description changed after it is saved goes through the outbox; one unchanged sends nothing', async () => {
    const pid = QuizPictures.hold(new Blob(['x'], { type: 'image/jpeg' }), 'image/jpeg');
    QuizPictures.describe(CID, pid, 'A graph.');
    QuizData.save(CID, AID, quizWith(pid), [T1]);
    await quiet();
    expect(uploads[0].path).toBe(`${CID}/${AID}/${pid}.jpg`);
    QuizData.save(CID, AID, quizWith(pid), [T1]);
    await quiet();
    expect(callsTo('set_quiz_picture_description')).toEqual([]);
    QuizPictures.describe(CID, pid, 'A bar graph of Tray A and Tray B.');
    QuizData.save(CID, AID, quizWith(pid), [T1]);
    await quiet();
    expect(callsTo('set_quiz_picture_description')).toEqual([
      {
        p_picture_id: pid,
        p_description: 'A bar graph of Tray A and Tray B.',
        p_idempotency_key: expect.stringMatching(V4),
      },
    ]);
    expect(callsTo('start_quiz_picture_upload')).toHaveLength(1);
  });

  it.each([
    ['its shape, or an id already removed (22023)', { code: '22023', message: 'this picture was removed' }],
    ['the quiz or class gone (P0002)', { code: 'P0002', message: 'quiz not found' }],
    ['not this teacher’s (42501)', { code: '42501', message: 'permission denied' }],
    ['no such function (the undo’s stop)', { code: 'PGRST202', message: 'Could not find the function' }],
  ])(
    'a start refused for %s is let go once: nothing uploads, its waiting file goes, the sync dot says so',
    async (_, e) => {
      session.fake.on('start_quiz_picture_upload', () => ({ data: null, error: e }));
      const pid = QuizPictures.hold(new Blob(['x'], { type: 'image/webp' }), 'image/webp');
      QuizPictures.describe(CID, pid, 'A graph.');
      QuizData.save(CID, AID, quizWith(pid), [T1]);
      await quiet();
      expect(uploads).toEqual([]);
      expect(store.count()).toBe(0);
      expect(QuizPictures.description(CID, pid)).toBeNull();
      expect(localStorage.getItem('gb-work-dropped')).not.toBeNull();
      // Not asked again on the next load.
      QuizPictures.resume();
      await quiet();
      expect(callsTo('start_quiz_picture_upload')).toHaveLength(1);
    },
  );

  it('a start with no answer (offline) waits and goes on the next try', async () => {
    let n = 0;
    const real = p => (n++ ? null : { data: null, error: { message: 'Failed to fetch' } });
    session.fake.on('start_quiz_picture_upload', p => real(p) || startRow(p));
    const pid = QuizPictures.hold(new Blob(['x'], { type: 'image/webp' }), 'image/webp');
    QuizPictures.describe(CID, pid, 'A graph.');
    QuizData.save(CID, AID, quizWith(pid), [T1]);
    await quiet();
    expect(uploads).toEqual([]);
    QuizPictures.resume();
    await quiet();
    expect(uploads.map(u => u.path)).toEqual([`${CID}/${AID}/${pid}.webp`]);
    expect(localStorage.getItem('gb-work-dropped')).toBeNull();
  });

  it('offline: a new quiz on a piece, a picture and Save; after a reload the start waits for the quiz’s save', async () => {
    let saved = false;
    session.fake.on('save_quiz', () => {
      saved = true;
      return { data: { quiz: { updated_at: '2026-12-08T18:00:00Z' }, questions: [] }, error: null };
    });
    // Until the quiz's save lands, the server has no quiz: "quiz not found".
    session.fake.on('start_quiz_picture_upload', p =>
      saved ? startRow(p) : { data: null, error: { code: 'P0002', message: 'quiz not found' } },
    );
    QuizPictures.WAIT.ms = 0;
    Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => false });
    const pid = QuizPictures.hold(new Blob(['x'], { type: 'image/webp' }), 'image/webp');
    QuizPictures.describe(CID, pid, 'A graph.');
    QuizData.save(CID, AID, quizWith(pid), [T1]);
    await settle();
    await settle();
    expect(window.v2Queue.queued('save_quiz')).toHaveLength(1);
    // The page reloads: this page's save chain is gone; the outbox still holds the save. Back online, the load starts
    // what had not started before the outbox has sent the save.
    Object.keys(_quizChain).forEach(k => delete _quizChain[k]);
    Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => true });
    QuizPictures.resume();
    await settle();
    expect(callsTo('start_quiz_picture_upload')).toEqual([]);
    expect(QuizPictures.description(CID, pid)).toBe('A graph.');
    await quiet();
    expect(saved).toBe(true);
    expect(uploads.map(u => u.path)).toEqual([`${CID}/${AID}/${pid}.webp`]);
    expect(localStorage.getItem('gb-work-dropped')).toBeNull();
    QuizPictures.WAIT.ms = 3000;
  });

  it('from the new app’s form: a picture chosen offline waits on the device, and goes up once its quiz is saved (L8)', async () => {
    let isOnline = false;
    Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => isOnline });
    const id = QuizPictures.hold(new Blob(['x'], { type: 'image/webp' }), 'image/webp');
    describePicture(CID, id, 'A graph.');
    const question = { ...newQuestion('text', null), prompt: 'Read it', picture: { id, description: 'A graph.' } };
    saveMadeQuiz(CID, AID, newQuiz(question), null);
    await quiet();
    expect([callsTo('save_quiz'), uploads]).toEqual([[], []]);
    expect(store.count() + QuizPictures.unkept(), 'Sign Out counts it').toBe(1);
    isOnline = true;
    QuizPictures.resume();
    await quiet();
    const names = session.fake.calls.map(({ name }) => name);
    expect(names.indexOf('save_quiz')).toBeGreaterThan(-1);
    expect(names.indexOf('save_quiz')).toBeLessThan(names.indexOf('start_quiz_picture_upload'));
    expect(uploads.map(({ path }) => path)).toEqual([`${CID}/${AID}/${id}.webp`]);
    expect(store.count()).toBe(0);
  });

  it('Sign Out’s drain: the quiz’s save answers first, then the picture starts once, then its file goes up', async () => {
    // Sign Out straight after Save (shared/supabase.ts): the photo queue's first pass finds the picture blocked; the
    // drain waits for the quiz's save, starts the picture, and the photo queue's second pass sends it.
    let answer;
    const answered = new Promise(go => (answer = go));
    session.fake.on('save_quiz', () =>
      answered.then(() => ({ data: { quiz: { updated_at: '2026-12-08T18:00:00Z' }, questions: [] }, error: null })),
    );
    const pid = QuizPictures.hold(new Blob(['webp bytes'], { type: 'image/webp' }), 'image/webp');
    QuizPictures.describe(CID, pid, 'A graph.');
    QuizData.save(CID, AID, quizWith(pid), [T1]);
    window.v2Queue.flush();
    await window.PhotoQueue.send();
    await settle();
    expect(store.count(), 'blocked until its start: the first pass sends nothing').toBe(1);
    expect(uploads).toEqual([]);
    let drained = false;
    const drain = QuizPictures.drain().then(n => ((drained = true), n));
    await settle();
    expect(drained, 'the drain waits for the quiz’s save').toBe(false);
    expect(callsTo('start_quiz_picture_upload')).toEqual([]);
    expect(QuizPictures.unkept(), 'already in the photo queue').toBe(0);
    answer();
    expect(await drain, 'one picture asked to start').toBe(1);
    const names = session.fake.calls.map(c => c.name);
    expect(names.indexOf('save_quiz')).toBeLessThan(names.indexOf('start_quiz_picture_upload'));
    // The page's own start (after the save) and the drain's are the same one.
    expect(callsTo('start_quiz_picture_upload')).toHaveLength(1);
    await window.PhotoQueue.send();
    await settle();
    expect(uploads.map(u => u.path)).toEqual([`${CID}/${AID}/${pid}.webp`]);
    expect(store.count(), 'nothing left to count as unsent').toBe(0);
    expect(rows.get(pid).status).toBe('ready');
    expect(await QuizPictures.drain(), 'nothing waits now').toBe(0);
  });

  it('Sign Out’s drain leaves a picture whose start has no answer in the photo queue, counted', async () => {
    session.fake.on('start_quiz_picture_upload', () => ({ data: null, error: { message: 'Failed to fetch' } }));
    const pid = QuizPictures.hold(new Blob(['x'], { type: 'image/webp' }), 'image/webp');
    QuizPictures.describe(CID, pid, 'A graph.');
    QuizData.save(CID, AID, quizWith(pid), [T1]);
    await quiet();
    expect(await QuizPictures.drain()).toBe(1);
    await window.PhotoQueue.send();
    await settle();
    expect(uploads).toEqual([]);
    expect(store.count(), 'still on the device for the next try').toBe(1);
    expect(QuizPictures.description(CID, pid)).toBe('A graph.');
    expect(localStorage.getItem('gb-work-dropped')).toBeNull();
  });

  it('a path not this class’s, quiz’s and picture’s is never uploaded to', async () => {
    session.fake.on('start_quiz_picture_upload', p => ({
      data: { id: p.p_picture_id, status: 'uploading', mime: p.p_mime, path: `${U(99)}/${AID}/${p.p_picture_id}.webp` },
      error: null,
    }));
    const pid = QuizPictures.hold(new Blob(['x'], { type: 'image/webp' }), 'image/webp');
    QuizData.save(CID, AID, quizWith(pid), [T1]);
    await quiet();
    expect(uploads).toEqual([]);
  });

  it('a quiz read from the server brings its pictures’ Descriptions', async () => {
    const pid = '44444444-4444-4444-8444-444444444444';
    rows.set(pid, {
      id: pid,
      assessment_id: AID,
      description: 'A photo of the trays.',
      mime: 'image/webp',
      bytes: 900,
      status: 'ready',
      path: `${CID}/${AID}/${pid}.webp`,
    });
    expect(QuizPictures.description(CID, pid)).toBeNull();
    expect(await QuizPictures.read(CID, AID)).toBe(true);
    expect(QuizPictures.description(CID, pid)).toBe('A photo of the trays.');
  });

  it('a copy’s pictures take new ids and are kept under the new quiz', async () => {
    const pid = QuizPictures.hold(new Blob(['webp'], { type: 'image/webp' }), 'image/webp');
    QuizPictures.describe(CID, pid, 'A graph.');
    const copy = QuizPictures.copied(CID, AID, quizWith(pid));
    const fresh = copy.questions[0].body.picture;
    expect(fresh).toMatch(V4);
    expect(fresh).not.toBe(pid);
    await settle();
    expect(QuizPictures.description(CID, fresh)).toBe('A graph.');
    const other = U(32);
    QuizData.save(CID, other, copy, [T1]);
    await quiet();
    const starts = callsTo('start_quiz_picture_upload');
    expect(starts.map(s => [s.p_assessment_id, s.p_picture_id])).toEqual([[other, fresh]]);
    expect(uploads.map(u => u.path)).toEqual([`${CID}/${other}/${fresh}.webp`]);
  });
});

describe('signed in: a copy of a quiz this device never opened', () => {
  let session;
  let teacher;
  let rows;
  let fetchWas;
  const SRC = U(33);
  const PIC = '55555555-5555-4555-8555-555555555555';
  const callsTo = name => session.fake.calls.filter(c => c.name === name).map(c => c.params);
  async function quiet() {
    for (let i = 0; i < 8; i++) {
      await window.v2Queue.flush();
      await settle();
      await window.PhotoQueue.send();
      await settle();
    }
  }
  beforeEach(async () => {
    localStorage.clear();
    _quizProbe = {};
    _quizHeld = {};
    Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => true });
    teacher = _teacherId;
    _teacherId = 'teacher-a';
    window.isDemoMode = () => false;
    session = signIn();
    seed();
    serverSaysStudentPageOn(CID, true);
    localStorage.setItem('fv-build-quizzes', '1');
    window.v2Queue.clear();
    rows = new Map([
      [
        PIC,
        {
          id: PIC,
          assessment_id: SRC,
          description: 'The server’s words.',
          mime: 'image/jpeg',
          bytes: 9,
          status: 'ready',
          path: `${CID}/${SRC}/${PIC}.jpg`,
        },
      ],
    ]);
    session.fake.on('list_quiz', () => ({ data: null, error: { code: 'P0002', message: 'not found' } }));
    session.fake.on('save_quiz', () => ({
      data: { quiz: { updated_at: '2026-12-08T18:00:00Z' }, questions: [] },
      error: null,
    }));
    session.fake.on('list_quiz_pictures', p => ({
      data: { pictures: [...rows.values()].filter(r => r.assessment_id === p.p_assessment_id) },
      error: null,
    }));
    session.fake.on('start_quiz_picture_upload', p => ({
      data: {
        id: p.p_picture_id,
        assessment_id: p.p_assessment_id,
        description: p.p_description,
        mime: p.p_mime,
        bytes: p.p_bytes,
        status: 'uploading',
        path: `${CID}/${p.p_assessment_id}/${p.p_picture_id}.${p.p_mime === 'image/jpeg' ? 'jpg' : 'webp'}`,
      },
      error: null,
    }));
    session.fake.storage = {
      from: () => ({
        upload: async path => ({ data: { path }, error: null }),
        createSignedUrl: async path => ({ data: { signedUrl: 'https://x.supabase.co/' + path }, error: null }),
      }),
    };
    fetchWas = globalThis.fetch;
    globalThis.fetch = vi.fn(async () => ({ ok: true, blob: async () => new Blob(['jpeg bytes']) }));
    runInThisContext(queueSource, { filename: 'shared/photo-queue.ts' });
    window.PhotoQueue.configure({ store: memoryStore() });
    _workQueueWired = false;
    await probeQuizzes(CID);
    QuizPictures.AGAIN_MS.splice(0, QuizPictures.AGAIN_MS.length, 0, 0);
  });
  afterEach(() => {
    QuizPictures.AGAIN_MS.splice(0, QuizPictures.AGAIN_MS.length, 10000, 60000);
    window.v2Queue.clear();
    window.PhotoQueue.release();
    serverSaysStudentPageOn(CID, false);
    session.signOut();
    _teacherId = teacher;
    globalThis.fetch = fetchWas;
    clearClass(CID);
    localStorage.clear();
  });

  it('takes the source’s Description and type from the server’s record, read first, never made up', async () => {
    expect(localStorage.getItem('gb-quiz-pictures-' + CID)).toBeNull(); // never opened here (or signed out since)
    const copy = QuizPictures.copied(CID, SRC, quizWith(PIC));
    const fresh = copy.questions[0].body.picture;
    QuizData.save(CID, AID, copy, [T1]);
    await quiet();
    expect(callsTo('list_quiz_pictures')).toEqual([{ p_assessment_id: SRC }]);
    expect(callsTo('start_quiz_picture_upload')).toEqual([
      expect.objectContaining({
        p_picture_id: fresh,
        p_description: 'The server’s words.',
        p_mime: 'image/jpeg',
        p_bytes: 10,
      }),
    ]);
  });

  it('a kept copy of the source older than the server’s is read again first', async () => {
    localStorage.setItem(
      'gb-quiz-pictures-' + CID,
      JSON.stringify({
        [PIC]: {
          id: PIC,
          aid: SRC,
          description: 'Old words.',
          sent: 'Old words.',
          mime: 'image/webp',
          bytes: 9,
          status: 'ready',
          file: `${CID}/${SRC}/${PIC}.webp`,
          path: `${CID}/${SRC}/${PIC}.webp`,
        },
      }),
    );
    QuizData.save(CID, AID, QuizPictures.copied(CID, SRC, quizWith(PIC)), [T1]);
    await quiet();
    expect(callsTo('start_quiz_picture_upload')[0]).toMatchObject({
      p_description: 'The server’s words.',
      p_mime: 'image/jpeg',
    });
  });

  it('a source that cannot be read is read again, then let go with the sync dot saying so; nothing is sent', async () => {
    globalThis.fetch = vi.fn(async () => ({ ok: false }));
    const copy = QuizPictures.copied(CID, SRC, quizWith(PIC));
    const fresh = copy.questions[0].body.picture;
    QuizData.save(CID, AID, copy, [T1]);
    await quiet();
    expect(globalThis.fetch.mock.calls.length).toBe(3); // the first read and the two again
    expect(callsTo('list_quiz_pictures')).toHaveLength(3); // the record read again each time too
    expect(callsTo('start_quiz_picture_upload')).toEqual([]);
    expect(QuizPictures.description(CID, fresh)).toBeNull();
    expect(localStorage.getItem('gb-work-dropped')).not.toBeNull();
  });

  it('a list that cannot be read at first is read again, and the copy goes with the server’s words', async () => {
    let n = 0;
    session.fake.on('list_quiz_pictures', p =>
      n++
        ? { data: { pictures: [...rows.values()].filter(r => r.assessment_id === p.p_assessment_id) }, error: null }
        : { data: null, error: { message: 'Failed to fetch' } },
    );
    QuizData.save(CID, AID, QuizPictures.copied(CID, SRC, quizWith(PIC)), [T1]);
    await quiet();
    expect(n).toBe(2);
    expect(callsTo('start_quiz_picture_upload')[0]).toMatchObject({
      p_description: 'The server’s words.',
      p_mime: 'image/jpeg',
    });
    expect(localStorage.getItem('gb-work-dropped')).toBeNull();
  });

  it('a copy of a copy, made before the first copy’s details came, takes the source’s own', async () => {
    const first = QuizPictures.copied(CID, SRC, quizWith(PIC));
    const second = QuizPictures.copied(CID, AID, quizWith(first.questions[0].body.picture));
    const twice = second.questions[0].body.picture;
    QuizData.save(CID, U(34), second, [T1]);
    await quiet();
    expect(callsTo('start_quiz_picture_upload')).toEqual([
      expect.objectContaining({ p_picture_id: twice, p_description: 'The server’s words.', p_mime: 'image/jpeg' }),
    ]);
  });

  it('a source the server has no record of is never sent with made-up words', async () => {
    rows.clear();
    QuizData.save(CID, AID, QuizPictures.copied(CID, SRC, quizWith(PIC)), [T1]);
    await quiet();
    expect(callsTo('start_quiz_picture_upload')).toEqual([]);
    expect(localStorage.getItem('gb-work-dropped')).not.toBeNull();
  });
});

describe('in Demo Mode', () => {
  let wasDemo;
  beforeEach(() => {
    localStorage.clear();
    wasDemo = window.isDemoMode;
    window.isDemoMode = () => true;
    runInThisContext(queueSource, { filename: 'shared/photo-queue.ts' });
    window.PhotoQueue.configure({ store: memoryStore() });
  });
  afterEach(() => {
    window.PhotoQueue.release();
    window.isDemoMode = wasDemo;
    localStorage.clear();
  });

  it('a picture is kept on the device with its Description, sent nowhere, and goes with its quiz', async () => {
    const calls = [];
    const was = globalThis.getSupabase;
    globalThis.getSupabase = () => ({ rpc: (n, p) => calls.push(n) });
    const pid = QuizPictures.hold(new Blob(['png'], { type: 'image/webp' }), 'image/webp');
    QuizPictures.describe('demo', pid, 'A graph.');
    QuizPictures.saved('demo', 'demo-quiz', quizWith(pid), null);
    await settle();
    await settle();
    expect(JSON.parse(localStorage.getItem('gb-quiz-pictures-demo'))[pid]).toMatchObject({
      aid: 'demo-quiz',
      description: 'A graph.',
      status: 'ready',
      file: expect.stringMatching(/^photo-queue:/),
    });
    expect(await (await QuizPictures.open('demo', pid)).text()).toBe('png');
    QuizPictures.forget('demo', 'demo-quiz');
    expect(localStorage.getItem('gb-quiz-pictures-demo')).toBeNull();
    expect(calls).toEqual([]);
    globalThis.getSupabase = was;
  });
});
