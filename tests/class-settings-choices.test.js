/**
 * What Class Settings' switches, choices and files hold, read back from where they are kept. Demo Mode's class.
 */
import { CID, setStyle, useDemoClass } from './helpers/demo-class.js';
import { signIn } from './helpers/pin-save-paths.js';
import { afterEach, expect, it, vi } from 'vitest';
import { makeCards, readUntil, setUntil } from '../data-api/cards.ts';
import { noteChoice } from '../data-api/changes.ts';
import { checkStudent, readOverallNow } from '../data-api/checkStudent.ts';
import { addStudent } from '../data-api/enrolment.ts';
import { readGradingSetup, saveLevelOrder, saveSetup } from '../data-api/gradingSetup.ts';
import { dismissCategoryNotice, readCategoryNotice, readPercentSetup, savePercent } from '../data-api/percentSetup.ts';
import { createClass } from '../data-api/newClass.ts';
import { askForOptions, mayChangeStudents } from '../data-api/pageStudents.ts';
import { readPageSwitches, setExtra } from '../data-api/pageSwitches.ts';
import {
  copyReflection,
  deleteReflection,
  readReflections,
  setCloses,
  setFamilyWords,
  setQuestionCores,
  turnOn,
} from '../data-api/reflections.ts';
import { withdrawnRecords } from '../data-api/withdrawnRecords.ts';
import { untilChoices, untilSaid } from '../features/class-settings/model/cards.ts';
import { partLines, planCopy, PARTS_AT_FIRST } from '../features/class-settings/model/copySetup.ts';
import { askSetup } from '../features/class-settings/model/grading.ts';
import { reflectCards } from '../features/class-settings/model/reflect.ts';
import {
  changeOf,
  deletingCategory,
  dropCategory,
  editPercent,
  moveWork,
  savedOthers,
  workIn,
} from '../features/class-settings/model/percentDraft.ts';
import { askDeleteOnly, noticeSaid } from '../features/class-settings/model/percentWords.ts';
import { makeOwn, NEW_CLASS, typeName, wantedOf } from '../features/class-settings/model/newClass.ts';

useDemoClass();
globalThis.reportError ??= error => console.error(error);
afterEach(() => vi.useRealTimers());
const students = () => getStudents(CID).map(({ id }) => id);
const levels = () => students().map(id => formatLevel(CID, getOverallProficiency(CID, id)));
const made = async (grade, name = `Class ${grade}`) => {
  const draft = typeName({ ...makeOwn(NEW_CLASS), typedGrade: grade }, name);
  const { classId } = await createClass(wantedOf(draft));
  noteChoice();
  return classId;
};

it('starts a class with its Student Page off, on the Mean at 65, with its levels in its grade’s order (H1 K20 K24 R6)', async () => {
  const young = await made('9');
  const old = await made('10');
  expect(readPageSwitches(young)).toMatchObject({ isOn: false, extras: null });
  expect(readGradingSetup(young)).toMatchObject({ method: 'average', newer: 65, levels: 'asc' });
  expect(readGradingSetup(old).levels).toBe('desc');
});

it('keeps each switch by itself, all off at first (H13 H15 H16)', async () => {
  const id = await made('8');
  setStudentPageSwitch(id, true, 'on_return');
  noteChoice();
  const off = { sendWork: false, reflect: false, overall: false };
  expect(readPageSwitches(id).extras).toEqual(off);
  for (const extra of ['sendWork', 'reflect', 'overall']) {
    setExtra(id, extra, true);
    await vi.waitFor(() => expect(readPageSwitches(id).extras).toEqual({ ...off, [extra]: true }));
    setExtra(id, extra, false);
    await vi.waitFor(() => expect(readPageSwitches(id).extras).toEqual(off));
  }
});

it('offers a student’s own settings only while the class’s page is on (J12)', async () => {
  await askForOptions(CID);
  expect(mayChangeStudents(CID)).toBe(true);
  setStudentPageSwitch(CID, false, 'on_return');
  noteChoice();
  expect([mayChangeStudents(CID), readPageSwitches(CID).extras]).toEqual([false, null]);
});

