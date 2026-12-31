/**
 * Generate's evidence gates (plan PR 6). "Strongest" needs 3+ scored pieces
 * in the competency and half a proficiency step over the next one;
 * "improved" needs 4+ pieces over 4+ weeks, comparing the medians of the
 * earliest and latest thirds by date, and is suppressed when the gain rests
 * on one low early score. Below a gate the claiming sentence is not
 * eligible: selection skips it and verify() fails it. The climb and slide
 * stories and the At a Glance Strongest tag read the same gates.
 */
import './setup.js';
import './helpers/page-names.js';
import { describe, expect, it } from 'vitest';

const THEY = { subj: 'they', obj: 'them', poss: 'their', refl: 'themselves' };

/* A day counted from Sep 1, 2026, as YYYY-MM-DD. */
function day(n) {
  const d = new Date(2026, 8, 1 + n);
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}
/* Points { d, v }, `gap` days apart. */
const pts = (vs, gap = 7) => vs.map((v, i) => ({ id: 'w' + i, d: day(i * gap), v, title: 'Task ' + i }));
/* A competency at `level` with n scores (or the scores given). */
// Competency labels the science skill table knows (CommentBank.SKILLS), so
// the strengths and next step print as skills; 'Skill c' has no skill.
const NAMES = { a: 'Evaluating', b: 'Questioning and Predicting' };
const skillA = CommentBank.SKILLS.science.find(r => r.key === 'evaluating').skill;
const comp = (id, level, n = 3, scores) => ({
  id,
  name: NAMES[id] || 'Skill ' + id,
  scores: scores || pts(Array.from({ length: n }, () => level)),
  start: level,
  now: level,
  level,
  iCans: [],
});

function facts(over) {
  return Object.assign(
    {
      cid: 'gates',
      sid: 's1',
      name: 'Noor',
      first: 'Noor',
      course: 'Science 10',
      family: 'science',
      pronouns: THEY,
      comps: [comp('a', 3.5), comp('b', 3), comp('c', 2.5)],
      work: [],
      voice: {},
      confidence: [],
      record: { total: 6, handed: 6, late: 0, missing: 0 },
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
    },
    over,
  );
}
const byId = id => COMMENT_BANK.sentences.find(s => s.id === id);
const ids = xs => xs.map(c => c.id);

/* A strengths sentence in the shape of the generic frames the bank no
   longer carries (n15, cut in round three: the per-skill frames cover every
   skill); verify() reads it from a bank that holds it. */
const N15 = {
  id: 'n15',
  part: 'now',
  group: 'Overall',
  text: '{His} strongest work shows {he} can {strengths}.',
  needs: ['strengths'],
  claims: ['strength'],
};
describe('the "strongest" gate', () => {
  it('passes at 3 scored pieces and half a step over the next competency', () => {
    expect(ids(CommentBank.strongestOf([comp('a', 3.5), comp('b', 3)]))).toEqual(['a']);
  });
  it('fails at 2 pieces', () => {
    expect(CommentBank.strongestOf([comp('a', 3.5, 2), comp('b', 3)])).toEqual([]);
  });
  it('fails under half a step, and counts 3.3 over 2.8 as half a step', () => {
    expect(CommentBank.strongestOf([comp('a', 3.4), comp('b', 3)])).toEqual([]);
    expect(ids(CommentBank.strongestOf([comp('a', 3.3), comp('b', 2.8)]))).toEqual(['a']);
  });
  it('names two when they are close together and both half a step over the third', () => {
    expect(ids(CommentBank.strongestOf([comp('a', 3.6), comp('b', 3.5), comp('c', 3)]))).toEqual(['a', 'b']);
    expect(CommentBank.strongestOf([comp('a', 3.6), comp('b', 3.5), comp('c', 3.1)])).toEqual([]);
    expect(CommentBank.strongestOf([comp('a', 3.6), comp('b', 3.5, 2), comp('c', 3)])).toEqual([]);
  });
  it('needs a next competency: none with one, or with two that tie', () => {
    expect(CommentBank.strongestOf([comp('a', 4)])).toEqual([]);
    expect(CommentBank.strongestOf([comp('a', 3), comp('b', 3)])).toEqual([]);
  });
  it('compares with the next competency even when that one has few pieces', () => {
    expect(CommentBank.strongestOf([comp('a', 3.5), comp('b', 3.4, 1), comp('c', 2)])).toEqual([]);
  });
});

describe('below a gate, the claiming sentence is not eligible', () => {
  // The student feels strongest in b, a skill the work does not put on top.
  const selfB = {
    confidence: [
      { id: 'b', name: 'Skill b', c: 4 },
      { id: 'c', name: 'Skill c', c: 2 },
    ],
  };

  it('selection skips a strength claim below the gate, even when its slot has a value', () => {
    const f = facts({ comps: [comp('a', 3.4), comp('b', 3), comp('c', 2.5)] });
    const ctx = Object.assign(CommentBank.context(f, {}), { strengths: 'evaluate a method' });
    expect(CommentBank.fits(N15, ctx)).toBe(false);
    // On a skill past the gate, the same sentence fits.
    expect(CommentBank.fits(N15, CommentBank.context(facts({}), {}))).toBe(true);
  });

  it('gives no strengths slot below the gate, and the skill from the table above it', () => {
    expect(CommentBank.context(facts({ comps: [comp('a', 3.4), comp('b', 3)] }), {}).strengths).toBe('');
    expect(CommentBank.context(facts({ comps: [comp('a', 3.5, 2), comp('b', 3)] }), {}).strengths).toBe('');
    expect(CommentBank.context(facts({}), {}).strengths).toBe(skillA);
  });

  it('gives no rise below the "improved" gate', () => {
    const rising = scores => facts({ comps: [comp('a', 3, 0, pts(scores, 10)), comp('b', 3)] });
    expect(CommentBank.context(rising([2, 2.5, 3, 3]), {}).rise).toBe('Evaluating');
    expect(CommentBank.context(rising([1, 3, 3, 3.2]), {}).rise).toBe('');
    expect(CommentBank.context(rising([2, 2.5, 3]), {}).rise).toBe('');
  });

  it('no draft ever makes a strength or improved claim the facts do not pass', () => {
    const f = facts({
      ...selfB,
      comps: [comp('a', 3.4), comp('b', 3, 0, pts([1, 3, 3, 3.2], 10)), comp('c', 2.8)],
    });
    for (let seed = 1; seed <= 40; seed++) {
      const d = CommentBank.draft(CommentBank.context(f, {}), { seed, angleUses: {} });
      expect(d.replaced, 'seed ' + seed).toEqual([]);
      d.ids.forEach(id => {
        const s = byId(id);
        const claims = (s && s.claims) || [];
        // Every comment has a strength (Colin, Nov 4): below the strongest
        // gate it is the highest-marked skill (its own gate), or another
        // route that claims no strongest.
        if (claims.indexOf('strength') >= 0) expect(s.when && s.when.highestWord, id).toBeTruthy();
        expect(claims, id).not.toContain('improved');
      });
    }
  });
});
