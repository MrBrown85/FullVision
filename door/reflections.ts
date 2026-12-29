// The reflections a class's students answer on their page: About Me, each reporting period's with its Goal Check-In, and
// the teacher's own. What students write in them is in reflectAnswers.ts.
import type { OwnReflection, Reflection, TurnOn } from '../data-api/reflections.ts';
import { oneOf } from '../data-api/check.ts';
import type { FormId } from '../layer/ids.ts';
import { Questionnaires } from '../shared/questionnaires.ts';
import { may } from './access.ts';
import { kept } from './changes.ts';
import type { ClassId } from './ids.ts';
import { bring, isHere } from './open.ts';
import { layer } from './parts.ts';
import type { Form, NewQuestion } from './reflectionForms.ts';
import { copied, formIn, fromTemplate, questionKept, questionShown, statusOf } from './reflectionForms.ts';

export {
  keepDraft,
  readAboutMe,
  readCheckIn,
  readCores,
  readDraft,
  readForReport,
  reportNow,
} from '../data-api/reflections.ts';
export type * from '../data-api/reflections.ts';

function toReflection(classId: ClassId, form: Form): Reflection {
  const status = statusOf(classId, form);
  const inClass = new Set(
    layer()
      .students.list(classId)
      .map(({ id }) => id),
  );
  const answered = layer()
    .forms.replies(classId, form.id)
    .flatMap(({ student }) => student ?? []);
  return {
    id: form.id,
    kind: form.kind,
    title: form.title,
    about: form.about ?? '',
    report: form.report,
    grade: Number(/^core-(\d+)-/.exec(form.template ?? '')?.[1]) || null,
    state: oneOf(status.state, ['open', 'closed', 'upcoming', 'off']) ?? 'off',
    stateWords: status.text,
    untilWords: status.until ?? '',
    closes: form.closes ?? '',
    questions: form.questions.map(questionShown),
    familyWords: form.familyWords ?? '',
    answered: answered.filter(student => inClass.has(student)),
    hasAnswers: answered.length > 0,
    checkIn: form.checkIn && toReflection(classId, form.checkIn),
  };
}

/** Null until the class is here. The teacher's own come oldest first. */
export const readReflections = kept((classId: ClassId): readonly Reflection[] | null =>
  isHere(classId)
    ? layer()
        .forms.list(classId)
        .map(form => toReflection(classId, form))
    : null,
);

/** Each one and each Goal Check-In on its own, by the day it opens. */
export const readEachReflection = kept((classId: ClassId): readonly Reflection[] =>
  layer()
    .forms.list(classId)
    .flatMap(form => (form.checkIn ? [form, form.checkIn] : [form]))
    .sort((one, other) => (one.opens ?? '').localeCompare(other.opens ?? ''))
    .map(form => toReflection(classId, form)),
);

/** They come with the class. */
export const askForReflections = (_classId: ClassId): void => undefined;

/** 8 to 12, or null for a class with none or more than one. */
export const readOneGrade = (classId: ClassId): number | null =>
  Questionnaires.courseGrade({ gradeLevel: layer().things.read(classId, 'class', classId)?.grade ?? '' });

/** Changes one the class has. False when it couldn't be. */
function change(classId: ClassId, id: string, to: (form: Form) => unknown): Promise<boolean> {
  const form = may(classId, 'manage') ? formIn(classId, id) : null;
  if (form) to(form);
  return Promise.resolve(form !== null);
}
const changeQuestions = (
  classId: ClassId,
  id: string,
  to: (questions: readonly NewQuestion[]) => readonly NewQuestion[],
): Promise<boolean> => change(classId, id, form => layer().forms.setQuestions(classId, form.id, to(form.questions)));
const changeQuestion = (classId: ClassId, id: string, question: string, put: Partial<NewQuestion>): Promise<boolean> =>
  changeQuestions(classId, id, all => all.map(each => (each.id === question ? { ...each, ...put } : each)));

export const setQuestionWords = (classId: ClassId, id: string, question: string, words: string): Promise<boolean> =>
  changeQuestion(classId, id, question, { words });
export const setQuestionCores = (
  classId: ClassId,
  id: string,
  question: string,
  cores: readonly string[],
): Promise<boolean> => changeQuestion(classId, id, question, { cores });

/** A written answer, at the end. */
export const addQuestion = (classId: ClassId, id: string, words: string): Promise<boolean> =>
  changeQuestions(classId, id, all => [
    ...all,
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- a new id, for a question
    { id: crypto.randomUUID() as string as NewQuestion['id'], words, kind: 'text' as const },
  ]);

