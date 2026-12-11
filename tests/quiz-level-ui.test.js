/**
 * Text Assessed by Level (Quiz Answers Board, Stage 4, slice T8; docs/decisions/2026-12-08-quiz-text-by-level.md),
 * everywhere but the grade rules (tests/quiz-level.test.js): the body as save_quiz checks it, the Quiz Creator's
 * Text question (Long Answer, Assessed By, the Descriptors from the competency's wording, what it saves), the
 * student's page (the box, Levels, the returned level), and Demo Mode's sample quiz in the card (the four levels By
 * Student and By Question, saved at once, the suggestion following) and in Class Results. The edge function:
 * tests/student-submit-quiz-routes.test.js. The migration: migrations/local-test/quiz_level.py.
 */
import './setup.js';
import { appScript } from './helpers/app-source.js';
import { readFileSync } from 'node:fs';
import { runInThisContext } from 'node:vm';
import { parseHTML } from 'linkedom';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { FROZEN_AT, loadDemoClass } from './helpers/golden-grades.js';

const LEVELS = ['Is beginning to.', 'Partly.', 'Consistently.', 'With depth.'];

describe('a Text question’s body, as save_quiz checks it', () => {
  const quiz = x => ({
    shuffle_questions: false,
    shuffle_choices: false,
    tries: 1,
    counts: 'best',
    shows: 'answers',
    add_total: false,
    after_due: 'keep',
    accept_until: null,
    updated_at: null,
    questions: [
      { kind: 'text', prompt: 'Explain.', multiple: false, points: 0, tag_id: null, key: { answer: null }, ...x },
    ],
  });
  const detail = x => (QuizData.problem(quiz(x), []) || {}).detail || null;

  it('takes none, Long Answer, the four descriptors, or both', () => {
    expect(detail({})).toBeNull();
    expect(detail({ body: { long: false } })).toBeNull();
    expect(detail({ body: { levels: LEVELS } })).toBeNull();
    expect(detail({ body: { long: true, levels: ['é'.repeat(300), ...LEVELS.slice(1)] } })).toBeNull();
  });

  it('refuses each wrong shape, naming the body', () => {
    const bad = [
      {},
      { long: 'yes' },
      { levels: LEVELS.slice(0, 3) },
      { levels: ['', ...LEVELS.slice(1)] },
      { levels: [' Is beginning to.', ...LEVELS.slice(1)] },
      { levels: ['x'.repeat(301), ...LEVELS.slice(1)] },
      { levels: LEVELS, more: 1 },
    ];
    for (const body of bad) expect(detail({ body }), JSON.stringify(body)).toBe('Question 1: body');
  });
});

