/**
 * Quizzes through the student-submit edge function
 * (supabase/functions/student-submit/quiz-routes.ts; the contract is
 * migrations/local-test/quizzes-contract.md, "The student's side (MQ2)" and
 * "MQ3, the returned view"),
 * with a stand-in database.
 *
 * - Each route's one statement and its parameters, the hashed address in
 *   its place.
 * - A request of the wrong shape is refused before the database is asked.
 * - A reply is rebuilt from the contract's keys: a key the database adds at
 *   any level (the answer key, a competency, another student's anything)
 *   never reaches the phone.
 * - A refusal is passed on by its code, bad_answer with its question.
 */
import { describe, expect, it } from 'vitest';
import { makeHandler as makeRealHandler } from '../supabase/functions/student-submit/handler.ts';
import { tokensAtTheDatabase } from './helpers/session-hash.js';
import {
  ERRORS,
  QUIZ_ROUTES,
  SENT,
  SQL,
  makeQuizRoutes,
  rawAnswer,
} from '../supabase/functions/student-submit/quiz-routes.ts';

// The stand-in database is handed the tokens the test sent; one sent as itself fails (2026112401).
const makeHandler = tokensAtTheDatabase(makeRealHandler);

const URL_ = 'https://x.supabase.co/functions/v1/student-submit?forceFunctionRegion=ca-central-1';
const PHONE = 's'.repeat(64);
const ME = 'e1e1e1e1-0000-4000-8000-000000000001';
const OTHER_KID = 'e9e9e9e9-0000-4000-8000-000000000009';
const QZ = 'a1a1a1a1-0000-4000-8000-000000000001';
const Q1 = '91919191-0000-4000-8000-000000000001';
const Q2 = '92929292-0000-4000-8000-000000000002';
const Q3 = '93939393-0000-4000-8000-000000000003';
const C1 = 'c1c1c1c1-0000-4000-8000-000000000001';
const C2 = 'c2c2c2c2-0000-4000-8000-000000000002';
const TAG = '7a7a7a7a-0000-4000-8000-000000000007';
const AT = '2026-11-18T16:04:11.482913+00:00';
const KEY_MARK = 'ZQX-KEY-MARKER';

function setup(answer) {
  const calls = [];
  const logs = [];
  const handle = makeHandler({
    region: 'ca-central-1',
    ipKey: 'k',
    db: {
      check: async () => ({}),
      submit: async () => ({}),
      call: async (sql, params) => {
        calls.push([sql, params]);
        if (!Object.values(SQL).includes(sql)) throw new Error('unknown statement');
        return answer(params, sql);
      },
    },
    store: null,
    log: e => logs.push(e),
  });
  const send = async body => {
    const res = await handle(
      new Request(URL_, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'cf-connecting-ip': '203.0.113.7' },
        body: JSON.stringify(body),
      }),
    );
    return { status: res.status, body: await res.json() };
  };
  return { send, calls, logs };
}

/* An answer to quiz as the contract says the database sends it. */
const QUIZ = {
  ok: true,
  quiz: { tries: 2, tries_left: 1, closed: false, closes_on: '2026-11-28', opens_on: null, writes_on: null },
  try: { number: 1, sent: false, started_at: AT, sent_at: null, reopened: false },
  sent_tries: 0,
  can_answer: true,
  can_try_again: false,
  questions: [
    {
      id: Q2,
      number: 1,
      kind: 'choice',
      prompt: 'Which is a producer?',
      points: 1,
      multiple: false,
      choices: [
        { id: C2, text: 'Hawk' },
        { id: C1, text: 'Grass' },
      ],
    },
    { id: Q1, number: 2, kind: 'number', prompt: 'Half of 7?', points: 2.5, multiple: false, choices: null },
    { id: Q3, number: 3, kind: 'text', prompt: 'Explain why.', points: 3, multiple: false, choices: null },
  ],
  answers: { [Q2]: [C1], [Q1]: 3.5, [Q3]: 'Plants need light.' },
  // 2026120901: each question's version, and the questions answered before their latest change.
  versions: { [Q2]: 1, [Q1]: 3, [Q3]: 1 },
  changed: [Q1],
};
const OPEN = { route: 'quiz', session: PHONE, enrollment_id: ME, assessment_id: QZ };
const SAVE = { route: 'quiz-save', session: PHONE, enrollment_id: ME, assessment_id: QZ, question_id: Q1, answer: 3.5 };
const SEND = { route: 'quiz-send', session: PHONE, enrollment_id: ME, assessment_id: QZ };

describe('the routes', () => {
  it('are the six the contract names and quiz-picture (2026120804), and each of the six names one statement, typed as the SQL takes it', () => {
    expect(Object.keys(QUIZ_ROUTES).sort()).toEqual([
      'quiz',
      'quiz-fix',
      'quiz-list',
      'quiz-picture',
      'quiz-result',
      'quiz-save',
      'quiz-send',
    ]);
    expect(SQL).toEqual({
      quiz: 'select student_submit.quiz($1::text, $2::uuid, $3::uuid, $4::text, $5::text::boolean) as r',
      quizSave:
        'select student_submit.quiz_save($1::text, $2::uuid, $3::uuid, $4::uuid, $5::text::jsonb, $6::text, $7::text::integer) as r',
      quizSaveSix:
        'select student_submit.quiz_save($1::text, $2::uuid, $3::uuid, $4::uuid, $5::text::jsonb, $6::text) as r',
      quizSend: 'select student_submit.quiz_send($1::text, $2::uuid, $3::uuid, $4::text) as r',
      quizList: 'select student_submit.quiz_list($1::text, $2::uuid, $3::text) as r',
      quizResult: 'select student_submit.quiz_result($1::text, $2::uuid, $3::uuid, $4::text) as r',
      quizFix: 'select student_submit.quiz_fix($1::text, $2::uuid, $3::uuid, $4::text::jsonb, $5::text) as r',
    });
  });

  it('the allowed keys are exactly the contract’s', () => {
    expect(SENT).toEqual({
      quiz: [
        'ok',
        'quiz',
        'try',
        'sent_tries',
        'can_answer',
        'can_try_again',
        'questions',
        'answers',
        'versions',
        'changed',
      ],
      info: ['tries', 'tries_left', 'closed', 'closes_on', 'opens_on', 'writes_on'],
      try: ['number', 'sent', 'started_at', 'sent_at', 'reopened'],
      question: ['id', 'number', 'kind', 'prompt', 'points', 'multiple', 'choices'],
      choice: ['id', 'text'],
      save: ['ok', 'question_id', 'saved_at', 'version', 'changed'],
      send: ['ok', 'try', 'sent_at', 'tries_left', 'can_try_again'],
      list: ['ok', 'quizzes'],
      listed: ['assessment_id', 'tries_left', 'can_answer', 'closed', 'has_open_try', 'opens_on', 'writes_on'],
      result: ['ok', 'returned', 'shows', 'total', 'questions'],
      total: ['earned', 'possible'],
      right: ['your_answer', 'result'],
      note: ['note'],
      answers: ['answer', 'why'],
      accepted: ['accepted'],
      level: ['level'],
      wait: ['wait'],
      held: ['your_answer'],
      picture: ['picture'],
      corrections: ['corrections'],
      fixState: ['back', 'sent', 'closed'],
      canFix: ['can_fix', 'fix'],
      fixed: ['answer', 'why'],
      fixSent: ['ok', 'sent_at'],
    });
  });

  it('the refusals each passes on are the contract’s', () => {
    const SESSION = ['signed_out', 'not_found', 'card_stopped', 'card_expired', 'closed'];
    expect(ERRORS).toEqual({
      quiz: [...SESSION, 'quiz_closed', 'no_tries_left', 'too_many'],
      'quiz-save': [...SESSION, 'quiz_closed', 'sent', 'bad_answer', 'too_many'],
      'quiz-send': [...SESSION, 'quiz_closed', 'sent', 'too_many'],
      'quiz-list': SESSION,
      'quiz-result': SESSION,
      'quiz-picture': SESSION,
      'quiz-fix': [...SESSION, 'not_fixable', 'bad_fixes', 'bad_answer', 'too_many'],
    });
  });
});

