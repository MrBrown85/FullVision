/**
 * No grey words inside a box on a quiz, on either side (docs/design.md, "No grey helper text"): every box the Quiz
 * Creator and the student's quiz draw is named by words in the text's colour beside or above it, never by a
 * placeholder. The Creator's editors are drawn in tests/quiz-creator.test.js; here, every kind of question as a
 * student takes it and gets it back, and the files that draw them.
 */
import './setup.js';
import { readdirSync, readFileSync } from 'node:fs';
import { runInThisContext } from 'node:vm';
import { parseHTML } from 'linkedom';
import { describe, expect, it } from 'vitest';

describe('a quiz has no placeholder words in a box', () => {
  for (const [file, name] of [
    ['s/quiz-model.js', 'StudentQuizModel'],
    ['s/question-kinds.js', 'StudentQuestionKinds'],
    ['s/quiz-view.js', 'StudentQuizView'],
  ])
    runInThisContext(readFileSync(file, 'utf8') + `\nglobalThis.${name} = ${name};`);
  const M = globalThis.StudentQuizModel;
  const plain = (id, kind, more) => ({ id, kind, prompt: 'Question ' + id + '?', points: 1, multiple: false, ...more });
  // Every kind a student meets: the four first kinds, Short Answer, and the samples of the rest.
  const QS = [
    plain('c1', 'choice', {
      choices: [
        { id: 'c1-a', text: 'Grass' },
        { id: 'c1-b', text: 'Hawk' },
      ],
    }),
    plain('t1', 'true_false', { choices: null }),
    plain('n1', 'number', { choices: null }),
    plain('x1', 'text', { choices: null }),
    plain('s1', 'short', { choices: null }),
  ].concat(
    [StudentQuizBlanks, StudentQuizMatch, StudentQuizOrder, StudentQuizNumber].map(x => x.SAMPLE.question),
    StudentQuizPassage.SAMPLE.questions,
    StudentQuizLevel.SAMPLE.questions,
  );
  const boxes = html => parseHTML('<div id="app">' + html + '</div>').document.querySelectorAll('input, textarea');
  const named = html =>
    Array.from(parseHTML('<div id="app">' + html + '</div>').document.querySelectorAll('[placeholder]'));

  it('taking it: every kind’s box, and none has a placeholder', () => {
    const m = M.fromReply({ ok: true, try: { number: 1, sent: false }, can_answer: true, questions: QS, answers: {} });
    expect(m.questions.map(q => q.kind)).toEqual(
      expect.arrayContaining(['choice', 'true_false', 'number', 'text', 'short', 'blanks', 'match', 'order']),
    );
    const html = StudentQuizView.html({ mode: 'take', title: 'Quiz', m, answers: {} });
    // The kinds with a box to type in are drawn: the test would prove nothing on a page with no boxes.
    expect(boxes(html).length).toBeGreaterThanOrEqual(5);
    expect(named(html)).toEqual([]);
  });

  it('when it comes back with the answers: none has a placeholder', () => {
    const back = M.resultFrom({
      ok: true,
      returned: true,
      shows: 'answers',
      questions: QS.map(q => ({
        ...q,
        your_answer: null,
        result: 'wrong',
        answer: null,
        why: null,
        note: 'Look again.',
      })),
    });
    expect(named(StudentQuizView.html({ mode: 'returned', title: 'Quiz', back, top: '' }))).toEqual([]);
  });

  // s/question-kinds.js is shared with the questionnaire, whose Other box is not a quiz's: the tests above draw its quiz kinds.
  it('no file that draws the Quiz Creator or the student’s quiz writes a placeholder', () => {
    const files = [
      ...readdirSync('teacher')
        .filter(f => /^quiz-creator.*\.js$/.test(f))
        .map(f => 'teacher/' + f),
      ...readdirSync('s')
        .filter(f => /^quiz.*\.js$/.test(f))
        .map(f => 's/' + f),
    ];
    expect(files.length).toBeGreaterThan(20);
    expect(files.filter(f => /placeholder/i.test(readFileSync(f, 'utf8')))).toEqual([]);
  });
});
