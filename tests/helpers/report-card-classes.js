/** Made-up classes and choices for tests/report-card-same-as-today.test.js. A class is made whole from its number, so one that
 * fails can be made again: every grading style, term set-up and way of working out a grade, and each thing that can be odd
 * about a class, its people or their work. */
import { firstReportChoices } from '../../features/print-reports/model/choices.ts';

/** The same numbers every run. */
export function chance(seed) {
  let at = (seed * 48271 ** 2) % 2147483647;
  const next = () => (at = (at * 48271) % 2147483647) / 2147483647;
  const pick = list => list[Math.floor(next() * list.length)];
  return { next, pick, some: (list, share) => list.filter(() => next() < share) };
}

const schoolTerms = () => REPORTING_TERM_PRESETS.schools.find(({ id }) => id === 'earlmarriott').terms;
const TERMS = {
  none: () => [],
  own: () => [
    { ordinal: 1, label: 'Fall', starts_on: '2026-09-08', ends_on: '2026-11-27' },
    { ordinal: 2, label: 'Term 2', starts_on: '2026-11-30', ends_on: '2027-02-26' },
    { ordinal: 3, label: 'Term 3', starts_on: '2027-03-01', ends_on: '2027-06-24' },
  ],
  school: () =>
    schoolTerms().map(({ label, starts_on, ends_on }, i) => ({ ordinal: i + 1, label, starts_on, ends_on })),
};
export const STYLES = ['proficiency', 'letter', 'both'];
export const METHODS = ['average', 'median', 'mostRecent', 'highest', 'mode', 'decayingAvg'];
/** In the first term, the second, the third and after the year; and none. The last day of a term counts in it. */
const DAYS = ['2026-09-20', '2026-10-15', '2026-11-27', '2026-12-10', '2027-01-20', '2027-04-02', '2027-07-01', ''];
const SECTIONS = ['s1', 's2', 's3', 's4', 's5', 's6'];
const criterion = (tag, i) => ({ id: `C${i}`, name: tag, competencyId: tag, tagIds: [tag], displayOrder: i });
const RUBRIC = { id: 'R1', name: 'Lab', criteria: ['t1', 't4'].map(criterion) };

/** What a class is, by its number. `made` sets any of it. */
export const kindOf = (seed, made = {}) => ({
  style: STYLES[seed % 3],
  terms: Object.keys(TERMS)[Math.floor(seed / 3) % 3],
  method: METHODS[Math.floor(seed / 2) % 6],
  /** Its students see a grade when it is returned to them: `both` kinds of draft, or one of them. */
  drafts: seed % 5 === 0 ? 'both' : null,
  size: { 7: 0, 8: 1 }[seed % 20] ?? 3,
  /** Two courses taught as one class, whose courses count equally in half of them. */
  courses: { 1: 'by competency', 3: 'equally' }[seed % 8] ?? null,
  hasWithdrawn: seed % 7 === 0,
  hasCategories: seed % 10 !== 3,
  hasQuiz: seed % 6 === 1,
  /** One student has handed in nothing at all. */
  owesAll: seed % 8 === 1,
  ...made,
});

/** The second course has the last two, so its share is not half. */
const sectionOf = (id, i, groupId, courses) => ({
  id,
  subject: courses && i > 3 ? 'other' : 'sub',
  name: `Section ${id}`,
  shortName: `Short ${id}`,
  groupId,
  // The last has no label of its own, so its section's name prints.
  tags: [{ id: `t${i + 1}`, label: i === 5 ? '' : `Competency ${id}` }],
});

function makeWork({ pick }, i, students) {
  const kind = pick(['level', 'level', 'rubric', 'points', 'points', 'complete', 'dibels']);
  const [first, second, ...others] = students;
  const together = kind !== 'dibels' && second ? pick([null, null, null, 'pair', 'group']) : null;
  return {
    id: `a${i}`,
    title: `${pick(['Lab', 'Quiz', 'Essay'])} ${i}`,
    date: pick(DAYS),
    type: 'summative',
    tagIds: kind === 'rubric' ? ['t1', 't4'] : [pick(['t1', 't2', 't3']), pick(['t4', 't5', 't6'])],
    categoryId: pick(['c0', 'c1', 'c2', null, 'gone']),
    scoreMode: { points: 'points', complete: 'complete', dibels: 'dibels' }[kind] ?? 'proficiency',
    ...(kind === 'points' && { maxPoints: pick([7.5, 10, 20]) }),
    ...(kind === 'rubric' && { rubricId: 'R1' }),
    ...(together === 'pair' && { collaboration: 'pair', pairs: [[first, second]] }),
    ...(together === 'group' && { collaboration: 'group', groups: [[first, second, ...others]] }),
  };
}

