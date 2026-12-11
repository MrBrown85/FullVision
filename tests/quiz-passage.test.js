/**
 * Passage (Quiz Answers Board, Stage 4, slice T7; docs/decisions/2026-12-05-quiz-type-storage.md, 7): a passage's
 * questions kept together when a try's order is made, as _quiz_new_order makes it, and as the student sees them
 * (shared/quiz-try-rules.js); passages as save_quiz checks them, kept by Demo Mode and copied with a quiz
 * (shared/data-quiz-passages.js); the student's page drawing the passage once above its questions with Hide Passage,
 * in one group a screen reader names by the passage (s/quiz-passage.js); Demo Mode's sample quizzes; the card's By
 * Question and Class Results. A passage scores nothing. The Quiz Creator: tests/quiz-creator.test.js. The edge
 * function: tests/student-submit-quiz-routes.test.js.
 */
import './setup.js';
import { appScript } from './helpers/app-source.js';
import { readFileSync } from 'node:fs';
import { runInThisContext } from 'node:vm';
import { parseHTML } from 'linkedom';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { FROZEN_AT, loadDemoClass } from './helpers/golden-grades.js';

const P1 = '97979797-0000-4000-8000-000000000001';
const P2 = '97979797-0000-4000-8000-000000000002';
/** A run of draws, as Math.random gives them. @param {number[]} xs */
const draws = xs => {
  let i = 0;
  return () => xs[i++];
};

describe('a try’s order, as _quiz_new_order makes it', () => {
  const QS = [
    { id: 'a', passage_id: null },
    { id: 'b', passage_id: P1 },
    { id: 'c', passage_id: P1 },
    { id: 'd', passage_id: null },
    { id: 'e', passage_id: P2 },
    { id: 'f', passage_id: P2 },
  ];

  it('not shuffled: the teacher’s order, a passage’s questions where the first of them is', () => {
    expect(quizNewQuestionOrder(QS, false)).toEqual(['a', 'b', 'c', 'd', 'e', 'f']);
    // Questions of one passage apart in the list still come together, where the first is.
    const apart = [QS[1], QS[0], QS[2]];
    expect(quizNewQuestionOrder(apart, false)).toEqual(['b', 'c', 'a']);
  });

  it('shuffled: each passage’s questions together and in their order, the block placed by its one draw', () => {
    // One draw a block, in the order the blocks are first met: a .5, P1 .1, d .3, P2 .7.
    expect(quizNewQuestionOrder(QS, true, draws([0.5, 0.1, 0.3, 0.7]))).toEqual(['b', 'c', 'd', 'a', 'e', 'f']);
    for (let n = 0; n < 200; n++) {
      const out = quizNewQuestionOrder(QS, true);
      expect(out.indexOf('c') - out.indexOf('b')).toBe(1);
      expect(out.indexOf('f') - out.indexOf('e')).toBe(1);
      expect(out.slice().sort()).toEqual(['a', 'b', 'c', 'd', 'e', 'f']);
    }
  });

  it('shuffled: a passage of four is as likely to come first as a single question, not pushed late (2026120805)', () => {
    const qs = [{ id: 's1' }, ...['p1', 'p2', 'p3', 'p4'].map(id => ({ id, passage_id: P1 })), { id: 's2' }];
    qs.push({ id: 's3' }, { id: 's4' });
    let seed = 11;
    const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const firsts = { s1: 0, p1: 0, s2: 0, s3: 0, s4: 0 };
    for (let n = 0; n < 5000; n++)
      firsts[/** @type {keyof typeof firsts} */ (quizNewQuestionOrder(qs, true, rand)[0])]++;
    // Five blocks: each first about 1 time in 5. Taking the highest of four draws, the passage was first 1 in 70.
    for (const v of Object.values(firsts)) {
      expect(v).toBeGreaterThan(800);
      expect(v).toBeLessThan(1200);
    }
  });

  it('a quiz with no passage shuffles as it always did: by each question’s own draw', () => {
    const plain = ['a', 'b', 'c', 'd'].map(id => ({ id: id }));
    expect(quizNewQuestionOrder(plain, true, draws([0.4, 0.2, 0.8, 0.1]))).toEqual(['d', 'b', 'a', 'c']);
  });

  it('shown: a try’s order is kept; a question added under a passage after the try started comes under it', () => {
    const p = { id: P1, title: 'T', text: 'x' };
    const listed = [{ id: 'a' }, { id: 'b', passage: p }, { id: 'c', passage: p }, { id: 'd' }];
    expect(quizKeepPassages(listed)).toEqual(listed);
    // A question added since the try started: before 2026120805 _quiz_questions listed it last; it lists it under
    // its passage now, and the page shows either list the same way.
    const added = [listed[0], listed[1], listed[2], listed[3], { id: 'e', passage: p }];
    expect(quizKeepPassages(added).map(x => x.id)).toEqual(['a', 'b', 'c', 'e', 'd']);
    const server = [listed[0], listed[1], listed[2], added[4], listed[3]];
    expect(quizKeepPassages(server)).toEqual(server);
    const none = [{ id: 'x' }, { id: 'y' }];
    expect(quizKeepPassages(none)).toEqual(none);
  });
});

