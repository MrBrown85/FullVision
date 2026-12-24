/**
 * The rebuilt Student page's header and tabs (data-api/studentPage.ts, features/student/model/) against today's page
 * (teacher/page-student.ts) on classes fast-check makes up: every tag, count, grade and tab figure must say the same.
 * FC_RUNS sets how many. It goes when the old page does.
 */
import { appSource } from './helpers/app-source.js';
import './setup.js';
import { syntheticClass } from './eval-fixture.js';
import { CID, ENR, openClass, signIn } from './helpers/signed-in-class.js';
import * as fc from 'fast-check';
import { parseHTML } from 'linkedom';
import { runInThisContext } from 'vm';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { showYear } from '../data-api/classes.ts';
import { toClassId } from '../data-api/ids.ts';
import { readStudents } from '../data-api/students.ts';
import { readStudentFigures } from '../data-api/studentPage.ts';
import { factsOf, tagsOf } from '../features/student/model/header.ts';
import { readStudentPage } from '../features/student/model/page.ts';
import { LABELS } from '../features/student/model/labels.ts';
import { tabsOf } from '../features/student/model/tabs.ts';

const RUNS = Number(process.env.FC_RUNS) || 150;
const STUDENTS = 3;
const TAGS = ['T1', 'T2', 'T3'];
const isLevel = kind => kind === 'proficiency' || kind === 'rubric';
const NOW = '2026-11-05T18:00:00Z';
const each = arbitrary => fc.array(arbitrary, { minLength: STUDENTS, maxLength: STUDENTS });
const often = fc.constantFrom(true, true, true, false);

/** One student on one piece of work. */
const mark = fc.record({
  level: fc.option(fc.integer({ min: 1, max: 4 })),
  mod: fc.constantFrom(-1, 0, 1),
  ownTotal: fc.constantFrom(null, null, 16), // of the piece's 20
  part: fc.option(fc.double({ min: 0, max: 1, noNaN: true })),
  status: fc.constantFrom(null, null, 'NS', 'EXC', 'LATE'),
  isSent: fc.boolean(),
  reflection: fc.constantFrom(null, 'said', 'asked', 'answered'),
});

const assessment = fc.record({
  kind: fc.constantFrom('proficiency', 'proficiency', 'points', 'points', 'complete', 'rubric'),
  isPair: fc.boolean(),
  tagIds: fc.subarray(TAGS),
  isDraft: fc.constantFrom(false, false, false, true),
  category: fc.nat(2), // 0 is worth nothing, 2 is none
  takesWork: fc.boolean(),
  marks: each(mark),
});

const student = fc.record({
  designations: fc.subarray(['A', 'G', 'P', 'Q', 'R', 'ELL', 'gone']),
  preferred: fc.constantFrom('', 'Ziggy'),
  pronouns: fc.constantFrom('', 'they/them'),
  studentNumber: fc.constantFrom('', '1234567'),
  dateOfBirth: fc.constantFrom('', '2012-03-04'),
  notes: fc.nat(3),
  goals: fc.subarray(['secT1', 'secT2', 'secGone']),
  isGoalBlank: fc.boolean(),
  aboutGoal: fc.boolean(),
  checkInGoal: fc.boolean(),
  override: fc.constantFrom(null, null, null, 1, 3),
  hasLeftover: fc.constantFrom(false, false, false, true),
});

/** What a teacher does once the page is open. */
const CHANGES = {
  status: cid => setAssignmentStatus(cid, 's0', 'a0', 'NS'),
  score: cid => _cache.assessments[cid].length && upsertScore(cid, 's0', 'a0', 'T1', 1, '2026-10-01', 'summative', ''),
  note: cid => saveQuickObs(cid, { s0: [{ id: 'new', text: 'New', dims: [], created: NOW }] }),
  goal: cid => saveGoals(cid, { s0: { secT1: 'Try again' } }),
  level: cid => saveOverrides(cid, { s0: { secT1: { level: 4, reason: 'Seen in class' } } }),
  withdrawal: cid => withdrawStudent(cid, 's1'),
};

