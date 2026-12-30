/**
 * Made-up classes for tests/new-grades-same-as-today.test.js, each told two ways: as today's grade code reads a class
 * (shared/calc.ts) and as the new one does (layer/grades/). The same seed gives the same classes.
 */
import { clearClass, seedClass } from './pin-save-paths.js';
import { scaleFrom } from '../../layer/grades/scale.ts';

export const TODAY = '2026-12-15';
export const CID = 'odd';
export const STUDENTS = ['s1', 's2', 's3'];
const TERMS = [
  { number: 1, starts: '2026-09-02', ends: '2026-11-27' },
  { number: 2, starts: '2026-11-30', ends: '2027-01-29' },
];
const DAYS = [
  '',
  '2026-10-01',
  '2026-10-15',
  '2026-10-15',
  '2026-11-27',
  '2026-11-28',
  '2026-11-30',
  '2026-12-10',
  '2027-01-10',
];
const BC = { 4: 100, '4-': 92, '3+': 86, 3: 80, '3-': 73, '2+': 67, 2: 63, '2-': 55, '1+': 50, 1: 45 };
const PERCENTS = [{ 4: 100, 3: 75, 2: 50, 1: 25 }, BC, { 4: 98, 3: 82, 2: 65, 1: 48 }];
const STARTS = [
  [86, 73, 50, 0],
  [90, 58, 40, 0],
];
const WEIGHTS = [
  [60, 40],
  [100, 0],
  [50, 30, 20],
  [70, 30, 0],
];
const METHODS = ['average', 'average', 'mostRecent', 'highest', 'median', 'mode', 'decayingAvg'];

export function dice(seed) {
  let state = seed;
  const below = n => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return Math.floor((state / 4294967296) * n);
  };
  return { below, of: list => list[below(list.length)], chance: percent => below(100) < percent };
}

const some = (d, ids, n) => [...new Set(Array.from({ length: n }, () => d.of(ids)))];

function pieceOf(d, i, categories, competencies, most) {
  const scoring = d.of(['levels', 'levels', 'levels', 'points', 'points', 'complete', 'reading']);
  const whole = d.chance(25) ? some(d, competencies, 1) : [];
  const row = k => ({
    key: `a${i}r${k}`,
    weight: d.of([1, 1, 1, 2, 0.5, 0]),
    points: d.of([
      [1, 2, 3, 4],
      [1, 2, 3, 4],
      [1, 2, 3, 4],
      [2, 5, 8, 10],
      [5, 6, 7, 8],
      [0, 0, 0, 0],
    ]),
    competencies: some(d, competencies, d.below(3)).filter(id => !whole.includes(id)),
  });
  const rows = scoring === 'levels' && d.chance(50) ? Array.from({ length: 1 + d.below(4) }, (_, k) => row(k)) : null;
  const outOf = scoring === 'complete' ? 1 : d.of([10, 20, 25, 43, 7]);
  return {
    id: `a${i}`,
    made: 1000 * (1 + ((i * 7) % 5)),
    date: d.of(DAYS),
    isDraft: d.chance(6),
    scoring,
    dropped: scoring === 'points' && d.chance(15) ? 2 : 0,
    outOf,
    factor: d.of([1, 1, 1, 0.5, 2, 2.3, 4, 0.1]),
    category: categories.length && d.chance(85) ? d.of(categories).id : null,
    competencies: some(d, competencies, d.below(most)),
    rubric: rows && { rows, competencies: whole },
  };
}

const levelPart = (d, about) => ({
  part: 'level',
  ...about,
  put: { level: 1 + d.below(4), sign: d.of([0, 0, 1, -1]) },
});

/** 36.98 of 43 is 86% on paper, where Extending starts, and a hair under it to a computer. */
const pointsOn = (d, outOf) => (outOf === 43 && d.chance(15) ? 36.98 : d.below(outOf * 24) / 20);

