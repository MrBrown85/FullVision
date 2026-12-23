/**
 * The rebuilt Student page's header and tabs (data-api/studentPage.ts, features/student/model/) against today's page
 * (teacher/page-student.ts) on classes fast-check makes up: every tag, count, grade and tab figure must say the same.
 * FC_RUNS sets how many. It goes when the old page does.
 */
import { appSource } from './helpers/app-source.js';
import './setup.js';
import * as fc from 'fast-check';
import { parseHTML } from 'linkedom';
import { runInThisContext } from 'vm';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { readStudents } from '../data-api/students.ts';
import { readStudentHeader, readTabCounts } from '../data-api/studentPage.ts';
import { designationTip, neighbours } from '../features/student/model/header.ts';
import { tabsOf } from '../features/student/model/tabs.ts';

const RUNS = Number(process.env.FC_RUNS) || 150;
const STUDENTS = 3;
const NOW = '2026-11-05T18:00:00Z';
const each = arbitrary => fc.array(arbitrary, { minLength: STUDENTS, maxLength: STUDENTS });
const often = fc.constantFrom(true, true, true, false);

/** One student on one piece of work. */
const mark = fc.record({
  level: fc.option(fc.integer({ min: 1, max: 4 })),
  part: fc.option(fc.double({ min: 0, max: 1, noNaN: true })),
  status: fc.constantFrom(null, null, 'NS', 'EXC', 'LATE'),
  isSent: fc.boolean(),
  reflection: fc.constantFrom(null, 'said', 'asked', 'answered'),
});

const assessment = fc.record({
  scoreMode: fc.constantFrom('proficiency', 'points'),
  tagIds: fc.subarray(['T1', 'T2']),
  isDraft: fc.constantFrom(false, false, false, true),
  category: fc.nat(2), // 0 is worth nothing, 2 is none
  takesWork: fc.boolean(),
  marks: each(mark),
});

const student = fc.record({
  designations: fc.subarray(['A', 'G', 'P', 'Q', 'R', 'ELL', 'gone']),
  pronouns: fc.constantFrom('', 'they/them'),
  studentNumber: fc.constantFrom('', '1234567'),
  dateOfBirth: fc.constantFrom('', '2012-03-04'),
  notes: fc.nat(3),
  goals: fc.subarray(['secT1', 'secT2', 'secGone']),
  isGoalBlank: fc.boolean(),
  aboutGoal: fc.boolean(),
  checkInGoal: fc.boolean(),
});

