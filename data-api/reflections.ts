// The reflections a class's students answer on their page: About Me, each reporting period's with its Goal Check-In, and
// the teacher's own. What students write in them is in reflectAnswers.ts.
import { may } from './access.ts';
import { kept, noteChoice } from './changes.ts';
import type { Fields } from './check.ts';
import { fieldsOf, handBack, listOf, numberOf, oneOf, textOf } from './check.ts';
import type { ClassId, StudentId } from './ids.ts';
import { toStudentId } from './ids.ts';
import './layer.ts';
import type { ReflectQuestion } from './reflectQuestions.ts';
import { questionOf, toRow } from './reflectQuestions.ts';
import { CORE_COMPETENCIES } from '../shared/constants.ts';
import { COURSES } from '../shared/data.ts';
import { getStudents } from '../shared/data-roster.ts';
import { _safeLSSet, _safeParseLS } from '../shared/data-local-copies.ts';
import { Questionnaires } from '../shared/questionnaires.ts';

const KINDS = ['about_me', 'core_reflection', 'goal_checkin', 'custom'] as const;
type Kind = (typeof KINDS)[number];

export interface Reflection {
  readonly id: string;
  readonly kind: Kind;
  readonly title: string;
  /** A ready-made one's theme, or the teacher's description. */
  readonly about: string;
  /** The report it is for, or null. */
  readonly report: number | null;
  /** The grade its theme is for, or null. */
  readonly grade: number | null;
  /** open: in the students' Reflect tab now. closed: on, and past its last day. */
  readonly state: 'open' | 'closed' | 'upcoming' | 'off';
  /** "Closed Feb 1" */
  readonly stateWords: string;
  /** "Until Feb 1", or "Until you turn it off". '' when it isn't open. */
  readonly untilWords: string;
  /** Its last day, or ''. */
  readonly closes: string;
  readonly questions: readonly ReflectQuestion[];
  /** The words for a report card, to paste into MyEd. */
  readonly familyWords: string;
  /** Those in the class who have. */
  readonly answered: readonly StudentId[];
  /** Somebody has, in the class now or not: it can't be deleted then. */
  readonly hasAnswers: boolean;
  /** Its Goal Check-In, or null. */
  readonly checkIn: Reflection | null;
}

const rowsOf = (classId: ClassId): readonly Fields[] => listOf(Questionnaires.list(classId)).map(fieldsOf);
const rowOf = (classId: ClassId, id: string): Fields | null => rowsOf(classId).find(row => row['id'] === id) ?? null;
const liveQuestions = (row: Fields): readonly Fields[] =>
  listOf(row['questions'])
    .map(fieldsOf)
    .filter(question => !question['archived']);

function toReflection(classId: ClassId, row: Fields): Reflection {
  const id = textOf(row['id']);
  const status = Questionnaires.status({
    is_on: Boolean(row['is_on']),
    opens_on: textOf(row['opens_on']) || null,
    closes_on: textOf(row['closes_on']) || null,
  });
  const here = new Set(listOf(getStudents(classId)).map(student => fieldsOf(student)['id']));
  const answered = listOf(row['answered']);
  const child = rowsOf(classId).find(each => each['kind'] === 'goal_checkin' && each['parent_id'] === id);
  return {
    id,
    kind: oneOf(row['kind'], KINDS) ?? 'custom',
    title: textOf(row['title']),
    about: textOf(row['theme']),
    report: numberOf(row['report_period']),
    grade: Number(/^core-(\d+)-/.exec(textOf(row['template_id']))?.[1]) || null,
    state: oneOf(status.state, ['open', 'closed', 'upcoming', 'off']) ?? 'off',
    stateWords: status.text,
    untilWords: textOf(fieldsOf(status)['until']),
    closes: textOf(row['closes_on']),
    questions: liveQuestions(row).map(questionOf),
    familyWords: textOf(row['myed_comment']),
    answered: answered.filter(student => here.has(student)).map(toStudentId),
    hasAnswers: answered.length > 0,
    checkIn: child ? toReflection(classId, child) : null,
  };
}

/** Null until they have been read. The teacher's own come oldest first. */
export const readReflections = kept((classId: ClassId): readonly Reflection[] | null => {
  if (!Questionnaires.loaded(classId)) return null;
  return rowsOf(classId)
    .filter(row => !row['parent_id'])
    .slice()
    .sort((a, b) => textOf(a['created_at']).localeCompare(textOf(b['created_at'])))
    .map(row => toReflection(classId, row));
});

/** Each one and each Goal Check-In on its own, by the day it opens, as the server lists them. None until they are read. */
export const readEachReflection = kept((classId: ClassId): readonly Reflection[] =>
  rowsOf(classId).map(row => toReflection(classId, row)),
);