function entriesOf({ pick, next }, { id, date, scoreMode, rubricId, tagIds, maxPoints }) {
  if (next() < 0.2) return [];
  const own = scoreMode === 'points' && next() < 0.2 ? { outOf: 8 } : {};
  const shared = scoreMode === 'complete' ? pick([0, 1]) : pick([0, 0.1, 0.45, 0.8, 1, 1.1]);
  return (rubricId ? ['C0', 'C1'] : tagIds).map(tagId => {
    const level = pick([1, 2, 3, 4]);
    const score = { points: Math.round(shared * (maxPoints ?? 0) * 4) / 4, complete: shared }[scoreMode] ?? level;
    const mod = scoreMode === 'proficiency' ? normalizeScoreMod(level, pick([-1, 0, 1])) : 0;
    return { assessmentId: id, tagId, score, mod, date, type: 'summative', note: '', ...own };
  });
}

/** Every student's marks. The last of three has none, and those who worked together share the first one's. */
function seedMarks(by, CID, work, students, { owesAll }) {
  const { pick, some } = by;
  students.forEach((sid, at) => {
    const isBlank = at === 2;
    const together = piece => (piece.pairs ?? piece.groups ?? []).some(all => all.indexOf(sid) > 0);
    const sharedBy = piece => _cache.scores[CID][students[0]].filter(({ assessmentId }) => assessmentId === piece.id);
    const own = work.flatMap(piece => entriesOf(by, piece).filter(() => !isBlank && !together(piece)));
    const shared = work.filter(together).flatMap(sharedBy);
    _cache.scores[CID][sid] = [...own, ...shared];
    if (isBlank) return;
    for (const { id } of work) {
      const status = owesAll && at === 1 ? 'NS' : pick([null, null, null, null, 'NS', 'EXC', 'LATE']);
      if (status) _cache.statuses[CID][`${sid}:${id}`] = status;
    }
    // Undated, before Report 1's last day, on it, and after it.
    const setByHand = id => ({
      level: pick([1, 2, 3, 4]),
      reason: `Private reason for ${sid} on ${id}`,
      date: pick(['', '2026-10-01', '2026-11-27', '2027-01-05']),
    });
    _cache.overrides[CID][sid] = Object.fromEntries(some(SECTIONS, 0.3).map(id => [id, setByHand(id)]));
    const basis = () => ({ reportingBasis: pick(['grade', 'grade', 'ie', 'language_goals', 'iep_goals']) });
    _cache.termRatings[CID][sid] = Object.fromEntries([1, 2].map(n => [`term-${n}`, basis()]));
  });
}

/** The mark a piece went home with before it was changed: always the lowest there is, in the shape grade-state.ts keeps. */
function earlierMark({ scoreMode, tagIds, rubricId }) {
  const lowest = { value: 1, modifier: 0, comment: null };
  const none = { v: 1, value: null, modifier: 0, comment: null, tags: {}, criteria: {}, checks: [] };
  if (scoreMode === 'points') return { ...none, value: 0.5 };
  if (scoreMode === 'complete') return { ...none, value: 0 };
  if (rubricId) return { ...none, criteria: { C0: lowest, C1: lowest } };
  return { ...none, tags: Object.fromEntries(tagIds.map(id => [id, lowest])) };
}

/** A third of the marks are drafts: some never returned, some changed since they were. */
function seedDrafts({ some, next }, CID, work, students, drafts) {
  for (const piece of work) {
    const rows = some(students, 0.35).map(sid => {
      const wasReturned = drafts === 'both' ? next() < 0.5 : drafts === 'returned before';
      const before = wasReturned ? { returned_at: '2026-10-20T18:00:00Z', returned_copy: earlierMark(piece) } : null;
      return [sid, { is_draft: true, returned_at: null, returned_copy: null, ...before }];
    });
    _cache.gradeReturns[CID][piece.id] = Object.fromEntries(rows);
  }
}

