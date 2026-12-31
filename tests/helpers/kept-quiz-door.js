/**
 * The same made-up class put in the new data layer (data-api/), which the live site runs on, with the server Demo Mode has in
 * the database's place. A test that uses this has vi.mock put data-api/'s files where data-api/'s are, as
 * scripts/new-door.mjs does in the live site's build.
 */
import { askedIn, CID, levelFrom, levelText, paper, withMarking } from './kept-quiz-class.js';
import { classGrades } from '../../data-api/classGrades.ts';
import { noteChoice, tellPages } from '../../data-api/changes.ts';
import { layer, openFor, putTogether } from '../../data-api/parts.ts';
import { openClassList } from '../../layer/class-list.ts';
import { demoServer } from '../../layer/demo/server.ts';
import { overallShown } from '../../layer/grades/overall.ts';
import { memoryStore } from '../../layer/memory-store.ts';

export const TEACHER = 'teacher';
const thing = (kind, id, fields) => ({ thing: kind, id, fields });
const byKey = rows => Object.fromEntries(rows);
const each = (row, put) => byKey(Object.entries(row ?? {}).map(([id, value]) => [id, put(value)]));

const classRow = ({ id = CID, style, returns, scale, sendWork }) =>
  thing('class', id, {
    ...{ name: 'Science 8', grade: '8', timeZone: 'America/Vancouver', gradingStyle: style, method: 'average' },
    ...{ returns, studentPage: true, ...(scale && { scale }), ...(sendWork && { sendWork }) },
  });

const studentRows = ([id, firstName, lastName], position) => [
  thing('person', `person-${id}`, { firstName, lastName }),
  thing('student', id, { person: `person-${id}`, position }),
];

const settingsOf = ({ corrections, ...quiz }) => ({
  ...{ shufflesQuestions: true, shufflesChoices: true, shows: 'answers', showsTotal: false, afterDue: 'keep' },
  ...{ ...quiz, openUntil: null, corrections: corrections === 'none' ? 'nothing' : corrections },
});

const workRow = ({ id, title, date, scoring, outOf, competencies, quiz }, position) => ({
  ...thing('assessment', id, {
    ...{ title, assigned: date, isDraft: false, position, scoring, competencies, factor: 1 },
    ...(outOf && scoring === 'points' && { outOf }),
    ...(quiz && { kind: 'quiz', quiz: settingsOf(quiz) }),
  }),
  madeAt: `2026-09-01T00:00:0${position}.000Z`,
});

const questionRow = work => (question, position) => {
  const { id, kind, prompt, points, competency, choices, isMultiple, body, forEveryone, key, accepted } = question;
  return thing('question', id, {
    ...{ work, kind, prompt, points, competency, position, isMultiple: isMultiple ?? false },
    ...(choices && { choices }),
    ...(body && { body }),
    ...(forEveryone && { forEveryone }),
    answer: { ...key, ...(accepted && { accepted }) },
  });
};

export const tryRow = ({ id, student, work, number, answers, fixes }, asked = Object.keys(answers)) =>
  thing('try', id, {
    asked: { questions: asked, choices: {} },
    ...{ student, work, place: number, answers: each(answers, ([said]) => said) },
    fixes: each(fixes, ([answer, why = null]) => ({ answer, why })),
    ...{ startedAt: `2026-11-1${number}T18:00:00.000Z`, sentAt: `2026-11-1${number}T18:00:00.000Z`, isReopened: false },
  });

const openTry = ({ student, work, isAnswering, isReopened }) =>
  thing('try', `open-${work}-${student}`, {
    ...{ student, work, place: 9, answers: {}, isReopened: !!isReopened, sentAt: null },
    startedAt: isAnswering ? '2026-11-17T18:00:00.000Z' : null,
  });

function partsOf(told, { status, levels = {}, points, outOf = null, later }, { scoring }, tries) {
  const put = scoring === 'complete' ? { complete: points > 0 } : { points, outOf };
  return [
    ...(status ? [{ part: 'status', put: status }] : []),
    ...(later ? [{ part: 'writeOn', put: later }] : []),
    ...Object.entries(levels).map(([competency, text]) => ({ part: 'level', competency, put: levelFrom(text) })),
    ...(points === undefined ? [] : [{ part: 'score', put }]),
    ...tries.flatMap(partsOfTry),
  ];
}

const remarkOn = (id, question, text) =>
  text ? [{ part: 'remark', try: id, question, put: { text, onlyMe: false } }] : [];