describe('quiz', () => {
  it('asks student_submit.quiz with the session, the enrolment, the piece, the hashed address and new_try false', async () => {
    const t = setup(() => QUIZ);
    const r = await t.send(OPEN);
    expect(r).toEqual({ status: 200, body: QUIZ });
    expect(t.calls).toHaveLength(1);
    expect(t.calls[0][0]).toBe(SQL.quiz);
    expect(t.calls[0][1].slice(0, 3)).toEqual([PHONE, ME, QZ]);
    expect(t.calls[0][1][3]).toMatch(/^[0-9a-f]{64}$/);
    expect(t.calls[0][1][4]).toBe('false');
    expect(t.calls[0][1]).toHaveLength(5);
    // The log line holds no id, word or address.
    expect(JSON.stringify(t.logs)).not.toMatch(/[0-9a-f]{8}-0000|producer|203\.0/i);
    expect(t.logs).toEqual([{ route: 'quiz', outcome: 'ok', ms: expect.any(Number) }]);
  });

  it('new_try true is sent as true; an id in capitals in lower case', async () => {
    const t = setup(() => QUIZ);
    await t.send({ ...OPEN, new_try: true, assessment_id: QZ.toUpperCase() });
    expect(t.calls[0][1][2]).toBe(QZ);
    expect(t.calls[0][1][4]).toBe('true');
  });

  it('a request of the wrong shape is bad_request and the database is not asked', async () => {
    for (const body of [
      { ...OPEN, session: undefined },
      { ...OPEN, session: 'x'.repeat(129) },
      { ...OPEN, enrollment_id: 'me' },
      { ...OPEN, assessment_id: undefined },
      { ...OPEN, assessment_id: 12 },
      { ...OPEN, new_try: 'yes' },
      { ...OPEN, new_try: null },
      { ...OPEN, new_try: 1 },
    ]) {
      const t = setup(() => QUIZ);
      expect(await t.send(body)).toEqual({ status: 400, body: { ok: false, error: 'bad_request' } });
      expect(t.calls).toEqual([]);
    }
  });

  it('with no try: try null, no questions, no answers', async () => {
    const none = {
      ...QUIZ,
      try: null,
      questions: [],
      answers: {},
      versions: {},
      changed: [],
      can_answer: false,
      quiz: { ...QUIZ.quiz, closed: true },
    };
    const t = setup(() => none);
    expect((await t.send(OPEN)).body).toEqual(none);
  });

  it('unlimited tries: tries 0 and tries_left null pass on', async () => {
    const u = {
      ...QUIZ,
      quiz: { tries: 0, tries_left: null, closed: false, closes_on: null, opens_on: null, writes_on: null },
    };
    expect((await setup(() => u).send(OPEN)).body).toEqual(u);
  });

  it('the key, a competency and any key the database might add, at any level, never reach the phone', async () => {
    const leaky = {
      ...QUIZ,
      key: { answer: [C1], why: KEY_MARK },
      tag_ids: [TAG],
      quiz: { ...QUIZ.quiz, shows: 'answers', counts: 'best', add_total: true },
      try: { ...QUIZ.try, marked: { earned: 7, possible: 10 }, attempt_id: OTHER_KID },
      questions: QUIZ.questions.map(q => ({
        ...q,
        tag_id: TAG,
        position: 4,
        key: { answer: [C1], tolerance: 0.1, why: KEY_MARK },
        why: KEY_MARK,
        tolerance: 0.25,
        archived_at: null,
        answered: true,
        choices: q.choices && q.choices.map(c => ({ ...c, right: c.id === C1, correct: true, order: 1 })),
      })),
      answers: { ...QUIZ.answers, [OTHER_KID]: 'not shown', given_points: 3 },
      others: [{ enrollment_id: OTHER_KID }],
    };
    const r = await setup(() => leaky).send(OPEN);
    expect(r.body).toEqual(QUIZ);
    expect(JSON.stringify(r.body)).not.toMatch(
      /ZQX|tag_id|position|tolerance|"why"|right|correct|marked|7a7a7a7a|e9e9e9e9|given/,
    );
  });

  it('every key at every level is one of the contract’s, in its order', async () => {
    const r = (await setup(() => QUIZ).send(OPEN)).body;
    expect(Object.keys(r)).toEqual(SENT.quiz);
    expect(Object.keys(r.quiz)).toEqual(SENT.info);
    expect(Object.keys(r.try)).toEqual(SENT.try);
    for (const q of r.questions) expect(Object.keys(q)).toEqual(SENT.question);
    for (const c of r.questions[0].choices) expect(Object.keys(c)).toEqual(SENT.choice);
  });

  it('values are copied only as their kind', async () => {
    const odd = {
      ...QUIZ,
      quiz: { tries: 7, tries_left: -1, closed: 'yes', closes_on: 'tomorrow', opens_on: 'Dec 9', writes_on: 20261209 },
      try: { number: 1, sent: 'no', started_at: { x: 1 }, sent_at: null, reopened: 1 },
      sent_tries: 'many',
      can_answer: 'true',
      can_try_again: 1,
      questions: [{ ...QUIZ.questions[1], prompt: { html: '<b>' }, points: 'two', multiple: 'yes' }],
      answers: { [Q1]: { nested: true }, [Q2]: [C1] },
    };
    const r = (await setup(() => odd).send(OPEN)).body;
    expect(r).toEqual({
      ok: true,
      quiz: { tries: null, tries_left: null, closed: false, closes_on: null, opens_on: null, writes_on: null },
      try: { number: 1, sent: false, started_at: null, sent_at: null, reopened: false },
      sent_tries: 0,
      can_answer: false,
      can_try_again: false,
      questions: [{ id: Q1, number: 2, kind: 'number', prompt: null, points: null, multiple: false, choices: null }],
      // Q2 is not a question shown; Q1's answer is not an answer's shape.
      answers: {},
      versions: { [Q1]: 3 },
      changed: [Q1],
    });
  });

  it('versions and changed (2026120901): only questions shown, a version a whole number from 1; a bad id in changed is a server error', async () => {
    const odd = {
      ...QUIZ,
      versions: { [Q1]: 0, [Q2]: 2.5, [Q3]: '2', [OTHER_KID]: 4, ['x']: 1, [C1]: 2 },
      changed: [Q3, OTHER_KID, Q3.toUpperCase()],
    };
    const r = (await setup(() => odd).send(OPEN)).body;
    expect(r.versions).toEqual({});
    expect(r.changed).toEqual([Q3]);
    expect((await setup(() => ({ ...QUIZ, versions: null, changed: null })).send(OPEN)).body).toMatchObject({
      versions: {},
      changed: [],
    });
    for (const changed of [['q1'], [1], Array.from({ length: 101 }, () => Q1)]) {
      expect((await setup(() => ({ ...QUIZ, changed })).send(OPEN)).status).toBe(500);
    }
  });

  it('a question with no id, an unknown kind or a choice with no id is a server error, not a broken page', async () => {
    for (const bad of [
      { ...QUIZ.questions[1], id: 'x' },
      { ...QUIZ.questions[1], kind: 'essay' },
      { ...QUIZ.questions[1], number: 0 },
      { ...QUIZ.questions[0], choices: [{ id: 'nope', text: 'Grass' }] },
    ]) {
      const r = await setup(() => ({ ...QUIZ, questions: [bad] })).send(OPEN);
      expect(r).toEqual({ status: 500, body: { ok: false, error: 'server' } });
    }
    const many = Array.from({ length: 101 }, (_, i) => ({ ...QUIZ.questions[1], number: i + 1 }));
    expect((await setup(() => ({ ...QUIZ, questions: many })).send(OPEN)).status).toBe(500);
  });

  it('a refusal passes on by its code alone; one the route does not name is not_found', async () => {
    for (const [error, said] of [
      ['signed_out', 'signed_out'],
      ['not_found', 'not_found'],
      ['closed', 'closed'],
      ['card_stopped', 'card_stopped'],
      ['card_expired', 'card_expired'],
      ['quiz_closed', 'quiz_closed'],
      ['no_tries_left', 'no_tries_left'],
      ['sent', 'not_found'],
      ['bad_answer', 'not_found'],
      ['not_yours', 'not_found'],
    ]) {
      const r = await setup(() => ({ ok: false, error, extra: OTHER_KID, question_id: Q1 })).send(OPEN);
      expect(r.body).toEqual({ ok: false, error: said });
    }
    const r = await setup(() => ({ ok: false, error: 'too_many', retry_after_s: 120, extra: 1 })).send(OPEN);
    expect(r.body).toEqual({ ok: false, error: 'too_many', retry_after_s: 120 });
  });
});