/** Takes a question out. What it answers with puts it back in its place, with any answers to it. */
export function removeQuestion(classId: ClassId, id: string, question: string): () => void {
  const was = formIn(classId, id)?.questions ?? [];
  const at = was.findIndex(each => each.id === question);
  const gone = was[at];
  changeQuestions(classId, id, all => all.filter(each => each.id !== question)).catch(reportError);
  return () => {
    if (gone) changeQuestions(classId, id, all => [...all.slice(0, at), gone, ...all.slice(at)]).catch(reportError);
  };
}

export const setFamilyWords = (classId: ClassId, id: string, words: string): Promise<boolean> =>
  change(classId, id, form => layer().forms.set(classId, form.id, { familyWords: words }));

/** Its Goal Check-In closes with it. '' for no closing date. */
export const setCloses = (classId: ClassId, id: string, day: string): Promise<boolean> =>
  change(classId, id, form => {
    for (const each of [form, form.checkIn]) if (each) layer().forms.set(classId, each.id, { closes: day || null });
  });

export function turnOff(classId: ClassId, id: string): void {
  change(classId, id, form => layer().forms.set(classId, form.id, { isOn: false })).catch(reportError);
}

/** On from today, or from the day it was: one past its closing date, or not open yet, opens today. */
function daysOn(classId: ClassId, { opens, closes }: Pick<Form, 'opens' | 'closes'>) {
  const today = layer().today(classId);
  return { opens: opens && opens <= today ? opens : today, closes: closes && closes < today ? null : closes };
}

type Settings = Omit<Parameters<ReturnType<typeof layer>['forms']['make']>[1], 'title' | 'questions'>;
const makeReady = (classId: ClassId, template: string, settings: Settings): FormId | null => {
  const ready = fromTemplate(template);
  return ready && (layer().forms.make(classId, { ...ready, ...settings, isOn: true })?.id ?? null);
};
const addCheckIn = (classId: ClassId, { id, report, opens, closes }: Form): FormId | null =>
  makeReady(classId, 'goal-checkin', { kind: 'goal_checkin', parent: id, report, opens, closes });

/** Opens it today with no closing date. A report's reflection brings its Goal Check-In the first time. False when it
 * couldn't be. */
export function turnOn(classId: ClassId, what: TurnOn): Promise<boolean> {
  if (!may(classId, 'manage')) return Promise.resolve(false);
  const had = 'id' in what ? formIn(classId, what.id) : null;
  if (had) layer().forms.set(classId, had.id, { isOn: true, ...daysOn(classId, had) });
  const id =
    'id' in what
      ? had?.id
      : makeReady(classId, what.readyMade, { kind: what.kind, report: what.report, opens: layer().today(classId) });
  const form = id ? formIn(classId, id) : null;
  if (!form) return Promise.resolve(false);
  const { checkIn, opens, closes } = form;
  if (form.kind === 'core_reflection' && !checkIn) addCheckIn(classId, form);
  // A closing date that went from the reflection goes from its Goal Check-In.
  else if (checkIn && checkIn.closes !== closes) layer().forms.set(classId, checkIn.id, { opens, closes });
  return Promise.resolve(true);
}

export async function setCheckIn(classId: ClassId, id: string, isOn: boolean): Promise<void> {
  await change(classId, id, form => {
    if (form.checkIn) layer().forms.set(classId, form.checkIn.id, { isOn });
    else if (isOn) addCheckIn(classId, form);
  });
}

/** answered: a student has, so it is kept. */
export async function deleteReflection(classId: ClassId, id: string): Promise<'deleted' | 'answered' | 'failed'> {
  const form = formIn(classId, id);
  if (!form) return 'failed';
  if (layer().forms.replies(classId, form.id).length) return 'answered';
  return (await change(classId, id, () => layer().forms.remove(classId, form.id))) ? 'deleted' : 'failed';
}

/** It is off there until it is turned on. */
export async function copyReflection(classId: ClassId, id: string, to: ClassId): Promise<boolean> {
  const form = may(to, 'manage') ? formIn(classId, id) : null;
  if (!form) return false;
  await bring(to);
  const { kind, title, about, template, familyWords } = form;
  return layer().forms.make(to, { kind, title, about, template, familyWords, questions: copied(form) }) !== null;
}

/** One turned on is open from today, and an old closing date goes. False when it couldn't be saved. */
export function saveOwn(classId: ClassId, own: OwnReflection): Promise<boolean> {
  if (!may(classId, 'manage') || !own.title.trim()) return Promise.resolve(false);
  const had = formIn(classId, own.id);
  const days = { opens: had?.opens ?? null, closes: own.closes || null };
  const settings = {
    title: own.title,
    about: own.about || null,
    isOn: own.isOn,
    ...(own.isOn ? daysOn(classId, days) : days),
  };
  const questions = own.questions.map(question => questionKept(question, had));
  if (!had) layer().forms.make(classId, { kind: 'custom', ...settings, questions });
  else {
    layer().forms.set(classId, had.id, settings);
    layer().forms.setQuestions(classId, had.id, questions);
  }
  return Promise.resolve(true);
}
