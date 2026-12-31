/**
 * The best piece with no teacher note says what it shows (Colin, 2026-11-02;
 * the sample voice, Nov 4): "Their Task 2 is their best piece so far, and it
 * shows they can …", from the competency the piece scored highest on at
 * Proficient or above, even with one mark, in its skill phrase (the bank's,
 * else the table's) or its own label in plain words. Never the next step's
 * skill. A note says what the piece shows itself.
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
const THEY = { subj: 'they', obj: 'them', poss: 'their', refl: 'themselves' };

describe('the best piece names its skill', () => {
  it('has a frame within 20 words for every cluster phrase of nine words or fewer, with a three-word title', () => {
    const frames = COMMENT_BANK.sentences.filter(s => (s.needs || []).indexOf('pieceSkill') >= 0);
    Object.keys(comment)
      .filter(k => !k.startsWith('_'))
      .forEach(k => {
        if (CommentRealiser.wordCount(comment[k].phrase) > 9) return;
        const ctx = {
          _p: THEY,
          name: 'Noor',
          piece: 'Strike Essay',
          pieceWork: 'yes',
          pieceTest: 'yes',
          pieceSkill: comment[k].phrase,
        };
        const fit = frames.filter(s => !CommentRealiser.tooLong(CommentBank.fill(s, ctx)));
        expect(fit.length, k).toBeGreaterThan(0);
      });
  });
});
