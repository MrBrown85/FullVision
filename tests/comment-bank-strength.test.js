/**
 * Bank strength and the near-identical audit's set-aside sentences (plan
 * PR 13). bankStrength() says, for each part a draft picks among bank
 * sentences for, how many sentences fit how many students, and flags a part
 * where three or more students per sentence draw only from its sentences,
 * so some sentence must serve three or more of them. nearIdentical() never counts a sentence every student must get
 * (the grade sentence, the class's closing, support and late-work lines) as
 * shared. Synthetic classes only (tests/eval-fixture.js,
 * scripts/eval/synthetic.mjs).
 */
import './setup.js';
import { describe, expect, it } from 'vitest';
import { CommentBank } from '../shared/comment-engine.ts';
import { COMMENT_BANK } from '../shared/comment-bank.js';

const home = (id, extra) => Object.assign({ id, part: 'how', group: 'For the Family', text: id + ' at home.' }, extra);
const bankOf = sentences => ({ parts: COMMENT_BANK.parts, sentences });

describe('stepPool', () => {
  it('keeps the sentences that can fill the step, at the top specificity', () => {
    const bank = bankOf([
      home('h1'),
      home('h2', { when: { picture: 'steady' } }),
      home('h3', { when: { picture: 'steady' } }),
      home('h4', { when: { picture: 'climb' } }),
      { id: 'o1', part: 'now', group: 'Examples From Work', text: 'An example.' },
    ]);
    const ids = ctx => CommentBank.stepPool('home', ctx, bank).map(s => s.id);
    expect(ids({ picture: 'steady' })).toEqual(['h2', 'h3']);
    expect(ids({ picture: 'none' })).toEqual(['h1']);
    expect(CommentBank.stepPool('example', { picture: 'steady' }, bank).map(s => s.id)).toEqual(['o1']);
    // A class line has no bank sentences.
    expect(CommentBank.stepPool('closer', {}, bank)).toEqual([]);
  });
});

describe('nearIdentical sets aside the sentences every student gets', () => {
  const four = [
    'Noor explains each result in a lab report with care.',
    'She comes to class ready and uses class time well.',
    'The next step is to support each claim with evidence from a source.',
    'At home, ask about one source from this unit and who made it.',
  ];
  const named = (name, s) => s.replace(/^Noor\b/, name);
  const pair = (extra, opts) =>
    CommentBank.nearIdentical(
      [
        { sid: 'n', name: 'Noor', text: [extra('Noor')].concat(four).join(' ') },
        { sid: 'm', name: 'Mateo', text: [extra('Mateo')].concat(four.map(s => named('Mateo', s))).join(' ') },
      ],
      opts,
    );

  it('never counts a grade sentence as shared, in any of its wordings', () => {
    const grades = [
      n => n + ' is earning a B this term, which is very good work.',
      n => n + ' is earning an A this term, which is excellent work and close to an A.',
      n => n + ' is earning a C- this term, which is minimally acceptable work.',
      n => n + ' is earning a C- this term, which is minimally acceptable work and close to a C.',
      n => n + ' is Proficient on the BC proficiency scale this term.',
      n => n + '’s mark this term is IE, which means there is not yet enough evidence for a letter grade.',
      n => 'This term, ' + n + ' is assessed in relation to their goals for English language proficiency.',
      n => 'This term, ' + n + ' is assessed in relation to the goals in their IEP.',
      // The sample voice's frames (Nov 4); the ones above are retired and
      // still set aside in a saved comment.
      n => n + ' has a B in History 12 so far, which is very good work.',
      n => n + ' is working at a Proficient level in History 12.',
      n => 'In History 12, ' + n + ' is working at an Extending level, with marks close across all of their work.',
      n => n + '’s grade in History 12 is IE so far: their marked work is not yet enough for a letter grade.',
      n => n + ' is assessed in relation to the goals in their IEP.',
    ];
    grades.forEach(g => {
      expect(pair(g), g('Noor')).toEqual([]);
      expect(pair(g, { min: 4 })[0].pairs).toEqual([
        [1, 1],
        [2, 2],
        [3, 3],
        [4, 4],
      ]);
    });
    // Another sentence in the same place still counts.
    expect(pair(n => n + ' had a steady term of work in every unit of this class.')[0].shared).toBe(5);
  });
});
