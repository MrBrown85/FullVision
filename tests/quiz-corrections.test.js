/**
 * Corrections (quiz slice H3; migrations/2026120802_quiz_corrections.sql; docs/decisions/2026-12-08-quiz-corrections.md):
 *
 * 1. Quiz Settings: the Corrections row behind quizCard and quizBlocks, Allow Corrections at Half (call 6), Points
 *    Back, the link to Right and Wrong, and what save_quiz is sent and Demo Mode keeps.
 * 2. Demo Mode's returned Light and Growth Review with two students' fixes: calc.js's word on each, the card's chips,
 *    Fixed To and What Went Wrong on every fix sent, the right answer only where the fix was not right, Changed Since
 *    Returned, "3 Sent Fixes" on the line (Sam's fix moved nothing) and
 *    "2 Students Sent Fixes" on the filter, and Update and Return naming both. No score moves until it is pressed.
 * 3. The student's page: quiz-result's corrections read (StudentQuizFix.from), what quiz_result and quiz_fix answer
 *    where no server is asked (demo, demoSend), the returned view's Fix It, foot and sent state, and Preview as a
 *    Student the same. The right answers are never in the view before the fixes are sent (call 7).
 */
import { appScript } from './helpers/app-source.js';
import './setup.js';
import { runInThisContext } from 'vm';
import { parseHTML } from 'linkedom';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { FROZEN_AT, loadDemoClass } from './helpers/golden-grades.js';

const run = f => runInThisContext(appScript(f), { filename: f });
run('shared/offline-queue.ts');
run('s/quiz-model.ts');
run('s/quiz-view.ts');
run('s/quiz-later.ts');
run('s/quiz-fix.ts');
run('s/quiz-fix-demo.ts');

const LIGHT = 'sci8-quiz-light-review';
const ALL = ['quizzes', 'quizCard', 'quizBlocks'];