describe('quiz-save', () => {
  it('asks quiz_save with the ids, the answer as JSON, the hashed address and the version shown (none)', async () => {
    const t = setup(() => ({ ok: true, question_id: Q1, saved_at: AT, version: 2, changed: [] }));
    const r = await t.send(SAVE);
    expect(r).toEqual({ status: 200, body: { ok: true, question_id: Q1, saved_at: AT, version: 2, changed: [] } });
    expect(t.calls[0][0]).toBe(SQL.quizSave);
    expect(t.calls[0][1].slice(0, 5)).toEqual([PHONE, ME, QZ, Q1, '3.5']);
    expect(t.calls[0][1][5]).toMatch(/^[0-9a-f]{64}$/);
    expect(t.calls[0][1][6]).toBe(null);
    expect(t.calls[0][1]).toHaveLength(7);
    expect(t.logs).toEqual([{ route: 'quiz-save', outcome: 'ok', ms: expect.any(Number) }]);
    expect(JSON.stringify(t.logs)).not.toMatch(/3\.5|[0-9a-f]{8}-0000/);
  });

  it('the version the page showed goes as text (2026120901); one that is not a whole number from 1 is bad_request', async () => {
    for (const [version, sent] of [
      [1, '1'],
      [42, '42'],
      [null, null],
    ]) {
      const t = setup(() => ({ ok: true, question_id: Q1, saved_at: AT, version: 42, changed: [Q2] }));
      const r = await t.send({ ...SAVE, version });
      expect(r.body).toEqual({ ok: true, question_id: Q1, saved_at: AT, version: 42, changed: [Q2] });
      expect(t.calls[0][1][6]).toBe(sent);
    }
    for (const version of [0, -1, 1.5, '2', true, [1], 1_000_001]) {
      const t = setup(() => ({ ok: true, question_id: Q1, saved_at: AT }));
      expect(await t.send({ ...SAVE, version })).toEqual({ status: 400, body: { ok: false, error: 'bad_request' } });
      expect(t.calls).toEqual([]);
    }
  });

  it("a reply's version that is not a whole number from 1 is null; changed that is not a list of ids is a server error", async () => {
    let r = await setup(() => ({ ok: true, question_id: Q1, saved_at: AT, version: 'two', changed: [Q1, Q1] })).send(
      SAVE,
    );
    expect(r.body).toEqual({ ok: true, question_id: Q1, saved_at: AT, version: null, changed: [Q1] });
    r = await setup(() => ({ ok: true, question_id: Q1, saved_at: AT, version: 2, changed: ['x'] })).send(SAVE);
    expect(r.status).toBe(500);
  });

  it('a database without 2026120901 (no seven-argument quiz_save) is asked again with six; any other error is not', async () => {
    const calls = [];
    const missing = Object.assign(new Error('function does not exist'), { code: '42883' });
    const route = makeQuizRoutes({
      db: {
        call: async (sql, params) => {
          calls.push([sql, params]);
          if (sql === SQL.quizSave) throw missing;
          return { ok: true, question_id: Q1, saved_at: AT };
        },
      },
    });
    const body = { session: PHONE, enrollment_id: ME, assessment_id: QZ, question_id: Q1, answer: 3.5, version: 2 };
    const r = await route('quiz-save', body, 'h');
    expect(r.body).toEqual({ ok: true, question_id: Q1, saved_at: AT, version: null, changed: [] });
    expect(calls.map(c => c[0])).toEqual([SQL.quizSave, SQL.quizSaveSix]);
    expect(calls[0][1]).toEqual([PHONE, ME, QZ, Q1, '3.5', 'h', '2']);
    expect(calls[1][1]).toEqual([PHONE, ME, QZ, Q1, '3.5', 'h']);
    const other = makeQuizRoutes({
      db: {
        call: async () => {
          throw Object.assign(new Error('deadlock'), { code: '40P01' });
        },
      },
    });
    await expect(other('quiz-save', body, 'h')).rejects.toThrow('deadlock');
  });

  it('each shape of answer goes as its JSON; null goes as no answer (it clears)', async () => {
    for (const [answer, sent] of [
      [null, null],
      [true, 'true'],
      [false, 'false'],
      [-1e12, '-1000000000000'],
      ['  Plants need light.  ', JSON.stringify('Plants need light.')],
      [[C1.toUpperCase(), C2], JSON.stringify([C1, C2])],
      [[], '[]'],
      ['', '""'],
    ]) {
      const t = setup(() => ({ ok: true, question_id: Q1, saved_at: AT }));
      expect((await t.send({ ...SAVE, answer })).status).toBe(200);
      expect(t.calls[0][1][4]).toBe(sent);
    }
  });

  it('a request of the wrong shape is bad_request and the database is not asked', async () => {
    const { answer: _gone, ...noAnswer } = SAVE;
    for (const body of [
      noAnswer,
      { ...SAVE, question_id: undefined },
      { ...SAVE, question_id: 'q1' },
      { ...SAVE, assessment_id: null },
      { ...SAVE, answer: { id: C1 } },
      { ...SAVE, answer: [C1, 'grass'] },
      { ...SAVE, answer: [[C1]] },
      { ...SAVE, answer: Array.from({ length: 21 }, () => C1) },
      { ...SAVE, answer: 'x'.repeat(20_001) },
      { ...SAVE, answer: 'a\u0000b' },
      { ...SAVE, answer: 'a\ud800b' },
      { ...SAVE, answer: 'b\udc00' },
    ]) {
      const t = setup(() => ({ ok: true, question_id: Q1, saved_at: AT }));
      expect(await t.send(body)).toEqual({ status: 400, body: { ok: false, error: 'bad_request' } });
      expect(t.calls).toEqual([]);
    }
  });

  it('a whole emoji is taken; NaN is not an answer', () => {
    expect(rawAnswer('Light 🌱')).toBe('Light 🌱');
    expect(rawAnswer(Number.NaN)).toBe(undefined);
  });

  it('a text answer is trimmed of ASCII white space as the database trims it, then refused over 5,000 characters', async () => {
    const pad = ' \t\n\v\f\r';
    // 5,000 after trimming, with white space either side: taken, and sent trimmed.
    expect(rawAnswer(pad + 'x'.repeat(5000) + pad)).toBe('x'.repeat(5000));
    expect(rawAnswer('x'.repeat(5001))).toBe(undefined);
    expect(rawAnswer(pad + 'x'.repeat(5001) + pad)).toBe(undefined);
    // Counted as PostgreSQL counts characters: one emoji is one.
    expect(rawAnswer('🌱'.repeat(5000))).toBe('🌱'.repeat(5000));
    expect(rawAnswer('🌱'.repeat(5001))).toBe(undefined);
    // A no-break space is not white space to the database: kept, and counted.
    const nbsp = String.fromCharCode(160);
    expect(rawAnswer(nbsp + 'x'.repeat(4999))).toBe(nbsp + 'x'.repeat(4999));
    expect(rawAnswer(nbsp + 'x'.repeat(5000))).toBe(undefined);
    // Blank after trimming goes on, for the database to answer bad_answer.
    expect(rawAnswer('   ')).toBe('');
    for (const [answer, status] of [
      [' ' + 'x'.repeat(5000) + '\n', 200],
      ['x'.repeat(5001), 400],
      ['  ' + 'x'.repeat(5001) + '  ', 400],
      ['🌱'.repeat(5001), 400],
    ]) {
      const t = setup(() => ({ ok: true, question_id: Q3, saved_at: AT }));
      const r = await t.send({ ...SAVE, question_id: Q3, answer });
      expect(r.status).toBe(status);
      if (status === 400) {
        expect(r.body).toEqual({ ok: false, error: 'bad_request' });
        expect(t.calls).toEqual([]);
      } else {
        expect(t.calls[0][1][4]).toBe(JSON.stringify('x'.repeat(5000)));
      }
    }
  });

  it('bad_answer passes on with its question; the other refusals by their code', async () => {
    let r = await setup(() => ({ ok: false, error: 'bad_answer', question_id: Q1, why: KEY_MARK })).send(SAVE);
    expect(r.body).toEqual({ ok: false, error: 'bad_answer', question_id: Q1 });
    r = await setup(() => ({ ok: false, error: 'too_many', retry_after_s: 60 })).send(SAVE);
    expect(r.body).toEqual({ ok: false, error: 'too_many', retry_after_s: 60 });
    for (const error of ['sent', 'quiz_closed', 'signed_out', 'closed', 'card_expired']) {
      r = await setup(() => ({ ok: false, error, question_id: Q1 })).send(SAVE);
      expect(r.body).toEqual({ ok: false, error });
    }
    r = await setup(() => ({ ok: false, error: 'no_tries_left' })).send(SAVE);
    expect(r.body).toEqual({ ok: false, error: 'not_found' });
  });

  it('a reply for another question is a server error; a key it adds is left behind', async () => {
    let r = await setup(() => ({ ok: true, question_id: Q2, saved_at: AT })).send(SAVE);
    expect(r.status).toBe(500);
    r = await setup(() => ({
      ok: true,
      question_id: Q1,
      saved_at: AT,
      version: 1,
      changed: [],
      answer: 3.5,
      right: true,
    })).send(SAVE);
    expect(r.body).toEqual({ ok: true, question_id: Q1, saved_at: AT, version: 1, changed: [] });
    expect(Object.keys(r.body)).toEqual(SENT.save);
  });
});