const madeUpClass = fc.record({
  gradingSystem: fc.constantFrom('proficiency', 'letter', 'both'),
  students: each(student),
  assessments: fc.array(assessment, { maxLength: 6 }),
  sendWork: often,
  studentPage: often,
  reflect: often,
  returns: fc.constantFrom('on_save', 'on_return'),
  calcMethod: fc.constantFrom('average', 'median', 'mostRecent', 'highest', 'mode', 'decayingAvg'),
  courses: fc.constantFrom('one', 'two', 'two, equally'),
  folder: fc.constantFrom('none', 'as one', 'apart'),
  terms: fc.constantFrom('none', 'under way', 'over'),
  hasQuiz: fc.boolean(),
  change: fc.constantFrom(...Object.keys(CHANGES)),
});

/** The class's two questionnaires, and each student's answer to the one question of each that is a goal. */
function seedAnswers(cid, students) {
  const made = [
    ['about-me', 7, ({ aboutGoal }) => aboutGoal],
    ['goal-checkin', 4, ({ checkInGoal }) => checkInGoal],
  ].map(([id, asks, hasGoal]) => {
    const { kind, title, questions } = QUESTIONNAIRE_TEMPLATES.find(template => template.id === id);
    const blank = { core_ids: [], options: {}, repeated_key: null, teacher_only: false };
    const answers = students.map((student, i) => {
      const said = hasGoal(student) ? { [`${id}-${asks}`]: { num: null, text: 'hand things in', json: null } } : {};
      return ['s' + i, [{ id: `${id}-r${i}`, submitted_at: NOW, answers: said }]];
    });
    const asked = questions.map((question, i) => ({ id: `${id}-${i + 1}`, ...blank, ...question }));
    return [{ id, course_id: cid, kind, title, template_id: id, is_on: true, questions: asked }, answers];
  });
  localStorage.setItem('gb-questionnaires-' + cid, JSON.stringify(made.map(([asked]) => asked)));
  const answers = made.map(([{ id }, answered]) => [id, Object.fromEntries(answered)]);
  localStorage.setItem('gb-responses-' + cid, JSON.stringify(Object.fromEntries(answers)));
}

const reflection = (id, sid, how) => ({
  id: `r-${id}-${sid}`,
  assessment_id: id,
  enrollment_id: sid,
  sent_at: NOW,
  makes_sense: 'not_sure',
  question: how === 'said' ? null : 'Why?',
  answer: how === 'answered' ? 'Because.' : null,
});

const submission = (id, sid) => ({
  id: `w-${id}-${sid}`,
  assessment_id: id,
  enrollment_id: sid,
  version: 1,
  state: 'sent',
  sent_by: 'student',
  on_paper: false,
  is_late: false,
  sent_at: NOW,
  created_at: NOW,
  files: [],
});

/** What the students sent: their work, and their words on what came back. */
function seedSent(cid, made) {
  const sent = made.assessments.flatMap(({ marks }, i) =>
    marks.map((mark, s) => ({ ...mark, id: 'a' + i, sid: 's' + s })),
  );
  saveDemoStudentWork(cid, {
    course: { send_work: made.sendWork },
    assessments: made.assessments.map(({ takesWork }, i) => ({
      id: 'a' + i,
      students_send: takesWork ? 'photos' : 'off',
    })),
    submissions: sent.filter(({ isSent }) => isSent).map(({ id, sid }) => submission(id, sid)),
  });
  const reflections = {};
  for (const { id, sid, reflection: how } of sent) {
    if (how) (reflections[id] ??= {})[sid] = reflection(id, sid, how);
  }
  localStorage.setItem('gb-student-feedback-' + cid, JSON.stringify({ reflections }));
}

function seedStudents(cid, students) {
  _cache.students[cid] = students.map(({ designations, preferred, pronouns, studentNumber, dateOfBirth }, i) => ({
    id: 's' + i,
    firstName: 'Ana',
    lastName: 'O’Brien <' + (STUDENTS - i),
    designations,
    preferred,
    pronouns,
    studentNumber,
    dateOfBirth,
  }));
  const goalsOf = ({ goals, isGoalBlank }) => goals.map((id, at) => [id, isGoalBlank && !at ? '  ' : 'Aim higher']);
  _cache.goals[cid] = Object.fromEntries(students.map((one, i) => ['s' + i, Object.fromEntries(goalsOf(one))]));
  const notesOf = ({ notes }, i) =>
    Array.from({ length: notes }, (_, at) => ({ id: `n${i}-${at}`, text: 'Noticed', dims: [], created: NOW }));
  _cache.observations[cid] = Object.fromEntries(students.map((one, i) => ['s' + i, notesOf(one, i)]));
}