/** What students sent since shows when it is older than this, in milliseconds. */
const FRESH = 15_000;

export function askForReflections(classId: ClassId): void {
  if (Questionnaires.loaded(classId)) Questionnaires.refreshIfStale(classId, FRESH, noteChoice);
  else Questionnaires.load(classId).then(noteChoice, reportError);
}

/** A ready-made reflection, before the class has it. */
export interface ReadyMade {
  readonly id: string;
  readonly about: string;
  readonly questions: readonly ReflectQuestion[];
}
function readyMade(found: unknown): ReadyMade | null {
  const template = fieldsOf(found);
  const id = textOf(template['id']);
  if (!id) return null;
  return { id, about: textOf(template['theme']), questions: listOf(template['questions']).map(questionOf) };
}
export const readAboutMe = (): ReadyMade | null => readyMade(Questionnaires.template('about-me'));
export const readCheckIn = (): ReadyMade | null => readyMade(Questionnaires.template('goal-checkin'));
/** A grade's reflection for a report, with that grade's theme. */
export const readForReport = (grade: number, report: number): ReadyMade | null =>
  readyMade(Questionnaires.reflectionTemplate(grade, report));

/** The report being worked toward: 1 to December, 2 to March, then 3. */
export const reportNow = (): number => Questionnaires.periodFor(new Date());
/** 8 to 12, or null for a class with none or more than one. */
export const readOneGrade = (classId: ClassId): number | null =>
  Questionnaires.courseGrade({ gradeLevel: textOf(fieldsOf(COURSES[classId])['gradeLevel']) });

export const readCores = (): readonly { readonly id: string; readonly name: string }[] =>
  CORE_COMPETENCIES.map(({ id, label }) => ({ id, name: label }));

/* Changing them. Each saves whole, after any save of it already on its way. */

const saving = new Map<string, Promise<unknown>>();

/** False when it couldn't be saved. */
async function save(classId: ClassId, id: string, change: (row: Fields) => Fields): Promise<boolean> {
  if (!may(classId, 'manage')) return false;
  const run = (saving.get(id) ?? Promise.resolve()).then(async () => {
    const row = rowOf(classId, id);
    if (!row) return false;
    const whole = { ...row, questions: [...liveQuestions(row)] };
    return Boolean(await Questionnaires.save(classId, handBack({ ...whole, ...change(whole) })));
  });
  const done = run.catch(() => {});
  saving.set(id, done);
  return run.finally(noteChoice);
}

const withQuestions = (row: Fields, change: (questions: readonly Fields[]) => readonly Fields[]) => ({
  questions: [...change(liveQuestions(row))],
});
const oneChanged = (questionId: string, change: Fields) => (row: Fields) =>
  withQuestions(row, questions => questions.map(each => (each['id'] === questionId ? { ...each, ...change } : each)));

export const setQuestionWords = (classId: ClassId, id: string, questionId: string, words: string): Promise<boolean> =>
  save(classId, id, oneChanged(questionId, { prompt: words }));
export const setQuestionCores = (
  classId: ClassId,
  id: string,
  questionId: string,
  cores: readonly string[],
): Promise<boolean> => save(classId, id, oneChanged(questionId, { core_ids: [...cores] }));

/** A written answer, at the end. */
export const addQuestion = (classId: ClassId, id: string, words: string): Promise<boolean> =>
  save(classId, id, row =>
    withQuestions(row, questions => [
      ...questions,
      { kind: 'text', prompt: words, options: {}, core_ids: [], teacher_only: false, prompt_translations: {} },
    ]),
  );

/** Takes a question out. What it answers with puts it back in its place, with any answers to it. */
export function removeQuestion(classId: ClassId, id: string, questionId: string): () => void {
  const was = liveQuestions(rowOf(classId, id) ?? {});
  const at = was.findIndex(each => each['id'] === questionId);
  const gone = was[at];
  save(classId, id, row => withQuestions(row, all => all.filter(each => each['id'] !== questionId))).catch(reportError);
  return () => {
    if (!gone) return;
    const back = (all: readonly Fields[]) => [...all.slice(0, at), gone, ...all.slice(at)];
    save(classId, id, row => withQuestions(row, back)).catch(reportError);
  };
}

export const setFamilyWords = (classId: ClassId, id: string, words: string): Promise<boolean> =>
  save(classId, id, () => ({ myed_comment: words }));

/** Its Goal Check-In closes with it. '' for no closing date. */
export async function setCloses(classId: ClassId, id: string, day: string): Promise<boolean> {
  const closes = () => ({ closes_on: day || null });
  const isSaved = await save(classId, id, closes);
  const child = rowsOf(classId).find(row => row['kind'] === 'goal_checkin' && row['parent_id'] === id);
  return child ? (await save(classId, textOf(child['id']), closes)) && isSaved : isSaved;
}