function partsOfTry({ id, answers, reviews = {} }) {
  const assessed = Object.entries(answers).flatMap(([question, [, points = null, level = null, note]]) => {
    const put = points !== null ? { points } : level === null ? null : { level };
    return [...(put ? [{ part: 'assessed', try: id, question, put }] : []), ...remarkOn(id, question, note)];
  });
  const reviewed = Object.entries(reviews).flatMap(([question, [reason, points = null, note]]) => [
    ...(reason ? [{ part: 'review', try: id, question, put: points === null ? { reason } : { reason, points } }] : []),
    ...remarkOn(id, question, note),
  ]);
  return [...assessed, ...reviewed];
}

export function classOf(told) {
  const things = [
    classRow(told),
    ...told.competencies.map(([id, name], position) => thing('competency', id, { name, words: '', position })),
    ...told.students.flatMap(studentRows),
    ...told.work.map(workRow),
    ...told.work.flatMap(({ id, questions = [] }) => questions.map(questionRow(id))),
    ...told.tries.map(sent => tryRow(sent, askedIn(told, sent.work))),
    ...told.marks.filter(mark => mark.isAnswering || mark.isReopened).map(openTry),
  ];
  const marks = told.work.flatMap(piece =>
    told.students.flatMap(([student]) => {
      const isTheirs = row => row.student === student && row.work === piece.id;
      const parts = partsOf(told, told.marks.find(isTheirs) ?? {}, piece, told.tries.filter(isTheirs));
      return parts.length ? [{ student, work: piece.id, parts }] : [];
    }),
  );
  return { things, marks };
}

let server;
let stopTelling = () => undefined;

/** Opens the class as a teacher does: the server gives it, and this device keeps it. */
export async function openDoor(told) {
  server = await openAll([[CID, classOf(told)]]);
  await sendNow();
}

/** The server, with these classes, and each of them open here. */
export async function openAll(classes) {
  const made = new Map(classes);
  const demo = demoServer({
    now: () => Date.now(),
    classIds: () => [...made.keys()],
    classOf: id => made.get(id) ?? { things: [] },
    isOwn: id => id === TEACHER,
  });
  const store = memoryStore('kept');
  const parts = putTogether({ teacher: TEACHER, server: demo, store, door: demo.door, changed: () => undefined });
  const list = await openClassList({ teacher: TEACHER, server: demo, store, changes: parts.changes });
  await list.refresh();
  for (const id of made.keys()) await parts.changes.open(id);
  openFor({ ...parts, classes: list });
  stopTelling();
  stopTelling = tellPages(parts.changes);
  return demo;
}

/** Sends what was done here, and has what is new. */
async function sendNow() {
  await layer().changes.send([CID]);
  noteChoice();
}

/** A student sends another try. */
export async function sendTry(sent) {
  server.take(CID, [tryRow(sent)]);
  await sendNow();
}

/** The answers counted as right beside a question's own, as the server has them. */
export async function acceptedOnServer(question) {
  await sendNow();
  const { things } = await server.exchange({ device: 'another', classId: CID, since: null, changes: [] });
  return things.find(({ id }) => id === question).fields.answer.accepted ?? [];
}

/** What each student has on a quiz, read from the server as another device would. */
export async function marksOnServer(told, { id, scoring }) {
  await sendNow();
  const { marks } = await server.exchange({ device: 'another', classId: CID, since: null, changes: [] });
  const partsFor = student => marks.find(mark => mark.student === student && mark.work === id)?.parts ?? [];
  const own = student => {
    const put = partsFor(student).find(({ part }) => part === 'score')?.put;
    if (scoring === 'levels')
      return byKey(
        partsFor(student)
          .filter(held => held.part === 'level' && held.put)
          .map(held => [held.competency, levelText(held.put.level, held.put.sign)]),
      );
    if (!put) return {};
    return { points: put.points ?? Number(put.complete), ...(put.outOf && { outOf: put.outOf }) };
  };
  return withMarking(told, own, student => {
    const kept = partsFor(student).find(({ part }) => part === 'quiz')?.put;
    return kept ? [[layer().things.read(CID, 'try', kept.try).place, kept]] : [];
  });
}

export function gradesOnDoor(told) {
  const grades = classGrades(CID);
  return byKey(
    told.students.map(([student]) => {
      const { level, percent, letter } = grades.course(student);
      const competencies = told.competencies.map(([id]) => grades.competency(student, id));
      const figures = [level, percent, letter, grades.overall(student), ...competencies];
      return [student, [overallShown(grades, student).text, ...figures.map(paper)]];
    }),
  );
}