describe('passages, as save_quiz checks them', () => {
  const base = () => ({
    updated_at: null,
    shuffle_questions: true,
    shuffle_choices: false,
    tries: 1,
    counts: 'best',
    shows: 'answers',
    add_total: false,
    after_due: 'keep',
    accept_until: null,
    questions: [
      { kind: 'true_false', prompt: 'One?', multiple: false, points: 1, tag_id: null, key: { answer: true } },
      { kind: 'true_false', prompt: 'Two?', multiple: false, points: 1, tag_id: null, key: { answer: false } },
    ],
  });
  const ps = (title = 'The Backpack Search', text = 'Police stopped a car.') => ({ id: P1, title, text });
  const detail = p => (QuizData.problem(p, []) || {}).detail || null;

  it('may be left out; a passage with its questions under it is taken', () => {
    expect(detail(base())).toBeNull();
    const p = base();
    p.passages = [ps()];
    p.questions[0].passage_id = P1;
    expect(detail(p)).toBeNull();
    expect(detail({ ...base(), passages: [] })).toBeNull();
  });

  it('refuses a bad id, one used twice, an empty or overlong title or text, a key more, or more than 50', () => {
    const bad = [
      [{ ...ps(), id: 'p1' }],
      [{ ...ps(), id: '97979797-0000-1000-8000-000000000001' }],
      [ps(), ps()],
      [ps('   ')],
      [ps('x'.repeat(201))],
      [ps('Title', ' ')],
      [ps('Title', 'x'.repeat(10001))],
      [{ ...ps(), key: 1 }],
      Array.from({ length: 51 }, () => ({ ...ps(), id: quizNewId() })),
      'none',
    ];
    bad.forEach(passages =>
      expect(detail({ ...base(), passages }), JSON.stringify(passages).slice(0, 80)).toMatch(/^Passages must/),
    );
    expect(detail({ ...base(), passages: [ps('Title', 'é'.repeat(10000))] })).toBeNull();
  });

  it('refuses a question under a passage the quiz does not have', () => {
    const p = base();
    p.questions[1].passage_id = P2;
    expect(detail(p)).toBe("Question 2: its passage is not one of this quiz's");
    p.passages = [ps()];
    expect(detail(p)).toBe("Question 2: its passage is not one of this quiz's");
  });
});