const madeUpClass = fc.record({
  gradingSystem: fc.constantFrom('proficiency', 'letter', 'both'),
  students: each(student),
  assessments: fc.array(assessment, { maxLength: 6 }),
  sendWork: often,
  studentPage: often,
  reflect: often,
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
  _cache.students[cid] = students.map(({ designations, pronouns, studentNumber, dateOfBirth }, i) => ({
    id: 's' + i,
    firstName: 'Ana',
    lastName: 'O’Brien <' + (STUDENTS - i),
    designations,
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

function seed(cid, made) {
  COURSES[cid] = { id: cid, name: 'Science 10', gradingSystem: made.gradingSystem };
  const section = id => ({ id: 'sec' + id, subject: 'SUB', name: 'Group ' + id, tags: [{ id, code: id, label: id }] });
  _cache.learningMaps[cid] = { subjects: [{ id: 'SUB', name: 'Science' }], sections: ['T1', 'T2'].map(section) };
  _cache.categories[cid] = [0, 60].map((weight, i) => ({ id: 'c' + i, name: 'Cat ' + i, weight, displayOrder: i }));
  _cache.courseConfigs[cid] = { student_page_enabled: made.studentPage, reflect_on_feedback: made.reflect };
  seedStudents(cid, made.students);
  _cache.assessments[cid] = made.assessments.map(({ scoreMode, tagIds, isDraft, category }, i) => ({
    id: 'a' + i,
    title: `Work & <b>${i}</b>`,
    date: '2026-10-01',
    scoreMode,
    maxPoints: 20,
    tagIds,
    isDraft,
    categoryId: category < 2 ? 'c' + category : null,
  }));
  _cache.statuses[cid] = {};
  _cache.scores[cid] = {};
  made.students.forEach((_, s) => {
    _cache.scores[cid]['s' + s] = made.assessments.flatMap(({ scoreMode, tagIds, marks }, i) => {
      const { level, part, status } = marks[s];
      if (status) _cache.statuses[cid][`s${s}:a${i}`] = status;
      const points = part === null ? null : Math.round(part * 80) / 4;
      const score = scoreMode === 'points' ? points : level;
      if (score === null) return [];
      const keys = tagIds.length ? tagIds : [UNLINKED_TAG_ID];
      return keys.map(tagId => ({ assessmentId: 'a' + i, tagId, score, date: '2026-10-01', note: '' }));
    });
  });
  seedSent(cid, made);
  seedAnswers(cid, made.students);
  clearProfCache();
}

const said = el => (el ? el.textContent.replace(/\s+/g, ' ').trim() : null);
const all = selector => [...document.querySelectorAll(selector)];
const one = selector => document.querySelector(selector);
const tip = el => (el ? el.getAttribute('title') : null);

/** What today's page draws, read off it. */
function today(cid, sid) {
  PageStudent.init({ id: sid, course: cid, tab: 'overview' });
  const owed = name => all('.sh-stat').find(el => said(el.querySelector('.sh-stat-label')) === name);
  const step = way => one(`#main [aria-label^="${way} student"]`)?.getAttribute('aria-label') ?? null;
  const drawn = {
    name: said(one('.student-name-xl')),
    tags: all('.sh-tag-desig').map(el => [said(el), tip(el), el.classList.contains('low-inc')]),
    isIep: Boolean(one('.sh-tag-iep')),
    isModified: Boolean(one('.sh-tag-mod')),
    facts: all('.sh-meta > :not(.sh-dot)').map(said),
    owed: ['Missing', 'Excused', 'Late'].map(name => tip(owed(name))),
    level: one('.overall-card') && [said(one('.overall-val')), said(one('.overall-word'))],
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
  const students = readStudents(cid, 'lastName');
  const student = students.find(({ id }) => id === sid);
  const header = readStudentHeader(cid, sid);
  const { designations, level, letter, missing, excused, late } = header;
  const { before, after } = neighbours(students, sid);
  const step = (way, to) => `${way} student${to ? `: ${to.name}` : ''}`;
  return {
    name: student.name,
    tags: designations.map(tag => [`${tag.code} ${tag.name}`, designationTip(tag), tag.isLowIncidence]),
    isIep: designations.some(({ needsIep }) => needsIep),
    isModified: designations.some(({ isModified }) => isModified),
    facts: [student.pronouns, student.number, header.birthday].filter(Boolean),
    owed: [missing, excused, late].map(titles => titles.join('\n') || null),
    level: level && [level.text, level.word],
    letter: letter && [letter.text, letter.percent],
    steps: [step('Previous', before), step('Next', after)],
    tabs: tabsOf(readTabCounts(cid, sid), header).map(({ name, figure, needs }) => [name, figure, needs]),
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
  'an end of the class': ({ steps }) => steps[0] === 'Previous student',
  ...Object.fromEntries(
    [
      /^[1-9] Missing$/, /^Not Scored$/, /^[12] of 2 Scored$/, /^0 of 2 Proficient$/, /^[12] of 2 Proficient$/,
      /^1 Piece$/, /^[02-9] Pieces$/, /^[1-9] to Grade$/, /^1 Note$/, /^[023] Notes$/, /^1 Goal$/, /^4 Goals$/,
      /^[1-9] Reflections?$/, /^[1-9] to Answer$/,
    ].map(figure => [String(figure), ({ tabs }) => tabs.some(([, said]) => figure.test(said))]),
  ), // prettier-ignore
};

let classes = 0;
const reached = new Set();
const same = fc.property(madeUpClass, made => {
  const cid = 'stu' + classes++; // a new class each time: nothing kept from the last one
  seed(cid, made);
  setActiveCourse(cid);
  for (let i = 0; i < STUDENTS; i++) {
    const drawn = today(cid, 's' + i);
    expect(drawn.name, 'today’s page drew the student').toBeTruthy();
    expect(rebuilt(cid, 's' + i)).toEqual(drawn);
    for (const [name, isIn] of Object.entries(REACHED)) if (isIn(drawn)) reached.add(name);
  }
});

it(`says the same as today's page on ${RUNS} made-up classes`, { timeout: 20000 + RUNS * 400 }, () => {
  fc.assert(same, { numRuns: RUNS });
  expect(Object.keys(REACHED).filter(name => !reached.has(name))).toEqual([]);
});
