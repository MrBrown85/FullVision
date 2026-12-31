/**
 * A competency imported from the BC bank (tag.bank_id) is named in a
 * comment by its cluster's phrase, and its next step is the cluster's step
 * toward the level above (data/bc-curriculum-comment.json, shipped as
 * shared/bank-comment.js; Colin, 2026-11-02). A competency without a bank id
 * keeps the SKILLS table's wording.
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

function day(n) {
  const d = new Date(2026, 8, 1 + n);
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}
const comp = (id, name, level, bankId) => ({
  id,
  name,
  bankId: bankId || null,
  scores: [0, 1, 2].map(i => ({ id: 'w' + i, d: day(i * 7), v: level, title: 'Task ' + i })),
  start: level,
  now: level,
  level,
  iCans: ['I can explain why it matters'],
});

/* An SS 10 student: Evidence is the strength, Significance the next step. */
function facts(levels, bank = true, over) {
  const [e, p, s] = levels;
  return Object.assign(
    {
      cid: 'bank-phrases',
      sid: 's1',
      name: 'Noor',
      first: 'Noor',
      course: 'Social Studies 10',
      family: 'socials',
      pronouns: THEY,
      pronounsOnFile: true,
      comps: [
        comp('c1', 'Evidence', e, bank && 'bc.ss10.cc.3'),
        comp('c2', 'Perspective', p, bank && 'bc.ss10.cc.6'),
        comp('c3', 'Significance', s, bank && 'bc.ss10.cc.2'),
      ],
      work: [],
      voice: {},
      confidence: [],
      record: { total: 3, handed: 3, late: 0, missing: 0 },
      notHandedIn: { count: 0, titles: [], groups: [] },
      habits: {},
      overall: 3,
      standing: 'Proficient',
      letter: '',
      grade: { mode: 'proficiency', pieces: [] },
      levelText: () => '',
      enrolled: '',
      classStart: '',
      termStart: '',
      classLines: { support: [], pick: null, closing: '', late: '' },
    },
    over,
  );
}

describe('a bank competency in a comment', () => {
  it('is named by its cluster phrase, with its SKILLS key for the family lines', () => {
    const f = facts([3.6, 3, 2]);
    const sk = CommentBank.skillFor(f, f.comps[0]);
    expect(sk.skill).toBe(comment['ss-evi'].phrase);
    expect(sk.key).toBe('evidence');
    expect(CommentBank.context(f, {}).strengths).toBe(comment['ss-evi'].phrase);
  });
});