/** Makes one piece a quiz, with a student's written answer waiting to be marked. */
function seedQuiz(CID, id, sid) {
  const at = '2026-10-15T18:00:00Z';
  const asked = { kind: 'text', prompt: 'Why?', multiple: false, points: 2, tag_id: null };
  saveDemoQuizSeed(
    CID,
    id,
    { ...quizDefaults(), questions: [{ ...asked, key: { answer: null, tolerance: null, why: null } }] },
    [],
  );
  const [question] = _quizDemoLoad(CID).quizzes[id].questions;
  const answer = { question_id: question.id, saved_at: at, given_points: null, note: null, answer: 'Because.' };
  const order = { questions: [question.id], choices: {} };
  const sent = { attempt_id: 'try', try: 1, started_at: at, sent_at: at, reopened_at: null, question_order: order };
  saveDemoQuizTriesSeed(CID, id, { [sid]: { tries: [{ ...sent, marked: null, marked_at: null, answers: [answer] }] } });
}

function seedClass({ pick, next }, CID, { style, method, terms, hasCategories, drafts, courses }) {
  COURSES[CID] = { id: CID, name: 'Made Up 10', gradingSystem: style, gradeLevel: '10', block: pick(['A', '']) };
  const hasFolders = next() < 0.7;
  const folder = (id, i) => ({ id, name: `Folder ${id}`, sortOrder: i, countsAsOne: next() < 0.6 });
  _cache.learningMaps[CID] = {
    subjects: [{ id: 'sub', name: 'Science' }, ...(courses ? [{ id: 'other', name: 'Art' }] : [])],
    competencyGroups: hasFolders ? ['g0', 'g1', 'g2', 'empty'].map(folder) : [],
    sections: SECTIONS.map((id, i) => sectionOf(id, i, hasFolders ? pick(['g0', 'g1', 'g2', null]) : null, courses)),
    _customized: true,
    _version: 1,
  };
  const category = (name, i) => ({ id: `c${i}`, name, weight: [0, 40, 60][i], calcMode: pick(['points', 'percent']) });
  _cache.categories[CID] = hasCategories ? ['Labs', 'Tests & Quizzes', 'Other'].map(category) : [];
  _cache.rubrics[CID] = [RUBRIC];
  _cache.courseConfigs[CID] = {
    calcMethod: method,
    coursesCountEqually: courses === 'equally',
    foldersCountAsOne: next() < 0.8,
    reportingTerms: TERMS[terms](),
    ...(drafts && { student_page_enabled: true, return_grades: 'on_return' }),
  };
}

let classes = 0;
/** A new class each time, and new students: the door keeps what it has read until a change is told. */
export function makeClass(seed, made) {
  const kind = kindOf(seed, made);
  const CID = `card-${(classes += 1)}`;
  const by = chance(seed);
  seedClass(by, CID, kind);
  const all = ['x', 'y', 'z', 'w'].map(id => `${CID}-${id}`);
  const students = all.slice(0, kind.size);
  const lastName = by.pick(['Same', '']);
  const roster = [...students, ...(kind.hasWithdrawn ? all.slice(3) : [])];
  _cache.students[CID] = roster.map((id, i) => ({
    id,
    firstName: ['Anastasia', 'Ben', 'Cy', 'Dee'][i],
    preferred: ['Ana', '', 'Cy', ''][i],
    lastName: lastName || `Number ${i}`,
    studentNumber: by.pick(['', '100200']),
  }));
  const work = Array.from({ length: kind.owesAll ? 24 : 16 }, (_, i) => makeWork(by, i, students));
  _cache.assessments[CID] = work;
  for (const part of ['statuses', 'scores', 'gradeReturns', 'overrides', 'termRatings']) _cache[part][CID] = {};
  seedMarks(by, CID, work, roster, kind);
  if (kind.drafts) seedDrafts(by, CID, work, students, kind.drafts);
  if (kind.hasQuiz && students.length) seedQuiz(CID, work[0].id, students[0]);
  if (kind.hasWithdrawn) withdrawStudent(CID, all[3]);
  clearProfCache();
  return CID;
}