describe('quiz-send', () => {
  it('asks quiz_send with the ids and the hashed address; passes on the try, its time and what is left', async () => {
    const t = setup(() => ({
      ok: true,
      try: 2,
      sent_at: AT,
      tries_left: 0,
      can_try_again: false,
      marked: { earned: 1 },
    }));
    const r = await t.send(SEND);
    expect(r.body).toEqual({ ok: true, try: 2, sent_at: AT, tries_left: 0, can_try_again: false });
    expect(Object.keys(r.body)).toEqual(SENT.send);
    expect(t.calls[0][0]).toBe(SQL.quizSend);
    expect(t.calls[0][1].slice(0, 3)).toEqual([PHONE, ME, QZ]);
    expect(t.calls[0][1]).toHaveLength(4);
  });

  it('unlimited: tries_left null', async () => {
    const r = await setup(() => ({ ok: true, try: 5, sent_at: AT, tries_left: null, can_try_again: true })).send(SEND);
    expect(r.body).toEqual({ ok: true, try: 5, sent_at: AT, tries_left: null, can_try_again: true });
  });

  it('a request of the wrong shape is bad_request', async () => {
    for (const body of [
      { ...SEND, session: 7 },
      { ...SEND, enrollment_id: undefined },
      { ...SEND, assessment_id: 'x' },
    ]) {
      const t = setup(() => ({ ok: true }));
      expect(await t.send(body)).toEqual({ status: 400, body: { ok: false, error: 'bad_request' } });
      expect(t.calls).toEqual([]);
    }
  });

  it('refusals pass on by their code', async () => {
    for (const [error, said] of [
      ['sent', 'sent'],
      ['quiz_closed', 'quiz_closed'],
      ['not_found', 'not_found'],
      ['bad_answer', 'not_found'],
      ['no_tries_left', 'not_found'],
    ]) {
      expect((await setup(() => ({ ok: false, error })).send(SEND)).body).toEqual({ ok: false, error: said });
    }
  });

  it('a database error is a server error, logged by its class only', async () => {
    const t = setup(() => {
      throw new Error('duplicate key value violates "quiz_attempt_one_open_idx" for ' + ME);
    });
    expect(await t.send(SEND)).toEqual({ status: 500, body: { ok: false, error: 'server' } });
    expect(JSON.stringify(t.logs)).not.toMatch(/duplicate|e1e1/);
  });
});

describe('quiz-list', () => {
  const ASK = { route: 'quiz-list', session: PHONE, enrollment_id: ME };
  const QZ2 = 'a2a2a2a2-0000-4000-8000-000000000002';
  const LISTED = {
    ok: true,
    quizzes: [
      {
        assessment_id: QZ,
        tries_left: 0,
        can_answer: true,
        closed: false,
        has_open_try: true,
        opens_on: null,
        writes_on: null,
      },
      // Writes Later (2026120801): this student writes it on Dec 9, still to come.
      {
        assessment_id: QZ2,
        tries_left: null,
        can_answer: false,
        closed: true,
        has_open_try: false,
        opens_on: '2026-12-09',
        writes_on: '2026-12-09',
      },
    ],
  };

  it('asks student_submit.quiz_list with the session, the enrolment and the hashed address, and passes the list on', async () => {
    const t = setup(() => LISTED);
    const r = await t.send(ASK);
    expect(r).toEqual({ status: 200, body: LISTED });
    expect(t.calls).toHaveLength(1);
    expect(t.calls[0][0]).toBe(SQL.quizList);
    expect(t.calls[0][1].slice(0, 2)).toEqual([PHONE, ME]);
    expect(t.calls[0][1][2]).toMatch(/^[0-9a-f]{64}$/);
    expect(t.calls[0][1]).toHaveLength(3);
    expect(t.logs).toEqual([{ route: 'quiz-list', outcome: 'ok', ms: expect.any(Number) }]);
    expect(JSON.stringify(t.logs)).not.toMatch(/[0-9a-f]{8}-0000/);
    expect(Object.keys(r.body)).toEqual(SENT.list);
    for (const q of r.body.quizzes) expect(Object.keys(q)).toEqual(SENT.listed);
  });

  it('an assessment_id it does not need is not sent, and an empty class answers an empty list', async () => {
    const t = setup(() => ({ ok: true, quizzes: [] }));
    expect((await t.send({ ...ASK, assessment_id: QZ })).body).toEqual({ ok: true, quizzes: [] });
    expect(t.calls[0][1]).toHaveLength(3);
  });

  it('a request of the wrong shape is bad_request and the database is not asked', async () => {
    for (const body of [
      { ...ASK, session: undefined },
      { ...ASK, session: 'x'.repeat(129) },
      { ...ASK, enrollment_id: 'me' },
    ]) {
      const t = setup(() => LISTED);
      expect(await t.send(body)).toEqual({ status: 400, body: { ok: false, error: 'bad_request' } });
      expect(t.calls).toEqual([]);
    }
  });

  it('the key, a competency, another student or any key the database might add never reaches the phone', async () => {
    const leaky = {
      ...LISTED,
      key: KEY_MARK,
      enrollment_ids: [OTHER_KID],
      quizzes: LISTED.quizzes.map(q => ({
        ...q,
        why: KEY_MARK,
        tag_id: TAG,
        questions: [Q1],
        marked: { earned: 1 },
        attempt_id: OTHER_KID,
      })),
    };
    const r = await setup(() => leaky).send(ASK);
    expect(r.body).toEqual(LISTED);
    expect(JSON.stringify(r.body)).not.toMatch(/ZQX|tag_id|questions|marked|7a7a7a7a|e9e9e9e9|91919191/);
  });

  it('values are copied only as their kind; an entry with no id is a server error', async () => {
    const odd = {
      ok: true,
      quizzes: [
        {
          assessment_id: QZ.toUpperCase(),
          tries_left: -1,
          can_answer: 'yes',
          closed: 1,
          has_open_try: null,
          opens_on: 'Dec 9',
          writes_on: 20261209,
        },
      ],
    };
    expect((await setup(() => odd).send(ASK)).body).toEqual({
      ok: true,
      quizzes: [
        {
          assessment_id: QZ,
          tries_left: null,
          can_answer: false,
          closed: false,
          has_open_try: false,
          opens_on: null,
          writes_on: null,
        },
      ],
    });
    expect((await setup(() => ({ ok: true, quizzes: [{ tries_left: 1 }] })).send(ASK)).status).toBe(500);
    const many = Array.from({ length: 1001 }, () => LISTED.quizzes[0]);
    expect((await setup(() => ({ ok: true, quizzes: many })).send(ASK)).status).toBe(500);
  });

  it('the session refusals pass on by their code; any other is not_found', async () => {
    for (const [error, said] of [
      ['signed_out', 'signed_out'],
      ['not_found', 'not_found'],
      ['closed', 'closed'],
      ['card_stopped', 'card_stopped'],
      ['card_expired', 'card_expired'],
      ['quiz_closed', 'not_found'],
      ['too_many', 'not_found'],
    ]) {
      expect((await setup(() => ({ ok: false, error, retry_after_s: 5 })).send(ASK)).body).toEqual({
        ok: false,
        error: said,
      });
    }
  });
});