/** Three competencies: one course or two, and the first two in a folder or not. */
function seedClass(cid, { gradingSystem, calcMethod, studentPage, returns, reflect, courses, folder, terms }) {
  COURSES[cid] = { id: cid, name: 'Science 10', gradingSystem, calcMethod };
  const section = (id, i) => ({
    id: 'sec' + id,
    subject: i && courses !== 'one' ? 'SOC' : 'SCI',
    name: 'Group ' + id,
    tags: [{ id, code: id, label: id }],
    ...(i < 2 && folder !== 'none' && { groupId: 'g1' }),
  });
  _cache.learningMaps[cid] = {
    _customized: true,
    subjects: [
      { id: 'SCI', name: 'Science' },
      { id: 'SOC', name: 'Socials' },
    ],
    competencyGroups: [{ id: 'g1', name: 'Folder', sortOrder: 0 }],
    sections: TAGS.map(section),
  };
  _cache.categories[cid] = [0, 60].map((weight, i) => ({ id: 'c' + i, name: 'Cat ' + i, weight, displayOrder: i }));
  const term = {
    ordinal: 1,
    label: 'Term 1',
    starts_on: '2020-09-01',
    ends_on: terms === 'over' ? '2021-01-31' : '2099-01-31',
  };
  _cache.courseConfigs[cid] = {
    calcMethod,
    student_page_enabled: studentPage,
    return_grades: returns,
    reflect_on_feedback: reflect,
    coursesCountEqually: courses === 'two, equally',
    foldersCountAsOne: folder === 'as one',
    reportingTerms: terms === 'none' ? [] : [term],
  };
  const criteria = TAGS.map((id, i) => ({ id: 'C' + id, name: id, competencyId: id, tagIds: [id], displayOrder: i }));
  _cache.rubrics[cid] = [{ id: 'R1', name: 'Lab', criteria }];
}

/** A student's scores on one piece, on each thing it is scored by. A pair shares the first one's level. */
function scoresOn({ kind, tagIds, isPair, marks }, i, s) {
  const { level, mod, part, ownTotal } = marks[isPair && s === 1 ? 0 : s];
  const points = part === null ? null : Math.round(part * (ownTotal ?? 20) * 4) / 4;
  const score =
    { points, complete: part === null ? null : Number(part >= 0.5) }[kind] ?? (isLevel(kind) ? level : null);
  if (score === null) return [];
  const keys = kind === 'rubric' ? TAGS.map(id => 'C' + id) : tagIds.length ? tagIds : [UNLINKED_TAG_ID];
  return keys.map(tagId => ({
    assessmentId: 'a' + i,
    tagId,
    score,
    mod: isLevel(kind) ? normalizeScoreMod(score, mod) : 0,
    type: 'summative',
    ...(kind === 'points' && ownTotal && { outOf: ownTotal }),
    date: '2026-10-01',
    note: '',
  }));
}

/** Points from work since deleted, which read as an impossible level. */
const LEFTOVER = { assessmentId: 'gone', tagId: 'T1', score: 17, type: 'summative', date: '2026-10-01', note: '' };

/** Makes the first piece a quiz, with one student's written answer waiting to be marked. */
function seedQuiz(cid) {
  const asked = { kind: 'text', prompt: 'Why?', multiple: false, points: 2, tag_id: null };
  const key = { answer: null, tolerance: null, why: null };
  saveDemoQuizSeed(cid, 'a0', { ...quizDefaults(), questions: [{ ...asked, key }] }, []);
  const [{ id }] = _quizDemoLoad(cid).quizzes.a0.questions;
  const answer = { question_id: id, saved_at: NOW, given_points: null, note: null, answer: 'Because.' };
  const order = { questions: [id], choices: {} };
  const sent = { attempt_id: 'try', try: 1, started_at: NOW, sent_at: NOW, reopened_at: null, question_order: order };
  saveDemoQuizTriesSeed(cid, 'a0', { s1: { tries: [{ ...sent, marked: null, marked_at: null, answers: [answer] }] } });
}

