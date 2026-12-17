/**
 * No grey words inside a box (docs/design.md, "No grey helper text"): every box the Quiz Creator and the student page
 * draw is named by words in the text's colour beside or above it, or for a screen reader, never by a placeholder. The
 * Creator's editors are drawn in tests/quiz-creator.test.js; here, every kind of question as a student takes it and
 * gets it back, the Creator's files, and the student page with every script it loads.
 */
import { appSource } from './helpers/app-source.js';
import './setup.js';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { runInThisContext } from 'node:vm';
import { parseHTML } from 'linkedom';
import { describe, expect, it } from 'vitest';
import { studentPageScripts } from './helpers/student-page-context.js';

describe('a quiz has no placeholder words in a box', () => {
  for (const [file, name] of [
    ['s/quiz-model.ts', 'StudentQuizModel'],
    ['s/question-kinds.ts', 'StudentQuestionKinds'],
    ['s/quiz-view.ts', 'StudentQuizView'],
  ])
    runInThisContext(appSource(file) + `\nglobalThis.${name} = ${name};`);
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

  it('no file that draws the Quiz Creator writes a placeholder', () => {
    const files = readdirSync('teacher')
      .filter(f => /^quiz-creator.*\.(js|ts)$/.test(f))
      .map(f => 'teacher/' + f);
    expect(files.length).toBeGreaterThan(10);
    expect(files.filter(f => /placeholder/i.test(readFileSync(f, 'utf8')))).toEqual([]);
  });

  /* The whole student page: its page and every script it loads, quiz or not (a questionnaire's Other box, a
     reflection, a recording's name were the last ones). */
  it('the student page writes no placeholder anywhere', () => {
    // Its classic tags and the files its one entry module imports (s/entry.js), with the entry and the guard.
    const scripts = [...studentPageScripts(), 's/entry.js', 'shared/entry-guard.js'];
    expect(scripts.length).toBeGreaterThan(100);
    expect(scripts.filter(f => !existsSync(f))).toEqual([]);
    expect(['s/index.html', ...scripts].filter(f => /placeholder/i.test(readFileSync(f, 'utf8')))).toEqual([]);
  });
});