/** Levels under the piece's own keys, and now and then under one it isn't about any more. */
function partsOf(d, piece, competencies) {
  if (piece.scoring === 'complete') {
    // Scored in points, before the work was changed to Complete/Incomplete. (Under 1 point, and with a total of their own,
    // today's app shows Complete and counts less than all of it.)
    const old = d.chance(30) && { points: d.of([0, 1, 65]), outOf: null };
    return d.chance(85) ? [{ part: 'score', put: old || { complete: d.chance(60) } }] : [];
  }
  if (piece.scoring === 'points') {
    const own = d.chance(12) ? piece.outOf - piece.dropped - 1 : null;
    return d.chance(88) ? [{ part: 'score', put: { points: pointsOn(d, piece.outOf), outOf: own } }] : [];
  }
  if (piece.scoring === 'reading') {
    const periods = ['start', 'middle', 'end'].filter(() => d.chance(60));
    const words = () => [100 + d.below(70), d.chance(70) ? d.below(20) : null, null, null];
    return periods.map(period => ({ part: 'reading', period, put: words() }));
  }
  const rows = piece.rubric ? piece.rubric.rows.map(({ key }) => ({ criterion: key })) : [];
  const ids = piece.rubric || !piece.competencies.length ? [] : piece.competencies.map(competency => ({ competency }));
  const whole = !rows.length && !ids.length ? [{}] : [];
  // A row's competency has no level of its own: work given a rubric has them carried onto its rows when it is saved.
  const fed = (piece.rubric?.rows ?? []).flatMap(row => row.competencies);
  const old = d.chance(12) ? [d.of([{}, { competency: d.of(competencies) }, { criterion: 'gone' }])] : [];
  const about = [...rows, ...ids, ...whole].filter(() => d.chance(82));
  const byKey = new Map(
    [...about, ...old.filter(({ competency }) => !fed.includes(competency))].map(each => [
      JSON.stringify(each),
      levelPart(d, each),
    ]),
  );
  return [...byKey.values()];
}

const kept = parts =>
  Object.fromEntries(
    parts.map(each => [`${each.part}/${each.criterion ?? each.competency ?? each.period ?? ''}`, each]),
  );

function markOf(d, piece, competencies) {
  const status = d.chance(24) ? d.of(['missing', 'excused', 'late']) : null;
  return {
    parts: kept([...partsOf(d, piece, competencies), ...(status ? [{ part: 'status', put: status }] : [])]),
    returned: d.chance(60) ? { given: partsOf(d, piece, competencies) } : {},
    ...(!piece.date && d.chance(70) && { firstDay: d.of(DAYS.slice(1)) }),
  };
}

/** The class as the new grade code is told of it, with what each student has. `most`: one more than a piece can be about. */
export function oddClass(d, most = 3) {
  const categories = d.chance(40)
    ? []
    : d.of(WEIGHTS).map((weight, i) => ({ id: `k${i}`, weight, counting: d.of(['points', 'percent']) }));
  const competencies = Array.from({ length: 1 + d.below(5) }, (_, i) => ({
    id: `t${i}`,
    folder: d.of([null, null, 'f1', 'f2']),
    course: d.of(['c1', 'c1', 'c2']),
  }));
  const ids = competencies.map(({ id }) => id);
  const pieces = Array.from({ length: 1 + d.below(9) }, (_, i) => pieceOf(d, i, categories, ids, most));
  const [starts, percents] = [d.of(STARTS), d.of(PERCENTS)];
  const boundaries = starts.map((min, i) => ({ min, proficiency: 4 - i }));
  const marks = {};
  const set = {};
  for (const student of STUDENTS) {
    for (const piece of pieces) marks[`${student}/${piece.id}`] = markOf(d, piece, ids);
    for (const id of ids)
      if (d.chance(8)) set[`${student}/${id}`] = { level: 1 + d.below(4), day: d.of(['', '2026-10-20', '2026-12-10']) };
  }
  return {
    pieces,
    marks,
    set,
    scale: { boundaries, percents },
    settings: {
      style: d.of(['proficiency', 'letter', 'both']),
      method: d.of(METHODS),
      decay: d.of([0.65, 0.4, 0.8]),
      recentLimit: d.of([null, null, null, 2, 3]),
      typeWeights: d.of([
        { summative: 1, formative: 0 },
        { summative: 1, formative: 0 },
        { summative: 0.8, formative: 0.2 },
      ]),
      foldersAsOne: d.chance(70),
      coursesEqual: d.chance(25),
      isWholePercent: d.chance(50),
      terms: TERMS,
      today: TODAY,
      categories,
      folders: [
        { id: 'f1', isOne: true },
        { id: 'f2', isOne: d.chance(60) },
      ],
      competencies,
    },
  };
}

export const asNew = ({ settings, pieces, scale, marks, set }) => ({
  of: {
    ...settings,
    scale: scaleFrom(scale),
    work: [...pieces]
      .sort((one, other) => one.made - other.made || one.id.localeCompare(other.id))
      .map(piece => ({ ...piece, outOf: piece.outOf - piece.dropped })),
  },
  kept: {
    mark: (student, work) => marks[`${student}/${work}`],
    setLevel: (student, competency) => set[`${student}/${competency}`] ?? null,
  },
});

const TODAYS_MODE = { levels: 'proficiency', points: 'points', complete: 'complete', reading: 'dibels' };

function todaysPiece(piece) {
  const { id, date, scoring, outOf, dropped, factor, category, competencies, isDraft, made, rubric } = piece;
  return {
    ...{ id, title: id, date, weight: factor, isDraft, tagIds: competencies, categoryId: category },
    ...{ scoreMode: TODAYS_MODE[scoring], created_at: new Date(made).toISOString(), type: 'summative' },
    ...(scoring !== 'levels' && { maxPoints: outOf }),
    ...(dropped && { quizDroppedPoints: dropped }),
    ...(rubric && { rubricId: `r-${id}` }),
  };
}