describe('Quiz Settings: Corrections', () => {
  let realOn;
  beforeAll(() => {
    realOn = BuildFlags.on;
  });
  afterAll(() => {
    BuildFlags.on = realOn;
  });
  const S = settings => ({ settings: Object.assign(quizDefaults(), settings), qs: [], tried: false });
  const U = set => ({ set: set });

  it('a new quiz starts with Corrections off; save_quiz’s payload may carry none, half, all or null', () => {
    expect(quizDefaults().corrections).toBeNull();
    const p = Object.assign(quizDefaults(), { updated_at: null, questions: [] });
    for (const v of [null, 'none', 'half', 'all']) expect(quizPayloadProblem({ ...p, corrections: v }, [])).toBeNull();
    for (const v of ['some', 'Half', 1, true, ['half']])
      expect(quizPayloadProblem({ ...p, corrections: v }, [])).toEqual({ message: 'bad_quiz', detail: 'corrections' });
    // Left out, as a save the app made before this slice: still a quiz save_quiz takes.
    const old = { ...p };
    delete old.corrections;
    expect(quizPayloadProblem(old, [])).toBeNull();
  });

  it('the row is there only with quizCard and quizBlocks on, named by its Points Back', () => {
    BuildFlags.on = name => ALL.includes(name);
    const off = QuizCreatorSide.settings(S({}), U(''));
    expect(off).toContain('Corrections');
    expect(off).toMatch(/Corrections<\/span><span class="qz-set-val">Off</);
    const half = QuizCreatorSide.settings(S({ corrections: 'half', shows: 'right' }), U('fix'));
    expect(half).toMatch(/qz-set-val">On, Half Points Back</);
    expect(half).toContain('Allow Corrections');
    expect(half).toMatch(/role="switch" aria-checked="true" aria-labelledby="qz-l-fixSw"/);
    expect(half).toContain('aria-label="Points Back"');
    expect((half.match(/data-qc="back"/g) || []).length).toBe(3);
    expect(half).toMatch(/aria-checked="true" data-qc="back" data-v="half">Half</);
    expect(QuizCreatorSide.settings(S({ corrections: 'all' }), U('')).toString()).toContain('On, All Points Back');
    expect(QuizCreatorSide.settings(S({ corrections: 'none' }), U('')).toString()).toContain('On, No Points Back');
    for (const missing of ['quizCard', 'quizBlocks']) {
      BuildFlags.on = name => ALL.includes(name) && name !== missing;
      expect(QuizCreatorSide.settings(S({ corrections: 'half' }), U('fix'))).not.toContain('Corrections');
    }
  });

  it('once Show Answers to Everyone was pressed, the row says Answers Shown, and its body the day', () => {
    BuildFlags.on = name => ALL.includes(name);
    const realClosed = QuizFixData.closed;
    QuizFixData.closed = (cid, aid) => (aid === 'a1' ? '2026-12-08T17:00:00.000Z' : '');
    try {
      const html = QuizCreatorSide.settings(
        { ...S({ corrections: 'half', shows: 'right' }), cid: 'c1', aid: 'a1' },
        U('fix'),
      );
      expect(html).toMatch(/qz-set-val">On, Half Points Back, Answers Shown</);
      expect(html).toContain('Answers Shown to Everyone');
      const fresh = QuizCreatorSide.settings(
        { ...S({ corrections: 'half', shows: 'right' }), cid: 'c1', aid: 'a2' },
        U('fix'),
      );
      expect(fresh).not.toContain('Answers Shown');
    } finally {
      QuizFixData.closed = realClosed;
    }
  });

  it('Allow Corrections turns on at Half and with it Right and Wrong; Right and Wrong off turns it off', () => {
    const s = Object.assign(quizDefaults(), { shows: 'grade' });
    QuizCreatorSide.correct(s, 'fixes', '');
    expect([s.corrections, s.shows]).toEqual(['half', 'right']);
    QuizCreatorSide.correct(s, 'back', 'all');
    expect(s.corrections).toBe('all');
    QuizCreatorSide.correct(s, 'back', 'most');
    expect(s.corrections).toBe('all');
    s.shows = QuizCreatorSide.sees(s.shows, 'right');
    QuizCreatorSide.correct(s, 'sees', 'right');
    expect([s.corrections, s.shows]).toEqual([null, 'grade']);
    s.shows = 'answers';
    QuizCreatorSide.correct(s, 'fixes', '');
    QuizCreatorSide.correct(s, 'fixes', '');
    expect([s.corrections, s.shows]).toEqual([null, 'answers']);
  });
});

describe('Demo Mode: Light and Growth Review returned, with two students’ fixes', () => {
  let wasDemo;
  let realOn;
  let cid;
  let stubDocument;
  let cece;
  let marcus;
  let sam;
  beforeAll(() => {
    stubDocument = globalThis.document;
    globalThis.document = parseHTML('<!DOCTYPE html><html><body></body></html>').document;
    globalThis.CSS = { escape: s => String(s) };
    run('teacher/quiz-card-grade.ts');
    wasDemo = window.isDemoMode;
    realOn = BuildFlags.on;
    BuildFlags.on = name => ALL.includes(name) || realOn(name);
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(FROZEN_AT));
    cid = loadDemoClass({ quizzes: true });
    _applyDemoStudentPageAndDrafts();
    cece = getStudents(cid).find(s => s.firstName === 'Cece').id;
    sam = getStudents(cid).find(s => s.firstName === 'Sam').id;
    marcus = getStudents(cid).find(s => s.firstName === 'Marcus').id;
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
  const model = () => QuizResults.model(cid, LIGHT);
  const student = sid => model().students.find(s => s.sid === sid);
  const keyed = n => QuizCardKit.keyOrder(model())[n - 1].id;
  const draw = sid => {
    QuizCardGrade.read(cid, LIGHT);
    Object.assign(QuizCardGrade.state(LIGHT), { view: 'student', sid: sid });
    document.body.innerHTML = QuizCardGrade.bodyHtml(
      cid,
      getAssessments(cid).find(a => a.id === LIGHT),
    );
    return document.querySelector('.quiz-grade');
  };
  const answer = (card, n) =>
    [...card.querySelectorAll('.quiz-grade-answers > .quiz-ans')].find(li =>
      li.querySelector('.quiz-grade-qtext b').textContent.endsWith(' ' + n),
    );

  it('Corrections is on at Half, and calc.js says how each fix went', () => {
    expect(QuizData.get(cid, LIGHT).quiz.corrections).toBe('half');
    expect(student(cece).sug.counted.fixed).toEqual({ [keyed(7)]: 'back', [keyed(9)]: 'not_right' });
    expect(student(marcus).sug.counted.fixed).toEqual({ [keyed(1)]: 'back', [keyed(7)]: 'back' });
    expect(student(sam).sug.counted.fixed).toEqual({ [keyed(6)]: 'not_right' });
    expect(student(sam).changedSince).toBe(false);
    // Question 7 is a 1-point choice: Half gives half a point back, Partly Right.
    expect(student(cece).sug.counted.questions[keyed(7)]).toEqual({ earned: 0.5, result: 'partly' });
    expect(student(cece).sug.counted.questions[keyed(9)]).toEqual({ earned: 0, result: 'wrong' });
    // The sample's teacher has already taken them in (Update and Return): nothing waits, To Grade is G8's few.
    expect(student(cece).confirmed.marked.questions[keyed(7)]).toEqual({ earned: 0.5, result: 'partly' });
    expect([student(cece).changedSince, student(marcus).changedSince]).toEqual([false, false]);
    expect(GraderWork.workCounts(cid, LIGHT).tograde).toBe(0);
  });

  it('the card: Half Back and Fix Not Right, Fixed To in words, What Went Wrong, the right answer only when the fix was not right', () => {
    const card = draw(cece);
    const q7 = answer(card, 7);
    expect(q7.querySelector('.quiz-grade-fixchip').textContent).toBe('Half Back');
    expect(q7.querySelector('.quiz-grade-qfig').textContent).toBe('0.5 / 1');
    expect(q7.querySelector('.quiz-grade-fix').textContent).toMatch(/^Fixed To .+/);
    expect(q7.querySelector('.quiz-grade-fixans.is-ok')).not.toBeNull();
    expect(q7.querySelector('.quiz-right')).toBeNull();
    const q9 = answer(card, 9);
    expect(q9.querySelector('.quiz-grade-fixchip').textContent).toBe('Fix Not Right');
    expect(q9.querySelector('.quiz-grade-fixans.is-no')).not.toBeNull();
    expect(q9.querySelector('.quiz-grade-fix').textContent).toContain('What Went Wrong I mixed up the two trays.');
    expect(q9.querySelector('.quiz-right')).not.toBeNull();
    // An answer with no fix has neither.
    expect(answer(card, 1).querySelector('.quiz-grade-fixchip, .quiz-grade-fix')).toBeNull();
    // Taken in and returned: no Changed Since Returned.
    expect(card.querySelector('.quiz-grade-since')).toBeNull();
    const s6 = answer(draw(sam), 6);
    expect(s6.querySelector('.quiz-grade-fixchip.is-no').textContent).toBe('Fix Not Right');
    expect(s6.querySelector('.quiz-grade-fix').textContent).toContain('What Went Wrong I guessed.');
    expect(document.querySelector('.quiz-grade-since')).toBeNull();
    const m7 = answer(draw(marcus), 7);
    expect(m7.querySelector('.quiz-grade-fix').textContent).toContain('I only looked at the tray with the most light.');
  });

  it('the line says 3 Sent Fixes (every student who sent fixes, whatever their fix did), and the filter names them', () => {
    const m = model();
    const plan = QuizCardUpdate.quizPlan(m);
    expect(plan.changed).toEqual([]);
    const piece = getAssessments(cid).find(a => a.id === LIGHT);
    expect(QuizCardLine.html(cid, piece)).toContain('· 3 Sent Fixes');
    expect(QuizCardLine.html(cid, piece)).toContain('data-changed="1"');
    expect(QuizCardFix.listed(m, plan.changed).sort()).toEqual([cece, marcus, sam].sort());
    expect(QuizCardFix.onlyWords(m, QuizCardFix.listed(m, plan.changed))).toBe('3 Students Sent Fixes');
    expect(QuizCardFix.lineWords(m, plan.changed)).toBe('3 Sent Fixes');
    const other = m.students.find(s => s.sug.counted && !Object.keys(s.sug.counted.fixed).length).sid;
    expect(QuizCardFix.lineWords(m, [other])).toBe('3 Sent Fixes · 1 Changed');
    expect(QuizCardFix.onlyWords(m, [cece, other])).toBe('2 Changed Students');
  });

  it('a fix sent after the return: Changed Since Returned, To Grade 1, and Update writes the half point back', () => {
    const ines = getStudents(cid).find(s => s.firstName === 'Ines').id;
    const all = JSON.parse(localStorage.getItem('gb-quiz-tries-sci8'));
    const q = QuizData.get(cid, LIGHT).questions.find(x => x.id === keyed(7));
    all[LIGHT][ines].tries[0].fixes = [
      { question_id: q.id, answer: q.key.answer.slice(), why: 'I misread it.', sent_at: new Date().toISOString() },
    ];
    localStorage.setItem('gb-quiz-tries-sci8', JSON.stringify(all));
    const plan = QuizCardUpdate.quizPlan(model());
    expect(plan.changed).toEqual([ines]);
    expect(GraderWork.workCounts(cid, LIGHT).tograde).toBe(1);
    expect(QuizCardFix.lineWords(model(), plan.changed)).toBe('4 Sent Fixes');
    expect(draw(ines).querySelector('.quiz-grade-since').textContent).toBe('Changed Since Returned');
    Grader.confirmQuiz(cid, LIGHT, plan.update);
    expect(student(ines).confirmed.marked.questions[keyed(7)]).toEqual({ earned: 0.5, result: 'partly' });
    expect(QuizCardUpdate.quizPlan(model()).changed).toEqual([]);
  });

  it('no score moved: Cece’s levels are what was confirmed and returned', () => {
    const held = getScores(cid)[cece].filter(e => e.assessmentId === LIGHT);
    expect(held.length).toBeGreaterThan(0);
    const cells = student(cece).cells;
    cells.forEach(c => {
      if (c.held) expect(held.some(e => Number(e.score) === c.held.level)).toBe(true);
    });
  });

  it('is on the bar while fixing is open, ends it once, keeps every fix counting, and the button goes', async () => {
    const piece = getAssessments(cid).find(a => a.id === LIGHT);
    const bar = () => {
      QuizCardGrade.read(cid, LIGHT);
      document.body.innerHTML = QuizCardGrade.bodyHtml(cid, piece);
      return document.querySelector('[data-qfix="end"]');
    };
    const button = bar();
    expect(button.textContent).toBe('Show Answers to Everyone');
    expect(button.querySelector('svg')).not.toBeNull();
    const before = QuizResults.model(cid, LIGHT).students.map(s => [s.sid, s.sug.marked]);
    expect(QuizFixData.closed(cid, LIGHT)).toBe('');
    expect(await QuizFixData.close(cid, LIGHT)).toEqual({ ok: true });
    const at = QuizFixData.closed(cid, LIGHT);
    expect(at).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    expect(await QuizFixData.close(cid, LIGHT)).toEqual({ ok: true });
    expect(QuizFixData.closed(cid, LIGHT)).toBe(at);
    expect(bar()).toBeNull();
    // Every fix sent still counts: the suggestions are what they were.
    expect(QuizResults.model(cid, LIGHT).students.map(s => [s.sid, s.sug.marked])).toEqual(before);
  });

  it('refused on a quiz with Corrections off', async () => {
    expect(await QuizFixData.close(cid, 'sci8-quiz-points-check')).toEqual({ ok: false });
    expect(QuizFixData.closed(cid, 'sci8-quiz-points-check')).toBe('');
  });
});

describe('the student’s page', () => {
  const Q = (id, kind, result, extra) => ({
    id,
    number: Number(id.slice(1)),
    kind,
    prompt: 'Question ' + id,
    points: 1,
    multiple: false,
    choices:
      kind === 'choice'
        ? [
            { id: id + 'a', text: 'Alpha' },
            { id: id + 'b', text: 'Beta' },
          ]
        : null,
    your_answer: kind === 'choice' ? [id + 'b'] : kind === 'number' ? 3 : false,
    result,
    note: null,
    answer: kind === 'choice' ? [id + 'a'] : kind === 'number' ? 3.5 : true,
    why: 'Because KEYMARK',
    accepted: null,
    ...extra,
  });
  const RETURNED = {
    ok: true,
    returned: true,
    shows: 'answers',
    questions: [
      Q('q1', 'choice', 'wrong'),
      Q('q2', 'number', 'wrong'),
      Q('q3', 'true_false', 'right', { your_answer: true }),
      Q('q4', 'text', 'wrong', { your_answer: 'Words.' }),
    ],
  };

  it('demo: what quiz_result answers with Corrections on: can_fix on the choice and number, no key before the fixes', () => {
    const r = StudentQuizFixDemo.demo(RETURNED, { corrections: 'half' }, { fixes: [] });
    expect(r.corrections).toEqual({ back: 'half', sent: false, closed: false });
    expect(r.questions.map(q => q.can_fix)).toEqual([true, true, false, false]);
    expect(JSON.stringify(r)).not.toMatch(/KEYMARK|"answer"|"why"|"accepted"/);
    // Off, grade only, or waiting on a classmate: as it was.
    expect(StudentQuizFixDemo.demo(RETURNED, { corrections: null }, { fixes: [] })).toBe(RETURNED);
    const waiting = { ...RETURNED, wait: true };
    expect(StudentQuizFixDemo.demo(waiting, { corrections: 'half' }, { fixes: [] })).toBe(waiting);
    // Nothing to fix: the key as before.
    const right = { ...RETURNED, questions: [Q('q3', 'true_false', 'right')] };
    expect(StudentQuizFixDemo.demo(right, { corrections: 'all' }, { fixes: [] }).questions[0].answer).toBe(true);
  });

  it('demo keeps the server’s rule: an answer the teacher decided is not offered, and Show Answers to Everyone ends fixing', () => {
    const row = {
      fixes: [],
      reviews: [{ question_id: 'q1', reason: 'changed', points: 0 }],
      answers: [],
    };
    const r = StudentQuizFixDemo.demo(RETURNED, { corrections: 'half' }, row, []);
    expect(r.questions.map(q => q.can_fix)).toEqual([false, true, false, false]);
    const right = StudentQuizFixDemo.demo(
      RETURNED,
      { corrections: 'half' },
      { reviews: [{ question_id: 'q2', reason: 'right' }] },
      [],
    );
    expect(right.questions[1].can_fix).toBe(false);
    const full = StudentQuizFixDemo.demo(RETURNED, { corrections: 'half' }, {}, [
      { id: 'q1', kind: 'choice', for_everyone: 'full_points' },
    ]);
    expect(full.questions[0].can_fix).toBe(false);
    const shortQ = { ...RETURNED, questions: [Q('q5', 'short', 'wrong', { your_answer: 'cn', answer: ['cm'] })] };
    const byHand = StudentQuizFixDemo.demo(
      shortQ,
      { corrections: 'half' },
      { answers: [{ question_id: 'q5', given_points: 0 }] },
      [{ id: 'q5', kind: 'short' }],
    );
    expect(byHand.questions[0].can_fix).toBe(false);
    expect(byHand.questions[0].answer).toEqual(['cm']);
    expect(
      StudentQuizFixDemo.demo(shortQ, { corrections: 'half' }, {}, [{ id: 'q5', kind: 'short' }]).questions[0].can_fix,
    ).toBe(true);
    // Ended: nothing to fix, every right answer given, and it says so.
    const closed = StudentQuizFixDemo.demo(
      RETURNED,
      { corrections: 'half', fixes_closed_at: '2026-12-08T10:00:00Z' },
      {},
      [],
    );
    expect(closed.corrections).toEqual({ back: 'half', sent: false, closed: true });
    expect(closed.questions.every(q => !q.can_fix)).toBe(true);
    expect(closed.questions[0].answer).toEqual(['q1a']);
    const b = StudentQuizModel.resultFrom(closed);
    expect(b.corrections.closed).toBe(true);
    expect(StudentQuizFix.lead(b)).toBe('');
    expect(StudentQuizFix.foot(b, {})).toBe('');
  });

  it('the server’s rule and calc.js agree: a fix is offered exactly where a right one earns points back', () => {
    const C = { id: 'q', kind: 'choice', points: 2, multiple: false, choices: [{ id: 'A' }, { id: 'B' }] };
    const S = { id: 'q', kind: 'short', points: 1 };
    const k = { answer: ['A'] };
    const rows = [
      ['a choice Not Right', C, { answer: ['B'] }, null, k],
      ['Doesn’t Count for her', C, { answer: ['B'] }, { reason: 'out' }, k],
      ['Points for This Answer at full', C, { answer: ['B'] }, { reason: 'answer', points: 2 }, k],
      ['Points for This Answer at 0', C, { answer: ['B'] }, { reason: 'answer', points: 0 }, k],
      ['Change Points to 0', C, { answer: ['B'] }, { reason: 'changed', points: 0 }, k],
      ['Count As Right', C, { answer: ['B'] }, { reason: 'right' }, k],
      ['Dropped for everyone', { ...C, for_everyone: 'dropped' }, { answer: ['B'] }, null, k],
      ['Full Points for everyone', { ...C, for_everyone: 'full_points' }, { answer: ['B'] }, null, k],
      ['left blank', C, null, null, k],
      ['a 0-point question', { ...C, points: 0 }, { answer: ['B'] }, null, k],
      ['a Short Answer To Assess', S, { answer: 'inch' }, null, { answer: ['cm'], rules: { others: 'assess' } }],
      [
        'a Short Answer the key marks wrong',
        S,
        { answer: 'inch' },
        null,
        { answer: ['cm'], rules: { others: 'wrong' } },
      ],
      ['a Short Answer marked 0 by hand', S, { answer: 'inch', given_points: 0 }, null, { answer: ['cm'], rules: {} }],
    ];
    const set = { tries: 1, scoring: 'points' };
    for (const [name, q, a, v, key] of rows) {
      const row = {
        attempt_id: 't',
        try: 1,
        sent_at: 'x',
        answers: a ? [{ question_id: 'q', ...a }] : [],
        reviews: v ? [{ question_id: 'q', ...v }] : [],
      };
      const base = quizSuggestions([q], { q: key }, [row], set).counted.questions.q;
      const fix = q.kind === 'short' ? 'cm' : ['A'];
      const calc = quizSuggestions([q], { q: key }, [{ ...row, fixes: [{ question_id: 'q', answer: fix }] }], {
        ...set,
        back: 'half',
      }).counted.fixed.q;
      const view = { ok: true, returned: true, shows: 'answers', questions: [{ ...q, result: base.result }] };
      const offered = StudentQuizFixDemo.demo(view, { corrections: 'half' }, row, [q]).questions[0].can_fix;
      expect([name, offered], name).toEqual([name, calc === 'back']);
    }
  });

  it('a Number With a Unit’s fix is read and marked as its answer is: the unit, Unit Required, Missing Unit, fractions', () => {
    const N = { id: 'q', kind: 'number', points: 2, body: { unit: 'cups', fractions: true } };
    const key = rules => ({ answer: 2.25, tolerance: null, rules: rules });
    const set = { tries: 1, scoring: 'points', back: 'all' };
    /** How calc.js counts one fix on an answer marked Not Right, and what the student page draws and keeps for it. */
    const fixed = (rules, fix, q = N) =>
      quizSuggestions(
        [q],
        { q: key(rules) },
        [
          {
            attempt_id: 't',
            try: 1,
            sent_at: 'x',
            answers: [{ question_id: 'q', answer: '3 cups' }],
            fixes: [{ question_id: 'q', answer: fix }],
          },
        ],
        set,
      ).counted;
    const required = { unit_required: true, missing_unit: 'wrong' };
    expect(fixed(required, '2.25 cups').fixed.q).toBe('back');
    expect(fixed(required, '2.25 cups').questions.q).toEqual({ earned: 2, result: 'right' });
    expect(fixed(required, '9/4 cups').fixed.q).toBe('back');
    expect(fixed(required, '2 1/4 Cups.').fixed.q).toBe('back');
    // Unit Required: a right number with no unit, or another one, is no right fix; nor one that would wait To Assess.
    expect(fixed(required, '2.25').fixed.q).toBe('not_right');
    expect(fixed(required, '2.25 mL').fixed.q).toBe('not_right');
    expect(fixed({ unit_required: true, missing_unit: 'assess' }, '2.25').fixed.q).toBe('not_right');
    // Without it the unit is not marked; without Fractions a fraction is not a number the question takes.
    expect(fixed({ unit_required: false, missing_unit: 'assess' }, '2.25').fixed.q).toBe('back');
    expect(fixed(required, '9/4 cups', { ...N, body: { unit: 'cups' } }).fixed.q).toBe('not_right');
    // Given points by hand (To Assess, then 0): the server offers no fix there, and calc.js counts none.
    const byHand = quizSuggestions(
      [N],
      { q: key({ unit_required: true, missing_unit: 'assess' }) },
      [
        {
          attempt_id: 't',
          try: 1,
          sent_at: 'x',
          answers: [{ question_id: 'q', answer: '2.25', given_points: 0 }],
          fixes: [{ question_id: 'q', answer: '2.25 cups' }],
        },
      ],
      set,
    ).counted;
    expect(byHand.fixed.q).toBeUndefined();
    expect(byHand.questions.q.earned).toBe(0);
    const view = { ok: true, returned: true, shows: 'answers', questions: [{ ...N, result: 'wrong' }] };
    const row = { answers: [{ question_id: 'q', given_points: 0 }] };
    expect(StudentQuizFixDemo.demo(view, { corrections: 'half' }, row, [N]).questions[0].can_fix).toBe(false);
  });

  it('Fix It on a Number With a Unit: the unit beside the box, the read-back, and the text kept as typed', () => {
    const NQ = Q('q2', 'number', 'wrong', { your_answer: '3 cups', body: { unit: 'cups', fractions: true } });
    const one = { ...RETURNED, questions: [NQ] };
    const b = StudentQuizModel.resultFrom(StudentQuizFixDemo.demo(one, { corrections: 'half' }, { fixes: [] }));
    const html = StudentQuizView.html({ mode: 'returned', title: 'Plant Check', back: b });
    const { document: doc } = parseHTML('<!DOCTYPE html><html><body>' + html + '</body></html>');
    const box = doc.querySelector('[data-fix-box="q2"] input[data-fix-q="q2"]');
    expect(box.getAttribute('inputmode')).toBe('text');
    expect(box.getAttribute('aria-describedby')).toBe('fx-q2-u');
    // No Fractions: still the full keyboard, since the fix may be typed with its unit.
    const noFrac = StudentQuizModel.resultFrom(
      StudentQuizFixDemo.demo(
        { ...RETURNED, questions: [{ ...NQ, body: { unit: 'cups' } }] },
        { corrections: 'half' },
        { fixes: [] },
      ),
    );
    expect(StudentQuizFix.item(noFrac.questions[0])).toContain('inputmode="text"');
    expect(doc.querySelector('#fx-q2-u').textContent).toBe('cups');
    expect(doc.querySelector('#fx-q2-hint').textContent).toBe('');
    // A fix written before a redraw is drawn again as typed, with what it reads as.
    b.questions[0].fixDraft = { answer: '9/4 cups', typed: '9/4 cups', why: '' };
    const again = parseHTML('<body>' + StudentQuizFix.item(b.questions[0]) + '</body>').document;
    expect(again.querySelector('input[data-fix-q="q2"]').getAttribute('value')).toBe('9/4 cups');
    expect(again.querySelector('#fx-q2-hint').textContent).toBe('= 2.25');
    // Sent, the fix reads in words as the answer does.
    b.questions[0].fix = { answer: '9/4 cups', why: '' };
    expect(StudentQuizFix.item(b.questions[0])).toContain('Correction: 9/4 cups');
  });

  it('demoSend: once, only for what can be fixed; then the view has the fixes and the key', () => {
    const kept = {};
    const view = StudentQuizFixDemo.demo(RETURNED, { corrections: 'half' }, { fixes: [] });
    expect(StudentQuizFixDemo.demoSend(kept, view, { fixes: [{ question_id: 'q3', answer: false }] })).toEqual({
      ok: false,
      error: 'not_fixable',
    });
    expect(StudentQuizFixDemo.demoSend(kept, view, { fixes: [] }).ok).toBe(false);
    const sent = StudentQuizFixDemo.demoSend(kept, view, {
      fixes: [{ question_id: 'q1', answer: ['q1a'], why: '  Misread it. ' }],
    });
    expect(sent.ok).toBe(true);
    expect(kept.fixes).toEqual([{ question_id: 'q1', answer: ['q1a'], why: 'Misread it.' }]);
    const after = StudentQuizFixDemo.demo(RETURNED, { corrections: 'half' }, { fixes: kept.fixes });
    expect(after.corrections.sent).toBe(true);
    expect(after.questions[0].fix).toEqual({ answer: ['q1a'], why: 'Misread it.' });
    expect(after.questions[0].answer).toEqual(['q1a']);
    expect(after.questions.every(q => !q.can_fix)).toBe(true);
    // Again: answers as the first did and keeps the first fixes.
    expect(StudentQuizFixDemo.demoSend(kept, after, { fixes: [{ question_id: 'q2', answer: 3.5 }] })).toEqual(sent);
    expect(kept.fixes.length).toBe(1);
  });

  it('the returned view before the fixes: the lead, Fix It and What Went Wrong, the count and Send Fixes with its icon', () => {
    const b = StudentQuizModel.resultFrom(StudentQuizFixDemo.demo(RETURNED, { corrections: 'half' }, { fixes: [] }));
    expect(b.corrections).toEqual({ back: 'half', sent: false, closed: false });
    expect(b.questions.map(q => !!q.canFix)).toEqual([true, true, false, false]);
    const html = StudentQuizView.html({ mode: 'returned', title: 'Plant Check', back: b });
    const doc = parseHTML('<!DOCTYPE html><html><body>' + html + '</body></html>').document;
    expect(doc.querySelector('.sp-quiz-fix-lead').textContent).toBe(
      'Correct the 2 incorrect answers and explain what went wrong. A correct answer earns back half the points.',
    );
    expect(doc.querySelectorAll('.sp-quiz-fix').length).toBe(2);
    expect(doc.querySelector('[data-fix-box="q1"] [role="radiogroup"]').getAttribute('aria-labelledby')).toBe('fx-q1');
    expect(doc.querySelectorAll('[data-fix-box="q1"] [data-act="quiz-fix-pick"]').length).toBe(2);
    expect(doc.querySelector('[data-fix-box="q2"] input[data-fix-q="q2"]').getAttribute('inputmode')).toBe('decimal');
    expect(doc.querySelector('label[for="fx-q1-why"]').textContent).toBe('What Went Wrong');
    expect(doc.querySelector('#sp-quiz-fix-count').textContent).toBe('0 of 2 corrected');
    const send = doc.querySelector('[data-act="quiz-fix-send"]');
    expect(send.textContent).toBe('Submit Corrections');
    expect(send.hasAttribute('disabled')).toBe(true);
    expect(send.querySelector('svg')).not.toBeNull();
    expect(html).not.toMatch(/KEYMARK|Right Answer/);
    // A fix being written counts and lets Send Fixes go.
    b.questions[0].fixDraft = { answer: ['q1a'], why: '' };
    const two = parseHTML('<body>' + StudentQuizFix.foot(b, {}) + '</body>').document;
    expect(two.querySelector('#sp-quiz-fix-count').textContent).toBe('1 of 2 corrected');
    expect(two.querySelector('[data-act="quiz-fix-send"]').hasAttribute('disabled')).toBe(false);
    // Preview as a Student: never sent from there.
    const p = parseHTML('<body>' + StudentQuizFix.foot(b, { preview: true }) + '</body>').document;
    expect(p.querySelector('[data-act="quiz-fix-send"]').hasAttribute('disabled')).toBe(true);
  });

  it('the returned view after the fixes: Fixes sent, each fix and what went wrong, and the right answers', () => {
    const fixes = [{ question_id: 'q1', answer: ['q1a'], why: 'Misread it.' }];
    const b = StudentQuizModel.resultFrom(StudentQuizFixDemo.demo(RETURNED, { corrections: 'all' }, { fixes: fixes }));
    const html = StudentQuizView.html({ mode: 'returned', title: 'Plant Check', back: b });
    const doc = parseHTML('<!DOCTYPE html><html><body>' + html + '</body></html>').document;
    expect(doc.querySelector('.sp-quiz-fix-lead').textContent).toBe('Corrections submitted. The answers are below.');
    expect(doc.querySelector('.sp-quiz-fix-sent').textContent).toBe(
      'Corrections submitted. Your teacher checks them before they count.',
    );
    expect(doc.querySelectorAll('.sp-quiz-fix').length).toBe(0);
    expect(doc.querySelector('.sp-quiz-fixed').textContent).toBe('Correction: AlphaWhat went wrong: Misread it.');
    expect(doc.querySelector('[data-act="quiz-fix-send"]')).toBeNull();
    expect(html).toContain('Right Answer: Alpha');
  });

  it('from: a corrections it does not know, a fix of the wrong shape and a wait are read as nothing', () => {
    const odd = StudentQuizFixDemo.demo(RETURNED, { corrections: 'half' }, { fixes: [] });
    const b = StudentQuizModel.resultFrom({ ...odd, corrections: { back: 'most', sent: false } });
    expect(b.corrections).toBeUndefined();
    const f = StudentQuizModel.resultFrom({
      ...odd,
      corrections: { back: 'half', sent: true },
      questions: odd.questions.map(q => ({ ...q, fix: { answer: { x: 1 }, why: 3 } })),
    });
    expect(f.questions.every(q => q.fix === null && !q.canFix)).toBe(true);
    const w = StudentQuizModel.resultFrom({ ...odd, wait: true });
    expect(w.corrections).toBeUndefined();
  });
});