describe('quiz-result', () => {
  const ASK = { route: 'quiz-result', session: PHONE, enrollment_id: ME, assessment_id: QZ };
  const Q4 = '94949494-0000-4000-8000-000000000004';
  /* A returned view, as the contract says the database sends it with shows answers and Add a Total. Since
     2026120501 each question carries note (a For the Student comment, or null) and, with the answers, accepted. */
  const VIEW = {
    ok: true,
    returned: true,
    shows: 'answers',
    total: { earned: 4.5, possible: 9 },
    questions: [
      {
        ...QUIZ.questions[0],
        your_answer: [C2],
        result: 'wrong',
        note: 'Look at the second paragraph again.',
        answer: [C1],
        why: 'Because ' + KEY_MARK,
        accepted: null,
      },
      {
        ...QUIZ.questions[1],
        your_answer: 3,
        result: 'wrong',
        note: null,
        answer: 31415.9265,
        why: null,
        accepted: [31415.93, 31416],
      },
      {
        ...QUIZ.questions[2],
        your_answer: 'Plants need light.',
        result: 'partly',
        note: null,
        answer: null,
        why: KEY_MARK,
        accepted: null,
      },
      {
        id: Q4,
        number: 4,
        kind: 'true_false',
        prompt: 'Plants make food.',
        points: 1,
        multiple: false,
        choices: null,
        your_answer: null,
        result: 'out',
        note: 'This one does not count for you.',
        answer: true,
        why: null,
        accepted: [false],
      },
    ],
  };
  const right = v => ({
    ...v,
    shows: 'right',
    questions: v.questions.map(({ answer: _a, why: _w, accepted: _x, ...q }) => q),
  });

  it('asks student_submit.quiz_result with the session, the enrolment, the piece and the hashed address', async () => {
    const t = setup(() => VIEW);
    const r = await t.send(ASK);
    expect(r).toEqual({ status: 200, body: VIEW });
    expect(t.calls).toHaveLength(1);
    expect(t.calls[0][0]).toBe(SQL.quizResult);
    expect(t.calls[0][1].slice(0, 3)).toEqual([PHONE, ME, QZ]);
    expect(t.calls[0][1][3]).toMatch(/^[0-9a-f]{64}$/);
    expect(t.calls[0][1]).toHaveLength(4);
    expect(t.logs).toEqual([{ route: 'quiz-result', outcome: 'ok', ms: expect.any(Number) }]);
    // The log line holds no id, word, answer or address.
    expect(JSON.stringify(t.logs)).not.toMatch(/[0-9a-f]{8}-0000|ZQX|producer|31415|203\.0/i);
  });

  it('Writes Later (2026120801): while a classmate still has to write it, only wait and the student’s own answers', async () => {
    // What the database sends while the answers wait; anything of right and wrong it might hold is left behind.
    const waiting = { ...VIEW, wait: true };
    const r = (await setup(() => waiting).send(ASK)).body;
    expect(r).toEqual({
      ok: true,
      returned: true,
      shows: 'answers',
      total: { earned: 4.5, possible: 9 },
      wait: true,
      questions: VIEW.questions.map(q => ({
        id: q.id,
        number: q.number,
        kind: q.kind,
        prompt: q.prompt,
        points: q.points,
        multiple: q.multiple,
        choices: q.choices,
        your_answer: q.your_answer,
      })),
    });
    expect(Object.keys(r)).toEqual([...SENT.result.slice(0, 4), ...SENT.wait, 'questions']);
    for (const q of r.questions) expect(Object.keys(q)).toEqual([...SENT.question, ...SENT.held]);
    expect(JSON.stringify(r)).not.toMatch(/ZQX|31415|"result"|"note"|"answer"|"why"|"accepted"|second paragraph/);
    // wait is only ever true; shows grade passes on no question, waiting or not.
    expect((await setup(() => ({ ...VIEW, wait: 'yes' })).send(ASK)).body).toEqual(VIEW);
    expect((await setup(() => ({ ...waiting, shows: 'grade' })).send(ASK)).body).toEqual({
      ok: true,
      returned: true,
      shows: 'grade',
      total: { earned: 4.5, possible: 9 },
    });
  });

  it('every key at every level is one of the contract’s, in its order', async () => {
    const r = (await setup(() => VIEW).send(ASK)).body;
    expect(Object.keys(r)).toEqual(SENT.result);
    expect(Object.keys(r.total)).toEqual(SENT.total);
    for (const q of r.questions)
      expect(Object.keys(q)).toEqual([
        ...SENT.question,
        ...SENT.right,
        ...SENT.note,
        ...SENT.answers,
        ...SENT.accepted,
      ]);
    for (const c of r.questions[0].choices) expect(Object.keys(c)).toEqual(SENT.choice);
  });

  it('not returned is exactly ok and returned false, whatever else the database sends', async () => {
    for (const said of [
      { ok: true, returned: false },
      { ok: true, returned: false, shows: 'answers', total: VIEW.total, questions: VIEW.questions, key: KEY_MARK },
      { ok: true, shows: 'answers', questions: VIEW.questions },
      { ok: true, returned: 'true', shows: 'answers', questions: VIEW.questions },
    ]) {
      const r = await setup(() => said).send(ASK);
      expect(r).toEqual({ status: 200, body: { ok: true, returned: false } });
      expect(JSON.stringify(r.body)).not.toMatch(/ZQX|31415|questions|total/);
    }
  });

  it('shows right: each question with your_answer, result and note, never the key’s answer, why or accepted', async () => {
    const r = await setup(() => ({ ...VIEW, shows: 'right' })).send(ASK);
    expect(r.body).toEqual(right(VIEW));
    for (const q of r.body.questions) expect(Object.keys(q)).toEqual([...SENT.question, ...SENT.right, ...SENT.note]);
    expect(JSON.stringify(r.body)).not.toMatch(/ZQX|31415|31416|"answer"|"why"|"accepted"/);
    expect(r.body.questions.map(q => q.note)).toEqual(VIEW.questions.map(q => q.note));
  });

  it('a result of out (the question does not count for this student) passes; an unknown one does not', async () => {
    const r = (await setup(() => VIEW).send(ASK)).body;
    expect(r.questions[3].result).toBe('out');
    const odd = { ...VIEW, questions: [{ ...VIEW.questions[3], result: 'dropped' }] };
    expect((await setup(() => odd).send(ASK)).body.questions[0].result).toBeNull();
  });

  it('shows grade: no questions at all, even when the database sends them', async () => {
    const r = await setup(() => ({ ...VIEW, shows: 'grade' })).send(ASK);
    expect(r.body).toEqual({ ok: true, returned: true, shows: 'grade', total: VIEW.total });
    expect(JSON.stringify(r.body)).not.toMatch(/ZQX|31415|questions|your_answer|result/);
    const { total: _t, ...noTotal } = VIEW;
    const g = await setup(() => ({ ...noTotal, shows: 'grade' })).send(ASK);
    expect(g.body).toEqual({ ok: true, returned: true, shows: 'grade' });
  });

  it('no total without Add a Total', async () => {
    const { total: _t, ...noTotal } = VIEW;
    const r = await setup(() => noTotal).send(ASK);
    expect(r.body).toEqual(noTotal);
    expect(Object.keys(r.body)).toEqual(['ok', 'returned', 'shows', 'questions']);
  });

  it('a key the database might add, at any level, never reaches the phone', async () => {
    const leaky = {
      ...VIEW,
      grade: { level: 3 },
      marked: { earned: 4.5 },
      attempt_id: OTHER_KID,
      total: { ...VIEW.total, questions: { [Q1]: { earned: 0 } } },
      questions: VIEW.questions.map(q => ({
        ...q,
        tolerance: 0.0271828,
        tag_id: TAG,
        position: 3,
        given_points: 2,
        // Since 2026120501 note is a contract key (the For the Student comment) and passes as the database sends it;
        // the rest of the teacher's review never does: its reason, points, Only Me switch or a copy of a note.
        reason: 'changed',
        review_points: 0.0271828,
        note_only_me: true,
        review: { note: 'ZQX-NOTE', note_only_me: true },
        earned: 1,
        choices: q.choices && q.choices.map(c => ({ ...c, right: c.id === C1, order: 1 })),
      })),
      others: [{ enrollment_id: OTHER_KID }],
    };
    const r = await setup(() => leaky).send(ASK);
    expect(r.body).toEqual(VIEW);
    expect(JSON.stringify(r.body)).not.toMatch(
      /0\.0271828|tag_id|position|given_points|NOTE|marked|"earned":1,|7a7a7a7a|e9e9e9e9|"grade"|reason|only_me|review/,
    );
  });

  it('a comment the database holds back until the next return reaches the phone as none, whatever else the reply carries', async () => {
    const held = {
      ...VIEW,
      questions: VIEW.questions.map(q => ({
        ...q,
        note: null,
        review: { note: 'ZQX-LATER', updated_at: '2026-12-05T20:00:00Z' },
        note_updated_at: '2026-12-05T20:00:00Z',
      })),
    };
    const r = await setup(() => held).send(ASK);
    expect(r.body.questions.map(q => q.note)).toEqual(VIEW.questions.map(() => null));
    expect(JSON.stringify(r.body)).not.toContain('ZQX-LATER');
  });

  it('values are copied only as their kind', async () => {
    const odd = {
      ...VIEW,
      total: { earned: '4.5', possible: null },
      questions: [
        {
          ...VIEW.questions[1],
          your_answer: { nested: true },
          result: 'excellent',
          note: { html: '<b>' },
          answer: 'the answer in words',
          why: { html: '<b>' },
          accepted: ['in words', { n: 1 }, Infinity],
        },
        {
          ...VIEW.questions[3],
          your_answer: [Q1, 'x'],
          result: 7,
          note: 'x'.repeat(1001),
          answer: [C1],
          accepted: [[C1], [C2, 'x'], true, 2.5],
        },
        { ...VIEW.questions[0], note: '', accepted: Array.from({ length: 51 }, () => [C1]) },
      ],
    };
    const r = (await setup(() => odd).send(ASK)).body;
    expect(r).toEqual({
      ok: true,
      returned: true,
      shows: 'answers',
      total: { earned: null, possible: null },
      questions: [
        { ...QUIZ.questions[1], your_answer: null, result: null, note: null, answer: null, why: null, accepted: null },
        {
          ...VIEW.questions[3],
          your_answer: null,
          result: null,
          note: null,
          answer: [C1],
          why: null,
          accepted: [[C1], true, 2.5],
        },
        { ...VIEW.questions[0], note: null, accepted: null },
      ],
    });
  });

  it('an unknown shows, a question with no id or an unknown kind is a server error, not a broken page', async () => {
    for (const said of [
      { ...VIEW, shows: 'everything' },
      { ...VIEW, shows: null },
      { ...VIEW, questions: [{ ...VIEW.questions[0], id: 'x' }] },
      { ...VIEW, questions: [{ ...VIEW.questions[0], kind: 'essay' }] },
      { ...VIEW, questions: Array.from({ length: 101 }, (_, i) => ({ ...VIEW.questions[3], number: i + 1 })) },
    ]) {
      expect(await setup(() => said).send(ASK)).toEqual({ status: 500, body: { ok: false, error: 'server' } });
    }
  });

  it('a request of the wrong shape is bad_request and the database is not asked', async () => {
    for (const body of [
      { ...ASK, session: undefined },
      { ...ASK, session: 'x'.repeat(129) },
      { ...ASK, enrollment_id: 'me' },
      { ...ASK, assessment_id: undefined },
      { ...ASK, assessment_id: 12 },
    ]) {
      const t = setup(() => VIEW);
      expect(await t.send(body)).toEqual({ status: 400, body: { ok: false, error: 'bad_request' } });
      expect(t.calls).toEqual([]);
    }
  });

  it('a refusal passes on by its code alone; one the route does not name is not_found', async () => {
    for (const [error, said] of [
      ['signed_out', 'signed_out'],
      ['not_found', 'not_found'],
      ['closed', 'closed'],
      ['card_stopped', 'card_stopped'],
      ['card_expired', 'card_expired'],
      ['quiz_closed', 'not_found'],
      ['too_many', 'not_found'],
      ['not_returned', 'not_found'],
    ]) {
      const r = await setup(() => ({ ok: false, error, questions: VIEW.questions, retry_after_s: 5 })).send(ASK);
      expect(r.body).toEqual({ ok: false, error: said });
    }
  });
});

