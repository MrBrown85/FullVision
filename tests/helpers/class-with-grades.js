/**
 * Classes fast-check makes up, for the tests that hold a new page to today's grades: every grading style, scoring and
 * calculation, groups, drafts, work Missing, Excused and Late, own totals, levels set by hand, categories worth nothing,
 * two courses, withdrawn students and terms. `seedClass` puts one in memory under a class id not used before.
 */
import * as fc from 'fast-check';
import { expect } from 'vitest';

const MOST = 6;
const TAGS = ['T1', 'T2', 'T3'];
const each = arbitrary => fc.array(arbitrary, { minLength: MOST, maxLength: MOST });

const mark = fc.record({
  level: fc.option(fc.integer({ min: 1, max: 4 })),
  mod: fc.constantFrom(-1, 0, 1),
  ownTotal: fc.constantFrom(null, null, 16), // of the piece's 20
  part: fc.option(fc.double({ min: 0, max: 1, noNaN: true })),
  status: fc.constantFrom(null, null, null, 'NS', 'EXC', 'LATE'),
});
const piece = fc.record({
  kind: fc.constantFrom('proficiency', 'proficiency', 'points', 'points', 'complete', 'rubric', 'quiz'),
  isPair: fc.boolean(),
  tagIds: fc.subarray(TAGS),
  isDraft: fc.constantFrom(false, false, false, true),
  category: fc.nat(2), // 0 is worth nothing, 2 is none
  date: fc.constantFrom('', '2026-10-01', '2026-12-01', '2027-03-01'),
  marks: each(mark),
});

/** Term dates: under way ends long after today; over ended before it. */
export const TERMS = {
  none: [],
  'under way': [
    ['Term 1', '2026-09-08', '2026-11-15'],
    ['Term 2', '2026-11-16', '2099-06-30'],
  ],
  over: [
    ['Term 1', '2026-09-08', '2026-10-15'],
    ['Term 2', '2026-10-16', '2026-11-30'],
  ],
  'Semester 2': [
    ['Term 3', '2026-11-16', '2027-04-15', 3],
    ['Term 4', '2027-04-16', '2027-06-30', 4],
  ],
};
export const termsOf = rows =>
  rows.map(([label, starts_on, ends_on, number], i) => ({ ordinal: number ?? i + 1, label, starts_on, ends_on }));

/** Counts As, set by the teacher: a grade of 40% reads as Developing, not Emerging. */
const SCALE = {
  boundaries: [90, 70, 40, 0].map((min, i) => ({ min, proficiency: 4 - i })),
  percents: { 4: 95, 3: 80, 2: 60, 1: 40 },
  labels: null,
};

export const madeUpClass = fc.record({
  gradingSystem: fc.constantFrom('proficiency', 'letter', 'both'),
  gradeLevel: fc.constantFrom('', '8', '9', '10', '11-12'),
  roundPercent: fc.constantFrom(undefined, undefined, true, false),
  calcMethod: fc.constantFrom('average', 'median', 'mostRecent', 'highest', 'mode', 'decayingAvg'),
  size: fc.constantFrom(0, 1, MOST, MOST, MOST),
  withdrawn: fc.boolean(),
  overrides: each(fc.constantFrom(null, null, null, 1, 3)),
  bases: each(fc.constantFrom(null, null, null, 'ie')),
  courses: fc.constantFrom('one', 'two', 'two, equally'),
  folder: fc.constantFrom('none', 'as one', 'apart'),
  terms: fc.constantFrom(...Object.keys(TERMS)),
  termInView: fc.constantFrom(null, null, 1, 2, 3, 4),
  scale: fc.constantFrom(null, null, SCALE),
  returns: fc.constantFrom('page off', 'held', 'returned', 'some of each'),
  timezone: fc.constantFrom('America/Vancouver', 'America/Vancouver', 'Pacific/Kiritimati', 'Pacific/Pago_Pago'),
  pieces: fc.array(piece, { maxLength: 6 }),
});

/** A student's scores on one piece, on each thing it is scored by. A pair shares the first one's level. */
export function scoresOn({ kind, tagIds, isPair, date, marks }, i, s) {
  const { level, mod, part, ownTotal } = marks[isPair && s === 1 ? 0 : s];
  const isPoints = kind === 'points' || kind === 'quiz'; // a quiz's student with none has answers waiting
  const isLevel = kind === 'proficiency' || kind === 'rubric';
  const points = part === null ? null : Math.round(part * (ownTotal ?? 20) * 4) / 4;
  const score = isLevel ? level : isPoints ? points : part === null ? null : Number(part >= 0.5);
  if (score === null) return [];
  const keys = kind === 'rubric' ? TAGS.map(id => 'C' + id) : tagIds.length ? tagIds : [UNLINKED_TAG_ID];
  return keys.map(tagId => ({
    assessmentId: 'a' + i,
    tagId,
    score,
    mod: isLevel ? normalizeScoreMod(score, mod) : 0,
    ...(isPoints && ownTotal && { outOf: ownTotal }),
    date: date || '2026-10-01',
    type: 'summative',
    note: '',
  }));
}

