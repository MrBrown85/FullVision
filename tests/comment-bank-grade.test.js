/**
 * Generate's grade sentence (plan PR 3a): in Letter and Both classes the
 * comment opens "{name} has {a|an} {letter} in {course} so far, which is
 * {standing} work." (the sample voice, Nov 4) with the Letter Grades Order words, C- with its own
 * sentences, "close to" the next letter only upward, within 2 points, with
 * 6+ scored pieces and no downward trend. Proficiency classes use the
 * proficiency word. IE takes the IE path (comment-bank-ie-goals.test.js);
 * F keeps today's draft. The letter and % come
 * from calc.js, and verify() catches a grade sentence that is no longer true.
 */
import './setup.js';
import './helpers/page-names.js';
import { describe, expect, it } from 'vitest';

const byId = id => COMMENT_BANK.sentences.find(s => s.id === id);

describe('the grade sentences in the bank', () => {
  it('gives C- its own sentences, with the minimally acceptable wording', () => {
    expect(byId('gv61').text).toBe('{He} [has|have] a C- in {course} so far, which is minimally acceptable work.');
    expect(byId('gv71').text).toBe(
      '{He} [has|have] a C- in {course} so far, which is minimally acceptable work and close to a C.',
    );
  });
});

describe('a or an by sound', () => {
  it('says a letter grade letter by letter, and a word by its first letter', () => {
    expect(['A', 'B', 'C+', 'C', 'C-', 'F', 'IE'].map(CommentBank.aOrAn)).toEqual([
      'an A',
      'a B',
      'a C+',
      'a C',
      'a C-',
      'an F',
      'an IE',
    ]);
    expect(['Extending', 'Proficient', 'Developing', 'Emerging'].map(CommentBank.aOrAn)).toEqual([
      'an Extending',
      'a Proficient',
      'a Developing',
      'an Emerging',
    ]);
  });
});
