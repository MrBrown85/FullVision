/**
 * What the new Grader says of a grade, and of what a piece counts as, is a copy (data-api/grading.ts) of today's:
 * graderGrade (teacher/held-score.ts) and _countsAsText (teacher/assign-form-helpers.ts). This holds the copies to them,
 * word for word, in every grading style, until both read one function.
 */
import './setup.js';
import { describe, expect, it } from 'vitest';
import { readCountsAs, readGiven } from '../data-api/grading.ts';
import { AssignFormHelpers } from '../teacher/assign-form-helpers.ts';
import { graderGrade } from '../teacher/held-score.ts';

const criterion = n => ({ id: `C${n}`, name: `Row ${n}`, competencyId: `T${n}`, tagIds: [`T${n}`], displayOrder: n });
const RUBRICS = [
  { id: 'one', name: 'One Row', criteria: [criterion(1)] },
  { id: 'two', name: 'Two Rows', criteria: [{ ...criterion(1), weight: 3 }, criterion(2)] },
];
const CATEGORIES = [
  { id: 'labs', name: 'Labs', weight: 40 },
  { id: 'tests', name: 'Tests', weight: 60, calcMode: 'percent' },
  { id: 'practice', name: 'Practice', weight: 0 },
];
const WORK = [
  { scoreMode: 'proficiency', tagIds: ['T1', 'T2'] },
  { scoreMode: 'proficiency', tagIds: [] },
  { scoreMode: 'proficiency', tagIds: ['T1'], rubricId: 'one' },
  { scoreMode: 'proficiency', tagIds: ['T1', 'T2'], rubricId: 'two' },
  { scoreMode: 'proficiency', tagIds: ['T1'], rubricId: 'gone' },
  ...[undefined, 1, 10, 33.5].map(maxPoints => ({ scoreMode: 'points', maxPoints, tagIds: [] })),
  { scoreMode: 'complete', maxPoints: 1, tagIds: [] },
  { scoreMode: 'dibels', evidenceType: 'dibels', tagIds: [] },
];
const FACTORS = [undefined, 0, 0.5, 1, 1.25, 2];

/** What one student is given: a level on the first row, and one on the second, or points. */
const LEVELS = [1, 2, 3, 4].flatMap(score => [-1, 0, 1].map(mod => ({ score, mod })));
const POINTS = [0, 0.5, 1, 7.25, 10, 40].flatMap(score => [{ score }, { score, outOf: 8 }]);
const GIVEN = {
  proficiency: [
    [],
    ...LEVELS.flatMap(first => [[first], [first, { score: 1, mod: 0 }], [first, { score: 4, mod: -1 }]]),
  ],
  points: [[], ...POINTS.map(score => [score])],
  complete: [[], [{ score: 0 }], [{ score: 1 }]],
  dibels: [[]],
};
const STATUSES = [null, 'NS', 'EXC', 'LATE'];

function open(cid, gradingSystem, categories) {
  COURSES[cid] = { id: cid, name: 'Science 10', gradingSystem };
  _cache.rubrics[cid] = RUBRICS;
  _cache.categories[cid] = categories;
  _cache.statuses[cid] = {};
  _cache.courseConfigs[cid] = {};
  _cache.assessments[cid] = [...(categories.length ? categories.map(({ id }) => id) : []), null].flatMap(categoryId =>
    FACTORS.flatMap(weight =>
      WORK.map(work => ({ ...work, weight, categoryId, type: 'summative', date: '2026-10-01' })),
    ),
  );
  _cache.assessments[cid].forEach((piece, i) => Object.assign(piece, { id: `a${i}`, title: `Work ${i}` }));
  const cases = WORK.flatMap((work, i) =>
    GIVEN[work.scoreMode].flatMap(given => STATUSES.map(status => ({ aid: `a${i}`, work, given, status }))),
  ).map((each, i) => ({ ...each, sid: `s${i}` }));
  _cache.students[cid] = cases.map(({ sid }) => ({ id: sid, firstName: sid, lastName: 'Made' }));
  _cache.scores[cid] = Object.fromEntries(
    cases.map(({ sid, aid, work, given }) => {
      const rows = work.rubricId && work.rubricId !== 'gone' ? ['C1', 'C2'] : work.tagIds;
      return [
        sid,
        given.flatMap((score, row) =>
          row && !rows[row]
            ? []
            : [{ assessmentId: aid, tagId: rows[row] ?? UNLINKED_TAG_ID, date: '2026-10-01', ...score }],
        ),
      ];
    }),
  );
  for (const { sid, aid, status } of cases) if (status) _cache.statuses[cid][`${sid}:${aid}`] = status;
  return cases;
}

const TONES = { level: ({ level }) => `l${level}`, points: () => 'ink' };
/** The new Grader's words, as today's says them: a status goes before the score kept under it. */
function said(given, status) {
  const word = { NS: 'Missing', EXC: 'Excused' }[status];
  if (word) return { text: given ? `${word} · ${given.words}` : word, tone: status === 'NS' ? 'l1' : 'muted' };
  return given
    ? { text: given.words, tone: (TONES[given.kind] ?? TONES.level)(given) }
    : { text: 'Not Graded', tone: 'muted' };
}

describe.each(['proficiency', 'letter', 'both'])('in a %s class', style => {
  it('a grade is in today’s words, with today’s colour', () => {
    const cid = `given-${style}`;
    const words = open(cid, style, CATEGORIES).map(({ sid, aid, status }) => {
      const given = readGiven(cid, sid, aid);
      const piece = _cache.assessments[cid].find(({ id }) => id === aid);
      expect(said(given, status), `${sid} ${aid}`).toEqual(graderGrade(cid, piece, sid));
      return given?.words;
    });
    expect(new Set(words).size).toBeGreaterThan(40);
  });

  it.each([
    ['with categories', CATEGORIES],
    ['with none', []],
  ])('what a piece counts as is in today’s words, %s', (_, categories) => {
    const cid = `counts-${style}-${categories.length}`;
    open(cid, style, categories);
    const words = _cache.assessments[cid].map(piece => {
      expect(readCountsAs(cid, piece.id), piece.id).toBe(AssignFormHelpers._countsAsText(cid, piece));
      return readCountsAs(cid, piece.id);
    });
    // A Proficiency class has no course %, so nothing is said.
    if (style === 'proficiency') expect(new Set(words)).toEqual(new Set(['']));
    else expect(new Set(words).size).toBeGreaterThan(15);
  });
});