/** Shows at once. The sync dot says if it can't be sent. */
export function turnOff(classId: ClassId, id: string): void {
  if (!may(classId, 'manage')) return;
  Questionnaires.setOn(classId, id, false).then(noteChoice, reportError);
  noteChoice();
}

const addCheckIn = (classId: ClassId, of: Fields) =>
  Questionnaires.turnOn(classId, {
    kind: 'goal_checkin',
    template_id: 'goal-checkin',
    report_period: numberOf(of['report_period']),
    parent_id: textOf(of['id']),
    opens_on: textOf(of['opens_on']) || null,
    closes_on: textOf(of['closes_on']) || null,
  });

/** What is turned on: one the class has, or a ready-made one it hasn't. */
export type TurnOn =
  | { readonly id: string }
  | { readonly kind: 'about_me' | 'core_reflection'; readonly readyMade: string; readonly report: number | null };

/** Opens it today with no closing date. A report's reflection brings its Goal Check-In the first time. False when it
 * couldn't be. */
export async function turnOn(classId: ClassId, what: TurnOn): Promise<boolean> {
  if (!may(classId, 'manage')) return false;
  const isKept = 'id' in what;
  const spec = isKept
    ? { id: what.id }
    : { kind: what.kind, template_id: what.readyMade, report_period: what.report, closes_on: null };
  const on: unknown = await Questionnaires.turnOn(classId, spec).finally(noteChoice);
  if (!on) return false;
  const row = fieldsOf(on);
  const child = rowsOf(classId).find(each => each['kind'] === 'goal_checkin' && each['parent_id'] === row['id']);
  if (row['kind'] === 'core_reflection' && !child) await addCheckIn(classId, row);
  // A closing date that went from the reflection goes from its Goal Check-In.
  else if (child && textOf(child['closes_on']) !== textOf(row['closes_on']))
    await save(classId, textOf(child['id']), () => ({ opens_on: row['opens_on'], closes_on: row['closes_on'] }));
  noteChoice();
  return true;
}

export async function setCheckIn(classId: ClassId, id: string, isOn: boolean): Promise<void> {
  const row = rowOf(classId, id);
  if (!row || !may(classId, 'manage')) return;
  const child = rowsOf(classId).find(each => each['kind'] === 'goal_checkin' && each['parent_id'] === id);
  if (child) {
    const sent = Questionnaires.setOn(classId, textOf(child['id']), isOn);
    noteChoice();
    await sent;
  } else if (isOn) await addCheckIn(classId, row);
  noteChoice();
}

/** answered: a student has, so the server keeps it. */
export async function deleteReflection(classId: ClassId, id: string): Promise<'deleted' | 'answered' | 'failed'> {
  if (!may(classId, 'manage')) return 'failed';
  const { deleted, refused } = await Questionnaires.remove(classId, id).finally(noteChoice);
  return deleted ? 'deleted' : refused ? 'answered' : 'failed';
}

/** It is off there until it is turned on. */
export async function copyReflection(classId: ClassId, id: string, to: ClassId): Promise<boolean> {
  return may(to, 'manage') && Boolean(await Questionnaires.copyTo(classId, id, to));
}

/** One of the teacher's own, new when `id` is ''. */
export interface OwnReflection {
  readonly id: string;
  readonly title: string;
  readonly about: string;
  readonly closes: string;
  readonly isOn: boolean;
  readonly questions: readonly ReflectQuestion[];
}

const dayNow = (): string => new Date().toLocaleDateString('en-CA');

/** One turned on is open from today, and an old closing date goes. False when it couldn't be saved. */
export async function saveOwn(classId: ClassId, own: OwnReflection): Promise<boolean> {
  if (!may(classId, 'manage')) return false;
  const { id, title, about, isOn, questions } = own;
  const today = dayNow();
  const opened = textOf(rowOf(classId, id)?.['opens_on']);
  const opens = isOn && !(opened && opened <= today) ? today : opened;
  const row: unknown = await Questionnaires.saveCustom(classId, {
    id: id || null,
    title,
    theme: about,
    opens_on: opens || null,
    closes_on: isOn && own.closes < today ? null : own.closes || null,
    is_on: isOn,
    questions: handBack(questions.map(toRow)),
  }).finally(noteChoice);
  return Boolean(row);
}

/** One half built, as the builder keeps it. '' for none. */
export const readDraft = (classId: ClassId): string => textOf(_safeParseLS(`gb-reflection-draft-${classId}`, ''));
export const keepDraft = (classId: ClassId, draft: string): void =>
  void _safeLSSet(`gb-reflection-draft-${classId}`, JSON.stringify(draft));
