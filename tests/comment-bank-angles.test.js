/**
 * Generate's angles and the Generate Comment button (plan PR 4). Before any
 * sentence is chosen, CommentBank.angle(facts) picks the story of the term,
 * which sets the steps, their order and which leads (the grade sentence
 * first). Ties break on the story used least in the class. draft() is what
 * the button calls: each press gives another version from the same facts,
 * keeps the sentences the teacher kept and the order they set, and every
 * draft is verified before the screen gets it.
 */
import './setup.js';
import { describe, expect, it } from 'vitest';

const THEY = { subj: 'they', obj: 'them', poss: 'their', refl: 'themselves' };

/* A scored piece on a day counted from Sep 1, 2026. */
function piece(day, pct) {
  const d = new Date(2026, 8, 1 + day);
  const iso =
    d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  return { id: 'p' + day, d: iso, pct };
}
const flat = (n, pct) => Array.from({ length: n }, (_, i) => piece(i * 7, pct));
const comp = (id, level, n) => ({
  id,
  name: 'Skill ' + id,
  scores: Array.from({ length: n }, (_, i) => ({ id: 'w' + i, v: level, d: piece(i * 7).d, title: 'Task ' + i })),
  start: level,
  now: level,
  level,
  iCans: [],
});

/* Facts with only what the stories and the draft read: a C+ class member
   with eight even pieces, nothing missing and no habits rated. */
function facts(over) {
  const g = Object.assign({ mode: 'letter', letter: 'C+', pct: 70, next: null, pieces: flat(8, 70) }, over.grade || {});
  return Object.assign(
    {
      name: 'Noor',
      first: 'Noor',
      course: 'History 12',
      family: 'socials',
      pronouns: THEY,
      comps: [comp('c1', 2.8, 4), comp('c2', 2.6, 4)],
      work: [],
      obs: [],
      voice: {},
      confidence: [],
      record: { total: 8, handed: 8, late: 0, missing: 0 },
      notHandedIn: { count: 0, titles: [], groups: [] },
      habits: {},
      overall: 2.7,
      standing: '',
      letter: '',
      levelText: () => '',
      enrolled: '2026-09-03',
      classStart: '2026-09-03',
      termStart: '2026-09-03',
    },
    over,
    { grade: g },
  );
}

/* A fixture built for each story. */
const FIXTURES = {
  ie: facts({ grade: { letter: 'IE', pct: 40 } }),
  thin: facts({ grade: { pieces: flat(2, 70) } }),
  newcomer: facts({ enrolled: '2026-10-05' }),
  hidden: facts({
    grade: { letter: 'C', pct: 62, pieces: flat(6, 88) },
    record: { total: 10, handed: 7, late: 0, missing: 3 },
    notHandedIn: { count: 3, titles: ['Lab 1', 'Lab 2', 'Lab 3'], groups: [] },
  }),
  climb: facts({ grade: { pieces: [60, 62, 64, 70, 78, 82].map((p, i) => piece(i * 8, p)) } }),
  slide: facts({ grade: { pieces: [82, 80, 76, 70, 62, 60].map((p, i) => piece(i * 8, p)) } }),
  split: facts({ comps: [comp('c1', 3.8, 3), comp('c2', 2.0, 3)] }),
  habits: facts({ grade: { letter: 'B', pct: 78, pieces: flat(8, 78) }, habits: { completes: 2, part: 1 } }),
  strength: facts({ grade: { letter: 'A', pct: 91, pieces: flat(8, 91) } }),
  building: facts({ grade: { letter: 'C', pct: 63, pieces: flat(8, 63) } }),
  steady: facts({}),
};