describe('Demo Mode keeps passages, and a copy has its own', () => {
  const CID = 'c-ps';
  const AID = 'a-ps';
  const payload = () => ({
    updated_at: null,
    shuffle_questions: true,
    shuffle_choices: false,
    tries: 1,
    counts: 'best',
    shows: 'answers',
    add_total: false,
    after_due: 'keep',
    accept_until: null,
    passages: [{ id: P1, title: '  The Backpack Search ', text: 'Police stopped a car.\n\nThe judge left it out.' }],
    questions: [
      {
        kind: 'true_false',
        prompt: 'One?',
        multiple: false,
        points: 1,
        tag_id: null,
        key: { answer: true },
        passage_id: P1,
      },
      { kind: 'true_false', prompt: 'Two?', multiple: false, points: 2, tag_id: null, key: { answer: false } },
    ],
  });
  afterAll(() => localStorage.clear());

  it('kept trimmed with the quiz, each question naming its own; a quiz with none kept as it always was', () => {
    expect(_quizDemoSave(CID, AID, payload(), []).ok).toBe(true);
    const reply = _quizDemoReply(CID, AID);
    expect(reply.passages).toEqual([{ id: P1, title: 'The Backpack Search', text: payload().passages[0].text }]);
    expect(reply.questions.map(q => q.passage_id)).toEqual([P1, null]);
    expect(quizPassageOf(reply, reply.questions[0])).toEqual(reply.passages[0]);
    expect(quizPassageOf(reply, reply.questions[1])).toBeNull();
    expect(reply.quiz).not.toHaveProperty('passages');
    const plain = payload();
    delete plain.passages;
    delete plain.questions[0].passage_id;
    _quizDemoSave(CID, 'a-plain', plain, []);
    const kept = JSON.parse(localStorage.getItem('gb-quizzes-' + CID)).quizzes['a-plain'];
    expect(Object.keys(kept).sort()).toEqual(['questions', 'quiz']);
    expect(_quizDemoReply(CID, 'a-plain').passages).toEqual([]);
  });

  it('a copy gives each passage a new id and moves its questions to it', () => {
    const reply = _quizDemoReply(CID, AID);
    const copy = { questions: reply.questions.map(q => ({ kind: q.kind, prompt: q.prompt })) };
    quizPassagesCopied(reply, copy);
    expect(copy.passages).toHaveLength(1);
    expect(copy.passages[0].id).not.toBe(P1);
    expect(copy.passages[0]).toMatchObject({ title: 'The Backpack Search' });
    expect(copy.questions.map(q => q.passage_id)).toEqual([copy.passages[0].id, undefined]);
    const none = { questions: [{ kind: 'text' }] };
    expect(quizPassagesCopied({ questions: [{}] }, none)).toEqual({ questions: [{ kind: 'text' }] });
  });
});