it('ends cards with the course, or on June 30 with no reporting date ahead, and says when that day has gone (I12 I13)', () => {
  const [end] = getReportingTerms(CID)
    .map(({ ends_on }) => ends_on)
    .sort()
    .reverse();
  expect(readUntil(CID)).toMatchObject({ day: end, chosen: null, hasReporting: true });
  setUntil(CID, '2020-02-03', () => {});
  noteChoice();
  expect(untilSaid(readUntil(CID))).toMatch(/^Cards stopped working after Feb\.? 3\.$/);
  setUntil(CID, null, () => {});
  saveReportingTerms(CID, []);
  noteChoice();
  const until = readUntil(CID);
  expect(until.day).toMatch(/-06-30$/);
  expect(untilChoices(until)[0].name).toMatch(/^End of the School Year, Jun/);
});

it('makes cards 250 at a time, and stops once the screen has gone (I18)', async () => {
  const asks = students().flatMap((studentId, at) =>
    Array.from({ length: 25 }, () => ({ studentId, replaces: null, at })),
  );
  expect(asks.length).toBeGreaterThan(500);
  const asked = [];
  // One answer for each student asked about, whichever batch: the batches are counted by the looks at the screen.
  const isHere = () => asked.push('look') < 3;
  await makeCards(CID, asks, isHere);
  expect(asked).toHaveLength(3);
  const all = [];
  await makeCards(CID, asks, () => all.push('look') > 0);
  expect(all).toHaveLength(Math.ceil(asks.length / 250));
});

it('dates a new student by the class’s own clock (C10)', async () => {
  vi.useFakeTimers({ now: new Date('2026-11-02T11:00:00Z') }); // 3 am in Vancouver, already the 3rd in Kiritimati
  const row = { firstName: 'Zed', lastName: 'Test', preferred: '', pronouns: '', number: '', born: '', codes: [] };
  const datedIn = timezone => {
    updateCourse(CID, { timezone });
    saveCourseConfig(CID, { ...getCourseConfig(CID), timezone });
    addStudent(CID, row);
    return getStudents(CID).at(-1);
  };
  const newest = tz => {
    const before = new Set(students());
    datedIn(tz);
    return getStudents(CID).find(({ id }) => !before.has(id)).enrolledDate;
  };
  expect([newest('America/Vancouver'), newest('Pacific/Kiritimati')]).toEqual(['2026-11-02', '2026-11-03']);
});

it('Check With a Student reads the year so far whatever term is set (W3 W5)', () => {
  setStyle('both');
  const [first] = students();
  const read = () => {
    noteChoice();
    const { overall, course, categories } = checkStudent(CID, first, null);
    return {
      overall,
      course,
      categories,
      was: readOverallNow(CID, first),
    };
  };
  const year = read();
  setActiveTerm(CID, 1);
  const inTerm = read();
  setActiveTerm(CID, null);
  expect(inTerm).toEqual(year);
  expect(year.course).not.toBe('');
  expect(year.overall).toBe(studentGradeSummary(CID, first).text);
  expect(year.categories.map(({ weight }) => weight)).toEqual(getCategories(CID).map(({ weight }) => weight));
  setStyle('proficiency');
  expect(checkStudent(CID, first, null)).toMatchObject({ course: '', categories: [] });
});

it('changes the order of the levels and no grade (R5)', () => {
  const before = levels();
  const [was, to] = readGradingSetup(CID).levels === 'asc' ? ['asc', 'desc'] : ['desc', 'asc'];
  expect(levelOrderFor(CID)[0]).toBe(was === 'asc' ? 1 : 4);
  expect(saveLevelOrder(CID, to)).toBe(true);
  noteChoice();
  expect([getCourseConfig(CID).levelOrder, levelOrderFor(CID)[0]]).toEqual([to, to === 'asc' ? 1 : 4]);
  expect(levels()).toEqual(before);
});

