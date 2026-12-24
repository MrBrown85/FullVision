// The Reflect tab's cards: which reflections there are, in what order, and what each says.
import type { ClassId } from '../../../data-api/ids.ts';
import type { PageStudent } from '../../../data-api/pageStudents.ts';
import type { ReadyMade, Reflection, TurnOn } from '../../../data-api/reflections.ts';
import { readAboutMe, readForReport, readOneGrade, reportNow } from '../../../data-api/reflections.ts';
import type { ReflectQuestion } from '../../../data-api/reflectQuestions.ts';
import { REFLECT_LABELS } from './reflectLabels.ts';

export interface ReflectCard {
  readonly key: string;
  readonly title: string;
  readonly about: string;
  /** Null until the class has it. */
  readonly reflection: Reflection | null;
  readonly isOn: boolean;
  /** What its On turns on. Null while a grade has to be picked first. */
  readonly turnOn: TurnOn | null;
}

const REPORT_MONTHS: Readonly<Record<number, string>> = { 1: 'November', 2: 'March', 3: 'June' };
const isOn = (reflection: Reflection | null): boolean =>
  reflection?.state === 'open' || reflection?.state === 'upcoming';
const questionCount = (questions: readonly ReflectQuestion[]): string => {
  const asked = questions.filter(({ kind, isPrivate }) => kind !== 'section' && !isPrivate).length;
  return `${asked} ${asked === 1 ? 'question' : 'questions'}`;
};

const cardOf = (key: string, reflection: Reflection | null, ready: TurnOn | null) => ({
  key,
  reflection,
  isOn: isOn(reflection),
  turnOn: reflection ? { id: reflection.id } : ready,
});

function aboutMeCard(reflection: Reflection | null): ReflectCard {
  const ready = readAboutMe();
  const questions = reflection?.questions ?? ready?.questions ?? [];
  const note = questions.some(({ isPrivate }) => isPrivate) ? ' and a private note to you' : '';
  return {
    ...cardOf('about', reflection, ready && { kind: 'about_me', readyMade: ready.id, report: null }),
    title: reflection?.title || REFLECT_LABELS.aboutMe,
    about: `Start of course · ${questionCount(questions)}${note}`,
  };
}

function reportCard(report: number, reflection: Reflection | null, classGrade: number | null): ReflectCard {
  const grade = reflection?.grade ?? classGrade;
  const ready: ReadyMade | null = grade ? readForReport(grade, report) : null;
  const theme = reflection?.about || ready?.about;
  const hasCheckIn = isOn(reflection?.checkIn ?? null);
  return {
    ...cardOf(`report-${report}`, reflection, ready && { kind: 'core_reflection', readyMade: ready.id, report }),
    title: reflection?.title || `${REPORT_MONTHS[report]} Reflection`,
    about: grade
      ? [`Grade ${grade}${theme ? ` theme: ${theme}` : ''}`, `for Report ${report}`, hasCheckIn && 'with Goal Check-In']
          .filter(Boolean)
          .join(' · ')
      : '',
  };
}

const ownCard = (reflection: Reflection): ReflectCard => ({
  ...cardOf(reflection.id, reflection, null),
  title: reflection.title || REFLECT_LABELS.reflection,
  about: `${reflection.about || 'Your own'} · ${questionCount(reflection.questions)}`,
});

/** About Me, this report's reflection and any the class already has, then the teacher's own, oldest first. `picked` is the
 * grade picked for a class that has no single one. */
export function reflectCards(
  classId: ClassId,
  reflections: readonly Reflection[],
  picked: number | null,
): readonly ReflectCard[] {
  const grade = readOneGrade(classId) ?? picked;
  const ofReport = (report: number) =>
    reflections.filter(each => each.kind === 'core_reflection' && each.report === report).at(-1) ?? null;
  const reports = [1, 2, 3].filter(report => report === reportNow() || ofReport(report));
  return [
    aboutMeCard(reflections.find(({ kind }) => kind === 'about_me') ?? null),
    ...reports.map(report => reportCard(report, ofReport(report), grade)),
    ...reflections.filter(({ kind }) => kind === 'custom').map(ownCard),
  ];
}

const NAMED = 6;

/** Who still has to: "Rowan F., Amara O. and 2 more". */
export function notAnsweredSaid(reflection: Reflection, students: readonly PageStudent[]): string {
  const missing = students.filter(({ id }) => !reflection.answered.includes(id));
  if (!missing.length) return REFLECT_LABELS.noOne;
  if (!reflection.answered.length) return `All ${missing.length} students`;
  const names = missing.slice(0, NAMED).map(shortName).join(', ');
  return missing.length > NAMED ? `${names} and ${missing.length - NAMED} more` : names;
}

/** "Rowan F." */
export const shortName = ({ firstName, lastName }: PageStudent): string =>
  lastName && lastName !== firstName ? `${firstName} ${lastName.charAt(0)}.` : firstName;

export const closingProblem = (day: string, today: string): string =>
  day && day < today ? REFLECT_LABELS.dayPassed : '';

/** What a ready-made question asks for: "Pick any". */
export function kindSaid({ kind, labels, isMultiple }: ReflectQuestion): string {
  if (kind === 'text') return 'Written answer';
  if (kind === 'choice') return isMultiple ? 'Pick any' : 'Pick one';
  if (kind === 'short_set') return `${labels.length || 'Several'} short answers`;
  if (kind === 'scale4') return 'Self-assessment · Beginning to Leading, plus why';
  if (kind === 'goal_status') return 'Goal status · Not Started to Done';
  return kind === 'core_pick' ? 'Pick a Core Competency' : 'Question';
}

export const copiedSaid = (className: string): string =>
  `Copied to ${className}. It is off there until you turn it on.`;
export const askDelete = ({ title }: Reflection) => ({
  title: REFLECT_LABELS.deleteTitle,
  message: `“${title || REFLECT_LABELS.reflection}” is deleted from this class. This cannot be undone.`,
  yes: REFLECT_LABELS.delete,
  isDanger: true,
});
