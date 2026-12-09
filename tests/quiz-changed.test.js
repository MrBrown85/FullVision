/**
 * A question the teacher changes while students write (Quiz Answers Board, Stage 3, artboard PhoneChanged;
 * docs/decisions/2026-12-09-quiz-changed-while-writing.md), on the student page as a browser loads it
 * (tests/helpers/student-page-context.js), with a stand-in server that keeps versions as migration 2026120901 does:
 * each question's version, each answer's version as the page names it, and `changed`, the questions answered before
 * their latest change. No test waits on real time.
 *
 * - The card of a changed question says Changed where Answered stands and asks the student to check their answer,
 *   under the question's words; the answer stays as it was.
 * - Each save names the version the page showed.
 * - A save that finds the page behind asks `quiz` again quietly and draws the new words (a box being typed in is
 *   not drawn again until it loses focus: e2e/quiz-changed-student.spec.js).
 * - Answered again to the new version, or Keep My Answer pressed (the same answer saved again to it), the notice goes.
 * - Pick Up Where You Left Off says how many changed, and Carry On goes to the first changed question.
 * - With quizBlocks off, nothing of it shows.
 * - Demo Mode keeps the same count (StudentQuizChanged.demoReply, demoSave, demoChange).
 */
import { describe, expect, it } from 'vitest';
import { openStudentPage } from './helpers/student-page-context.js';
import { WORK, fakeStudentSubmit, sampleCard } from './helpers/fake-student-submit.js';

const TODAY = new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
const ON = { 'fv-build-quizzes': '1' };
const NOTE = 'Your teacher changed this question. Check your answer.';

function world() {
  const fn = fakeStudentSubmit({ cards: [sampleCard(TODAY)] });
  const db = {
    questions: [
      {
        id: 'q9',
        number: 1,
        kind: 'choice',
        prompt: 'Which is a producer?',
        points: 1,
        multiple: false,
        choices: [
          { id: 'a', text: 'Grass' },
          { id: 'b', text: 'Hawk' },
        ],
      },
      { id: 'q2', number: 2, kind: 'number', prompt: 'Half of 7?', points: 2, multiple: false, choices: null },
      { id: 'q3', number: 3, kind: 'text', prompt: 'Explain why.', points: 3, multiple: false, choices: null },
    ],
    versions: { q9: 1, q2: 1, q3: 1 },
    answers: {},
    seen: {}, // each answer's version
    saves: [],
    opened: 0,
  };
  const changed = () =>
    Object.keys(db.answers)
      .filter(id => (db.seen[id] || 1) < db.versions[id])
      .sort();
  const server = async body => {
    if (body.route === 'quiz-list') {
      return {
        ok: true,
        quizzes: [{ assessment_id: WORK.fair, tries_left: 0, can_answer: true, closed: false, has_open_try: true }],
      };
    }
    if (body.route === 'quiz') {
      db.opened += 1;
      return {
        ok: true,
        quiz: { tries: 1, tries_left: 0, closed: false, closes_on: null },
        try: { number: 1, sent: false, started_at: '2026-12-09T17:00:00+00:00', sent_at: null, reopened: false },
        sent_tries: 0,
        can_answer: true,
        can_try_again: false,
        questions: JSON.parse(JSON.stringify(db.questions)),
        answers: JSON.parse(JSON.stringify(db.answers)),
        versions: { ...db.versions },
        changed: changed(),
      };
    }
    if (body.route === 'quiz-save') {
      db.saves.push([body.question_id, body.answer, body.version]);
      const now = db.versions[body.question_id];
      if (body.answer == null) {
        delete db.answers[body.question_id];
        delete db.seen[body.question_id];
      } else {
        db.answers[body.question_id] = body.answer;
        db.seen[body.question_id] = body.version >= 1 && body.version <= now ? body.version : now;
      }
      return {
        ok: true,
        question_id: body.question_id,
        saved_at: new Date().toISOString(),
        version: now,
        changed: changed(),
      };
    }
    const res = await fn.handle(body);
    if (body.route === 'page' && res.ok) res.assessments.find(a => a.id === WORK.fair).due_date = TODAY;
    return res;
  };
  // The teacher changes a question's words: its version moves.
  const teacherChanges = (id, prompt) => {
    db.questions.find(q => q.id === id).prompt = prompt;
    db.versions[id] += 1;
  };
  return { db, server, teacherChanges };
}