function seedSettings(cid, made) {
  const { gradingSystem, gradeLevel, calcMethod, courses, folder, terms, roundPercent, scale, returns, timezone } =
    made;
  COURSES[cid] = { id: cid, name: 'Science', gradingSystem, gradeLevel, calcMethod, timezone };
  _cache.learningMaps[cid] = {
    _customized: true,
    subjects: [
      { id: 'SCI', name: 'Science' },
      { id: 'SOC', name: 'Socials' },
    ],
    competencyGroups: [{ id: 'g1', name: 'Folder', sortOrder: 0 }],
    sections: TAGS.map((id, i) => ({
      id: 'sec' + id,
      subject: i && courses !== 'one' ? 'SOC' : 'SCI',
      name: 'Group ' + id,
      tags: [{ id, code: id, label: id }],
      ...(i < 2 && folder !== 'none' && { groupId: 'g1' }),
    })),
  };
  _cache.categories[cid] = [0, 60].map((weight, i) => ({ id: 'c' + i, name: 'Cat ' + i, weight, displayOrder: i }));
  _cache.courseConfigs[cid] = {
    calcMethod,
    coursesCountEqually: courses === 'two, equally',
    foldersCountAsOne: folder === 'as one',
    reportingTerms: termsOf(TERMS[terms]),
    ...(roundPercent !== undefined && { roundPercent }),
    ...(scale && { gradingScale: scale }),
    ...(returns !== 'page off' && { student_page_enabled: true, return_grades: 'on_return' }),
  };
  const criteria = TAGS.map((id, i) => ({ id: 'C' + id, name: id, competencyId: id, tagIds: [id], displayOrder: i }));
  _cache.rubrics[cid] = [{ id: 'R1', name: 'Lab', criteria }];
}

export function seedClass(cid, made) {
  seedSettings(cid, made);
  const ids = Array.from({ length: made.size }, (_, i) => 's' + i);
  _cache.students[cid] = ids.map((id, i) => ({ id, firstName: 'Ana ' + i, lastName: 'O’Brien', designations: [] }));
  _cache.assessments[cid] = made.pieces.map(({ kind, tagIds, isDraft, isPair, category, date }, i) => ({
    id: 'a' + i,
    title: 'Work ' + i,
    date,
    scoreMode: { rubric: 'proficiency', quiz: 'points' }[kind] ?? kind,
    ...(kind === 'quiz' && { quizDroppedPoints: 4 }), // a question dropped for everyone
    maxPoints: kind === 'complete' ? 1 : 20,
    tagIds: kind === 'rubric' ? TAGS : tagIds,
    ...(kind === 'rubric' && { rubricId: 'R1' }),
    ...(isPair && { collaboration: 'pair', pairs: [['s0', 's1']] }),
    isDraft,
    categoryId: category < 2 ? 'c' + category : null,
  }));
  for (const kind of ['statuses', 'scores', 'overrides', 'termRatings']) _cache[kind][cid] = {};
  ids.forEach((id, s) => {
    made.pieces.forEach(({ marks }, i) => {
      if (marks[s].status) _cache.statuses[cid][`${id}:a${i}`] = marks[s].status;
    });
    _cache.scores[cid][id] = made.pieces.flatMap((each, i) => scoresOn(each, i, s));
    if (made.overrides[s]) _cache.overrides[cid][id] = { secT1: { level: made.overrides[s], reason: 'Seen' } };
    if (made.bases[s]) _cache.termRatings[cid][id] = { 'term-1': { reportingBasis: made.bases[s] } };
  });
  // Held from students or returned to them: the teacher's own grade counts both.
  const isHeld = s => made.returns === 'held' || (made.returns === 'some of each' && s % 2 === 0);
  const row = s => (isHeld(s) ? { is_draft: true } : { is_draft: false, returned_at: '2026-12-01T00:00:00Z' });
  _cache.gradeReturns[cid] =
    made.returns === 'page off'
      ? {}
      : Object.fromEntries(made.pieces.map((_, i) => ['a' + i, Object.fromEntries(ids.map((id, s) => [id, row(s)]))]));
  setActiveTerm(cid, made.termInView);
  clearProfCache();
  if (made.withdrawn && made.size > 2) withdrawStudent(cid, 's2');
}

/** Every grade as the page shows it, for the year so far and on each report: { 'term student': text }. */
export function gradesShown(cid) {
  const terms = [null, ...getReportingTerms(cid).map(term => term.ordinal)];
  const all = {};
  for (const term of terms)
    readAsOfTerm(cid, term, () => {
      for (const { id } of getStudents(cid))
        all[`${term} ${id}`] = studentGradeSummary(cid, id, viewedReportTerm(cid)).text;
    });
  return all;
}

/** The grades that differ between the two, as `gradeMoves` answers them. */
export const differing = (before, after) =>
  Object.keys(before)
    .filter(key => key in after && before[key] !== after[key])
    .map(key => [key, before[key], after[key]])
    .sort();
export const asked = moves => moves.map(({ term, studentId, from, to }) => [`${term} ${studentId}`, from, to]).sort();

let classes = 0;
/** What the page would say, then today's save, and what it did: the two must name the same grades. */
export async function askThenSave(made, ask, save) {
  const cid = 'moves' + classes++; // a new class each time: nothing kept from the last one
  seedClass(cid, made);
  const [before, stored, inView] = [
    gradesShown(cid),
    JSON.stringify([COURSES[cid], getCourseConfig(cid)]),
    getActiveTerm(cid),
  ];
  const moves = await ask(cid);
  expect(JSON.stringify([COURSES[cid], getCourseConfig(cid)]), 'asking saves nothing').toBe(stored);
  expect(getActiveTerm(cid)).toEqual(inView);
  expect(gradesShown(cid), 'asking leaves every grade as it was').toEqual(before);
  await save(cid);
  const did = differing(before, gradesShown(cid));
  expect(asked(moves)).toEqual(did);
  return { cid, moves };
}