describe('a passage on the student’s page', () => {
  for (const [file, name] of [
    ['s/quiz-model.js', 'StudentQuizModel'],
    ['s/question-kinds.js', 'StudentQuestionKinds'],
    ['s/quiz-view.js', 'StudentQuizView'],
  ])
    runInThisContext(readFileSync(file, 'utf8') + `\nglobalThis.${name} = ${name};`);
  const M = globalThis.StudentQuizModel;
  const PS = { id: P1, title: 'The Backpack <Search>', text: 'Police stopped a car.\n\nThe judge left it out.' };
  const tf = (id, n, passage) => ({
    id,
    number: n,
    kind: 'true_false',
    prompt: 'Question ' + id + '?',
    points: 1,
    multiple: false,
    choices: null,
    passage,
  });
  const reply = qs =>
    M.fromReply({ ok: true, try: { number: 1, sent: false }, can_answer: true, questions: qs, answers: {} });
  const take = m =>
    parseHTML('<div id="app">' + StudentQuizView.html({ mode: 'take', title: 'Quiz', m, answers: {} }) + '</div>')
      .document;

  it('reads a question’s passage; a bad one is none; a question added under it later comes under it', () => {
    const m = reply([tf('a', 1, null), tf('b', 2, PS), tf('c', 3, null), tf('d', 4, PS)]);
    expect(m.questions.map(q => q.id)).toEqual(['a', 'b', 'd', 'c']);
    expect(m.questions[1].passage).toEqual(PS);
    expect(m.questions[0].passage).toBeNull();
    expect(reply([tf('a', 1, { id: P1, title: ' ', text: 'x' })]).questions[0].passage).toBeNull();
    expect(reply([tf('a', 1, 'The passage')]).questions[0].passage).toBeNull();
  });

  it('draws the passage once above its questions, one group named by its title, numbered as shown', () => {
    const doc = take(reply([tf('a', 1, null), tf('b', 2, PS), tf('d', 3, PS), tf('c', 4, null)]));
    const groups = doc.querySelectorAll('.sp-quiz-ps-group');
    expect(groups).toHaveLength(1);
    const g = groups[0];
    expect(g.getAttribute('role')).toBe('group');
    const title = doc.getElementById(g.getAttribute('aria-labelledby'));
    expect(title.textContent).toBe('The Backpack <Search>');
    expect(title.tagName).toBe('H2');
    expect(Array.from(g.querySelectorAll('.sp-quiz-q')).map(x => x.getAttribute('data-qbox'))).toEqual(['b', 'd']);
    expect(Array.from(doc.querySelectorAll('.sp-quiz-qn > span:first-child')).map(x => x.textContent)).toEqual([
      'Question 1 of 4',
      'Question 2 of 4',
      'Question 3 of 4',
      'Question 4 of 4',
    ]);
    expect(g.querySelector('.sp-quiz-ps-text').textContent).toBe(PS.text);
    expect(g.innerHTML).not.toContain('<Search>');
  });

  it('Hide Passage hides its text and says so; Show Passage brings it back; a redraw keeps it hidden', () => {
    const m = reply([tf('b', 1, PS), tf('d', 2, PS)]);
    let doc = take(m);
    const btn = doc.querySelector('[data-act="quiz-passage"]');
    const text = doc.getElementById(btn.getAttribute('aria-controls'));
    expect(btn.getAttribute('aria-expanded')).toBe('true');
    expect(btn.querySelector('.sp-quiz-ps-hide').hidden).toBe(false);
    expect(btn.querySelector('.sp-quiz-ps-show').hidden).toBe(true);
    expect(btn.querySelectorAll('svg')).toHaveLength(2);
    StudentQuizPassage.toggle(btn);
    expect(text.hidden).toBe(true);
    expect(btn.getAttribute('aria-expanded')).toBe('false');
    expect(btn.querySelector('.sp-quiz-ps-show').hidden).toBe(false);
    doc = take(m);
    expect(doc.querySelector('.sp-quiz-ps-text').hidden).toBe(true);
    expect(doc.querySelector('[data-act="quiz-passage"]').getAttribute('aria-expanded')).toBe('false');
    StudentQuizPassage.toggle(doc.querySelector('[data-act="quiz-passage"]'));
    expect(doc.querySelector('.sp-quiz-ps-text').hidden).toBe(false);
  });

  it('returned: the passage above its answers, inside the list, numbered as shown', () => {
    const back = M.resultFrom({
      ok: true,
      returned: true,
      shows: 'right',
      questions: [tf('a', 1, null), tf('b', 2, PS), tf('c', 3, null), tf('d', 4, PS)].map(q => ({
        ...q,
        your_answer: true,
        result: 'right',
        note: null,
      })),
    });
    expect(back.questions.map(q => [q.id, q.number])).toEqual([
      ['a', 1],
      ['b', 2],
      ['d', 3],
      ['c', 4],
    ]);
    const doc = parseHTML(
      '<div>' + StudentQuizView.html({ mode: 'returned', title: 'Quiz', back: back, top: '' }) + '</div>',
    ).document;
    const g = doc.querySelector('.sp-quiz-ras > li.sp-quiz-ps-group');
    expect(g.getAttribute('role')).toBe('group');
    expect(Array.from(g.querySelectorAll('.sp-quiz-ra')).map(x => x.getAttribute('data-pos'))).toEqual(['2', '3']);
  });

  it('Demo Mode’s sample: the passage and its two questions; marked as the sample says', () => {
    const { questions, keys, answers, marks } = StudentQuizPassage.SAMPLE;
    expect(questions.map(q => q.passage.id)).toEqual(['dps1', 'dps1']);
    const marked = quizSuggestions(
      questions.map(q => ({ ...q, tag_id: null, key: keys[q.id] })),
      null,
      [
        {
          attempt_id: 't',
          try: 1,
          sent_at: 'x',
          reviews: [],
          answers: Object.entries(answers).map(([id, a]) => ({ question_id: id, answer: a })),
        },
      ],
      { scoreMode: 'points', tries: 1, counts: 'best' },
    ).marked;
    expect(marked.questions).toEqual(marks);
    // The passage is worth nothing: the total is the two questions'.
    expect(marked.possible).toBe(2);
  });
});