async function open(w, store = ON, carryOn = true) {
  const page = openStudentPage({ store: { ...store } });
  page.server = w.server;
  await page.start('#P3R8-WDK4');
  page.type('#sp-ident', '0123456');
  await page.click('[data-act="card-yes"]');
  await page.click('[data-act="quiz-open"]');
  await page.settle();
  // Some answered and some not: Pick Up Where You Left Off first.
  if (carryOn && page.root().querySelector('[data-act="quiz-carry-on"]')) {
    await page.click('[data-act="quiz-carry-on"]');
    await page.settle();
  }
  return page;
}
async function flush(page) {
  for (let i = 0; i < 4; i++) {
    page.runTimers();
    await page.settle();
    page.advance(2000);
  }
  page.runTimers();
  await page.settle();
}
const card = (page, id) => page.root().querySelector('[data-qbox="' + id + '"]');
const words = (page, id) => card(page, id).querySelector('.sp-q').textContent;
const chip = (page, id) => card(page, id).querySelector('.sp-quiz-chg');
const note = (page, id) => card(page, id).querySelector('.sp-quiz-chg-note');
const status = (page, id) => {
  const s = card(page, id).querySelector('.sp-quiz-st');
  return s ? s.textContent : null;
};

describe('a question changed after it was answered', () => {
  it('opens with Changed where Answered stands and the note under its words; the answer is kept', async () => {
    const w = world();
    w.db.answers = { q9: ['a'], q2: 3.5 };
    w.db.seen = { q9: 1, q2: 1 };
    w.teacherChanges('q9', 'Which is a producer in a pond?');
    const page = await open(w);
    expect(chip(page, 'q9').textContent).toBe('Changed');
    expect(status(page, 'q9')).toBe(null);
    expect(note(page, 'q9').textContent).toBe(NOTE);
    // The note sits just under the question's words.
    expect(card(page, 'q9').querySelector('.sp-q').nextElementSibling).toBe(note(page, 'q9').parentElement);
    expect(words(page, 'q9')).toBe('Which is a producer in a pond?');
    expect(card(page, 'q9').querySelector('[data-value="a"]').getAttribute('aria-checked')).toBe('true');
    expect(chip(page, 'q2')).toBe(null);
    expect(status(page, 'q2')).toBe('Answered');
    expect(page.root().querySelectorAll('.sp-quiz-chg-note').length).toBe(1);
    expect(page.root().querySelector('#sp-quiz-count').textContent).toBe('2 of 3 answered');
  });

  it('each save names the version the page showed', async () => {
    const w = world();
    w.teacherChanges('q2', 'Half of seven?');
    const page = await open(w);
    await page.click('[data-act="quiz-pick"][data-value="a"]');
    page.type('input[data-kind="number"]', '3.5');
    await flush(page);
    expect(w.db.saves).toEqual([
      ['q9', ['a'], 1],
      ['q2', 3.5, 2],
    ]);
  });

  it('while the page is open: the next save finds it, the page asks again and draws the new words with the notice', async () => {
    const w = world();
    const page = await open(w);
    await page.click('[data-act="quiz-pick"][data-value="a"]');
    await flush(page);
    expect(w.db.opened).toBe(1);
    w.teacherChanges('q9', 'Which is a producer in a pond?');
    page.type('input[data-kind="number"]', '3.5');
    page.root().querySelector('input[data-kind="number"]').blur();
    await flush(page);
    expect(w.db.opened).toBe(2);
    expect(words(page, 'q9')).toBe('Which is a producer in a pond?');
    expect(chip(page, 'q9').textContent).toBe('Changed');
    expect(note(page, 'q9').textContent).toBe(NOTE);
    expect(card(page, 'q9').querySelector('[data-value="a"]').getAttribute('aria-checked')).toBe('true');
    expect(w.db.answers.q9).toEqual(['a']);
    // The number typed is still there.
    expect(page.root().querySelector('input[data-kind="number"]').value).toBe('3.5');
  });

  it('answered again, to the version now shown, the notice goes', async () => {
    const w = world();
    w.db.answers = { q9: ['a'] };
    w.db.seen = { q9: 1 };
    w.teacherChanges('q9', 'Which is a producer in a pond?');
    const page = await open(w);
    expect(chip(page, 'q9')).not.toBe(null);
    await page.click('[data-act="quiz-pick"][data-value="b"]');
    await flush(page);
    expect(w.db.saves).toEqual([['q9', ['b'], 2]]);
    expect(chip(page, 'q9')).toBe(null);
    expect(note(page, 'q9')).toBe(null);
    expect(status(page, 'q9')).toBe('Answered');
  });

  it('a page shown an old version: its save stays changed, and the page draws the new words and the notice', async () => {
    const w = world();
    const page = await open(w);
    w.teacherChanges('q9', 'Which is a producer in a lake?');
    await page.click('[data-act="quiz-pick"][data-value="a"]');
    await flush(page);
    expect(w.db.saves[0]).toEqual(['q9', ['a'], 1]);
    expect(words(page, 'q9')).toBe('Which is a producer in a lake?');
    expect(chip(page, 'q9').textContent).toBe('Changed');
  });

  it('Keep My Answer: the notice goes at once, and the same answer is saved again to the version shown', async () => {
    const w = world();
    w.db.answers = { q9: ['a'] };
    w.db.seen = { q9: 1 };
    w.teacherChanges('q9', 'Which is a producer in a pond?');
    const page = await open(w);
    const keep = card(page, 'q9').querySelector('[data-act="quiz-keep"]');
    expect(keep.tagName).toBe('BUTTON');
    expect(keep.textContent).toBe('Keep My Answer');
    expect(keep.querySelector('svg')).not.toBe(null);
    await page.click('[data-qbox="q9"] [data-act="quiz-keep"]');
    expect(chip(page, 'q9')).toBe(null);
    expect(note(page, 'q9')).toBe(null);
    expect(status(page, 'q9')).toBe('Answered');
    await flush(page);
    expect(w.db.saves).toEqual([['q9', ['a'], 2]]);
    expect(w.db.answers.q9).toEqual(['a']);
    expect(card(page, 'q9').querySelector('[data-value="a"]').getAttribute('aria-checked')).toBe('true');
    expect(chip(page, 'q9')).toBe(null);
  });

  it('Pick Up Where You Left Off says how many changed, and Carry On goes to the first changed question', async () => {
    const w = world();
    w.db.answers = { q9: ['a'], q3: 'Because.' };
    w.db.seen = { q9: 1, q3: 1 };
    w.teacherChanges('q3', 'Explain why, in one sentence.');
    let page = await open(w, ON, false);
    expect(page.root().querySelector('#sp-quiz-resume')).not.toBe(null);
    expect(page.root().querySelector('.sp-quiz-body .sp-quiz-chg').textContent).toBe('1 Question Changed');
    expect(page.root().querySelector('[data-act="quiz-carry-on"]').textContent).toBe('Carry On at Question 3');
    w.teacherChanges('q9', 'Which is a producer in a pond?');
    page = await open(w, ON, false);
    expect(page.root().querySelector('.sp-quiz-body .sp-quiz-chg').textContent).toBe('2 Questions Changed');
    expect(page.root().querySelector('[data-act="quiz-carry-on"]').textContent).toBe('Carry On at Question 1');
    // None changed: as before, the next one not answered.
    const plain = world();
    plain.db.answers = { q9: ['a'] };
    page = await open(plain, ON, false);
    expect(page.root().querySelector('.sp-quiz-body .sp-quiz-chg')).toBe(null);
    expect(page.root().querySelector('[data-act="quiz-carry-on"]').textContent).toBe('Carry On at Question 2');
  });

  it('with quizBlocks off nothing of it shows', async () => {
    const w = world();
    w.db.answers = { q9: ['a'] };
    w.teacherChanges('q9', 'Which is a producer in a pond?');
    const page = await open(w, { ...ON, 'fv-build-quizBlocks': '0' });
    expect(page.root().querySelector('.sp-quiz-chg')).toBe(null);
    expect(page.root().querySelector('.sp-quiz-chg-note')).toBe(null);
    expect(status(page, 'q9')).toBe('Answered');
  });
});

