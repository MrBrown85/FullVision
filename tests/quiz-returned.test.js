/**
 * What the student sees when a quiz comes back (docs/plans/quizzes-plan.md Q5b): the model reads the `quiz-result`
 * reply (migrations/local-test/quizzes-contract.md, "MQ3, the returned view") and the view draws it. No page, no
 * network. Each `shows` value, Add a Total, an unanswered question, a question with no result, a question the
 * marking left out, and what is never read.
 */
import { appSource } from './helpers/app-source.js';
import { readFileSync } from 'node:fs';
import { runInThisContext } from 'node:vm';
import { describe, expect, it } from 'vitest';

globalThis.esc = s =>
  String(s == null ? '' : s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
globalThis.StudentQuestionKinds = {};
runInThisContext(appSource('s/quiz-model.js') + '\nglobalThis.StudentQuizModel = StudentQuizModel;');
runInThisContext(appSource('s/quiz-view.js') + '\nglobalThis.StudentQuizView = StudentQuizView;');
const M = globalThis.StudentQuizModel;
const V = globalThis.StudentQuizView;

const CH = [
  { id: 'a', text: 'Grass' },
  { id: 'b', text: 'Hawk' },
];
const q = (id, number, kind, more = {}) => ({
  id,
  number,
  kind,
  prompt: 'Prompt ' + id,
  points: 1,
  multiple: false,
  choices: null,
  your_answer: null,
  result: 'right',
  ...more,
});
function reply(shows, more = {}) {
  const r = {
    ok: true,
    returned: true,
    shows,
    questions: [
      q('q9', 1, 'choice', {
        choices: CH,
        your_answer: ['b'],
        result: 'wrong',
        answer: ['a'],
        why: 'Grass makes its own food.',
      }),
      q('q2', 2, 'number', { your_answer: 3.5, result: 'right', answer: 3.5, why: null }),
      q('q5', 3, 'true_false', { your_answer: null, result: 'wrong', answer: true, why: 'It held for every tray.' }),
      q('q1', 4, 'text', { your_answer: 'More light.', result: 'partly', answer: null, why: null }),
      q('q7', 5, 'text', { your_answer: 'Soil.', result: 'waiting', answer: null, why: null }),
      q('q8', 6, 'number', { your_answer: 2, result: null, answer: 4, why: null }),
    ],
    ...more,
  };
  if (shows === 'grade') delete r.questions;
  return r;
}

describe('the model reads quiz-result', () => {
  it('is nothing for anything but returned: true with a shows it knows', () => {
    expect(M.resultFrom(null)).toBe(null);
    expect(M.resultFrom({ ok: true, returned: false })).toBe(null);
    expect(M.resultFrom({ ok: false, error: 'not_found' })).toBe(null);
    expect(M.resultFrom({ ok: true, returned: true })).toBe(null);
    expect(M.resultFrom({ ok: true, returned: true, shows: 'everything', questions: [] })).toBe(null);
    expect(M.resultFrom({ ok: true, returned: true, shows: 'right' })).toBe(null); // right with no questions
    expect(M.resultFrom(reply('answers', { questions: [{ id: 'x' }] }))).toBe(null); // a question it cannot draw
  });

  it('grade: no question is read, even if one was sent', () => {
    const r = M.resultFrom({ ...reply('answers'), shows: 'grade' });
    expect(r.shows).toBe('grade');
    expect(r.questions).toEqual([]);
    expect(r.total).toBe(null);
  });

  it('right: each question and whether it was right, and no key, even if one was sent', () => {
    const r = M.resultFrom(reply('right'));
    expect(r.questions.map(x => x.result)).toEqual(['wrong', 'right', 'wrong', 'partly', 'waiting', null]);
    expect(r.questions.map(x => x.answer)).toEqual([undefined, undefined, undefined, undefined, undefined, undefined]);
    expect(r.questions.map(x => x.why)).toEqual(['', '', '', '', '', '']);
    expect(JSON.stringify(r)).not.toContain('Grass makes its own food');
  });

  it('answers: the key and the why line too', () => {
    const r = M.resultFrom(reply('answers'));
    expect(r.questions[0].answer).toEqual(['a']);
    expect(r.questions[0].why).toBe('Grass makes its own food.');
    expect(r.questions[2].answer).toBe(true);
    expect(r.questions[3].answer).toBe(undefined); // a Text question has none
  });

  it('numbers the questions 1, 2, … in the order sent, and keeps only an answer that is one of its choices', () => {
    const odd = reply('answers');
    odd.questions[0].your_answer = ['zzz', 'b'];
    odd.questions[0].answer = ['nope'];
    const r = M.resultFrom(odd);
    expect(r.questions.map(x => x.number)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(r.questions[0].yours).toEqual(['b']);
    expect(r.questions[0].answer).toBe(undefined);
  });

  it('Add a Total gives the total, and a bad one gives none', () => {
    expect(M.resultFrom(reply('grade', { total: { earned: 7, possible: 10 } })).total).toEqual({
      earned: 7,
      possible: 10,
    });
    expect(M.resultFrom(reply('right', { total: { earned: 'x', possible: 10 } })).total).toBe(null);
    expect(M.resultFrom(reply('right', { total: { earned: -1, possible: 10 } })).total).toBe(null);
    expect(M.figure(7)).toBe('7');
    expect(M.figure(6.5)).toBe('6.5');
    // Written as constants.js's formatPoints writes a points figure.
    const real = globalThis.formatPoints;
    globalThis.formatPoints = n => 'pts:' + n;
    expect(M.figure(6.5)).toBe('pts:6.5');
    globalThis.formatPoints = real;
  });

  it('a result it does not know is none, not a guess', () => {
    const odd = reply('right');
    odd.questions[1].result = 'amazing';
    expect(M.resultFrom(odd).questions[1].result).toBe(null);
  });
});

const ctx = (r, more = {}) => ({
  mode: 'returned',
  course: 'Science 8 · Block B',
  title: 'Data Patterns Quick Check',
  due: 'Returned Nov 24',
  back: r,
  top: '<div class="sp-fb-top"><p>Your Result Proficient</p></div>',
  ...more,
});
const draw = (shows, more, extra) => V.html(ctx(M.resultFrom(reply(shows, more)), extra));
const text = html => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');

describe('the returned view', () => {
  it('Grade Only stops after the teacher’s comment: no question, no key, no Look Again', () => {
    const html = draw('grade');
    expect(html).toContain('Your Result Proficient');
    expect(html).toContain('Your teacher shows your result and comment for this quiz.');
    expect(html).not.toContain('sp-quiz-ra');
    expect(html).not.toContain('Your Answers');
    expect(html).not.toContain('quiz-look');
  });

  it('Grade and Which Were Right: each question marked with a word and a mark, no right answer', () => {
    const html = draw('right');
    const t = text(html);
    expect(t).toContain('Question 1 · Not Right');
    expect(t).toContain('Question 2 · Right');
    expect(t).toContain('Question 4 · Partly Right');
    expect(t).toContain('Question 5 · Not Assessed Yet');
    expect(t).toContain('You chose: Hawk');
    expect(t).not.toContain('Right Answer');
    expect(t).not.toContain('Grass makes its own food');
    // A question the marking has no result for carries no word.
    expect(t).toContain('Question 6 Prompt q8');
    expect(t).not.toContain('Question 6 ·');
  });

  it('Grade, Which Were Right and the Answers: the right answer and the why, for a question not right only', () => {
    const t = text(draw('answers'));
    expect(t).toContain('Right Answer: Grass');
    expect(t).toContain('Grass makes its own food.');
    expect(t).toContain('Right Answer: True');
    expect(t).toContain('It held for every tray.');
    expect(t).toContain('Right Answer: 4'); // the question with no result is not "right"
    // The right question shows no key line.
    const two = text(draw('answers')).split('Question 2')[1].split('Question 3')[0];
    expect(two).not.toContain('Right Answer');
  });

  it('an unanswered question says so, in the student’s own numbering', () => {
    const t = text(draw('right'));
    expect(t).toContain('Question 3 · Not Right Prompt q5 You didn’t answer this question.');
  });

  it('Look Again points at the first question not right', () => {
    const html = draw('right');
    expect(html).toContain('data-act="quiz-look" data-pos="1"');
    expect(text(html)).toContain('Look Again at Question 1');
    const clean = reply('right');
    clean.questions.forEach(x => (x.result = 'right'));
    expect(V.html(ctx(M.resultFrom(clean)))).not.toContain('quiz-look');
  });

  it('Add a Total adds “7 of 10”, whatever the quiz shows', () => {
    for (const shows of ['grade', 'right', 'answers']) {
      const t = text(draw(shows, { total: { earned: 7, possible: 10 } }));
      expect(t).toContain('Your Total');
      expect(t).toContain('7 of 10');
    }
    expect(text(draw('answers'))).not.toContain('Your Total');
  });

  it('right and wrong are never colour alone: every marked question has a word and a mark', () => {
    const html = draw('answers');
    for (const word of ['Right', 'Not Right', 'Partly Right', 'Not Assessed Yet']) expect(text(html)).toContain(word);
    expect(html).toContain('>✓<');
    expect(html).toContain('>✗<');
    expect(html).toContain('>½<');
    expect(html).toContain('>…<');
  });

  it('draws nothing it did not esc', () => {
    const r = reply('answers');
    r.questions[0].prompt = '<img src=x onerror=alert(1)>';
    r.questions[0].why = '<b>bold</b>';
    const html = V.html(ctx(M.resultFrom(r), { title: '<script>x</script>' }));
    expect(html).not.toContain('<img src=x');
    expect(html).not.toContain('<b>bold</b>');
    expect(html).not.toContain('<script>x</script>');
  });

  it('has no control but Back and Look Again, and no right answer where none is shown', () => {
    const html = draw('right');
    expect(html.match(/data-act="[^"]+"/g).sort()).toEqual(['data-act="quiz-back"', 'data-act="quiz-look"']);
  });
});

describe('the teacher’s word on an answer (2026120501)', () => {
  const withOverrides = shows => {
    const r = reply(shows);
    r.questions[0].note = 'Look at the second paragraph again.';
    r.questions[0].accepted = [['b'], ['zzz'], 'junk'];
    r.questions[1].result = 'out';
    r.questions[1].note = 'This one does not count for you.';
    r.questions[1].accepted = [3.5, 7];
    r.questions[2].accepted = [false];
    return r;
  };
  const drawn = shows => V.html(ctx(M.resultFrom(withOverrides(shows))));

  it('reads a note as text, trimmed and cut at 1000 characters, and any other kind as none', () => {
    const r = withOverrides('right');
    r.questions[3].note = '  ' + 'x'.repeat(1200) + '  ';
    r.questions[4].note = { html: '<b>' };
    const got = M.resultFrom(r).questions;
    expect(got[0].note).toBe('Look at the second paragraph again.');
    expect(got[3].note).toHaveLength(1000);
    expect(got.map(x => x.note).slice(4)).toEqual(['', '']);
  });

  it('reads accepted answers only with the answers, each as the key’s answer is read, and drops the rest', () => {
    const got = M.resultFrom(withOverrides('answers')).questions;
    expect(got[0].accepted).toEqual([['b']]);
    expect(got[1].accepted).toEqual([3.5, 7]);
    expect(got[2].accepted).toEqual([false]);
    expect(M.resultFrom(withOverrides('right')).questions.map(x => x.accepted)).toEqual([[], [], [], [], [], []]);
  });

  it('out is a result of its own', () => {
    expect(M.resultFrom(withOverrides('right')).questions[1].result).toBe('out');
  });

  it('draws the teacher’s comment under the answer, with Which Were Right and with the Answers, on a right answer too', () => {
    for (const shows of ['right', 'answers']) {
      const t = text(drawn(shows));
      expect(t).toContain('From Your Teacher Look at the second paragraph again.');
      expect(t).toContain('From Your Teacher This one does not count for you.');
    }
    expect(text(draw('right'))).not.toContain('From Your Teacher');
  });

  it('an answer that Doesn’t Count says so, and is not drawn as wrong', () => {
    const html = drawn('right');
    const t = text(html);
    expect(t).toContain('Question 2 · Doesn’t Count');
    expect(html).toContain('sp-quiz-ra-is-o');
    expect(html).toContain('>–<');
    expect(html.split('sp-quiz-ra-is-o')[1].split('</li>')[0]).not.toContain('sp-quiz-mk-n');
    // Look Again skips it: it is not a miss.
    const out = reply('right');
    out.questions.forEach(x => (x.result = 'right'));
    out.questions[1].result = 'out';
    expect(V.html(ctx(M.resultFrom(out)))).not.toContain('quiz-look');
  });

  it('shows the other answers that count beside the right answer, when the quiz shows answers only', () => {
    const t = text(drawn('answers'));
    expect(t).toContain('Right Answer: Grass Also accepted: Hawk');
    expect(t).toContain('Also accepted: False');
    // A question marked right shows no key lines.
    expect(text(drawn('right'))).not.toContain('Also accepted');
  });

  it('draws nothing it did not esc', () => {
    const r = withOverrides('answers');
    r.questions[0].note = '<img src=x onerror=alert(1)>';
    expect(V.html(ctx(M.resultFrom(r)))).not.toContain('<img src=x');
  });
});

describe('a question dropped, one that does not count for the student, and Full Points', () => {
  const html = (result, extra = {}) => {
    const r = reply('answers');
    r.questions = [{ ...r.questions[0], result, your_answer: ['b'], ...extra }];
    return V.html(ctx(M.resultFrom(r)));
  };
  it('a question out of the total says so, whether it was dropped for everyone or for this student', () => {
    const out = html('out');
    expect(out).toContain('Question 1 · Doesn’t Count');
    expect(out).not.toContain('not counted in your total');
  });
  it('Full Points reads as Right, full marks, and never says not counted', () => {
    const right = html('right');
    expect(right).toContain('Question 1 · Right');
    expect(right).not.toContain('not counted');
    expect(right).not.toContain('Doesn’t Count');
  });
  it('a wrong answer says nothing about the total', () => {
    expect(html('wrong')).not.toContain('not counted');
  });
  it('the total is the student’s own: 8 of 9 when the piece is 10', () => {
    const r = reply('answers');
    r.total = { earned: 8, possible: 9 };
    expect(V.html(ctx(M.resultFrom(r)))).toContain('8 of 9');
  });
});

describe('contrast of the returned view (light; the student page has no dark theme)', () => {
  const css = readFileSync('s/quiz.css', 'utf8');
  const lum = hex => {
    const c = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255);
    const f = v => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
    return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]);
  };
  const ratio = (a, b) => {
    const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m);
    return (x + 0.05) / (y + 0.05);
  };
  it('every mark and every word colour holds 4.5:1 on white', () => {
    const at = css.indexOf('.sp-quiz-mk {');
    const colours = [...css.slice(at).matchAll(/(?:background|color): (#[0-9a-f]{6});/g)].map(m => m[1]);
    expect(colours.length).toBeGreaterThan(6);
    for (const c of new Set(colours)) expect(ratio(c, '#ffffff'), c).toBeGreaterThanOrEqual(4.5);
  });
});
