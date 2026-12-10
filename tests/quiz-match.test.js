/**
 * Matching (Quiz Answers Board, Stage 4, slice T3; docs/decisions/2026-12-05-quiz-type-storage.md, 4): the matches,
 * body and key as save_quiz checks them (shared/data-quiz-kinds.js), Count As Right's form, Demo Mode's store and a
 * copied quiz keeping them, an answer in words, how the student's page reads and draws it (Matches Can Repeat off: a
 * match picked twice leaves the first item), and Demo Mode's sample quiz with its rows and Class Results' most missed
 * pair. The marking: tests/quiz-overrides-golden.test.js. The edge function: tests/student-submit-quiz-routes.test.js.
 * The Quiz Creator: tests/quiz-creator.test.js.
 */
import { appSource } from './helpers/app-source.js';
import './setup.js';
import { runInThisContext } from 'node:vm';
import { parseHTML } from 'linkedom';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { FROZEN_AT, loadDemoClass } from './helpers/golden-grades.js';

const id = n => String(n).padStart(8, '0') + '-0000-4000-8000-000000000000';
const [I1, I2, I3, M1, M2, M3, M4] = [1, 2, 3, 4, 5, 6, 7].map(id);
const CHOICES = [
  { id: M1, text: 'Length' },
  { id: M2, text: 'Temperature' },
  { id: M3, text: 'Mass' },
  { id: M4, text: 'Volume' },
];
const BODY = {
  items: [
    { id: I1, text: 'Ruler' },
    { id: I2, text: 'Thermometer' },
    { id: I3, text: 'Balance' },
  ],
  reuse: false,
};
const KEY = { answer: { [I1]: M1, [I2]: M2, [I3]: M3 }, tolerance: null, why: null, rules: { score: 'each' } };
const Q = { kind: 'match', choices: CHOICES, body: BODY };

describe('the matches, body and key, as save_quiz checks them', () => {
  const quiz = q => ({
    updated_at: null,
    shuffle_questions: false,
    shuffle_choices: false,
    tries: 1,
    counts: 'best',
    shows: 'answers',
    add_total: false,
    after_due: 'keep',
    accept_until: null,
    questions: [
      {
        kind: 'match',
        prompt: 'Match each tool to what it measures.',
        multiple: false,
        points: 2,
        tag_id: null,
        choices: CHOICES,
        body: BODY,
        key: KEY,
        ...q,
      },
    ],
  });
  const detail = q => (QuizData.problem(quiz(q), []) || {}).detail || null;

  it('takes 2 to 20 items, each matched to one of the matches, Extra Matches, Each Pair or All or Nothing', () => {
    expect(detail({})).toBeNull();
    expect(detail({ key: { ...KEY, rules: { score: 'all' } } })).toBeNull();
    // Matches Can Repeat: two items may share a match.
    expect(
      detail({ body: { ...BODY, reuse: true }, key: { ...KEY, answer: { [I1]: M1, [I2]: M1, [I3]: M3 } } }),
    ).toBeNull();
  });

  it('refuses each wrong shape, naming the field', () => {
    for (const body of [
      null,
      { items: BODY.items },
      { items: BODY.items.slice(0, 1), reuse: false },
      { items: [BODY.items[0], { ...BODY.items[1], id: I1 }], reuse: false },
      { items: [BODY.items[0], { id: 'not-a-uuid', text: 'x' }], reuse: false },
      { items: [BODY.items[0], { id: I2, text: '  ' }], reuse: false },
      { items: [BODY.items[0], { id: I2, text: 'x'.repeat(301) }], reuse: false },
      { ...BODY, reuse: 'no' },
      { ...BODY, bank: [] },
    ]) {
      expect(detail({ body }), JSON.stringify(body)).toBe('Question 1: body');
    }
    for (const answer of [
      { [I1]: M1, [I2]: M2 },
      { [I1]: M1, [I2]: M2, [I3]: 'x' },
      { [I1]: M1, [I2]: M1, [I3]: M3 },
      [M1, M2, M3],
    ]) {
      expect(detail({ key: { ...KEY, answer } }), JSON.stringify(answer)).toBe('Question 1: answer');
    }
    for (const rules of [null, { score: 'steps' }, { score: 'each', more: 1 }]) {
      expect(detail({ key: { ...KEY, rules } })).toBe('Question 1: rules');
    }
    expect(detail({ choices: CHOICES.slice(0, 1) })).toBe('Question 1: choices');
  });

  it('Count As Right takes the answer as the server keeps it: each item’s match, its ids in order', () => {
    expect(Object.keys(_qoAcceptedForm(Q, { [I3]: M4, [I1]: M1 }))).toEqual([I1, I3]);
    expect(_qoAcceptedForm(Q, { [I1]: 'x' })).toBeNull();
    expect(_qoAcceptedForm(Q, { other: M1 })).toBeNull();
    expect(_qoAcceptedForm(Q, {})).toBeNull();
    expect(_qoAcceptedForm(Q, [M1])).toBeNull();
  });
});