it('counts each course equally in the overall only, after saying how many it changes (T4 T5 T6)', () => {
  setStyle('both');
  const map = JSON.parse(JSON.stringify(getLearningMap(CID)));
  map.subjects = [...map.subjects.slice(0, 1), { id: 'second', name: 'Second Course', color: '#123456' }];
  map.sections = map.sections.map((section, at) => ({ ...section, subject: at < 2 ? 'second' : map.subjects[0].id }));
  saveLearningMap(CID, map);
  saveCourseConfig(CID, { ...getCourseConfig(CID), coursesCountEqually: false });
  noteChoice();
  const percents = () => students().map(id => getCourseLetterData(CID, id)?.R);
  // In a Both class the level comes first: "3.1 · 78%".
  const figures = () => levels().map(level => level.split(' · ')[0]);
  const [before, percent] = [figures(), percents()];
  const question = askSetup(CID, { areCoursesEqual: true });
  expect(question.title).toBe('Count Each Course Equally?');
  expect(question.words.at(-1)).toMatch(/already printed or sent/i);
  saveSetup(CID, { areCoursesEqual: true });
  noteChoice();
  const moved = figures().filter((level, at) => level !== before[at]).length;
  expect(moved).toBeGreaterThan(0);
  expect(question.words[0]).toContain(`for ${moved} of your ${before.length} students`);
  expect(percents()).toEqual(percent);
  expect(askSetup(CID, { areCoursesEqual: false }).title).toBe('Count Courses by Their Competencies?');
});

it('copies a reflection turned off, keeps its words and Core Competencies, and one with answers (L15 L16 L18 L19)', async () => {
  const other = await made('9', 'Other');
  await Questionnaires.load(CID);
  noteChoice();
  const all = () => readReflections(CID);
  const own =
    all().find(({ kind, hasAnswers }) => kind === 'custom' && hasAnswers) ?? all().find(each => each.hasAnswers);
  expect(await setFamilyWords(CID, own.id, 'She is proud of her lab.')).toBe(true);
  const [question] = own.questions.filter(({ kind }) => kind !== 'section');
  expect(await setQuestionCores(CID, own.id, question.id, ['CT'])).toBe(true);
  const now = all().find(({ id }) => id === own.id);
  expect(now.familyWords).toBe('She is proud of her lab.');
  expect(now.questions.find(({ id }) => id === question.id).cores).toEqual(['CT']);
  expect(await deleteReflection(CID, own.id)).toBe('answered');
  expect(all().some(({ id }) => id === own.id)).toBe(true);
  expect(await copyReflection(CID, own.id, other)).toBe(true);
  await Questionnaires.load(other);
  noteChoice();
  expect(readReflections(other).at(-1)).toMatchObject({ title: own.title, state: 'off', answered: [] });
});

it('Download Records reads a score the same from this device and from the server (E11 E12)', async () => {
  const [{ id }] = getStudents(CID);
  const piece = { ...getAssessments(CID)[0], id: 'quiz-x', title: 'Quiz X', scoreMode: 'points', maxPoints: 12 };
  piece.quizDroppedPoints = 2;
  saveAssessments(CID, [...getAssessments(CID), piece]);
  const tag = getAllTags(CID)[0];
  saveScores(CID, {
    ...getScores(CID),
    [id]: [
      { id: 'one', assessmentId: 'quiz-x', tagId: tag.id, score: 8, date: '2026-10-05', comment: 'He said "yes"' },
    ],
  });
  withdrawStudent(CID, id);
  noteChoice();
  const linesOf = async () => (await withdrawnRecords(CID, id)).text.replace('\uFEFF', '').split('\n');
  const [head, ...here] = await linesOf();
  expect(head).toBe(
    '"Record","Date","Assessment","Competency or Criterion","Score","Status or Type","Comment or Text"',
  );
  const score = here.find(line => line.includes('Quiz X'));
  expect(score).toBe(`"Score","2026-10-05","Quiz X","${tag.label}","8 / 10","","He said ""yes"""`);

  const [entry] = getWithdrawnStudents(CID);
  entry.records = {};
  noteChoice();
  const server = signIn();
  window.isDemoMode = () => false;
  const sent = { date: '2026-10-05', assessment: 'Quiz X', score_mode: 'points', max_points: 12, value: 8 };
  const row = { date: '2026-10-05', assessment: 'Lab', value: 3, modifier: 1 };
  server.fake.rpc = () =>
    Promise.resolve({
      data: {
        scores: [{ ...sent, comment: 'He said "yes"' }],
        tag_scores: [{ ...row, competency: 'Questioning' }],
        rubric_scores: [{ ...row, criterion: 'Method' }],
      },
      error: null,
    });
  try {
    const [, ...there] = await linesOf();
    expect(there).toEqual([
      '"Score","2026-10-05","Quiz X","","8 / 10","","He said ""yes"""',
      '"Competency Score","2026-10-05","Lab","Questioning","3+","",""',
      '"Rubric Score","2026-10-05","Lab","Method","3+","",""',
    ]);
  } finally {
    server.signOut();
  }
});