/* Matching (2026120506, 4; Quiz Answers Board, slice T3): a match question carries its matches as choices and its
   items in body; its answer, its key and an answer counted as right are each item's id to a match's id. */
describe('a matching question', () => {
  const QM = '95959595-0000-4000-8000-000000000005';
  const I1 = 'd1d1d1d1-0000-4000-8000-000000000001';
  const I2 = 'd2d2d2d2-0000-4000-8000-000000000002';
  const M3 = 'c3c3c3c3-0000-4000-8000-000000000003';
  const ASK = { route: 'quiz-result', session: PHONE, enrollment_id: ME, assessment_id: QZ };
  const MATCH = {
    id: QM,
    number: 1,
    kind: 'match',
    prompt: 'Match each part to its job.',
    points: 2,
    multiple: false,
    choices: [
      { id: M3, text: 'Stores water' },
      { id: C2, text: 'Releases energy' },
      { id: C1, text: 'Holds instructions' },
    ],
    body: {
      items: [
        { id: I1, text: 'Nucleus' },
        { id: I2, text: 'Mitochondria' },
      ],
      reuse: false,
    },
  };

  it('quiz passes on its matches in the try’s order, its items and Matches Can Repeat, and its saved matches', async () => {
    const said = { ...QUIZ, questions: [{ ...MATCH, key: KEY_MARK }], answers: { [QM]: { [I1]: C1 } } };
    const r = (await setup(() => said).send(OPEN)).body;
    expect(r.questions).toEqual([MATCH]);
    expect(r.answers).toEqual({ [QM]: { [I1]: C1 } });
    expect(JSON.stringify(r)).not.toMatch(/ZQX/);
  });

  it('a key in the body never passes; an item with no words, or one item only, is a server error', async () => {
    const keyed = { ...MATCH, body: { ...MATCH.body, answer: { [I1]: C1 } } };
    const ok = await setup(() => ({ ...QUIZ, questions: [keyed], answers: {} })).send(OPEN);
    expect(ok.body.questions).toEqual([MATCH]);
    for (const body of [
      { items: [{ id: I1, text: '' }, MATCH.body.items[1]], reuse: false },
      { items: [MATCH.body.items[0]], reuse: false },
    ]) {
      const r = await setup(() => ({ ...QUIZ, questions: [{ ...MATCH, body }], answers: {} })).send(OPEN);
      expect(r.status).toBe(500);
    }
  });

  it('quiz-save sends the matches as JSON', async () => {
    const t = setup(() => ({ ok: true, question_id: QM, saved_at: AT }));
    await t.send({ ...SAVE, question_id: QM, answer: { [I1]: C1, [I2]: C2 } });
    expect(JSON.parse(t.calls[0][1][4])).toEqual({ [I1]: C1, [I2]: C2 });
    expect(rawAnswer({ [I1]: C1 })).toEqual({ [I1]: C1 });
  });

  it('quiz-result passes on the key’s matches and an answer counted as right; any other shape is left out', async () => {
    const view = {
      ok: true,
      returned: true,
      shows: 'answers',
      questions: [
        {
          ...MATCH,
          your_answer: { [I1]: C1, [I2]: M3 },
          result: 'partly',
          note: null,
          answer: { [I1]: C1, [I2]: C2 },
          why: null,
          accepted: [{ [I1]: C1, [I2]: M3 }, ['x'], { [I1]: 'not an id' }, KEY_MARK],
        },
      ],
    };
    const r = (await setup(() => view).send(ASK)).body;
    expect(r.questions[0]).toEqual({ ...view.questions[0], accepted: [{ [I1]: C1, [I2]: M3 }] });
    const bad = { ...view, questions: [{ ...view.questions[0], answer: { [I1]: 'Holds instructions' } }] };
    expect((await setup(() => bad).send(ASK)).body.questions[0].answer).toBeNull();
  });
});

/* Ordering (2026120506, 5; Quiz Answers Board, slice T4): an order question carries its items as choices, in the try's
   order, and no body; its answer, its key and an answer counted as right are every item's id once, in an order. */
describe('an ordering question', () => {
  const QO = '96969696-0000-4000-8000-000000000006';
  const S3 = 'c3c3c3c3-0000-4000-8000-000000000003';
  const ASK = { route: 'quiz-result', session: PHONE, enrollment_id: ME, assessment_id: QZ };
  const ORDER = {
    id: QO,
    number: 1,
    kind: 'order',
    prompt: 'Put the steps in order.',
    points: 2,
    multiple: false,
    choices: [
      { id: S3, text: 'Trial' },
      { id: C1, text: 'Arrest' },
      { id: C2, text: 'Charge laid' },
    ],
  };

  it('quiz passes on its items in the try’s order and the saved order; a body never passes', async () => {
    const keyed = { ...ORDER, body: { answer: [C1, C2, S3] }, key: KEY_MARK };
    const said = { ...QUIZ, questions: [keyed], answers: { [QO]: [C1, S3, C2] } };
    const r = (await setup(() => said).send(OPEN)).body;
    expect(r.questions).toEqual([ORDER]);
    expect(r.answers).toEqual({ [QO]: [C1, S3, C2] });
    expect(JSON.stringify(r)).not.toMatch(/ZQX/);
  });

  it('quiz-save sends the order as JSON', async () => {
    const t = setup(() => ({ ok: true, question_id: QO, saved_at: AT }));
    await t.send({ ...SAVE, question_id: QO, answer: [C2, C1, S3] });
    expect(JSON.parse(t.calls[0][1][4])).toEqual([C2, C1, S3]);
  });

  it('quiz-result passes on the right order and an order counted as right; any other shape is left out', async () => {
    const view = {
      ok: true,
      returned: true,
      shows: 'answers',
      questions: [
        {
          ...ORDER,
          your_answer: [C2, C1, S3],
          result: 'partly',
          note: null,
          answer: [C1, C2, S3],
          why: null,
          accepted: [[C2, C1, S3], { [C1]: C2 }, ['not an id'], KEY_MARK],
        },
      ],
    };
    const r = (await setup(() => view).send(ASK)).body;
    expect(r.questions[0]).toEqual({ ...view.questions[0], accepted: [[C2, C1, S3]] });
  });
});

/* Number With a Unit (2026120506, 6; Quiz Answers Board, slice T5): a number question carries its body, { unit,
   fractions }, when it has one, and none when it has none; its answer may be the text as typed, and an answer counted
   as right a number or that text. */
