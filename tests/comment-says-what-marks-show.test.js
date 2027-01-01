/**
 * A comment says only what the marks show (Colin, 2026-12-31). The best piece
 * is the highest percent wherever the class prints percents, and a sentence
 * that calls a skill a strength needs three scored pieces, as "strongest" does.
 */
import './setup.js';
import './helpers/page-names.js';
import { describe, expect, it } from 'vitest';
import { STRONGEST_PIECES } from '../shared/comment-bank/strengths.ts';

const THEY = { subj: 'they', obj: 'them', poss: 'their', refl: 'themselves' };
const day = n => '2026-10-' + String(n).padStart(2, '0');
const comp = (id, name, level, n, bankId = null) => ({
  id,
  name,
  bankId,
  scores: Array.from({ length: n }, (_, i) => ({ id: 'w' + i, d: day(i + 1), v: level, title: 'Task ' + i })),
  start: level,
  now: level,
  level,
  iCans: [],
});
const facts = over => ({
  cid: 'says',
  sid: 's1',
  name: 'Noor',
  first: 'Noor',
  course: 'Social Studies 10',
  family: 'socials',
  pronouns: THEY,
  pronounsOnFile: true,
  comps: [],
  work: [],
  voice: {},
  confidence: [],
  record: { total: 3, handed: 3, late: 0, missing: 0 },
  notHandedIn: { count: 0, titles: [], groups: [] },
  habits: {},
  overall: 3,
  standing: 'Proficient',
  letter: '',
  grade: { mode: 'both', pieces: [] },
  enrolled: '',
  classStart: '',
  termStart: '',
  classLines: { support: [], pick: null, closing: '', late: '' },
  ...over,
});

describe('the best piece', () => {
  const work = [
    { id: 'lab', title: 'Forces Lab', d: day(20), v: 3, pct: 82 },
    { id: 'quiz', title: 'Motion Quiz', d: day(10), v: 3, pct: 85 },
  ];
  // The lab is on the strongest competency, which used to put it first.
  const strong = {
    ...comp('c1', 'Evidence', 3.6, 3),
    scores: ['lab', 'x', 'y'].map(id => ({ id, d: day(1), v: 3.6 })),
  };
  const made = (mode, pieces = work) =>
    facts({ work: pieces, comps: [strong, comp('c2', 'Perspective', 2.5, 3)], grade: { mode, pieces: [] } });
  const first = f => CommentBank.bestOrderOf(f)[0].id;

  it('is the highest percent where the class prints percents', () => {
    expect(first(made('both'))).toBe('quiz');
    expect(first(made('letter'))).toBe('quiz');
  });
  it('is the one on the strongest competency only when the two print the same', () => {
    expect(first(made('proficiency'))).toBe('lab');
    expect(
      first(
        made(
          'both',
          work.map(w => ({ ...w, pct: w.id === 'lab' ? 84.6 : 85 })),
        ),
      ),
    ).toBe('lab');
  });
});

describe('a strength', () => {
  // The highest competency, at Proficient, on `n` pieces. Another ties it, so it is not the highest alone.
  const made = n =>
    facts({
      comps: [comp('c1', 'Evidence', 3.4, n, 'bc.ss10.cc.3'), comp('c2', 'Perspective', 3.4, n, 'bc.ss10.cc.6')].concat(
        comp('c3', 'Significance', 2, 3, 'bc.ss10.cc.2'),
      ),
    });
  const drafted = f => CommentBank.context(f, {})._extra.filter(s => s.claims[0] === 'setStrength' && !s.browse).length;

  it('is not drafted from fewer than three pieces, and is from three', () => {
    expect(STRONGEST_PIECES).toBe(3);
    expect([1, 2, 3].map(n => drafted(made(n)) > 0)).toEqual([false, false, true]);
  });
  it('is not claimed in other words from fewer than three ("does well in …")', () => {
    // The teacher's own competencies, which have no course set: named by their labels.
    const own = n =>
      facts({
        comps: [comp('c1', 'Evidence', 3.4, n), comp('c2', 'Perspective', 3.4, n), comp('c3', 'Significance', 2, 3)],
      });
    const said = n => {
      const { altSkill, altComp } = CommentBank.context(own(n), {});
      return !!(altSkill || altComp);
    };
    expect([1, 2, 3].map(said)).toEqual([false, false, true]);
  });
  it('can still be picked by the teacher under Browse from one piece', () => {
    const offered = CommentBank.context(made(1), {})._extra.filter(s => s.claims[0] === 'setStrength');
    expect(offered.length).toBeGreaterThan(0);
  });
});

describe('an IE comment about marks', () => {
  const ie = all =>
    facts({
      grade: {
        mode: 'letter',
        basis: 'ie',
        ieAllowed: true,
        letter: null,
        pct: null,
        marked: { mine: 0, all },
        pieces: [],
      },
    });
  const said = all => {
    const f = ie(all);
    const ctx = CommentBank.context(f, {});
    return COMMENT_BANK.sentences
      .filter(s => s.group === 'IE Problem' && s.generate !== false && CommentBank.fits(s, ctx))
      .map(s => CommentBank.fill(s, ctx));
  };
  it('never says "one assignments"', () => {
    expect(said(1).length).toBeGreaterThan(0);
    expect(said(1).join(' ')).not.toMatch(/\bone assignments\b/i);
    expect(said(1).join(' ')).toMatch(/One assignment has been marked/);
    expect(said(3).join(' ')).toMatch(/three assignments/);
    expect(said(3).join(' ')).not.toMatch(/One assignment has/);
  });
});
