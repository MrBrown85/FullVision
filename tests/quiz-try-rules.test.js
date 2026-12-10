/**
 * Two rules a quiz try follows on the server, kept once for the device (shared/quiz-try-rules.js; migration
 * 2026120702; docs/decisions/2026-12-07-quiz-added-items-and-trim.md): one trim for every typed answer, the same on
 * the student's page, in Demo Mode's Count As Right and on the server; and the fair place an item added during a try
 * takes in a matching or ordering question, drawn with md5 as the server draws it. The server’s side:
 * migrations/local-test/quiz_added_items.py.
 */
import { appSource } from './helpers/app-source.js';
import './setup.js';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { runInThisContext } from 'node:vm';
import { describe, expect, it } from 'vitest';

runInThisContext(appSource('s/quiz-model.js') + '\nglobalThis.StudentQuizModel = StudentQuizModel;');
const M = globalThis.StudentQuizModel;
const R = { answerText: globalThis.quizAnswerText, itemOrder: globalThis.quizItemOrder };

/* The characters each side trims from an answer's ends, by code point. */
const chrsOf = sql => [...sql.matchAll(/chr\((\d+)\)/g)].map(m => Number(m[1])).sort((a, b) => a - b);
const trimmedByJs = () =>
  Array.from({ length: 0x3001 }, (_, c) => c).filter(c => R.answerText(String.fromCharCode(c) + 'x') === 'x');

describe('one trim for every typed answer', () => {
  it('is the server’s: the Text answer’s trim in 2026120702 and quiz_answer_of’s in 2026120506 name the same characters', () => {
    const text = readFileSync('migrations/2026120702_quiz_added_items.sql', 'utf8');
    const save = text.slice(text.indexOf('_to   constant text'), text.indexOf('_def  text'));
    const types = readFileSync('migrations/2026120506_quiz_types.sql', 'utf8');
    const edges = types.slice(types.indexOf('from (select chr(9)'), types.indexOf('as edges) w;'));
    expect(chrsOf(save)).toEqual([9, 10, 11, 12, 13, 32, 160, 8239]);
    expect(chrsOf(edges)).toEqual(chrsOf(save));
    expect(trimmedByJs()).toEqual(chrsOf(save));
  });

  it('trims both ends only, and keeps what is inside', () => {
    expect(R.answerText('\u00a0 Pourquoi\u00a0? \u202f\t\n')).toBe('Pourquoi\u00a0?');
    expect(R.answerText('\u2003Paris')).toBe('\u2003Paris'); // an em space is not trimmed, as on the server
    expect(R.answerText(' \u00a0\u202f ')).toBe('');
    expect(R.answerText(null)).toBe('');
    expect(R.answerText(3)).toBe('');
  });

  it('the student’s page keeps an answer as the server will, and counts one of spaces as not answered', () => {
    expect(M.textValue('\u00a0Bibliothèque\u202f')).toBe('Bibliothèque');
    expect(M.textValue('  Plants grow.\r\n')).toBe('Plants grow.');
    expect(M.textValue('\u00a0\u202f')).toBeNull();
    for (const kind of ['short', 'text']) {
      expect(M.isAnswered({ kind }, '\u00a0\u202f ')).toBe(false);
      expect(M.isAnswered({ kind }, '\u00a0Oui')).toBe(true);
    }
  });

  it('Demo Mode’s Count As Right keeps a short answer as set_quiz_accepted does', () => {
    expect(_qoAcceptedForm({ kind: 'short' }, '\u00a0chlorophyl\u202f')).toBe('chlorophyl');
    expect(_qoAcceptedForm({ kind: 'short' }, '\u00a0')).toBeNull();
  });

  it('a short answer typed with no-break spaces is marked as the same answer typed without', () => {
    const key = {
      answer: ['Paris'],
      rules: { ignore_caps: false, ignore_spaces: false, ignore_accents: false, others: 'wrong' },
    };
    expect(quizShortResult(key, M.textValue('\u00a0Paris\u202f'))).toBe('right');
    expect(quizShortResult(key, M.textValue('Paris'))).toBe('right');
  });
});