it('moves a deleted category’s work with Save and not before, and the last one goes once asked (U19 U20)', async () => {
  setStyle('letter');
  const start = editPercent(CID);
  const [labs, to] = start.categories;
  const its = workIn(CID, start, labs.id).map(({ id }) => id);
  expect(its.length).toBeGreaterThan(0);
  expect(deletingCategory(CID, start, labs.id)).toBe('move');
  expect(savedOthers(start, labs.id)[0].id).toBe(to.id);
  const moved = dropCategory(moveWork(CID, start, labs.id, to.id), labs.id);
  const inLabs = () => getAssessments(CID).filter(({ categoryId }) => categoryId === labs.id).length;
  expect(inLabs()).toBe(its.length);
  const rest = moved.categories.map((each, at) => ({ ...each, weight: at ? 0 : 100 }));
  await savePercent(CID, changeOf({ ...moved, categories: rest }));
  noteChoice();
  expect(inLabs()).toBe(0);
  const now = editPercent(CID);
  expect(workIn(CID, now, to.id).map(({ id }) => id)).toEqual(expect.arrayContaining(its));

  // One left, with every piece in it: asked first, then the % counts all work by its points.
  let last = now;
  for (const { id } of now.categories.slice(1)) last = dropCategory(moveWork(CID, last, id, to.id), id);
  await savePercent(CID, changeOf({ ...last, categories: [{ ...last.categories[0], weight: 100 }] }));
  noteChoice();
  const only = editPercent(CID);
  const work = workIn(CID, only, to.id).length;
  expect(deletingCategory(CID, only, to.id)).toBe('ask');
  expect(askDeleteOnly(work).words[0]).toMatch(
    new RegExp(`^${work} assessments will have no category\\. .*it can change`),
  );
  await savePercent(CID, changeOf(dropCategory(only, to.id)));
  noteChoice();
  expect(readPercentSetup(CID).categories).toEqual([]);
  expect(getCourseLetterData(CID, students()[0]).R).toBeGreaterThan(0);
});

it('a list an older FullVision kept is said and let go, and never saved by itself (U32)', () => {
  const saved = getCategories(CID);
  saveCategoryDraft(CID, { rows: [{ name: 'Mine', weight: 100, calcMode: 'points' }] });
  noteChoice();
  const notice = readCategoryNotice(CID);
  expect(notice).toMatchObject({ kind: 'kept', typed: [{ name: 'Mine', weight: 100 }] });
  expect(noticeSaid(notice)).toMatch(/^Your unsaved category changes were kept on this computer/);
  expect(getCategories(CID)).toEqual(saved);
  dismissCategoryNotice(CID);
  expect([readCategoryNotice(CID), getCategories(CID)]).toEqual([null, saved]);
});

it('a class with no categories offers none to copy, and the other keeps its own (W15)', async () => {
  const bare = await made('9', 'Philosophy 12');
  const line = partLines(bare).find(({ id }) => id === 'categories');
  expect(line).toMatchObject({ value: 'none in Philosophy 12', isOff: true });
  expect(partLines(CID).find(({ id }) => id === 'categories').isOff).toBe(false);
  const plan = planCopy(
    bare,
    CID,
    PARTS_AT_FIRST.filter(id => id !== 'categories'),
  );
  expect([plan.categories, plan.removed, plan.work]).toEqual([[], [], []]);
});

it('a reflection past its date is Off, and On opens it again with no date (L10)', async () => {
  await Questionnaires.load(CID);
  noteChoice();
  const { id } = readReflections(CID).find(({ state }) => state === 'open');
  const card = () => reflectCards(CID, readReflections(CID), null).find(each => each.reflection?.id === id);
  expect(card().isOn).toBe(true);
  await setCloses(CID, id, '2020-02-01');
  expect(card()).toMatchObject({ isOn: false, reflection: { state: 'closed', stateWords: 'Closed Feb 1' } });
  await turnOn(CID, card().turnOn);
  expect(card()).toMatchObject({ isOn: true, reflection: { closes: '' } });
});