describe('Demo Mode’s sample quiz with a Passage', () => {
  const AID = 'sci8-quiz-bean-trial';
  let realOn;
  let wasDemo;
  let stubDocument;
  beforeAll(() => {
    stubDocument = globalThis.document;
    globalThis.document = parseHTML('<!DOCTYPE html><html><body></body></html>').document;
    globalThis.CSS = { escape: s => String(s) };
    for (const f of ['teacher/quiz-card-grade.js', 'teacher/quiz-card-question.js'])
      runInThisContext(appScript(f), { filename: f });
    wasDemo = window.isDemoMode;
    realOn = BuildFlags.on;
    BuildFlags.on = name => ['quizzes', 'quizCard', 'quizTypes'].includes(name) || realOn(name);
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(FROZEN_AT));
    loadDemoClass({ quizzes: true });
    saveReturnSettings('sci8', { student_page_enabled: true });
  });
  afterAll(() => {
    globalThis.document = stubDocument;
    delete globalThis.CSS;
    vi.useRealTimers();
    BuildFlags.on = realOn;
    window.isDemoMode = wasDemo;
    CURRICULUM_INDEX = null;
    localStorage.clear();
    clearProfCache();
  });

  it('is made with the switch on: three questions under the passage, one under none, each try in the teacher’s order', () => {
    const quiz = QuizData.get('sci8', AID);
    expect(quiz.passages.map(p => p.title)).toEqual(['The Bean Plant Trial']);
    const id = quiz.passages[0].id;
    expect(quiz.questions.map(q => q.passage_id)).toEqual([id, id, id, null]);
    expect(quizPassagesProblem({ passages: quiz.passages, questions: quiz.questions })).toBeNull();
    const sent = QuizTries.get('sci8', AID).students.filter(s => (s.tries || []).length);
    expect(sent).toHaveLength(6);
    sent.forEach(s => expect(s.tries[0].question_order.questions).toEqual(quiz.questions.map(q => q.id)));
  });

  it('the passage scores nothing: the total is its questions’ points, and the text answers wait', () => {
    const m = QuizResults.model('sci8', AID);
    const cece = m.students.find(x => x.first === 'Cece').sug.counted;
    expect(cece.possible).toBe(5);
    const [, , text] = m.questions;
    expect(cece.questions[text.id].result).toBe('waiting');
  });

  it('By Question shows the passage the open question sits under, its text on Show Passage', async () => {
    const piece = getAssessments('sci8').find(a => a.id === AID);
    QuizCardGrade.state(AID) || QuizCardGrade.bodyHtml('sci8', piece);
    QuizCardGrade.state(AID).view = 'question';
    document.body.innerHTML = QuizCardGrade.bodyHtml('sci8', piece);
    const ps = document.querySelector('.qq-ps');
    expect(ps.querySelector('.qq-ps-h').textContent).toBe('The Bean Plant Trial');
    const btn = ps.querySelector('[data-qq="passage"]');
    expect(btn.textContent).toBe('Show Passage');
    expect(btn.querySelector('svg')).not.toBeNull();
    expect(document.getElementById(btn.getAttribute('aria-controls')).hidden).toBe(true);
    // The fourth question is under no passage.
    document.querySelector('[data-qq="question"][data-n="3"]').click();
    await new Promise(r => setTimeout(r, 0));
    expect(document.querySelector('.qq-ps')).toBeNull();
  });

  it('Class Results names the passage above its questions and in each one’s label', () => {
    const m = QuizResults.model('sci8', AID);
    const rows = ClassResultsQuiz.stats(m);
    expect(rows.map(r => r.ps)).toEqual(['The Bean Plant Trial', 'The Bean Plant Trial', 'The Bean Plant Trial', '']);
    const html = ClassResultsQuiz.html(
      'sci8',
      getAssessments('sci8').find(a => a.id === AID),
    );
    const doc = parseHTML('<div>' + html + '</div>').document;
    expect(doc.querySelectorAll('.crq-ps')).toHaveLength(1);
    expect(doc.querySelector('.crq-ps').textContent).toBe('The Bean Plant Trial');
    const labels = Array.from(doc.querySelectorAll('.crq-row')).map(b => b.getAttribute('aria-label'));
    expect(labels[0]).toMatch(/^Question 1, under the passage The Bean Plant Trial, Both trays/);
    expect(labels[3]).toMatch(/^Question 4, Which unit/);
  });
});