describe('calc.js reads an answer by the same rule', () => {
  const marked = answer =>
    quizSuggestions(
      [{ id: 't1', kind: 'text', tag_id: null, points: 2, key: { answer: null } }],
      null,
      [{ attempt_id: 'a1', try: 1, sent_at: '2026-12-08T10:00:00Z', answers: [{ question_id: 't1', answer }] }],
      { tries: 1, counts: 'best', scoring: 'points', tagIds: [] },
    ).tries[0];

  it('a lone em space is an answer, as the page and the server keep it; no-break spaces alone are none', () => {
    expect(M.isAnswered({ kind: 'text' }, '\u2003')).toBe(true);
    expect(marked('\u2003').blank).toBe(0);
    expect(M.isAnswered({ kind: 'text' }, '\u00a0\u202f')).toBe(false);
    expect(marked('\u00a0\u202f').blank).toBe(1);
  });

  it('Ignore Extra Spaces makes every run of white space one space, then trims by the rule', () => {
    const rules = { ignore_spaces: true };
    expect(quizSpelled('\u2003Paris\u00a0', rules)).toBe('Paris');
    expect(quizSpelled(' Le  \u202f Havre ', rules)).toBe('Le Havre');
    expect(quizSpelled('\u2003Paris', { ignore_spaces: false })).toBe('\u2003Paris');
  });
});