describe('angle', () => {
  Object.keys(FIXTURES).forEach(id => {
    it(`tells the ${id} story on a fixture built for it`, () => {
      const a = CommentBank.angle(FIXTURES[id], {});
      expect(a.id).toBe(id);
      expect(a.lead).toBe(a.order[0]);
    });
  });

  it('reads the habits the teacher picked over the stored ones', () => {
    const f = facts({ grade: { letter: 'B', pct: 78, pieces: flat(8, 78) } });
    expect(CommentBank.angle(f, {}).id).toBe('strength');
    expect(CommentBank.angle(f, { habits: { feedback: 2, devices: 1 } }).id).toBe('habits');
  });

  it('a climb passes the "improved" evidence gate: four pieces over four weeks, not resting on one low start', () => {
    const at = (pcts, gap) => facts({ grade: { pieces: pcts.map((p, i) => piece(i * gap, p)) } });
    expect(CommentBank.angle(at([60, 62, 64, 70, 78, 82], 4), {}).id).toBe('steady');
    expect(CommentBank.angle(at([70, 74, 78, 80], 9), {}).id).toBe('steady');
    expect(CommentBank.angle(at([70, 74, 78, 80], 10), {}).id).toBe('climb');
    expect(CommentBank.angle(at([70, 72, 76], 14), {}).id).toBe('steady');
    // The gain rests on the one low first score: no climb.
    expect(CommentBank.angle(at([40, 78, 80, 82], 10), {}).id).toBe('steady');
    // A slide is the same trend, down five points or more.
    expect(CommentBank.angle(at([76, 74, 72, 71], 10), {}).id).toBe('slide');
    expect(CommentBank.angle(at([76, 74, 72, 72], 10), {}).id).toBe('steady');
  });

  it('hidden needs the handed-in work at a B or better, by the BC letter bands', () => {
    const b = BC_LETTER_BANDS.find(x => x.label === 'B').min;
    const at = pct =>
      CommentBank.angle({ ...FIXTURES.hidden, grade: { ...FIXTURES.hidden.grade, pieces: flat(6, pct) } }, {});
    expect(at(b).id).toBe('hidden');
    expect(at(b - 0.5).id).not.toBe('hidden');
  });

  it('a split needs a skill past the "strongest" gate', () => {
    const at = comps => CommentBank.angle(facts({ comps }), {}).id;
    expect(at([comp('c1', 3.8, 3), comp('c2', 2.0, 3)])).toBe('split');
    expect(at([comp('c1', 3.8, 2), comp('c2', 2.0, 3)])).toBe('steady');
    // A full proficiency over the lowest, but no skill half a step clear of the next.
    expect(at([comp('c1', 3.8, 3), comp('c3', 3.6, 3), comp('c4', 3.4, 3), comp('c2', 2.0, 3)])).toBe('steady');
  });

  it('is new to the class only when joining two weeks after the class began, inside this term', () => {
    expect(CommentBank.angle(facts({ enrolled: '2026-09-10' }), {}).id).toBe('steady');
    // A class rostered after the term began: everyone joined together.
    const together = { enrolled: '2026-09-20', classStart: '2026-09-20', termStart: '2026-09-03' };
    expect(CommentBank.angle(facts(together), {}).id).toBe('steady');
    // No enrolment date on file: no story about it.
    expect(CommentBank.angle(facts({ enrolled: '' }), {}).id).toBe('steady');
  });

  it('breaks a tie on the story used least in the class, then the list order', () => {
    const both = facts({
      comps: [comp('c1', 3.8, 3), comp('c2', 2.0, 3)],
      grade: { pieces: [60, 62, 64, 70, 78, 82].map((p, i) => piece(i * 8, p)) },
    });
    expect(CommentBank.angle(both, {}).id).toBe('climb');
    expect(CommentBank.angle(both, {}, { uses: { climb: 3, split: 1 } }).id).toBe('split');
    // A lower tier always wins over a tie.
    expect(CommentBank.angle({ ...both, grade: { ...both.grade, letter: 'IE' } }, {}, { uses: { ie: 9 } }).id).toBe(
      'ie',
    );
  });

  it('counts this session’s drafts in the class for the tie, never the student’s own', () => {
    const both = s =>
      facts({
        cid: 'class-tie',
        sid: s,
        comps: [comp('c1', 3.8, 3), comp('c2', 2.0, 3)],
        grade: { pieces: [60, 62, 64, 70, 78, 82].map((p, i) => piece(i * 8, p)) },
      });
    const first = CommentBank.draft(CommentBank.context(both('s1'), {}), { seed: 1 });
    expect(first.angle).toBe('climb');
    // Again for the same student: the same story.
    expect(CommentBank.draft(CommentBank.context(both('s1'), {}), { seed: 2 }).angle).toBe('climb');
    // A classmate with the same tie gets the story told less.
    expect(CommentBank.draft(CommentBank.context(both('s2'), {}), { seed: 1 }).angle).toBe('split');
  });
});

describe('the angle shapes the draft', () => {
  Object.keys(FIXTURES).forEach(id => {
    it(`the ${id} draft: grade first, then the story's steps in its order, all verified`, () => {
      const f = FIXTURES[id];
      const d = CommentBank.draft(CommentBank.context(f, {}), { seed: 3, angleUses: {} });
      expect(d.angle).toBe(id);
      const seq = ['grade'].concat(CommentBank.angle(f, {}).order);
      const steps = d.sentences.map(s => s.step);
      if (CommentBank.gradeOf(f)) expect(steps[0]).toBe('grade');
      steps.forEach((k, i) => {
        expect(seq, k).toContain(k);
        if (i) expect(seq.indexOf(k)).toBeGreaterThan(seq.indexOf(steps[i - 1]));
      });
      expect(d.replaced).toEqual([]);
      expect(CommentBank.verify(d, f, {}).text).toBe(d.text);
    });
  });
});