describe('the Quiz Creator’s Text question', () => {
  let realOn;
  let realMode;
  let mode = 'competencies';
  let grade = 'proficiency';
  beforeAll(() => {
    realOn = BuildFlags.on;
    realMode = globalThis.courseGradeMode;
    BuildFlags.on = name => ['quizTypes', 'quizCreator2'].includes(name) || realOn(name);
    globalThis.courseGradeMode = () => grade;
    QuizCreatorLevel.bind({
      api: { mode: () => mode, state: () => ({ cid: 'none' }), tags: () => [{ id: 't1', name: 'Explaining' }] },
      I: { chev: '' },
      P: { bad: () => '', err: () => '' },
    });
  });
  afterAll(() => {
    BuildFlags.on = realOn;
    globalThis.courseGradeMode = realMode;
  });
  const fresh = () => {
    const q = { k: 'n1', kind: 'text', points: '2', tag: 't1', prompt: 'Explain.' };
    QuizCreatorLevel.fresh(q);
    return q;
  };
  const draw = html => parseHTML('<div id="x">' + html + '</div>').document;

  it('starts by points with Long Answer on, and saves no body', () => {
    const q = fresh();
    expect([q.long, q.byLevel, q.levels]).toEqual([true, false, null]);
    expect(QuizCreatorLevel.toSave(q, { points: 2, key: {} })).toEqual({ points: 2, key: {} });
    q.long = false;
    expect(QuizCreatorLevel.toSave(q, { points: 2, key: {} }).body).toEqual({ long: false });
  });

  it('By Level: the descriptors from the competency’s wording, worth no points; Points puts the points back', () => {
    const q = fresh();
    QuizCreatorLevel.edit('assess', q, 'level', () => {});
    expect(q.byLevel).toBe(true);
    // No competency: the BC scale's general wording, one sentence each, the leading "The student" dropped.
    expect(q.levels).toEqual([1, 2, 3, 4].map(n => CompetencyWording.sentence(CompetencyWording.GENERAL[n])));
    expect(q.levels[2]).toMatch(/^Demonstrates a complete understanding/);
    const out = QuizCreatorLevel.toSave(q, { points: 2, key: {} });
    expect(out.points).toBe(0);
    expect(out.body).toEqual({ levels: q.levels });
    QuizCreatorLevel.typed(q, 'desc', '  Explains it well. ', { dataset: { j: '2' } });
    expect(QuizCreatorLevel.toSave(q, { key: {} }).body.levels[2]).toBe('Explains it well.');
    QuizCreatorLevel.edit('assess', q, 'points', () => {});
    expect([q.byLevel, q.points]).toEqual([false, '2']);
    // Back to Level: the descriptors the teacher typed are kept.
    QuizCreatorLevel.edit('assess', q, 'level', () => {});
    expect(q.levels[2]).toBe('  Explains it well. ');
  });

  it('an empty descriptor or one past 300 characters stops the save, beside them', () => {
    const q = fresh();
    QuizCreatorLevel.edit('assess', q, 'level', () => {});
    q.levels[1] = '   ';
    const list = [];
    QuizCreatorLevel.problems(q, list);
    expect(list).toEqual([{ field: 'levels', text: 'Write each level’s descriptor, up to 300 characters.' }]);
  });

  it('Assessed By is offered on Competencies scoring outside a Letter class, and kept on one by level', () => {
    const q = fresh();
    const seg = () => draw(QuizCreatorLevel.assessedBy(q)).querySelectorAll('[role="radio"]').length;
    expect(seg()).toBe(2);
    grade = 'letter';
    expect(seg()).toBe(0);
    grade = 'both';
    expect(seg()).toBe(2);
    mode = 'points';
    expect(seg()).toBe(0);
    q.byLevel = true;
    expect(seg()).toBe(2);
    mode = 'competencies';
    grade = 'proficiency';
  });

  it('By Level with no competency, or one no longer on the piece, stops the save beside the Competency menu', () => {
    const q = fresh();
    const said = () => {
      const list = [];
      QuizCreatorLevel.problems(q, list);
      return list;
    };
    const need = [{ field: 'tag', text: 'By Level needs a competency. Choose one, or choose Points.' }];
    q.tag = null;
    expect(said()).toEqual([]);
    QuizCreatorLevel.edit('assess', q, 'level', () => {});
    expect(said()).toEqual(need);
    q.tag = 'gone';
    expect(said()).toEqual(need);
    q.tag = 't1';
    expect(said()).toEqual([]);
    q.tag = null;
    QuizCreatorLevel.edit('assess', q, 'points', () => {});
    expect(said()).toEqual([]);
  });

  it('a question kept By Level where it is not offered stops the save until Points is chosen', () => {
    const q = fresh();
    QuizCreatorLevel.edit('assess', q, 'level', () => {});
    const said = () => {
      const list = [];
      QuizCreatorLevel.problems(q, list);
      return list.map(x => x.field);
    };
    expect(said()).toEqual([]);
    mode = 'points';
    expect(said()).toEqual(['assess']);
    mode = 'competencies';
    grade = 'letter';
    expect(said()).toEqual(['assess']);
    QuizCreatorLevel.edit('assess', q, 'points', () => {});
    expect(said()).toEqual([]);
    grade = 'proficiency';
  });

  it('draws Long Answer, the four Descriptors by level, and Levels in the preview', () => {
    const q = fresh();
    expect(draw(QuizCreatorLevel.body(q)).querySelector('[role="switch"]').getAttribute('aria-checked')).toBe('true');
    expect(draw(QuizCreatorLevel.body(q)).querySelectorAll('[data-quiz-f="desc"]').length).toBe(0);
    QuizCreatorLevel.edit('assess', q, 'level', () => {});
    const d = draw(QuizCreatorLevel.body(q));
    const boxes = [...d.querySelectorAll('[data-quiz-f="desc"]')];
    expect(boxes.map(b => b.getAttribute('aria-label'))).toEqual([
      'Emerging descriptor',
      'Developing descriptor',
      'Proficient descriptor',
      'Extending descriptor',
    ]);
    expect(boxes.every(b => b.getAttribute('maxlength') === '300')).toBe(true);
    const pv = draw(QuizCreatorLevel.preview(q));
    expect(pv.querySelector('.qz-pv-box.is-tall')).not.toBeNull();
    expect(pv.querySelector('[data-qc="pvlv"]').getAttribute('aria-expanded')).toBe('false');
    expect(QuizCreatorLevel.keyOf(q)).toEqual([true, q.levels]);
  });
});