const todaysRubric = ({ id, rubric: { rows, competencies } }) => ({
  id: `r-${id}`,
  name: id,
  tagIds: competencies,
  criteria: rows.map(row => ({
    ...{ id: row.key, name: row.key, tagIds: row.competencies, weight: row.weight },
    levelValues: Object.fromEntries(row.points.map((worth, at) => [at + 1, worth])),
  })),
});

const TODAYS_STATUS = { missing: 'NS', excused: 'EXC', late: 'LATE' };

/** A score is kept under each competency the work is about, and a level under its own row. */
function todaysEntries(piece, mark, which) {
  const entry = (tagId, score, more) => ({
    ...{ assessmentId: piece.id, tagId, score, date: piece.date || mark.firstDay || TODAY },
    ...more,
  });
  const parts = which === 'all' ? Object.values(mark.parts) : (mark.returned.given ?? []);
  return parts.flatMap(({ part, put, criterion, competency }) => {
    if (part === 'level') return [entry(criterion ?? competency ?? 'overall', put.level, { mod: put.sign })];
    if (part !== 'score') return [];
    const ids = piece.competencies.length ? piece.competencies : ['overall'];
    return ids.map(id => entry(id, put.points ?? Number(put.complete), put.outOf ? { outOf: put.outOf } : {}));
  });
}

function todaysMarks(pieces, marks, which) {
  const [scores, statuses] = [{}, {}];
  for (const [key, mark] of Object.entries(marks)) {
    const [student, id] = key.split('/');
    const piece = pieces.find(each => each.id === id);
    (scores[student] ??= []).push(...todaysEntries(piece, mark, which));
    const status = mark.parts['status/']?.put;
    if (status) statuses[`${student}:${id}`] = TODAYS_STATUS[status];
  }
  return { scores, statuses };
}

/** Puts today's grade code on the class. `which`: every score, or only those returned. */
export function loadToday({ settings: s, pieces, scale, marks, set }, which) {
  const overrides = {};
  for (const [key, { level, day }] of Object.entries(set)) {
    const [student, id] = key.split('/');
    (overrides[student] ??= {})[id] = { level, reason: 'x', date: day };
  }
  const { scores, statuses } = todaysMarks(pieces, marks, which);
  window.getReturnedScores = () => todaysMarks(pieces, marks, 'returned').scores;
  clearClass(CID);
  seedClass(CID, {
    students: STUDENTS.map(id => ({ id, firstName: id, lastName: 'L' })),
    assessments: pieces.map(todaysPiece),
    ...{ scores, statuses, overrides, termRatings: {} },
    rubrics: pieces.filter(({ rubric }) => rubric).map(todaysRubric),
    categories: s.categories.map(({ id, weight, counting }) => ({ id, name: id, weight, calcMode: counting })),
    learningMaps: {
      subjects: ['c1', 'c2'].map(id => ({ id, name: id })),
      competencyGroups: s.folders.map(({ id, isOne }) => ({ id, name: id, countsAsOne: isOne })),
      sections: s.competencies.map(({ id, folder, course }) => ({
        ...{ id, name: id, subject: course, groupId: folder },
        tags: [{ id, label: id }],
      })),
    },
    courseConfigs: {
      ...{ calcMethod: s.method, decayWeight: s.decay, recentScoreLimit: s.recentLimit, gradingScale: scale },
      ...{ foldersCountAsOne: s.foldersAsOne, coursesCountEqually: s.coursesEqual, roundPercent: s.isWholePercent },
      categoryWeights: s.typeWeights,
      reportingTerms: s.terms.map(({ number, starts, ends }) => ({
        ...{ ordinal: number, label: `Report ${number}`, starts_on: starts, ends_on: ends },
      })),
    },
  });
  const [when, fields] = [
    { start: 'boy', middle: 'moy', end: 'eoy' },
    ['orfWrc', 'orfErrors', 'mazeCorrect', 'mazeIncorrect'],
  ];
  const readings = {};
  for (const [key, { parts }] of Object.entries(marks)) {
    const cell = Object.values(parts).filter(({ part }) => part === 'reading');
    readings[key.replace('/', ':')] = Object.fromEntries(
      cell.map(({ period, put }) => [when[period], Object.fromEntries(put.map((n, i) => [fields[i], n]))]),
    );
  }
  _cache.dibels[CID] = readings;
  COURSES[CID] = { id: CID, name: 'Odd', gradingSystem: s.style, gradeLevel: '9' };
  clearProfCache();
}