function seed(cid, made) {
  seedClass(cid, made);
  seedStudents(cid, made.students);
  _cache.assessments[cid] = made.assessments.map(({ kind, tagIds, isDraft, isPair, category }, i) => ({
    id: 'a' + i,
    title: `Work & <b>${i}</b>`,
    date: '2026-10-01',
    scoreMode: kind === 'rubric' ? 'proficiency' : kind,
    maxPoints: kind === 'complete' ? 1 : 20,
    tagIds: kind === 'rubric' ? TAGS : tagIds,
    ...(kind === 'rubric' && { rubricId: 'R1' }),
    ...(isPair && { collaboration: 'pair', pairs: [['s0', 's1']] }),
    isDraft,
    categoryId: category < 2 ? 'c' + category : null,
  }));
  _cache.statuses[cid] = {};
  _cache.scores[cid] = {};
  _cache.overrides[cid] = {};
  made.students.forEach(({ override, hasLeftover }, s) => {
    made.assessments.forEach(({ marks }, i) => {
      if (marks[s].status) _cache.statuses[cid][`s${s}:a${i}`] = marks[s].status;
    });
    const scores = made.assessments.flatMap((piece, i) => scoresOn(piece, i, s));
    _cache.scores[cid]['s' + s] = hasLeftover ? [...scores, LEFTOVER] : scores;
    if (override) _cache.overrides[cid]['s' + s] = { secT1: { level: override, reason: 'Seen in class' } };
  });
  seedSent(cid, made);
  seedAnswers(cid, made.students);
  if (made.hasQuiz && made.assessments.length) seedQuiz(cid);
  clearProfCache();
}

const said = el => (el ? el.textContent.replace(/\s+/g, ' ').trim() : null);
const all = selector => [...document.querySelectorAll(selector)];
const one = selector => document.querySelector(selector);
const tip = el => (el ? el.getAttribute('title') : null);

/** The level a card's colour stands for: 0 for the grey of nothing scored. */
const levelIn = card => Number(Object.keys(PROF_COLORS).find(l => card.getAttribute('style').includes(PROF_COLORS[l])));

/** What today's page draws, read off it. */
function today(cid, sid) {
  setActiveTerm(cid, 1); // left in view on another page: each puts the year back
  PageStudent.init({ id: sid, course: cid, tab: 'overview' });
  const owed = name => all('.sh-stat').find(el => said(el.querySelector('.sh-stat-label')) === name);
  const step = way => one(`#main [aria-label^="${way} student"]`)?.getAttribute('aria-label') ?? null;
  const drawn = {
    name: said(one('.student-name-xl')),
    initials: said(one('.student-avatar-xl')),
    tags: all('.sh-tag-desig').map(el => [said(el), tip(el), el.classList.contains('low-inc')]),
    isIep: Boolean(one('.sh-tag-iep')),
    isModified: Boolean(one('.sh-tag-mod')),
    facts: all('.sh-meta > :not(.sh-dot)').map(said),
    owed: ['Missing', 'Excused', 'Late'].map(name => tip(owed(name))),
    level: one('.overall-card') && [
      said(one('.overall-val')),
      said(one('.overall-word')),
      levelIn(one('.overall-card')),
    ],
    letter: one('.letter-card') && [said(one('.letter-val')), said(one('.letter-pct'))],
    steps: ['Previous', 'Next'].map(step),
    tabs: all('.stu-tab').map(el => {
      const badge = el.querySelector('.stu-tab-badge');
      const needs = badge && (badge.classList.contains('miss') ? 'missing' : 'todo');
      return [said(el.querySelector('.stu-tab-label')), said(badge ?? el.querySelector('.stu-tab-stat')), needs];
    }),
  };
  PageStudent.destroy();
  return drawn;
}

/** The same, as the new page has it. */
function rebuilt(cid, sid) {
  setActiveTerm(cid, 1);
  showYear(toClassId(cid));
  const students = readStudents(cid, 'lastName');
  const student = students.find(({ id }) => id === sid);
  const figures = readStudentFigures(cid, sid);
  const tags = tagsOf(student.designations);
  const { level, letter, missing, excused, late } = figures;
  const { before, after } = readStudentPage(cid, sid, { tab: '', observation: '', hadWork: false }).shown;
  // Today's page says it with a small s.
  const step = (way, to) => `${way.replace('Student', 'student')}${to ? `: ${to.name}` : ''}`;
  return {
    name: student.name,
    initials: student.initials,
    tags: tags.filter(({ code }) => code).map(tag => [`${tag.code} ${tag.words}`, tag.tip, tag.kind === 'low']),
    isIep: tags.some(({ kind }) => kind === 'iep'),
    isModified: tags.some(({ kind }) => kind === 'modified'),
    facts: factsOf(student, figures.birthday).map(({ text }) => text),
    owed: [missing, excused, late].map(titles => titles.join('\n') || null),
    level: level && [level.text, level.word, level.level],
    letter: letter && [letter.text, letter.percent],
    steps: [step(LABELS.previous, before), step(LABELS.next, after)],
    tabs: tabsOf(figures, true).map(({ name, figure, needs }) => [name, figure, needs]),
  };
}