describe('the student’s Text question', () => {
  for (const [file, name] of [
    ['s/quiz-model.js', 'StudentQuizModel'],
    ['s/question-kinds.js', 'StudentQuestionKinds'],
    ['s/quiz-view.js', 'StudentQuizView'],
  ])
    runInThisContext(readFileSync(file, 'utf8') + `\nglobalThis.${name} = ${name};`);
  const M = globalThis.StudentQuizModel;
  const raw = { id: 'q1', number: 1, kind: 'text', prompt: 'Explain the pattern.', points: 0, multiple: false };
  const reply = body => M.fromReply({ ok: true, questions: [{ ...raw, body }], answers: {} });
  const draw = q => parseHTML(`<div id="app">${StudentQuestionKinds.quizBody(q)}</div>`).document;

  it('reads Long Answer and the descriptors; a plain Text question is as it was', () => {
    expect(reply({ long: false }).questions[0].body).toEqual({ long: false, levels: null });
    expect(reply({ levels: LEVELS, rules: 1 }).questions[0].body).toEqual({ long: true, levels: LEVELS });
    expect(reply({ levels: LEVELS.slice(0, 3) }).questions[0].body).toBeNull();
    expect(reply(undefined).questions[0].body).toBeNull();
  });

  it('a tall box, one line with Long Answer off, and Levels shut under a question by level', () => {
    expect(draw(reply(undefined).questions[0]).querySelector('textarea')).not.toBeNull();
    expect(draw(reply(undefined).questions[0]).querySelector('[data-act="quiz-levels"]')).toBeNull();
    const short = draw(reply({ long: false }).questions[0]);
    expect(short.querySelector('textarea')).toBeNull();
    expect(short.querySelector('input[data-kind="text"]')).not.toBeNull();
    const d = draw(reply({ levels: LEVELS }).questions[0]);
    const btn = d.querySelector('[data-act="quiz-levels"]');
    expect(btn.textContent).toBe('Levels');
    expect(btn.getAttribute('aria-expanded')).toBe('false');
    expect(d.getElementById(btn.getAttribute('aria-controls')).hasAttribute('hidden')).toBe(true);
    expect([...d.querySelectorAll('.sp-quiz-lv-list li')].map(li => li.textContent)).toEqual([
      'Emerging' + LEVELS[0],
      'Developing' + LEVELS[1],
      'Proficient' + LEVELS[2],
      'Extending' + LEVELS[3],
    ]);
  });

  it('returned: its level with result level, 1 to 4 only, named and described', () => {
    const res = l =>
      M.resultFrom({
        ok: true,
        returned: true,
        shows: 'right',
        questions: [{ ...raw, body: { levels: LEVELS }, your_answer: 'More light.', result: 'level', level: l }],
      }).questions[0];
    expect(res(3).level).toBe(3);
    expect(res(5).level).toBe(0);
    expect(res('3').level).toBe(0);
    const line = parseHTML('<div>' + StudentQuizLevel.line(res(3)) + '</div>').document;
    expect(line.querySelector('.sp-quiz-lv').textContent).toBe('Proficient');
    expect(line.querySelector('.sp-quiz-ra-lvd').textContent).toBe(LEVELS[2]);
    expect(StudentQuizLevel.mark(res(3))).toEqual({ word: 'Proficient', mark: '', cls: 'l3' });
    expect(StudentQuizLevel.line({ ...res(3), level: 0 })).toBe('');
  });
});