/** One way of setting up the parts, for both: today's own names for each choice, and the new ones. */
export function makeChoices(seed, CID) {
  const owesAll = kindOf(Math.floor(seed / 10)).owesAll && seed % 10 === 3; // Report 3, Only Missing Work, Last 10
  const { pick, next, some } = chance(seed);
  const yes = share => next() < share;
  const first = firstReportChoices();
  const [rows, oldRows] = pick([
    ['as graded', 'auto'],
    ['folders', 'group'],
    ['competencies', 'each'],
  ]);
  const ranges = [
    ['year', 'all'],
    ['term', 'term'],
    ['last 10', 'last10'],
  ];
  const [range, oldRange] = owesAll ? ranges[2] : pick(ranges);
  const { sections, competencyGroups } = _cache.learningMaps[CID];
  const competencies = {
    rows,
    order: pick(['curriculum', 'lowest first']),
    withNoEvidence: yes(0.5),
    overall: yes(0.8),
    percent: yes(0.7),
    change: yes(0.8),
    pieces: yes(0.8),
    lines: yes(0.8),
    leftOff: some(sections, 0.15).map(({ id }) => id),
    foldersLeftOff: some(competencyGroups, 0.15).map(({ id }) => id),
  };
  const named = [
    ...sections.filter(({ id }) => competencies.leftOff.includes(id)).map(({ name, tags }) => tags[0].label || name),
    ...competencyGroups.filter(({ id }) => competencies.foldersLeftOff.includes(id)).map(({ name }) => name),
  ];
  const assessments = {
    organize: pick(['list', 'category', 'month']),
    perCompetency: 5,
    order: pick(['oldest', 'newest']),
    range,
    notYetAssessed: yes(0.7),
    onlyMissing: owesAll || yes(0.25),
    twoColumns: yes(0.3),
    numbers: yes(0.5),
    date: yes(0.8),
    category: yes(0.8),
    // Only a Letter class is offered Score. Left off on its own in any other, today's page drops the Result by mistake.
    score: COURSES[CID].gradingSystem !== 'letter' || yes(0.8),
    percent: yes(0.8),
    categoryGrades: yes(0.7),
    leftOff: some(_cache.assessments[CID], 0.15).map(({ id }) => id),
  };
  const letterhead = {
    ...first.letterhead,
    school: yes(0.7),
    teacher: yes(0.7),
    termDates: yes(0.7),
    studentNumber: yes(0.7),
    name: pick(['preferred', 'first']),
    studentPageCode: yes(0.5),
  };
  // Drawn last, so the classes and choices above are the ones each number has always made.
  competencies.word = COURSES[CID].gradingSystem === 'letter' && yes(0.5);
  assessments.word = COURSES[CID].gradingSystem === 'letter' && yes(0.5);
  const model = ReportOne.fromSetup('report-card');
  model.options = {
    header: {
      school: letterhead.school,
      teacher: letterhead.teacher,
      dates: letterhead.termDates,
      studentNumber: letterhead.studentNumber,
      name: letterhead.name,
      studentPage: letterhead.studentPageCode,
    },
    proficiency: {
      rows: oldRows,
      order: competencies.order === 'lowest first' ? 'lowest' : 'curriculum',
      noEvidence: competencies.withNoEvidence ? 'show' : 'hide',
      overall: competencies.overall,
      score: competencies.percent,
      change: competencies.change,
      assessed: competencies.pieces,
      facts: competencies.lines,
      word: competencies.word,
    },
    assessments: {
      ...assessments,
      range: oldRange,
      ungraded: assessments.notYetAssessed,
      missingOnly: assessments.onlyMissing,
      columns: assessments.twoColumns ? 'two' : 'one',
      catGrade: assessments.categoryGrades,
    },
  };
  model.removed = { proficiency: named, assessments: assessments.leftOff };
  return { choices: { letterhead, competencies, assessments }, model };
}

const swap = level => (level >= 3 ? 1 : 4);
/** A level on the first student's first piece that takes one, changed to one at the other end of the scale. */
function changeALevel(CID, sid) {
  const status = piece => getAssignmentStatus(CID, sid, piece.id);
  const piece = getAssessments(CID).find(
    each => each.scoreMode === 'proficiency' && !each.rubricId && !['NS', 'EXC'].includes(status(each)),
  );
  if (!piece) return; // none that is open to a mark
  const [tag] = piece.tagIds;
  const was = getScores(CID)[sid].find(({ assessmentId, tagId }) => assessmentId === piece.id && tagId === tag);
  upsertScore(CID, sid, piece.id, tag, swap(was?.score ?? 1), piece.date, 'summative', '');
}

/** What a teacher does while a report is open, each a real save. */
export const CHANGES = {
  status: (CID, sid) => setAssignmentStatus(CID, sid, getAssessments(CID)[2].id, 'NS'),
  level: changeALevel,
  'level by hand': (CID, sid) =>
    saveOverrides(CID, { ...getOverrides(CID), [sid]: { s1: { level: 4, reason: 'Private reason', date: '' } } }),
  withdrawal: (CID, sid) => withdrawStudent(CID, sid),
};
