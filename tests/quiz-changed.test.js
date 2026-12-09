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
 * - Answered again to the new version, the notice goes.
 * - With quizBlocks off, nothing of it shows.
 * - Demo Mode keeps the same count (StudentQuizChanged.demoReply, demoSave, demoChange).
 * - The teacher's Demo Mode counts what the student sees as the triggers do (quizSeenChanged, quizDemoVersions) and
 *   marks a sample answer given before the change (quizDemoBeforeChange).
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

async function open(w, store = ON) {
  const page = openStudentPage({ store: { ...store } });
  page.server = w.server;
  await page.start('#P3R8-WDK4');
  page.type('#sp-ident', '0123456');
  await page.click('[data-act="card-yes"]');
  await page.click('[data-act="quiz-open"]');
  await page.settle();
  // Some answered and some not: Pick Up Where You Left Off first.
  if (page.root().querySelector('[data-act="quiz-carry-on"]')) {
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
    expect(card(page, 'q9').querySelector('.sp-q').nextElementSibling).toBe(note(page, 'q9'));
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
  const C = globalThis.StudentQuizChanged;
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
    expect(C.demoReply(st, last, reply())).toMatchObject({ versions: { dq1: 1, dq2: 1 }, changed: [] });
    expect(C.demoSave(st, last, { question_id: 'dq2', answer: ['x'], version: 1 }, { ok: true })).toMatchObject({
      version: 1,
      changed: [],
    });
    C.demoChange(st, 'dq2', 'Which of these do all plants need?');
    const r = C.demoReply(st, last, reply());
    expect(r.versions.dq2).toBe(2);
    expect(r.changed).toEqual(['dq2']);
    expect(r.questions[1].prompt).toBe('Which of these do all plants need?');
    expect(C.demoSave(st, last, { question_id: 'dq1', answer: true, version: 1 }, { ok: true }).changed).toEqual([
      'dq2',
    ]);
    expect(C.demoSave(st, last, { question_id: 'dq2', answer: ['y'], version: 1 }, { ok: true }).changed).toEqual([
      'dq2',
    ]);
    expect(C.demoSave(st, last, { question_id: 'dq2', answer: ['y'], version: 2 }, { ok: true }).changed).toEqual([]);
    expect(C.demoReply(st, { ...last, sentAt: 'now' }, reply()).changed).toEqual([]);
  });
});

describe('the teacher’s Demo Mode counts what the student sees, as the triggers do', () => {
  const base = {
    kind: 'choice',
    prompt: 'Which is a producer?',
    multiple: false,
    choices: [
      { id: 'a', text: 'Grass' },
      { id: 'b', text: 'Hawk' },
    ],
    body: { picture: 'p1' },
    passage_id: null,
    points: 1,
    tag_id: 't1',
  };
  const key = { answer: ['a'], rules: null };
  const moved = (change, k2 = key, p1 = null, p2 = null) =>
    globalThis.quizSeenChanged(base, { ...base, ...change }, p1, p2, key, k2);
  it('moves on what the student sees', () => {
    expect(moved({ prompt: 'Which is a producer in a pond?' })).toBe(true);
    expect(moved({ choices: [base.choices[0], { id: 'b', text: 'Heron' }] })).toBe(true);
    expect(moved({ multiple: true })).toBe(true);
    expect(moved({ kind: 'true_false' })).toBe(true);
    expect(moved({ body: { picture: 'p2' } })).toBe(true);
    expect(moved({ passage_id: 'ps1' })).toBe(true);
    expect(moved({}, { answer: 2.25, rules: { unit_required: true } })).toBe(true);
    expect(moved({}, key, { title: 'A', text: 'One.' }, { title: 'A', text: 'Two.' })).toBe(true);
  });
  it('does not move on points, a competency, the key or a place in a list', () => {
    expect(moved({ points: 3, tag_id: 't2' })).toBe(false);
    expect(moved({ choices: [base.choices[1], base.choices[0]] })).toBe(false);
    expect(moved({}, { answer: ['b'], why: 'Because.', rules: null })).toBe(false);
    expect(moved({ body: { picture: 'p1' } })).toBe(false);
    const items = {
      items: [
        { id: 'i1', text: 'Nucleus' },
        { id: 'i2', text: 'Wall' },
      ],
      reuse: false,
    };
    const was = { ...base, body: items };
    expect(
      globalThis.quizSeenChanged(was, { ...was, body: { reuse: false, items: [items.items[1], items.items[0]] } }),
    ).toBe(false);
  });
  it('marks a sample answer given before the change', () => {
    const cid = 'cq-changed';
    localStorage.setItem(
      'gb-quizzes-' + cid,
      JSON.stringify({ quizzes: { aq: { quiz: {}, questions: [], versions: { q1: 2, q2: 1 } } } }),
    );
    const t = globalThis.quizDemoBeforeChange(cid, 'aq', {
      answers: [{ question_id: 'q1' }, { question_id: 'q2' }, { question_id: 'q1', version: 2 }],
    });
    expect(t.answers.map(a => a.before_change)).toEqual([true, false, false]);
    localStorage.removeItem('gb-quizzes-' + cid);
  });
});