describe('a number question with a unit', () => {
  const QN = '96969696-0000-4000-8000-000000000007';
  const ASK = { route: 'quiz-result', session: PHONE, enrollment_id: ME, assessment_id: QZ };
  const NUM = {
    id: QN,
    number: 1,
    kind: 'number',
    prompt: 'How much flour?',
    points: 1,
    multiple: false,
    choices: null,
  };

  it('quiz passes on its unit and Fractions and the answer as typed; a plain number question carries no body', async () => {
    const unit = { ...NUM, body: { unit: 'cups', fractions: true, answer: 2.25 }, key: KEY_MARK };
    const plain = { ...NUM, id: C1, body: null };
    const said = { ...QUIZ, questions: [unit, plain], answers: { [QN]: '2 1/4 cups', [C1]: 12 } };
    const r = (await setup(() => said).send(OPEN)).body;
    expect(r.questions).toEqual([
      { ...NUM, body: { unit: 'cups', fractions: true } },
      { ...NUM, id: C1 },
    ]);
    expect(r.answers).toEqual({ [QN]: '2 1/4 cups', [C1]: 12 });
    expect(JSON.stringify(r)).not.toMatch(/ZQX|2\.25/);
  });

  it('quiz passes on a hidden unit (Unit Required, 2026120805): unit_hidden, never a unit beside it', async () => {
    const hidden = { ...NUM, body: { unit_hidden: true, fractions: true } };
    const alone = { ...NUM, id: C1, body: { unit_hidden: true } };
    const both = { ...NUM, id: C2, body: { unit_hidden: true, unit: 'cups' } };
    const said = { ...QUIZ, questions: [hidden, alone, both], answers: { [QN]: '2 1/4 cups' } };
    const r = (await setup(() => said).send(OPEN)).body;
    expect(r.questions).toEqual([
      { ...NUM, body: { unit_hidden: true, fractions: true } },
      { ...NUM, id: C1, body: { unit_hidden: true } },
      { ...NUM, id: C2, body: { unit_hidden: true } },
    ]);
    expect(JSON.stringify(r.questions)).not.toMatch(/cups/);
  });

  it('quiz fails on a unit past 20 characters, an empty one, or a Fractions or unit_hidden that is not true', async () => {
    const bodies = [{ unit: 'x'.repeat(21) }, { unit: '' }, { fractions: 'yes' }, { unit: 4 }, { unit_hidden: 1 }];
    for (const body of bodies) {
      const said = { ...QUIZ, questions: [{ ...NUM, body }], answers: {} };
      expect((await setup(() => said).send(OPEN)).status).toBe(500);
    }
  });

  it('quiz-save sends a number typed as text as JSON', async () => {
    const t = setup(() => ({ ok: true, question_id: QN, saved_at: AT }));
    await t.send({ ...SAVE, question_id: QN, answer: '9/4 cups' });
    expect(JSON.parse(t.calls[0][1][4])).toBe('9/4 cups');
  });

  it('quiz-result passes on the typed answer, the key, and answers counted as right as numbers or text', async () => {
    const view = {
      ok: true,
      returned: true,
      shows: 'answers',
      questions: [
        {
          ...NUM,
          body: { unit: 'cups' },
          your_answer: '2 1/4',
          result: 'waiting',
          note: null,
          answer: 2.25,
          why: null,
          accepted: ['2.25 cup', 2.5, ['x'], { [C1]: 'y' }],
        },
      ],
    };
    const r = (await setup(() => view).send(ASK)).body;
    expect(r.questions[0]).toEqual({ ...view.questions[0], accepted: ['2.25 cup', 2.5] });
  });
});

/* Passage (2026120506, 7; Quiz Answers Board, slice T7): a question under a passage carries the passage, { id, title,
   text }, on quiz and on quiz-result; a question under none carries none. A passage holds no key data and scores
   nothing. */
describe('a question under a passage', () => {
  const PS = '97979797-0000-4000-8000-000000000001';
  const ASK = { route: 'quiz-result', session: PHONE, enrollment_id: ME, assessment_id: QZ };
  const UNDER = { id: PS, title: 'The Backpack Search', text: 'Police stopped a car.\n\nThe judge left it out.' };
  const TF = {
    id: Q1,
    number: 1,
    kind: 'true_false',
    prompt: 'The officer asked first.',
    points: 1,
    multiple: false,
    choices: null,
  };

  it('quiz passes on the passage, and nothing more of it; a question under none carries none', async () => {
    const said = {
      ...QUIZ,
      questions: [
        { ...TF, passage: { ...UNDER, assessment_id: QZ, key: KEY_MARK } },
        { ...TF, id: C1, number: 2, passage: null },
      ],
      answers: {},
    };
    const r = (await setup(() => said).send(OPEN)).body;
    expect(r.questions).toEqual([
      { ...TF, passage: UNDER },
      { ...TF, id: C1, number: 2 },
    ]);
    expect(JSON.stringify(r)).not.toMatch(/ZQX|assessment_id/);
  });

  it('quiz fails on a passage with no id, an empty or overlong title, or an empty or overlong text', async () => {
    for (const p of [
      { ...UNDER, id: 'p1' },
      { ...UNDER, title: '' },
      { ...UNDER, title: 'x'.repeat(201) },
      { ...UNDER, text: '' },
      { ...UNDER, text: 'x'.repeat(10_001) },
      'The Backpack Search',
    ]) {
      const said = { ...QUIZ, questions: [{ ...TF, passage: p }], answers: {} };
      expect((await setup(() => said).send(OPEN)).status).toBe(500);
    }
    const long = { ...QUIZ, questions: [{ ...TF, passage: { ...UNDER, text: 'é'.repeat(10_000) } }], answers: {} };
    expect((await setup(() => long).send(OPEN)).status).toBe(200);
  });

  it('quiz-result passes on the passage with the answer', async () => {
    const view = {
      ok: true,
      returned: true,
      shows: 'right',
      questions: [{ ...TF, passage: UNDER, your_answer: false, result: 'right', note: null }],
    };
    const r = (await setup(() => view).send(ASK)).body;
    expect(r.questions).toEqual(view.questions);
  });
});

/* Text Assessed by Level (2026120506, 8; 2026120803; Quiz Answers Board, slice T8): a Text question carries its body,
   Long Answer and the four descriptors, on quiz and on quiz-result; a returned answer given a level carries it with
   result level, 1 to 4, and nothing else does. The edge function changes, so it is deployed again. */
describe('a Text question assessed by level', () => {
  const ASK = { route: 'quiz-result', session: PHONE, enrollment_id: ME, assessment_id: QZ };
  const LEVELS = ['Is beginning to.', 'Partly.', 'Consistently.', 'With depth.'];
  const TEXT = {
    id: Q1,
    number: 1,
    kind: 'text',
    prompt: 'How is tension built?',
    points: 0,
    multiple: false,
    choices: null,
  };

  it('quiz passes on Long Answer and the descriptors, and nothing more of the body', async () => {
    const said = {
      ...QUIZ,
      questions: [
        { ...TEXT, body: { long: false, levels: LEVELS, rules: KEY_MARK } },
        { ...TEXT, id: C1, number: 2, body: null },
      ],
      answers: {},
    };
    const r = (await setup(() => said).send(OPEN)).body;
    expect(r.questions).toEqual([
      { ...TEXT, body: { long: false, levels: LEVELS } },
      { ...TEXT, id: C1, number: 2 },
    ]);
    expect(JSON.stringify(r)).not.toMatch(/ZQX|rules/);
  });

  it('quiz fails on three descriptors, an empty one or one past 300 characters', async () => {
    for (const levels of [LEVELS.slice(0, 3), ['', ...LEVELS.slice(1)], ['x'.repeat(301), ...LEVELS.slice(1)], 'all']) {
      const said = { ...QUIZ, questions: [{ ...TEXT, body: { levels } }], answers: {} };
      expect((await setup(() => said).send(OPEN)).status).toBe(500);
    }
    const said = {
      ...QUIZ,
      questions: [{ ...TEXT, body: { levels: ['é'.repeat(300), ...LEVELS.slice(1)] } }],
      answers: {},
    };
    expect((await setup(() => said).send(OPEN)).status).toBe(200);
  });

  it('quiz-result passes on the level with result level only, 1 to 4', async () => {
    const one = (result, level) => ({
      ...TEXT,
      body: { levels: LEVELS },
      your_answer: 'Short.',
      result,
      level,
      note: null,
    });
    const view = {
      ok: true,
      returned: true,
      shows: 'right',
      questions: [one('level', 3), one('waiting', 3), one('level', 5), one('level', '2'), one('level', 2.5)],
    };
    const r = (await setup(() => view).send(ASK)).body;
    expect(r.questions[0]).toEqual(one('level', 3));
    const { level: _l, ...plain } = one('waiting', 3);
    expect(r.questions[1]).toEqual(plain);
    for (const q of r.questions.slice(2)) expect(q).not.toHaveProperty('level');
  });
});