describe('Demo Mode on the student page', () => {
  const C = globalThis.StudentQuizChangedDemo;
  const reply = () => ({
    ok: true,
    questions: [
      { id: 'dq1', prompt: 'One?' },
      { id: 'dq2', prompt: 'Two?' },
    ],
  });
  it('keeps each question’s version and each answer’s, as the server does', () => {
    const st = { attempts: [] };
    const last = { answers: { dq2: ['x'] }, sentAt: '' };
    expect(C.reply(st, last, reply())).toMatchObject({ versions: { dq1: 1, dq2: 1 }, changed: [] });
    expect(C.save(st, last, { question_id: 'dq2', answer: ['x'], version: 1 }, { ok: true })).toMatchObject({
      version: 1,
      changed: [],
    });
    C.change(st, 'dq2', 'Which of these do all plants need?');
    const r = C.reply(st, last, reply());
    expect(r.versions.dq2).toBe(2);
    expect(r.changed).toEqual(['dq2']);
    expect(r.questions[1].prompt).toBe('Which of these do all plants need?');
    expect(C.save(st, last, { question_id: 'dq1', answer: true, version: 1 }, { ok: true }).changed).toEqual(['dq2']);
    expect(C.save(st, last, { question_id: 'dq2', answer: ['y'], version: 1 }, { ok: true }).changed).toEqual(['dq2']);
    expect(C.save(st, last, { question_id: 'dq2', answer: ['y'], version: 2 }, { ok: true }).changed).toEqual([]);
    expect(C.reply(st, { ...last, sentAt: 'now' }, reply()).changed).toEqual([]);
  });
});