describe('the Quiz Creator’s Matching, reopened with a match two pairs share (Matches Can Repeat)', () => {
  // Ruler and Tape measure both match Length (M1); Balance matches Mass; Volume is an Extra Match.
  const I4 = id(8);
  const shared = {
    kind: 'match',
    choices: [CHOICES[0], CHOICES[2], CHOICES[3]],
    body: { items: [BODY.items[0], { id: I4, text: 'Tape measure' }, BODY.items[2]], reuse: true },
    key: { answer: { [I1]: M1, [I4]: M1, [I3]: M3 }, rules: { score: 'each' } },
  };
  const opened = answered => {
    const q = { answered: answered };
    QuizCreatorMatch.fromSaved(q, shared);
    return q;
  };
  const saved = q => QuizCreatorMatch.toSave(q, { key: {} });
  const problems = q => {
    const out = [];
    QuizCreatorMatch.problems(q, out);
    return out;
  };
  const checks = q => {
    const out = saved(q);
    const payload = {
      updated_at: null,
      shuffle_questions: false,
      shuffle_choices: false,
      tries: 1,
      counts: 'best',
      shows: 'answers',
      add_total: false,
      after_due: 'keep',
      accept_until: null,
      questions: [
        { kind: 'match', prompt: 'Match each tool.', multiple: false, points: 3, tag_id: null, ...out, key: out.key },
      ],
    };
    return QuizData.problem(payload, []);
  };

  it('saved again untouched: the same matches and key, which save_quiz takes', () => {
    const q = opened(false);
    expect(saved(q).choices).toEqual(shared.choices);
    expect(saved(q).key.answer).toEqual(shared.key.answer);
    expect(checks(q)).toBeNull();
  });

  it('one pair’s shared match reworded: two matches, each with an id of its own, which save_quiz takes', () => {
    const q = opened(false);
    q.pairs[1].r = 'Distance';
    const out = saved(q);
    const ids = out.choices.map(c => c.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(out.choices.map(c => c.text)).toEqual(['Length', 'Distance', 'Mass', 'Volume']);
    expect(out.key.answer[I1]).toBe(M1);
    expect(out.key.answer[I4]).not.toBe(M1);
    expect(checks(q)).toBeNull();
    expect(problems(q)).toEqual([]);
    // Stable: the new match keeps its id through another read (the Undo bar's key, the next save).
    expect(saved(q).key.answer[I4]).toBe(out.key.answer[I4]);
    // Worded the same again: one match once more, the one saved.
    q.pairs[1].r = 'Length';
    expect(saved(q).choices.map(c => c.id)).toEqual([M1, M3, M4]);
    expect(saved(q).key.answer[I4]).toBe(M1);
  });

  it('the first pair reworded instead, or Matches Can Repeat turned off: still no two matches with one id', () => {
    const q = opened(false);
    q.pairs[0].r = 'Distance';
    let ids = saved(q).choices.map(c => c.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(checks(q)).toBeNull();
    const off = opened(false);
    off.reuse = false;
    ids = saved(off).choices.map(c => c.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(problems(off)).toEqual([
      { field: 'pairs', text: 'Each match is used once. Turn on Matches Can Repeat to use one for two prompts.' },
    ]);
  });

  it('once answered, rewording one of a shared match says why beside the pairs; rewording both is a reword', () => {
    const q = opened(true);
    q.pairs[1].r = 'Distance';
    expect(problems(q)).toEqual([
      {
        field: 'pairs',
        text: 'Students have answered this question, so pairs 1 and 2 keep the match they share. Word both matches the same.',
      },
    ]);
    q.pairs[0].r = 'Distance';
    expect(problems(q)).toEqual([]);
    expect(saved(q).choices.map(c => c.id)).toEqual([M1, M3, M4]);
    expect(checks(q)).toBeNull();
  });
});

describe('a matching answer in words', () => {
  it('item by item, a dash for an item not matched; the key reads the same way', () => {
    expect(quizMatchWords(Q, { [I2]: M2, [I1]: M4 })).toBe('Ruler → Volume; Thermometer → Temperature; Balance → —');
    expect(quizMatchWords(Q, KEY.answer)).toBe('Ruler → Length; Thermometer → Temperature; Balance → Mass');
  });
});

describe('a Matching on the student’s page', () => {
  runInThisContext(appSource('s/quiz-model.js') + '\nglobalThis.StudentQuizModel = StudentQuizModel;');
  const M = globalThis.StudentQuizModel;
  const raw = { id: 'q1', number: 1, kind: 'match', prompt: 'Match each tool.', points: 2, multiple: false };

  it('reads the matches and the body as it draws them, or not at all', () => {
    const m = M.fromReply({ ok: true, questions: [{ ...raw, choices: CHOICES, body: BODY }], answers: {} });
    expect(m.questions[0].body).toEqual(BODY);
    expect(m.questions[0].choices).toEqual(CHOICES);
    expect(M.fromReply({ ok: true, questions: [{ ...raw, choices: CHOICES, body: { items: [] } }] })).toBeNull();
    expect(M.fromReply({ ok: true, questions: [{ ...raw, choices: null, body: BODY }] })).toBeNull();
  });

  it('a drop-down for each item, named by it, the matches in the order given, the answer’s picked', () => {
    const q = M.fromReply({ ok: true, questions: [{ ...raw, choices: CHOICES, body: BODY }], answers: {} })
      .questions[0];
    const { document } = parseHTML(`<div data-qbox="q1">${StudentQuizMatch.body(q, { [I1]: M2 })}</div>`);
    const picks = [...document.querySelectorAll('select[data-kind="match"]')];
    expect(picks).toHaveLength(3);
    expect(document.querySelector('label[for="' + picks[0].id + '"]').textContent).toBe('Ruler');
    expect([...picks[0].querySelectorAll('option')].map(o => o.textContent)).toEqual([
      'Choose',
      'Length',
      'Temperature',
      'Mass',
      'Volume',
    ]);
    expect(picks[0].value).toBe(M2);
    // Picking reads the drop-downs, and a match picked twice leaves the first item: e2e/quiz-match.spec.js.
  });

  it('each drop-down is described by an empty status under it, for the item that loses its match', () => {
    const q = M.fromReply({ ok: true, questions: [{ ...raw, choices: CHOICES, body: BODY }], answers: {} })
      .questions[0];
    const { document } = parseHTML(`<div data-qbox="q1">${StudentQuizMatch.body(q, { [I1]: M2 })}</div>`);
    for (const pick of document.querySelectorAll('select[data-kind="match"]')) {
      const line = document.getElementById(pick.getAttribute('aria-describedby'));
      expect(line.getAttribute('role')).toBe('status');
      expect(line.textContent).toBe('');
      expect(line.parentElement).toBe(pick.parentElement);
    }
    // What it says when a match leaves its item: e2e/quiz-match.spec.js (linkedom's drop-downs cannot be picked).
  });

  it('a returned one: your matches, the right ones and those counted right, item by item', () => {
    const res = M.resultFrom({
      ok: true,
      returned: true,
      shows: 'answers',
      questions: [
        {
          ...raw,
          choices: CHOICES,
          body: BODY,
          your_answer: { [I1]: M4 },
          result: 'wrong',
          note: null,
          answer: KEY.answer,
          accepted: [{ [I1]: M1, [I2]: M3, [I3]: M2 }],
        },
      ],
    });
    const one = res.questions[0];
    expect(M.describe(one, one.yours)).toBe('Ruler → Volume; Thermometer → —; Balance → —');
    expect(M.describe(one, one.answer)).toBe('Ruler → Length; Thermometer → Temperature; Balance → Mass');
    expect(one.accepted.map(a => M.describe(one, a))).toEqual([
      'Ruler → Length; Thermometer → Mass; Balance → Temperature',
    ]);
  });
});

describe('Demo Mode’s sample quiz with Matching', () => {
  const AID = 'sci8-quiz-cell-parts';
  let realOn;
  let wasDemo;
  beforeAll(() => {
    wasDemo = window.isDemoMode;
    realOn = BuildFlags.on;
    BuildFlags.on = name => ['quizzes', 'quizCard', 'quizTypes'].includes(name) || realOn(name);
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(FROZEN_AT));
    loadDemoClass({ quizzes: true });
    saveReturnSettings('sci8', { student_page_enabled: true });
  });
  afterAll(() => {
    vi.useRealTimers();
    BuildFlags.on = realOn;
    window.isDemoMode = wasDemo;
    CURRICULUM_INDEX = null;
    localStorage.clear();
    clearProfCache();
  });

  it('is made with the switch on; Each Pair earns a share for each pair, All or Nothing only every pair', () => {
    const quiz = QuizData.get('sci8', AID);
    expect(quiz.questions.map(x => x.kind)).toEqual(['match', 'match', 'choice']);
    expect(quiz.questions.map(x => quizKeyProblem(x))).toEqual([null, null, null]);
    const m = QuizResults.model('sci8', AID);
    const [cell, tool] = quiz.questions.map(x => x.id);
    const got = first => {
      const s = m.students.find(x => x.first === first).sug.counted.questions;
      return [s[cell].earned, s[tool].earned];
    };
    expect(got('Cece')).toEqual([2, 1]);
    expect(got('Noor')).toEqual([1.5, 1]);
    expect(got('Sam')).toEqual([1, 0]);
    expect(got('Liam')).toEqual([2, 0]);
    expect(got('Mateo')).toEqual([1, 1]);
    expect(got('Priya')).toEqual([2, 0]);
  });

  it('each try carries a seed and its matches in the order that seed draws, as a live try does', () => {
    const quiz = QuizData.get('sci8', AID);
    const tries = getQuizTries('sci8', AID).students.flatMap(s => s.tries || []);
    expect(tries.length).toBeGreaterThan(5);
    for (const t of tries) {
      for (const q of quiz.questions.filter(x => x.kind === 'match')) {
        const ids = q.choices.map(c => c.id);
        expect(t.question_order.choices[q.id]).toEqual(quizItemOrder(ids, [], t.question_order.seed));
        expect(quizTryChoices(q, t.question_order).map(c => c.id)).toEqual(t.question_order.choices[q.id]);
      }
    }
  });

  it('By Question folds the same pairs into one row and reads them item by item', () => {
    const m = QuizResults.model('sci8', AID);
    const rows = QuizCardGroups.layout(m, m.questions[0]).rows;
    const right = rows.find(r => r.right);
    expect(right.who.map(x => x.s.first).sort()).toEqual(['Cece', 'Liam', 'Priya']);
    expect(right.text).toBe(
      'Nucleus → Holds the cell’s instructions; Mitochondria → Releases energy from food; ' +
        'Cell membrane → Controls what enters and leaves; Chloroplast → Makes food from light',
    );
    const q = m.questions[0];
    const [a, b] = quizMatchItems(q.body).map(x => x.id);
    const [c1, c2] = q.choices.map(c => c.id);
    expect(QuizCardGroups.keyOf(q, { answer: { [b]: c2, [a]: c1 } })).toBe(
      QuizCardGroups.keyOf(q, { answer: { [a]: c1, [b]: c2 } }),
    );
    expect(QuizCardGroups.formOf(q, { answer: { [b]: c2, [a]: c1 } })).toEqual({ [a]: c1, [b]: c2 });
  });

  it('Class Results names the pair picked most that the key does not take', () => {
    const rows = ClassResultsQuiz.stats(QuizResults.model('sci8', AID));
    expect(rows.map(r => [r.right, r.partly, r.wrong])).toEqual([
      [3, 3, 0],
      [3, 0, 3],
      [4, 0, 2],
    ]);
    expect(rows[0].top).toEqual({ text: 'Chloroplast → Stores water for the whole plant', count: 2 });
    expect(rows[1].top.count).toBe(1);
  });
});
