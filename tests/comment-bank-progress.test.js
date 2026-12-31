/**
 * Progress in levels (Colin, 2026-11-02): for a competency from the BC bank
 * that climbed a level or more over the term past the "improved" gate, the
 * Overall sentence can say "Noor rose from Developing to Proficient in their
 * ability to {phrase}." Never the next step's skill, only where the class
 * shows proficiency words, and only within 20 words.
 */
import './setup.js';
import './helpers/page-names.js';
import { readFileSync } from 'fs';
import { describe, expect, it, beforeAll, afterAll } from 'vitest';

/* The cluster wording: these tests read data/bc-curriculum-comment.json, the
   fallback for a competency whose course-set wording (shared/bank-sets.js)
   has not loaded (Nov 4; tests/comment-bank-course-sets.test.js covers the
   sets). */
let savedSets;
beforeAll(() => {
  savedSets = window.BANK_SETS;
  window.BANK_SETS = null;
});
afterAll(() => {
  window.BANK_SETS = savedSets;
});

const comment = JSON.parse(readFileSync('data/bc-curriculum-comment.json', 'utf-8'));

describe('progress in levels', () => {
  it('stays within 20 words in every frame for every cluster it is offered for', () => {
    const frames = COMMENT_BANK.sentences.filter(s => /^pg\d\d$/.test(s.id));
    expect(frames.length).toBe(2);
    Object.keys(comment)
      .filter(k => !k.startsWith('_'))
      .forEach(k => {
        if (CommentRealiser.wordCount(comment[k].phrase) > 9) return; // progressOf leaves these out
        frames.forEach(s => {
          const t = s.text
            .replace('{He} [has|have]', 'Noor has')
            .replace('{He}', 'Noor')
            .replace('{his}', 'her')
            .replace('{progressFrom}', 'Developing')
            .replace('{progressTo}', 'Proficient')
            .replace('{progressSkill}', comment[k].phrase);
          expect(CommentRealiser.tooLong(t), s.id + ' ' + k).toBe(false);
        });
      });
  });
});