describe('the version an answer is sent with', () => {
  const C = globalThis.StudentQuizChanged;
  const sent = [];
  const use = () =>
    C.use({
      ask: (route, body) => (sent.push(body), Promise.resolve({ ok: true, changed: [], version: 2 })),
      live: () => false,
      root: () => null,
      paint: () => {},
      free: run => run(),
    });
  const saver = () => ({
    queued: [],
    queue(id, v) {
      this.queued.push([id, v]);
    },
  });

  it('an answer kept on the tab and sent again carries the version it was typed on, once; its next answer the one shown', async () => {
    sent.length = 0;
    use();
    const q = { aid: 'a1', student: 's1', versions: { x: 2 }, changed: {}, saver: saver() };
    // The page opened again at version 2; the kept answer was typed on version 1 and is sent again.
    C.fromKept(q, { x: { value: 5, version: 1 } }, { x: { value: 5 } });
    await C.save(q, 'x', 5);
    C.queue(q, 'x', 6, false);
    await C.save(q, 'x', 6);
    expect(sent.map(b => b.version)).toEqual([1, 2]);
  });

  it('a kept answer the page no longer takes (its question changed kind) leaves no version behind', async () => {
    sent.length = 0;
    use();
    const q = { aid: 'a1', student: 's1', versions: { x: 2, y: 2 }, changed: {}, saver: saver() };
    // Both were kept at version 1; only x is sent again (y's answer no longer fits its question).
    C.fromKept(q, { x: { value: 5, version: 1 }, y: { value: ['gone'], version: 1 } }, { x: { value: 5 } });
    await C.save(q, 'y', true);
    expect(sent.map(b => [b.question_id, b.version])).toEqual([['y', 2]]);
  });

  it('the version is the one shown when the answer was given, not when it is sent', async () => {
    sent.length = 0;
    use();
    const q = { aid: 'a1', student: 's1', versions: { x: 1 }, changed: {}, saver: saver() };
    C.queue(q, 'x', 'Because.', false);
    expect(q.saver.queued).toEqual([['x', 'Because.']]);
    // New words drawn before the save goes (a pause, a retry): it still names the words it answered.
    q.versions = { x: 2 };
    expect(C.stamp(q, { x: { value: 'Because.' }, y: { value: 3 } })).toEqual({
      x: { value: 'Because.', version: 1 },
      y: { value: 3 },
    });
    await C.save(q, 'x', 'Because.');
    expect(sent.map(b => b.version)).toEqual([1]);
    // Typed again on the new words: the new version.
    C.queue(q, 'x', 'Because it grows.', false);
    await C.save(q, 'x', 'Because it grows.');
    expect(sent.map(b => b.version)).toEqual([1, 2]);
  });
});