const kept = {
  document: globalThis.document,
  isDemoMode: globalThis.isDemoMode,
  raf: globalThis.requestAnimationFrame,
};
beforeAll(() => {
  globalThis.document = parseHTML(
    '<!DOCTYPE html><html><body><div id="page-layout"><div id="sidebar-mount"></div><div id="main"></div></div></body></html>',
  ).document;
  globalThis.requestAnimationFrame = draw => draw();
  globalThis.isDemoMode = () => true;
  const filename = 'teacher/page-student.ts';
  runInThisContext(`{${appSource(filename)}\n}`, { filename });
});
afterAll(() => {
  globalThis.document = kept.document;
  globalThis.isDemoMode = kept.isDemoMode;
  globalThis.requestAnimationFrame = kept.raf;
  localStorage.clear();
});

/** Whether one of the student's pieces that count or not is so. */
const hasPiece =
  isSo =>
  (drawn, { assessments }, levels, s) =>
    assessments.some((piece, i) => isSo(piece, s, i));

/** What the made-up classes must reach between them, or the test proves less than it says. */
const REACHED = {
  'a level': ({ level }) => level && level[0] !== '—',
  'no evidence': ({ level }) => level?.[1] === 'No Evidence',
  'a letter with no level': ({ level, letter }) => level?.[0] === '—' && letter && letter[0] !== '—',
  'a letter alone': ({ level, letter }) => !level && letter[0] !== '—',
  'no letter in a letter class': ({ level, letter }) => !level && letter[0] === '—',
  'a low-incidence designation': ({ tags }) => tags.some(([, , isLow]) => isLow),
  'a modified program': ({ isModified }) => isModified,
  'work excused': ({ owed }) => owed[1],
  'work late': ({ owed }) => owed[2],
  'missing work that counts for nothing': ({ owed, tabs }) => owed[0] && tabs[0][1] === '0 Missing',
  'no Work tab': ({ tabs }) => tabs.length === 5,
  'a preferred name': ({ name, initials }) => name.startsWith('Ziggy') && initials[0] === 'Z',
  'IE while the course runs': ({ letter }, { terms }) => terms === 'under way' && letter?.[0] === 'IE',
  'F once it is over': ({ letter }, { terms }) => terms === 'over' && letter?.[0] === 'F',
  'an impossible level': ({ level }) => level && Number(level[0]) >= 4.5 && level[1] === 'No Evidence',
  'a level that rounds up to Proficient': (drawn, made, levels) =>
    made.gradingSystem !== 'letter' && levels.some(level => level >= 2.5 && level < 3),
  'a level set by hand': (drawn, made, levels, s) => made.students[s].override,
  ...Object.fromEntries(
    ['one', 'two', 'two, equally'].map(how => ['courses: ' + how, (drawn, { courses }) => courses === how]),
  ),
  ...Object.fromEntries(['as one', 'apart'].map(how => ['a folder ' + how, (drawn, { folder }) => folder === how])),
  ...Object.fromEntries(
    ['points', 'complete', 'rubric'].map(kind => [
      'scored ' + kind,
      hasPiece((piece, s, i) => piece.kind === kind && scoresOn(piece, i, s).length),
    ]),
  ),
  'a draft with a mark': hasPiece((piece, s, i) => piece.isDraft && scoresOn(piece, i, s).length),
  'pair work': hasPiece((piece, s, i) => piece.isPair && s === 1 && scoresOn(piece, i, s).length),
  'a + or −': hasPiece((piece, s, i) => scoresOn(piece, i, s).some(({ mod }) => mod)),
  'a total of their own': hasPiece((piece, s, i) => scoresOn(piece, i, s).some(({ outOf }) => outOf)),
  'an end of the class': ({ steps }) => steps[0] === 'Previous student',
  ...Object.fromEntries(
    [
      /^[1-9] Missing$/, /^Not Scored$/, /^[123] of 3 Scored$/, /^0 of 3 Proficient$/, /^[123] of 3 Proficient$/,
      /^1 Piece$/, /^[02-9] Pieces$/, /^[1-9] to Grade$/, /^1 Note$/, /^[023] Notes$/, /^1 Goal$/, /^4 Goals$/,
      /^[1-9] Reflections?$/, /^[1-9] to Answer$/,
    ].map(figure => [String(figure), ({ tabs }) => tabs.some(([, said]) => figure.test(said))]),
  ), // prettier-ignore
};