describe('an item added during a try takes a fair place', () => {
  const steps = ['s1', 's2', 's3', 's4'];
  // A try's own order, as _quiz_new_order makes it: a uniform shuffle (here a seeded one).
  const shuffle = seed => R.itemOrder(steps, [], 'n' + seed);

  it('with nothing added, the try’s own order exactly', () => {
    expect(R.itemOrder(steps, ['s3', 's1', 's4', 's2'], 'seed')).toEqual(['s3', 's1', 's4', 's2']);
    expect(R.itemOrder(steps, ['s2', 's4', 's1', 's3'], 'other')).toEqual(['s2', 's4', 's1', 's3']);
  });

  it('an added item keeps the named ones in order and comes at the same place every time', () => {
    const named = ['s3', 's1', 's4', 's2'];
    const got = R.itemOrder([...steps, 's5'], named, 'seed-1');
    expect(got.filter(x => x !== 's5')).toEqual(named);
    expect(R.itemOrder([...steps, 's5'], named, 'seed-1')).toEqual(got);
  });

  it('over 2,000 tries an added step lands at each of the five places about as often (330 to 470 each)', () => {
    const at = [0, 0, 0, 0, 0];
    for (let n = 0; n < 2000; n++) {
      const seed = 'try-' + n;
      const got = R.itemOrder([...steps, 's5'], shuffle(seed), seed);
      at[got.indexOf('s5')]++;
    }
    expect(at.every(x => x >= 330 && x <= 470)).toBe(true);
  });

  it('two added items land at each pair of the six places', () => {
    /** @type {Record<string, number>} */
    const pairs = {};
    for (let n = 0; n < 1200; n++) {
      const seed = 'pair-' + n;
      const got = R.itemOrder([...steps, 'a', 'b'], shuffle(seed), seed);
      const k = [got.indexOf('a'), got.indexOf('b')].sort().join();
      pairs[k] = (pairs[k] || 0) + 1;
    }
    expect(Object.keys(pairs)).toHaveLength(15);
    expect(Object.values(pairs).every(v => v >= 40 && v <= 130)).toBe(true);
  });

  it('draws with md5 of the seed and the id, as _quiz_questions does: the same digest as node’s md5 of the UTF-8 bytes', () => {
    const texts = ['', 'abc', 'é', 'x'.repeat(55), 'x'.repeat(56), 'x'.repeat(64), 'Mitochondria → énergie 日本'];
    for (let n = 0; n < 300; n++) texts.push(crypto.randomUUID() + crypto.randomUUID().repeat(n % 5));
    for (const t of texts) expect(globalThis._quizMd5(t)).toBe(createHash('md5').update(t, 'utf8').digest('hex'));
  });

  it('a question added whole, with no order of its items, is in md5(seed || id) order', () => {
    const ids = ['a1', 'b2', 'c3', 'd4', 'e5'];
    const md5 = s => createHash('md5').update(s, 'utf8').digest('hex');
    const want = ids.slice().sort((x, y) => (md5('S' + x) < md5('S' + y) ? -1 : 1));
    expect(R.itemOrder(ids, [], 'S')).toEqual(want);
  });

  it('a try with no seed (started before 2026120506) draws from its order written as jsonb text', () => {
    const order = { questions: ['q1'], choices: { q1: ['m2', 'm1'] } };
    expect(globalThis.quizTrySeed(order)).toBe('{"choices": {"q1": ["m2", "m1"]}, "questions": ["q1"]}');
    expect(globalThis.quizTrySeed({ ...order, seed: null })).toBe(
      '{"seed": null, "choices": {"q1": ["m2", "m1"]}, "questions": ["q1"]}',
    );
    expect(globalThis.quizTrySeed({ ...order, seed: 'abc' })).toBe('abc');
    expect(globalThis._quizJsonbText({ zz: 'a"b\\\n\u0001', é: 1, b: [true, null] })).toBe(
      '{"b": [true, null], "zz": "a\\"b\\\\\\n\\u0001", "é": 1}',
    );
  });

  it('quizTryChoices: a matching question’s matches as quizItemOrder draws them; a choice’s named first, then added ones in the teacher’s order', () => {
    const c = ids => ids.map(id => ({ id, text: id }));
    const order = { seed: 'seed-9', questions: ['m', 'c'], choices: { m: ['x3', 'x1', 'x2'], c: ['k2', 'k1'] } };
    const match = { id: 'm', kind: 'match', choices: c(['x1', 'x2', 'x3', 'x4']) };
    expect(globalThis.quizTryChoices(match, order).map(x => x.id)).toEqual(
      R.itemOrder(['x1', 'x2', 'x3', 'x4'], ['x3', 'x1', 'x2'], 'seed-9'),
    );
    const choice = { id: 'c', kind: 'choice', choices: c(['k1', 'k2', 'k3', 'k4']) };
    expect(globalThis.quizTryChoices(choice, order).map(x => x.id)).toEqual(['k2', 'k1', 'k3', 'k4']);
    expect(globalThis.quizTryChoices({ id: 't', kind: 'true_false', choices: null }, order)).toBeNull();
  });

  it('a question added whole is mixed by the seed alone; an item removed since, or named twice, is passed over', () => {
    const a = R.itemOrder(steps, [], 'whole');
    expect([...a].sort()).toEqual(steps);
    expect(R.itemOrder(steps, [], 'whole')).toEqual(a);
    expect(new Set([0, 1, 2, 3, 4, 5, 6, 7].map(n => R.itemOrder(steps, [], 'w' + n)[0])).size).toBeGreaterThan(1);
    expect(R.itemOrder(['s1', 's2', 's3'], ['gone', 's3', 's3', 's2', 's1'], 'x')).toEqual(['s3', 's2', 's1']);
  });

  it('an ordering question the try names none of never shows in the right order: mixed again by the next seed (2026120805)', () => {
    const c = ids => ids.map(id => ({ id, text: id }));
    for (const n of [2, 3, 5]) {
      const ids = Array.from({ length: n }, (_, i) => 'o' + i);
      const q = { id: 'q', kind: 'order', choices: c(ids) };
      let again = 0;
      for (let k = 0; k < 400; k++) {
        const seed = 'seed-' + n + '-' + k;
        const got = globalThis.quizTryChoices(q, { seed }).map(x => x.id);
        expect(got.join(), seed).not.toBe(ids.join());
        expect([...got].sort()).toEqual(ids);
        let want = R.itemOrder(ids, [], seed);
        if (want.join() === ids.join()) {
          again++;
          for (let m = 1; m <= 11 && want.join() === ids.join(); m++) want = R.itemOrder(ids, [], seed + '#' + m);
        }
        expect(got, seed).toEqual(want);
      }
      if (n < 5) expect(again, n + ' items').toBeGreaterThan(0);
    }
    // Three items: each of the five other orders about as often (a move by one made one of them twice as likely).
    const ids = ['o0', 'o1', 'o2'];
    /** @type {Record<string, number>} */
    const seen = {};
    for (let k = 0; k < 6000; k++) {
      const got = globalThis
        .quizTryChoices({ id: 'q', kind: 'order', choices: c(ids) }, { seed: 'd' + k })
        .map(x => x.id);
      seen[got.join()] = (seen[got.join()] || 0) + 1;
    }
    expect(Object.keys(seen).sort()).toEqual(['o0,o2,o1', 'o1,o0,o2', 'o1,o2,o0', 'o2,o0,o1', 'o2,o1,o0']);
    for (const v of Object.values(seen)) {
      expect(v).toBeGreaterThan(1050);
      expect(v).toBeLessThan(1350);
    }
    // Two items always start the wrong way round.
    expect(
      globalThis.quizTryChoices({ id: 'q', kind: 'order', choices: c(['a', 'b']) }, { seed: 's' }).map(x => x.id),
    ).toEqual(['b', 'a']);
    // A try that names the items keeps its order, the right one included; a matching question is not moved.
    const named = { seed: 's', choices: { q: ['o0', 'o1', 'o2'] } };
    expect(
      globalThis.quizTryChoices({ id: 'q', kind: 'order', choices: c(['o0', 'o1', 'o2']) }, named).map(x => x.id),
    ).toEqual(['o0', 'o1', 'o2']);
    const m = ['m0', 'm1'];
    const seed = Array.from({ length: 50 }, (_, k) => 'm' + k).find(x => R.itemOrder(m, [], x).join() === m.join());
    expect(globalThis.quizTryChoices({ id: 'q', kind: 'match', choices: c(m) }, { seed }).map(x => x.id)).toEqual(m);
  });
});