/* Corrections (migrations/2026120802_quiz_corrections.sql, H3): the returned view's corrections, can_fix and fix, the
   key held back while fixes are still to send, and Send Fixes. */
describe('corrections', () => {
  const ASK = { route: 'quiz-result', session: PHONE, enrollment_id: ME, assessment_id: QZ };
  const FIX = { route: 'quiz-fix', session: PHONE, enrollment_id: ME, assessment_id: QZ };
  const Q = (over, i) => ({ ...QUIZ.questions[i], your_answer: [C2], result: 'wrong', note: null, ...over });
  /* What the database sends before the fixes: no key, two to fix. */
  const BEFORE = {
    ok: true,
    returned: true,
    shows: 'answers',
    corrections: { back: 'half', sent: false, closed: false },
    questions: [
      Q({ can_fix: true, fix: null }, 0),
      Q({ your_answer: 3, can_fix: true, fix: null }, 1),
      Q({ your_answer: 'Plants need light.', result: 'partly', can_fix: false, fix: null }, 2),
    ],
  };
  const AFTER = {
    ...BEFORE,
    corrections: { back: 'half', sent: true, closed: false },
    questions: [
      Q(
        { can_fix: false, fix: { answer: [C1], why: 'I misread it.' }, answer: [C1], why: KEY_MARK, accepted: null },
        0,
      ),
      Q({ your_answer: 3, can_fix: false, fix: { answer: 3.5, why: null }, answer: 3.5, why: null, accepted: null }, 1),
      Q(
        {
          your_answer: 'Plants need light.',
          result: 'partly',
          can_fix: false,
          fix: null,
          answer: null,
          why: null,
          accepted: null,
        },
        2,
      ),
    ],
  };

  it('before the fixes: corrections and can_fix pass on, in order, and no right answer', async () => {
    const r = (await setup(() => BEFORE).send(ASK)).body;
    expect(r).toEqual(BEFORE);
    expect(Object.keys(r)).toEqual([...SENT.result.slice(0, 3), ...SENT.corrections, 'questions']);
    expect(Object.keys(r.corrections)).toEqual(SENT.fixState);
    for (const q of r.questions)
      expect(Object.keys(q)).toEqual([...SENT.question, ...SENT.right, ...SENT.canFix, ...SENT.note]);
  });

  it('a right answer the database sends while fixes are still to send is left behind (call 7)', async () => {
    const leaky = {
      ...BEFORE,
      questions: BEFORE.questions.map(q => ({ ...q, answer: [C1], why: KEY_MARK, accepted: [[C1]] })),
    };
    const r = (await setup(() => leaky).send(ASK)).body;
    expect(r).toEqual(BEFORE);
    expect(JSON.stringify(r)).not.toMatch(/ZQX|"answer":\[|"why"|"accepted"/);
    // Nothing to fix: the key passes as before.
    const none = { ...leaky, questions: leaky.questions.map(q => ({ ...q, can_fix: false })) };
    const n = (await setup(() => none).send(ASK)).body;
    expect(n.questions[0].answer).toEqual([C1]);
    expect(n.questions[0].why).toBe(KEY_MARK);
  });

  it('after the fixes: each fix and the key, never can_fix', async () => {
    const r = (
      await setup(() => ({ ...AFTER, questions: AFTER.questions.map(q => ({ ...q, can_fix: true })) })).send(ASK)
    ).body;
    expect(r).toEqual(AFTER);
    for (const q of r.questions)
      expect(Object.keys(q)).toEqual([
        ...SENT.question,
        ...SENT.right,
        ...SENT.canFix,
        ...SENT.note,
        ...SENT.answers,
        ...SENT.accepted,
      ]);
    expect(Object.keys(r.questions[0].fix)).toEqual(SENT.fixed);
  });

  it('Show Answers to Everyone: closed passes on, nothing to fix, and the key as the database sends it', async () => {
    const ended = {
      ...AFTER,
      corrections: { back: 'half', sent: false, closed: true },
      questions: AFTER.questions.map(q => ({ ...q, can_fix: false, fix: null })),
    };
    const r = (await setup(() => ended).send(ASK)).body;
    expect(r.corrections).toEqual({ back: 'half', sent: false, closed: true });
    expect(r.questions[0].answer).toEqual([C1]);
    expect(r.questions.every(q => q.can_fix === false)).toBe(true);
  });

  it('values are copied only as their kind; a made-up key at any level stays behind', async () => {
    const odd = {
      ...BEFORE,
      corrections: { back: 'most', sent: 'yes', made_up: 'LEAK' },
      questions: [{ ...BEFORE.questions[0], can_fix: 'true', fix: { answer: { x: 1 }, why: 3, made_up: 'LEAK' } }],
    };
    const r = (await setup(() => odd).send(ASK)).body;
    expect(r.corrections).toEqual({ back: null, sent: false, closed: false });
    expect(r.questions[0].can_fix).toBe(false);
    expect(r.questions[0].fix).toBeNull();
    expect(JSON.stringify(r)).not.toMatch(/LEAK|made_up/);
  });

  it('Send Fixes asks quiz_fix with the ids, the fixes as JSON and the hashed address last', async () => {
    const t = setup(() => ({ ok: true, sent_at: AT, extra: 'LEAK' }));
    const fixes = [
      { question_id: Q2.toUpperCase(), answer: [C1.toUpperCase()], why: '  I misread it. ' },
      { question_id: Q1, answer: 3.5 },
      { question_id: Q3, answer: 'Plants need light and water.', why: null },
    ];
    const r = await t.send({ ...FIX, fixes });
    expect(r).toEqual({ status: 200, body: { ok: true, sent_at: AT } });
    expect(t.calls[0][0]).toBe(SQL.quizFix);
    expect(t.calls[0][1].slice(0, 3)).toEqual([PHONE, ME, QZ]);
    expect(JSON.parse(t.calls[0][1][3])).toEqual([
      { question_id: Q2, answer: [C1], why: '  I misread it. ' },
      { question_id: Q1, answer: 3.5 },
      { question_id: Q3, answer: 'Plants need light and water.' },
    ]);
    expect(t.calls[0][1][4]).toMatch(/^[0-9a-f]{64}$/);
    expect(t.logs).toEqual([{ route: 'quiz-fix', outcome: 'ok', ms: expect.any(Number) }]);
    expect(JSON.stringify(t.logs)).not.toMatch(/misread|Plants|[0-9a-f]{8}-0000/i);
  });

  it('a request of the wrong shape is bad_request and the database is not asked', async () => {
    const one = { question_id: Q1, answer: 3.5 };
    for (const body of [
      { ...FIX },
      { ...FIX, fixes: [] },
      { ...FIX, fixes: one },
      { ...FIX, fixes: Array.from({ length: 101 }, () => one) },
      { ...FIX, fixes: [{ question_id: 'nope', answer: 1 }] },
      { ...FIX, fixes: [{ question_id: Q1 }] },
      { ...FIX, fixes: [{ question_id: Q1, answer: null }] },
      { ...FIX, fixes: [{ question_id: Q1, answer: { x: 1 } }] },
      { ...FIX, fixes: [{ question_id: Q1, answer: 1, why: 3 }] },
      { ...FIX, fixes: [{ question_id: Q1, answer: 1, why: 'a\u0000b' }] },
      { ...FIX, fixes: [null] },
      { ...FIX, assessment_id: 'x', fixes: [one] },
    ]) {
      const t = setup(() => ({ ok: true, sent_at: AT }));
      expect((await t.send(body)).body).toEqual({ ok: false, error: 'bad_request' });
      expect(t.calls).toHaveLength(0);
    }
  });

  it('its refusals pass on by their code, bad_answer with its question; any other is not_found', async () => {
    const body = { ...FIX, fixes: [{ question_id: Q1, answer: 3.5 }] };
    for (const error of ['not_fixable', 'bad_fixes', 'too_many', 'closed', 'signed_out']) {
      expect((await setup(() => ({ ok: false, error })).send(body)).body).toEqual({ ok: false, error });
    }
    expect((await setup(() => ({ ok: false, error: 'bad_answer', question_id: Q1 })).send(body)).body).toEqual({
      ok: false,
      error: 'bad_answer',
      question_id: Q1,
    });
    expect((await setup(() => ({ ok: false, error: 'quiz_closed' })).send(body)).body).toEqual({
      ok: false,
      error: 'not_found',
    });
  });
});