let classes = 0;
const reached = new Set();

/** Each student of the class, on both pages. */
function compare(cid) {
  return readStudents(cid, 'firstName').map(({ id }) => {
    const drawn = today(cid, id);
    expect(drawn.name, 'today’s page drew the student').toBeTruthy();
    // The one difference (docs/decisions/2026-12-23-missing-counts-everything.md): today's tab leaves out missing work
    // that counts toward no grade, so it is short of its own header by just that work.
    const all = drawn.owed[0]?.split('\n').length ?? 0;
    const isMissing = a => getAssignmentStatus(cid, id, a.id) === 'NS';
    const uncounted = getAssignedAssessments(cid).filter(a => isMissing(a) && !countsTowardGrades(cid, a)).length;
    expect(drawn.tabs[0]).toEqual(['Overview', `${all - uncounted} Missing`, all > uncounted ? 'missing' : null]);
    const tabs = [['Overview', `${all} Missing`, all ? 'missing' : null], ...drawn.tabs.slice(1)];
    expect(rebuilt(cid, id)).toEqual({ ...drawn, tabs });
    return [id, drawn];
  });
}

const same = fc.asyncProperty(madeUpClass, async made => {
  const cid = 'stu' + classes++; // a new class each time: nothing kept from the last one
  seed(cid, made);
  setActiveCourse(cid);
  const before = compare(cid);
  for (const [id, drawn] of before) {
    const levels = TAGS.map(tag => getSectionProficiency(cid, id, 'sec' + tag));
    for (const [name, isIn] of Object.entries(REACHED))
      if (isIn(drawn, made, levels, Number(id.slice(1)))) reached.add(name);
  }
  await null; // what today's page has read is dropped at the end of a turn
  CHANGES[made.change](cid);
  await null;
  if (GraderQuiz.work(cid, 'a0')?.waiting.s1) reached.add('a quiz to mark');
  if (GradeState.stateOf(cid, 's0', 'a0') === GradeState.DRAFT) reached.add('a grade not returned yet');
  if (JSON.stringify(compare(cid)) !== JSON.stringify(before)) reached.add('after a change: ' + made.change);
});

const WANTED = [
  'a grade not returned yet',
  'a quiz to mark',
  ...Object.keys(REACHED),
  ...Object.keys(CHANGES).map(name => 'after a change: ' + name),
];
const unreached = () => WANTED.filter(name => !reached.has(name));

it(
  `says the same as today's page on ${RUNS} made-up classes (A9 C1 C2 C6 C7 C8 C9 D4 D5 D6 D7 D11 D12)`,
  { timeout: 60000 + RUNS * 400 },
  async () => {
    await fc.assert(same, { numRuns: RUNS });
    // Chance can leave a rare case out: more classes, until every one has been made.
    for (let more = 0; more < 10 && unreached().length; more++) await fc.assert(same, { numRuns: 100 });
    expect(unreached()).toEqual([]);
  },
);

it('leaves the Work tab out as today’s page does when Send Work is off and the server refuses the work (D8)', async () => {
  // What the made-up classes left to do later is done first: signing in takes those classes away.
  await new Promise(resolve => setTimeout(resolve, 50));
  globalThis.isDemoMode = () => false;
  const { fake, server, signOut } = signIn();
  const switches = { student_page_enabled: true, send_work: false };
  const { gradebook } = syntheticClass();
  server.bundle = { gradebook: { ...gradebook, course: { ...gradebook.course, ...switches } } };
  let work = { data: null, error: { message: 'no', code: '42501' } };
  fake.on('list_course_submissions_since', () => work);
  const hasWork = async () => {
    await refreshStudentWork(CID, { force: true });
    return [today(CID, ENR), rebuilt(CID, ENR)].map(({ tabs }) => tabs.some(([name]) => name === 'Work'));
  };
  try {
    await openClass(fake);
    expect(await hasWork()).toEqual([false, false]);
    // There was some: it shows on both once the server gives it.
    const sent = submission(getAssessments(CID)[0].id, ENR);
    work = { data: { course: switches, assessments: [], submissions: [sent] }, error: null };
    expect(await hasWork()).toEqual([true, true]);
  } finally {
    signOut();
    globalThis.isDemoMode = () => true;
  }
});
