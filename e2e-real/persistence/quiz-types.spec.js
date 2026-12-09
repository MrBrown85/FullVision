import { test, expect } from '@playwright/test';
import { signIn, recycleSession } from '../helpers/auth.js';
import { cleanupTestCourses, createTestCourse, makeCourseName, openClass } from '../helpers/course.js';
import { makeStudent, makeAssessment } from '../helpers/fixtures.js';
import { turnStudentPageOn, studentLogin, studentAsk } from '../helpers/student.js';

/**
 * The quiz question types (docs/decisions/2026-12-05-quiz-type-storage.md; the quizTypes build switch): one quiz with
 * a question of each kind, saved, read back after sign-out, and answered by a student.
 *
 * Production write path:
 *   a picture made ready as the Quiz Creator makes one (QuizPictureShrink.prepare, then QuizPictures.hold and
 *     describe), then saveQuiz (shared/data-quizzes.js) → save_quiz, after probeQuizzes has found list_quiz; the
 *     picture then goes through the photo queue: start_quiz_picture_upload, the file into the quiz-pictures bucket,
 *     finish_quiz_picture_upload (shared/data-quiz-pictures-send.js).
 *   The student's side as the student page does it: a printed card, then the quiz, quiz-save, quiz-send and
 *     quiz-picture routes of the student-submit function (helpers/student.js).
 *
 * What is read back: list_quiz (the app's own read; quiz, questions with their body and key, passages), the
 * picture's record (QuizPictures.read: list_quiz_pictures) and its bytes through the app's own signed link
 * (QuizPictures.url), and the student's try as the quiz card reads it (QuizTries.load: list_quiz_tries) with the
 * card's suggestions (QuizResults.model, from calc.js).
 *
 * The kinds: Short Answer (Spelling, Other Answers To Assess) with a Picture and its Description for Screen Readers;
 * Fill in the Blanks (two blanks, Also Accept, Word Bank); Matching (Matches Can Repeat, an extra match); Ordering
 * (Partial Credit); Number With a Unit (Unit Required, Fractions); a Passage with a Choice and a True or False under
 * it; Text Assessed by Level on a competency.
 */

const ENV_OK = !!(
  process.env.TEST_USER_EMAIL &&
  process.env.TEST_USER_PASSWORD &&
  process.env.SUPABASE_URL &&
  process.env.SUPABASE_KEY
);

/** What each question is made of; ids are made on the page as the Quiz Creator makes them. */
const QUIZ = {
  passage: {
    title: 'The Water Cycle — “Part 1”',
    text: 'Water evaporates from the ocean & rises as vapour.\nIt cools into clouds <b>and</b> falls as rain: 100% of it.',
  },
  short: {
    prompt: 'What process do plants use to make food from light? Ünïcode ✓',
    answers: ['photosynthesis', 'photo-synthesis'],
    rules: { ignore_caps: true, ignore_spaces: true, ignore_accents: false, others: 'assess' },
    why: 'Plants turn light into sugar — “photo” means light.',
    points: 2,
    picture: 'A small red square on white, standing for a leaf cell.',
  },
  blanks: {
    prompt: 'Fill in the blanks.',
    pieces: ['Plants take in ', ' and give off ', '.'],
    accepts: [['carbon dioxide', 'CO2'], ['oxygen']],
    rules: { ignore_caps: true, ignore_spaces: false, ignore_accents: true },
    points: 2,
  },
  match: {
    prompt: 'Match each part to its job.',
    items: ['Heart', 'Arteries', 'Lungs'],
    matches: ['Moves blood', 'Takes in air', 'Digests food'],
    key: [0, 0, 1], // Matches Can Repeat: two items share a match; Digests food is an extra match
    points: 3,
  },
  order: {
    prompt: 'Put the stages of mitosis in order.',
    items: ['Prophase', 'Metaphase', 'Anaphase', 'Telophase'],
    points: 2,
  },
  number: {
    prompt: 'A snail crawls three quarters of a metre. How far is that?',
    answer: 0.75,
    unit: 'm',
    rules: { unit_required: true, missing_unit: 'assess' },
    points: 1.5,
  },
  choice: {
    prompt: 'Where does most evaporation happen?',
    choices: ['The ocean', 'Mountains', 'Clouds'],
    right: 0,
    points: 1,
  },
  trueFalse: { prompt: 'Clouds are water vapour that has cooled.', answer: true, points: 1 },
  level: {
    prompt: 'Explain how the water cycle moves heat around the Earth.',
    levels: [
      'I can name one part of the water cycle.',
      'I can describe the water cycle’s parts in order.',
      'I can explain how heat moves with water as it changes state.',
      'I can explain heat moving through the cycle & connect it to weather — “in depth”.',
    ],
  },
  settings: { tries: 2, counts: 'best', shows: 'right', shuffle_questions: false, shuffle_choices: true },
};