describe('Demo Mode’s sample quiz Explaining Plant Growth', () => {
  const AID = 'sci8-quiz-growth-explain';
  let realOn;
  let wasDemo;
  let stubDocument;
  beforeAll(() => {
    stubDocument = globalThis.document;
    globalThis.document = parseHTML('<!DOCTYPE html><html><body></body></html>').document;
    globalThis.CSS = { escape: s => String(s) };
    for (const f of ['teacher/quiz-card-grade.js', 'teacher/quiz-card-level.js'])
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
  const model = () => QuizResults.model('sci8', AID);
  const who = (m, first) => m.students.find(x => x.first === first);
  const cell = (s, i) => s.cells[i];

  it('is made: two written answers by level, worth no points, their descriptors as written', () => {
    const quiz = QuizData.get('sci8', AID);
    expect(quiz.questions.map(x => [x.kind, x.points, quizByLevel(x)])).toEqual([
      ['choice', 1, false],
      ['choice', 1, false],
      ['choice', 1, false],
      ['text', 0, true],
      ['text', 0, true],
    ]);
    expect(quiz.questions.map(x => quizKeyProblem(x))).toEqual([null, null, null, null, null]);
  });

  it('suggests each competency from its pieces: Cece 3 of 3 (Extending) and Proficient on PA3 average 3.5, Extending', () => {
    const m = model();
    const cece = who(m, 'Cece');
    expect(cece.sug.total).toMatchObject({ earned: 3, possible: 3 });
    expect([cell(cece, 0).state, cell(cece, 0).level, cell(cece, 0).levels]).toEqual(['level', 4, [3]]);
    expect([cell(cece, 1).state, cell(cece, 1).level]).toEqual(['level', 4]);
    // Noor: 2 of 3 (67%, Developing) and Developing, 2; Proficient alone on PA4.
    const noor = who(m, 'Noor');
    expect([cell(noor, 0).level, cell(noor, 1).level]).toEqual([2, 3]);
    // Sam's are To Assess: both competencies wait, and the try counts two waiting.
    const sam = who(m, 'Sam');
    expect([cell(sam, 0).state, cell(sam, 1).state, sam.sug.waiting]).toEqual(['waiting', 'waiting', 2]);
    // Mateo left PA4's blank: no evidence there, Too Few Questions.
    expect(cell(who(m, 'Mateo'), 1).state).toBe('too_few');
  });

  it('beside each suggestion, what it is made of: the points and the level, or the level alone', () => {
    const cece = who(model(), 'Cece');
    expect(QuizCardLevel.evidence(cell(cece, 0))).toBe('3 / 3 · Proficient');
    expect(QuizCardLevel.evidence(cell(cece, 1))).toBe('Extending');
  });

  it('By Student: the four levels on each written answer, no points box; a level saves at once and follows', async () => {
    const m = model();
    const sam = who(m, 'Sam');
    const piece = getAssessments('sci8').find(a => a.id === AID);
    QuizCardGrade.state(AID) || QuizCardGrade.bodyHtml('sci8', piece);
    QuizCardGrade.state(AID).view = 'student';
    document.body.innerHTML = QuizCardGrade.bodyHtml('sci8', piece);
    document.querySelector('[data-qg="student"][data-sid="' + sam.sid + '"]').click();
    const [, , , pa3, pa4] = QuizData.get('sci8', AID).questions.map(x => x.id);
    const pick = document.querySelector('.quiz-level-pick');
    expect(pick.getAttribute('aria-label')).toMatch(/^Level for Question 4, Sam/);
    expect([...pick.querySelectorAll('button')].map(b => b.textContent)).toEqual([
      'Emerging',
      'Developing',
      'Proficient',
      'Extending',
    ]);
    expect(document.querySelector('.quiz-grade-pts-box[data-q="' + pa3 + '"]')).toBeNull();
    expect(document.querySelector('[data-q="' + pa3 + '"][data-qq="edit"]')).toBeNull();
    await QuizTries.level('sci8', AID, sam.row.tries[0].attempt_id, pa3, 3);
    await QuizTries.level('sci8', AID, sam.row.tries[0].attempt_id, pa4, 2);
    const after = who(model(), 'Sam');
    expect(after.sug.counted.questions[pa3]).toEqual({ earned: 0, result: 'level', level: 3 });
    // Sam: 1 of 3 (33%, Emerging) and Proficient on PA3, 2, Developing; Developing alone on PA4.
    expect([cell(after, 0).level, cell(after, 1).level]).toEqual([2, 2]);
    // Taken away, it waits again.
    await QuizTries.level('sci8', AID, sam.row.tries[0].attempt_id, pa4, null);
    expect(cell(who(model(), 'Sam'), 1).state).toBe('waiting');
  });

  it('By Question: each student’s written answer its own row; Class Results counts it by level', () => {
    const m = model();
    const q = m.questions[3];
    const lay = QuizCardGroups.layout(m, q);
    expect([lay.rows.length, lay.once.length]).toEqual([0, 6]);
    expect(new Set(lay.once.map(r => r.id)).size).toBe(6);
    const row = ClassResultsQuiz.stats(m)[3];
    expect(row.levels.reduce((a, b) => a + b, 0) + row.waiting).toBe(6);
    expect(row.pct).toBeNull();
  });

  it('Class Results names each level beside its count, and its legend names every colour the rows use', () => {
    const a = getAssessments('sci8').find(x => x.id === AID);
    const html = ClassResultsQuiz.html('sci8', a);
    expect(html).not.toBe('');
    const doc = parseHTML('<!DOCTYPE html><html><body>' + html + '</body></html>').document;
    const stats = ClassResultsQuiz.stats(model())[3];
    const lv = doc.querySelectorAll('.crq-row')[3].querySelector('.crq-lvs');
    const want = stats.levels
      .map((c, i) => scoreLevelText(i + 1, 0) + c)
      .concat(stats.wrong ? ['No Answer' + stats.wrong] : [])
      .concat(stats.waiting ? [stats.waiting + ' to Assess'] : []);
    expect(Array.from(lv.children).map(x => x.textContent)).toEqual(want);
    // No share right for a question by level; the other rows keep theirs.
    expect(doc.querySelectorAll('.crq-row')[3].querySelector('.crq-pct')).toBeNull();
    expect(doc.querySelectorAll('.crq-row')[0].querySelector('.crq-pct')).not.toBeNull();
    // The legend: Right, Partly Right and Not Right, then the four levels and No Answer, each named.
    expect(doc.querySelector('.crq-key').textContent.replace(/\s+/g, ' ').trim()).toBe(
      '✓ Right ½ Partly Right ✗ Not RightEmergingDevelopingProficientExtendingNo Answer',
    );
    // No Answer on a level row is grey, never Not Right's colour.
    expect(doc.querySelectorAll('.crq-row')[3].querySelector('.crq-bar .is-wrong')).toBeNull();
  });
});