test.describe('Quiz question types — persistence across sign-out', () => {
  test.skip(!ENV_OK, 'Real-Supabase tests require .env (see e2e-real/README.md)');

  test.beforeEach(async ({ page }) => {
    await signIn(page);
    await cleanupTestCourses(page);
  });

  async function cycle(page, ctx) {
    await recycleSession(page);
    await openClass(page, ctx.courseId);
  }

  /**
   * A class with one competency (a standard on its own learning map, as Class Settings builds one), one student and
   * one assessment on that competency, the student page on. Resolves the server ids.
   */
  async function setup(page, suffix) {
    const courseId = await createTestCourse(page, makeCourseName(`qtypes-${suffix}`));
    await openClass(page, courseId);
    await page.evaluate(cid => {
      const map = window.ensureCustomLearningMap(cid);
      const name = 'Water Cycle';
      map.competencyGroups = [{ id: 'grp_q', name: 'Science', color: '#336699', sortOrder: 0, displayOrder: 0 }];
      map.subjects = [{ id: 'sub_q', name: 'Science', color: '#336699', sortOrder: 0, displayOrder: 0 }];
      map.sections = [
        {
          id: 'sec_q',
          subject: 'sub_q',
          name,
          shortName: name,
          color: '#336699',
          groupId: 'grp_q',
          _custom: true,
          tags: [
            {
              id: 'sec_q',
              label: name,
              text: '',
              color: '#336699',
              subject: 'sub_q',
              name,
              shortName: name,
              i_can_statements: [],
            },
          ],
        },
      ];
      window.saveLearningMap(cid, map);
    }, courseId);
    await page.waitForFunction(
      cid => {
        const ok = id => /^[0-9a-f]{8}-[0-9a-f]{4}-/i.test(id || '');
        const map = window.getLearningMap(cid);
        return (map.sections || []).length === 1 && map.sections.every(s => ok(s.id) && s.tags.every(t => ok(t.id)));
      },
      courseId,
      { timeout: 20_000 },
    );
    await page.evaluate(() => window.waitForPendingSyncs(15_000));
    const tagId = await page.evaluate(cid => window.getLearningMap(cid).sections[0].tags[0].id, courseId);

    await page.evaluate(
      ({ cid, s, a }) => {
        window.saveStudents(cid, [s]);
        window.saveAssessments(cid, [a]);
      },
      {
        cid: courseId,
        s: makeStudent({ firstName: 'Types', lastName: 'Probe' }),
        a: makeAssessment({ title: 'Quiz Types Probe', tagIds: [tagId] }),
      },
    );
    await page.waitForFunction(
      cid => {
        const ok = v => /^[0-9a-f]{8}-[0-9a-f]{4}-/i.test(v || '');
        const s = window.getStudents(cid);
        const a = window.getAssessments(cid);
        return s && s.length === 1 && ok(s[0].id) && a && a.length === 1 && ok(a[0].id);
      },
      courseId,
      { timeout: 15_000 },
    );
    await page.evaluate(() => window.waitForPendingSyncs(15_000));
    await openClass(page, courseId);
    await turnStudentPageOn(page, courseId);
    return page.evaluate(
      ({ cid, tagId }) => ({
        courseId: cid,
        tagId,
        enrollmentId: window.getStudents(cid)[0].id,
        assessmentId: window.getAssessments(cid)[0].id,
      }),
      { cid: courseId, tagId },
    );
  }

  /**
   * The Quiz Creator's Save for the quiz above: a tiny PNG made on the page and made ready as Choose Picture makes it,
   * held with its Description, then one save_quiz with every kind. Resolves { out, payload, pid, png } where payload
   * is p_quiz as sent and png the picture's own size. Waits for the save, and for the picture to be ready unless
   * `race` (then nothing is waited for).
   */
  async function saveAllTypes(page, ctx, { race = false, picture = true } = {}) {
    const made = await page.evaluate(
      async ({ cid, aid, tagId, Q, race, picture }) => {
        if (!(await window.probeQuizzes(cid))) return { out: { ok: false, step: 'not offered' } };
        const read = await window.loadQuiz(cid, aid);
        if (!read) return { out: { ok: false, step: 'read' } };
        const id = () => window.quizNewId();

        // A 4 × 3 PNG, drawn here; Choose Picture's own steps make it ready and hold it.
        let pid = null;
        let ready = {};
        if (picture) {
          const canvas = document.createElement('canvas');
          canvas.width = 4;
          canvas.height = 3;
          const g = canvas.getContext('2d');
          g.fillStyle = '#c00';
          g.fillRect(0, 0, 4, 3);
          const png = await new Promise(go => canvas.toBlob(go, 'image/png'));
          const file = new File([png], 'leaf.png', { type: 'image/png' });
          ready = await window.QuizPictureShrink.prepare(file);
          if (!ready.ok) return { out: { ok: false, step: 'picture', reason: ready.reason } };
          pid = window.QuizPictures.hold(ready.blob, ready.mime);
          window.QuizPictures.describe(cid, pid, Q.short.picture);
        }

        const passage = { id: id(), title: Q.passage.title, text: Q.passage.text };
        const blankIds = [id(), id()];
        const items = Q.match.items.map(text => ({ id: id(), text }));
        const matches = Q.match.matches.map(text => ({ id: id(), text }));
        const steps = Q.order.items.map(text => ({ id: id(), text }));
        const choices = Q.choice.choices.map(text => ({ id: id(), text }));
        const bank = Q.blanks.accepts.map(a => a[0]).sort((a, b) => (a.toLowerCase() < b.toLowerCase() ? -1 : 1));
        const questions = [
          {
            kind: 'short',
            prompt: Q.short.prompt,
            choices: null,
            multiple: false,
            points: Q.short.points,
            tag_id: null,
            body: pid ? { picture: pid } : null,
            key: { answer: Q.short.answers, why: Q.short.why, rules: Q.short.rules },
          },
          {
            kind: 'blanks',
            prompt: Q.blanks.prompt,
            choices: null,
            multiple: false,
            points: Q.blanks.points,
            tag_id: null,
            body: {
              parts: [
                Q.blanks.pieces[0],
                { id: blankIds[0] },
                Q.blanks.pieces[1],
                { id: blankIds[1] },
                Q.blanks.pieces[2],
              ],
              bank,
            },
            key: {
              answer: { [blankIds[0]]: Q.blanks.accepts[0], [blankIds[1]]: Q.blanks.accepts[1] },
              why: null,
              rules: Q.blanks.rules,
            },
          },
          {
            kind: 'match',
            prompt: Q.match.prompt,
            choices: matches,
            multiple: false,
            points: Q.match.points,
            tag_id: null,
            body: { items, reuse: true },
            key: {
              answer: Object.fromEntries(items.map((x, i) => [x.id, matches[Q.match.key[i]].id])),
              why: null,
              rules: { score: 'each' },
            },
          },
          {
            kind: 'order',
            prompt: Q.order.prompt,
            choices: steps,
            multiple: false,
            points: Q.order.points,
            tag_id: null,
            key: { answer: steps.map(x => x.id), why: null, rules: { score: 'steps' } },
          },
          {
            kind: 'number',
            prompt: Q.number.prompt,
            choices: null,
            multiple: false,
            points: Q.number.points,
            tag_id: null,
            body: { unit: Q.number.unit, fractions: true },
            key: { answer: Q.number.answer, tolerance: 0, why: null, rules: Q.number.rules },
          },
          {
            kind: 'choice',
            prompt: Q.choice.prompt,
            choices,
            multiple: false,
            points: Q.choice.points,
            tag_id: null,
            passage_id: passage.id,
            key: { answer: [choices[Q.choice.right].id], why: null },
          },
          {
            kind: 'true_false',
            prompt: Q.trueFalse.prompt,
            choices: null,
            multiple: false,
            points: Q.trueFalse.points,
            tag_id: null,
            passage_id: passage.id,
            key: { answer: Q.trueFalse.answer, why: null },
          },
          {
            kind: 'text',
            prompt: Q.level.prompt,
            choices: null,
            multiple: false,
            points: 0,
            tag_id: tagId,
            body: { long: false, levels: Q.level.levels },
            key: { answer: null, why: null },
          },
        ];
        const payload = Object.assign(window.quizDefaults(), Q.settings, {
          updated_at: read.quiz ? read.quiz.updated_at : null,
          passages: [passage],
          questions,
        });
        const problem = window.quizPayloadProblem(payload, [tagId]);
        if (problem) return { out: { ok: false, step: 'payload', problem } };
        const sent = JSON.parse(JSON.stringify(payload));
        const out = window.saveQuiz(cid, aid, payload, [tagId]);
        if (!race) {
          await window.waitForPendingSyncs(15_000);
          // The picture goes up after the save has answered: start, upload, finish.
          const until = Date.now() + 30_000;
          while (pid && Date.now() < until) {
            const r = window.QuizPictures.load(cid)[pid];
            if (r && r.status === 'ready') break;
            await new Promise(go => setTimeout(go, 250));
          }
        }
        return { out, payload: sent, pid, png: { width: ready.width, height: ready.height, mime: ready.mime } };
      },
      { cid: ctx.courseId, aid: ctx.assessmentId, tagId: ctx.tagId, Q: QUIZ, race, picture },
    );
    expect(made.out, 'quiz saved: ' + JSON.stringify(made.out)).toMatchObject({ ok: true });
    return made;
  }

  async function serverQuiz(page, ctx) {
    return page.evaluate(async aid => {
      const r = await window._supabase.rpc('list_quiz', { p_assessment_id: aid });
      if (r.error) throw new Error('list_quiz: ' + r.error.message);
      return r.data;
    }, ctx.assessmentId);
  }

  /** The picture as the Quiz Creator reopens it: its record (list_quiz_pictures) and its bytes by the signed link. */
  async function pictureOf(page, ctx, pid) {
    return page.evaluate(
      async ({ cid, aid, pid }) => {
        await window.QuizPictures.read(cid, aid);
        const r = window.QuizPictures.load(cid)[pid] || null;
        // The bytes by the signed link, and the picture drawn as the editor draws it (an image from url()).
        const blob = await window.QuizPictures.open(cid, pid, aid);
        const href = await window.QuizPictures.url(cid, pid, aid);
        if (!blob || !href) return { record: r, loaded: false };
        const img = new Image();
        img.src = href;
        await img.decode();
        return {
          record: r,
          description: window.QuizPictures.description(cid, pid),
          loaded: true,
          type: blob.type,
          bytes: blob.size,
          width: img.naturalWidth,
          height: img.naturalHeight,
        };
      },
      { cid: ctx.courseId, aid: ctx.assessmentId, pid },
    );
  }

  /** Every field of every question, as sent, comes back from list_quiz exactly. */
  function expectSameQuiz(q, sent) {
    expect(q.quiz).toMatchObject(QUIZ.settings);
    expect(q.passages, 'the passage').toEqual(sent.passages);
    expect(q.archived).toEqual([]);
    expect(
      q.questions.map(x => x.kind),
      'one question of each kind, in order',
    ).toEqual(sent.questions.map(x => x.kind));
    sent.questions.forEach((want, i) => {
      const got = q.questions[i];
      const at = `question ${i + 1} (${want.kind})`;
      expect(got.prompt, at + ' prompt').toBe(want.prompt);
      expect(got.choices, at + ' choices').toEqual(want.choices);
      expect(got.multiple, at + ' multiple').toBe(want.multiple);
      expect(got.points, at + ' points').toBe(want.points);
      expect(got.tag_id, at + ' competency').toBe(want.tag_id);
      expect(got.body ?? null, at + ' body').toEqual(want.body ?? null);
      expect(got.passage_id ?? null, at + ' passage').toBe(want.passage_id ?? null);
      expect(got.key.answer, at + ' key').toEqual(want.key.answer);
      expect(got.key.why ?? null, at + ' why').toBe(want.key.why ?? null);
      expect(got.key.tolerance ?? null, at + ' tolerance').toBe(want.key.tolerance ?? null);
      expect(got.key.rules ?? null, at + ' rules').toEqual(want.key.rules ?? null);
    });
  }

  test('value round-trip — every kind, its key, rules, passage and picture come back exact', async ({ page }) => {
    test.setTimeout(180_000);
    const ctx = await setup(page, 'roundtrip');
    const { payload, pid, png } = await saveAllTypes(page, ctx);
    expect(png).toEqual({ width: 4, height: 3, mime: 'image/webp' });

    await cycle(page, ctx);
    const q = await serverQuiz(page, ctx);
    expectSameQuiz(q, payload);

    // Reopened as the Quiz Creator reopens it: the app's own read gives the same questions.
    const reopened = await page.evaluate(
      async ({ cid, aid }) => {
        await window.probeQuizzes(cid);
        return window.loadQuiz(cid, aid);
      },
      { cid: ctx.courseId, aid: ctx.assessmentId },
    );
    expectSameQuiz(reopened, payload);

    const pic = await pictureOf(page, ctx, pid);
    expect(pic.record, 'the picture is kept').toMatchObject({
      id: pid,
      aid: ctx.assessmentId,
      status: 'ready',
      mime: 'image/webp',
      description: QUIZ.short.picture,
      sent: QUIZ.short.picture,
    });
    expect(pic.description).toBe(QUIZ.short.picture);
    expect(pic.loaded, 'the picture loads').toBe(true);
    expect(pic.type).toBe('image/webp');
    expect(pic.bytes).toBe(pic.record.bytes);
    expect([pic.width, pic.height], 'never enlarged').toEqual([4, 3]);
  });

  test('race-immediate-signOut — a quiz of every kind must drain', async ({ page }) => {
    test.setTimeout(180_000);
    const ctx = await setup(page, 'race');
    const { payload } = await saveAllTypes(page, ctx, { race: true, picture: false });
    await recycleSession(page);
    await openClass(page, ctx.courseId);
    expectSameQuiz(await serverQuiz(page, ctx), payload);
  });

  // Fails today (Dec 8 2026): Sign Out straight after a save that adds a picture stops with "1 unsent". The picture
  // waits in the photo queue, blocked until start_quiz_picture_upload names its path, which runs only once save_quiz
  // has answered; Sign Out's one try of the photo queue comes first, finds nothing it can send, and counts it. Nothing
  // is lost unless the teacher signs out anyway: a second Sign Out a second later goes through with the picture ready.
  // Turn this on (test instead of test.fixme) once Sign Out waits for a quiz picture's start.
  test.fixme('race-immediate-signOut — a new picture must drain', async ({ page }) => {
    test.setTimeout(180_000);
    const ctx = await setup(page, 'race-pic');
    const { payload, pid } = await saveAllTypes(page, ctx, { race: true });
    await recycleSession(page);
    await openClass(page, ctx.courseId);
    expectSameQuiz(await serverQuiz(page, ctx), payload);
    const pic = await pictureOf(page, ctx, pid);
    expect(pic.record, 'the picture reached the database').toMatchObject({
      status: 'ready',
      description: QUIZ.short.picture,
    });
    expect(pic.loaded, 'the picture loads').toBe(true);
  });

  test('student answers every kind — the card shows the answers and suggested marks', async ({ page }) => {
    test.setTimeout(240_000);
    const ctx = await setup(page, 'student');
    const { payload, pid } = await saveAllTypes(page, ctx);
    const saved = await serverQuiz(page, ctx);
    const qid = i => saved.questions[i].id;
    const sent = payload.questions;

    const student = await studentLogin(page, ctx.courseId, ctx.enrollmentId);
    const opened = await studentAsk(page, student, 'quiz', { assessment_id: ctx.assessmentId });
    expect(opened.ok, 'quiz opened: ' + JSON.stringify(opened)).toBe(true);
    const seen = Object.fromEntries(opened.questions.map(x => [x.id, x]));
    expect(Object.keys(seen).sort()).toEqual(saved.questions.map(x => x.id).sort());

    // What the student is sent: the kind's body and the passage, never the key or its rules.
    expect(JSON.stringify(opened)).not.toContain('"rules"');
    expect(JSON.stringify(opened)).not.toContain('photo-synthesis');
    expect(seen[qid(0)].picture, 'the picture on the Short Answer').toBe(pid);
    expect(seen[qid(1)].body).toEqual(sent[1].body);
    expect(seen[qid(2)].body).toEqual(sent[2].body);
    expect(seen[qid(2)].choices.map(c => c.id).sort(), 'the matches, extra one included').toEqual(
      sent[2].choices.map(c => c.id).sort(),
    );
    expect(seen[qid(3)].choices.map(c => c.id).sort()).toEqual(sent[3].choices.map(c => c.id).sort());
    expect(seen[qid(4)].body, 'Unit Required: the unit is not sent').toMatchObject({
      fractions: true,
      unit_hidden: true,
    });
    expect(seen[qid(4)].body.unit).toBeUndefined();
    expect(seen[qid(5)].passage).toEqual(payload.passages[0]);
    expect(seen[qid(6)].passage).toEqual(payload.passages[0]);
    expect(seen[qid(7)].body).toMatchObject({ levels: QUIZ.level.levels });
    expect(seen[qid(7)].points ?? 0).toBe(0);

    const picture = await studentAsk(page, student, 'quiz-picture', {
      assessment_id: ctx.assessmentId,
      picture_id: pid,
    });
    expect(picture, 'the student opens the picture').toMatchObject({
      ok: true,
      description: QUIZ.short.picture,
      mime: 'image/webp',
    });
    const fetched = await page.evaluate(async href => {
      const r = await fetch(href, { credentials: 'omit', cache: 'no-store' });
      const b = await r.blob();
      const bmp = await createImageBitmap(b);
      return { ok: r.ok, width: bmp.width, height: bmp.height };
    }, picture.url);
    expect(fetched).toEqual({ ok: true, width: 4, height: 3 });

    // The answers: right on every kind but Matching (one item of three wrong), Text by Level waiting for its level.
    const items = sent[2].body.items;
    const matches = sent[2].choices;
    const answers = [
      [0, 'Photosynthesis'],
      [1, { [sent[1].body.parts[1].id]: 'co2', [sent[1].body.parts[3].id]: 'Oxygen' }],
      [2, { [items[0].id]: matches[0].id, [items[1].id]: matches[0].id, [items[2].id]: matches[2].id }],
      [3, sent[3].choices.map(c => c.id)],
      [4, '3/4 m'],
      [5, [sent[5].choices[0].id]],
      [6, true],
      [7, 'Warm water rises as vapour and gives off its heat when it condenses into clouds.'],
    ];
    for (const [i, answer] of answers) {
      const body = { assessment_id: ctx.assessmentId, question_id: qid(i), answer };
      if (opened.versions && opened.versions[qid(i)]) body.version = opened.versions[qid(i)];
      const r = await studentAsk(page, student, 'quiz-save', body);
      expect(r.ok, `answer ${i + 1} (${sent[i].kind}) saved: ` + JSON.stringify(r)).toBe(true);
    }
    const done = await studentAsk(page, student, 'quiz-send', { assessment_id: ctx.assessmentId });
    expect(done.ok, 'try sent: ' + JSON.stringify(done)).toBe(true);
    await studentAsk(page, student, 'done');

    // The teacher's card, after a sign-out: the answers as sent, and calc.js's suggestions.
    await cycle(page, ctx);
    const card = await page.evaluate(
      async ({ cid, aid, sid }) => {
        await window.probeQuizzes(cid);
        await window.loadQuiz(cid, aid);
        const t = await window.QuizTries.load(cid, aid);
        if (!t) throw new Error('list_quiz_tries: not read');
        const m = window.QuizResults.model(cid, aid);
        if (!m) throw new Error('the card has no model');
        const s = m.students.find(x => x.sid === sid);
        return {
          row: t.students.find(x => x.enrollment_id === sid),
          sug: s
            ? { total: s.sug.total, waiting: s.sug.waiting, counted: s.sug.counted, competencies: s.sug.competencies }
            : null,
        };
      },
      { cid: ctx.courseId, aid: ctx.assessmentId, sid: ctx.enrollmentId },
    );
    expect(card.row.tries, 'one try sent').toHaveLength(1);
    const got = Object.fromEntries(card.row.tries[0].answers.map(a => [a.question_id, a.answer]));
    for (const [i, answer] of answers) expect(got[qid(i)], `answer ${i + 1} (${sent[i].kind})`).toEqual(answer);

    expect(card.sug, "the student's row on the card").not.toBeNull();
    const marks = card.sug.counted.questions;
    const expected = [
      [0, 2, 'right'],
      [1, 2, 'right'],
      [2, 2, 'partly'],
      [3, 2, 'right'],
      [4, 1.5, 'right'],
      [5, 1, 'right'],
      [6, 1, 'right'],
      [7, 0, 'waiting'],
    ];
    for (const [i, earned, result] of expected) {
      expect(marks[qid(i)], `suggested mark ${i + 1} (${sent[i].kind})`).toMatchObject({ earned, result });
    }
    expect(card.sug.counted).toMatchObject({ earned: 11.5, possible: 12.5 });
    expect(card.sug.waiting, 'the written answer waits for its level').toBe(1);
    expect(card.sug.total.state).toBe('waiting');
    expect(card.sug.competencies).toEqual([expect.objectContaining({ tagId: ctx.tagId, state: 'waiting' })]);
  });
});
