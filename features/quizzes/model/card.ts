// What a quiz's card says of each student. The figures are the door's (data-api/quizzes.ts): no grade is worked out here.
import type { StudentId } from '../../../data-api/ids.ts';
import type { QuizAnswersCame } from '../../../data-api/quizLoads.ts';
import type { QuizPlan } from '../../../data-api/quizConfirm.ts';
import type { QuizTry } from '../../../data-api/quizTries.ts';
import type { Quiz, QuizScoring, QuizStudent, TryThatCounts } from '../../../data-api/quizzes.ts';
import { LABELS } from './labels.ts';

/** "1 Level", "3 Levels". */
export const plural = (count: number, one: string, many = `${one}s`): string => `${count} ${count === 1 ? one : many}`;

/** The ways to grade a quiz. By Competency is for one scored by levels. */
export type QuizView = 'student' | 'question' | 'competency';
interface ViewChoice {
  readonly id: QuizView;
  readonly name: string;
}
const VIEWS = [
  { id: 'student', name: 'By Student' },
  { id: 'question', name: 'By Question' },
  { id: 'competency', name: 'By Competency' },
] as const;
export const viewsOf = (scoring: QuizScoring): readonly ViewChoice[] =>
  VIEWS.filter(({ id }) => id !== 'competency' || scoring === 'levels');

/** The one the address names. */
export const viewAt = (asked: unknown, scoring: QuizScoring): QuizView =>
  viewsOf(scoring).find(({ id }) => id === asked)?.id ?? 'student';

/** Under the title: "18 of 27 sent · 1 short answer to assess". */
export const sentWords = (quiz: Quiz): string =>
  `${quiz.sent} of ${quiz.students.length} sent · ${plural(quiz.toAssess, 'short answer')} to assess`;

interface Notice {
  /** '' where the hint says it all. */
  readonly title: string;
  readonly hint: string;
  readonly canTryAgain: boolean;
}

const FAILED = 'The answers could not be read. Check your internet connection, then try again.';
const NOTICES: Partial<Record<QuizAnswersCame, string>> = {
  failed: FAILED,
  paused: FAILED,
  draft: 'This piece is a Draft: students cannot answer it until you assign it.',
  'no quiz': 'This assessment has no quiz.',
  off: 'This class has no quizzes while its Student Page is off.',
  unsent: LABELS.offline,
  'not in class': 'This quiz isn’t in the class. It may have been deleted.',
};

/** Why there is nothing to read, or why what shows may be old. Null when all is well. */
export function noticeOf(came: QuizAnswersCame): Notice | null {
  const hint = NOTICES[came];
  return hint ? { title: '', hint, canTryAgain: hint === FAILED } : null;
}

const statusWords = ({ status }: QuizStudent): string => (status ? LABELS[status] : '');

/** "Writes Dec 9", "Not Sent". '' for one who sent it. */
function unsentWords(student: QuizStudent): string {
  if (student.writesLater) return student.writesLater;
  if (student.tries.length) return '';
  return student.isReopened ? 'Reopened' : student.isAnswering ? 'Answering Now' : 'Not Sent';
}

/** A grade is saved, which one who never sent it can have too: they wrote it on paper, say. */
const hasGrade = ({ levels, score, complete }: QuizStudent): boolean =>
  levels.some(({ saved }) => saved) || Boolean(score?.saved) || typeof complete?.saved === 'boolean';

/** Why there is no grade to show: "Excused", "Writes Dec 9", "Not Sent". '' for one who sent it, or was given one. */
export function whyNone(student: QuizStudent): string {
  if (student.isSetAside) return statusWords(student);
  return hasGrade(student) ? '' : unsentWords(student);
}

export interface QuizFigure {
  readonly words: string;
  /** It asks for something, so it stands out. */
  readonly isChip: boolean;
}

/** Beside a name in the list: "8 / 10", or why there is no figure. */
export function figureOf(student: QuizStudent, scoring: QuizScoring): QuizFigure {
  const { complete, score, total } = student;
  const why = whyNone(student);
  if (why) return { words: why, isChip: false };
  if (complete) {
    const { blanks, saved, suggested } = complete;
    if (blanks && saved === null) return { words: plural(blanks, 'Blank'), isChip: true };
    return { words: (saved ?? suggested) ? LABELS.complete : LABELS.incomplete, isChip: false };
  }
  const read = score && (score.saved ?? score.suggested);
  const words = scoring === 'points' ? (read ? `${read.score} / ${read.outOf}` : '') : total;
  if (words) return { words, isChip: false };
  return student.state === 'waiting'
    ? { words: LABELS.toAssess, isChip: true }
    : { words: unsentWords(student), isChip: false };
}

/** Beside the name at the top: the total, with its percent on points. */
export function totalOf(student: QuizStudent, scoring: QuizScoring): string {
  if (!student.tries.length || student.status === 'excused' || scoring === 'complete') return '';
  if (scoring === 'levels') return student.total;
  const read = student.score && (student.score.saved ?? student.score.suggested);
  return read ? `${read.score} / ${read.outOf} · ${read.percent}` : '';
}

/** The tags beside the name: "Best of 2 Tries", "Reopened", "Not Sent". */
export function tagsOf(student: QuizStudent, counts: TryThatCounts, plan: QuizPlan): readonly string[] {
  const sent = student.tries.length;
  const hasChanged = plan.changed.includes(student.id);
  return [
    hasChanged ? (student.isReturned ? LABELS.changedSinceReturned : LABELS.changedSinceConfirmed) : '',
    sent > 1 ? `${counts === 'best' ? 'Best' : 'Latest'} of ${sent} Tries` : '',
    student.isReopened ? 'Reopened' : '',
    sent ? '' : 'Not Sent',
  ].filter(Boolean);
}

/** Why a student shows no answers. '' when they show, and where the status says it. */
export function whyNoAnswers(student: QuizStudent): string {
  if (student.isSetAside || student.tries.length) return '';
  if (student.isReopened) return 'Reopened: one more try is waiting for them.';
  return student.isAnswering ? 'Answering now. You see the answers once they are sent.' : 'Not sent yet.';
}

/** Which of several tries counts. '' with only one. */
export function triesWords(student: QuizStudent): string {
  const { tries, countedTry } = student;
  if (tries.length < 2) return '';
  return countedTry ? `Try ${countedTry} counts.` : 'Waiting for a short answer before the best can be told.';
}

/** "Try 1 · 7 / 10". A Complete/Incomplete quiz has no points. */
export const tryName = (one: QuizTry, scoring: QuizScoring): string =>
  scoring === 'complete' ? `Try ${one.number}` : `Try ${one.number} · ${one.points}`;

interface StatusChoice {
  readonly id: 'missing' | 'excused' | 'late' | 'later';
  readonly name: string;
}

/** What a student can be marked, by whether they sent it. */
export function statusesFor(student: QuizStudent, quiz: Quiz): readonly StatusChoice[] {
  const [tries, takesLater] = [student.tries, quiz.takesLater];
  const all = {
    missing: LABELS.missing,
    excused: LABELS.excused,
    late: LABELS.late,
    later: LABELS.writesLater,
  } as const;
  const ids = tries.length
    ? (['excused', 'late'] as const)
    : takesLater
      ? (['missing', 'excused', 'later'] as const)
      : (['missing', 'excused'] as const);
  return ids.map(id => ({ id, name: all[id] }));
}

/** Whether a student can be given one more try: one who never sent it too. */
export const canReopen = (student: QuizStudent): boolean => !student.isReopened && !student.isSetAside;

/** The one the address names, or the first who sent it, or the first. */
export const openAt = (students: readonly QuizStudent[], asked: StudentId | null): QuizStudent | null =>
  students.find(({ id }) => id === asked) ?? students.find(({ tries }) => tries.length) ?? students[0] ?? null;

interface Besides {
  readonly previous: QuizStudent | null;
  readonly next: QuizStudent | null;
}

/** The students either side who sent it. */
export function besides(students: readonly QuizStudent[], student: QuizStudent): Besides {
  const at = students.findIndex(({ id }) => id === student.id);
  const sent = ({ tries }: QuizStudent) => tries.length > 0;
  return {
    previous: students.slice(0, at).filter(sent).at(-1) ?? null,
    next: students.slice(at + 1).find(sent) ?? null,
  };
}

/** After Complete or Incomplete by key: the next who has neither, or else the next who sent it. */
export function afterMark(students: readonly QuizStudent[], student: QuizStudent): QuizStudent {
  const after = students.slice(students.findIndex(({ id }) => id === student.id) + 1);
  const unmarked = after.find(({ tries, complete }) => tries.length > 0 && complete?.saved === null);
  return unmarked ?? besides(students, student).next ?? student;
}

/** What the Assignments page's Show can list a quiz's students by. To Return keeps everyone. */
export type QuizShow = 'submitted' | 'toGrade' | 'notIn';
const SHOWS = { submitted: 'Submitted', toGrade: 'To Grade', notIn: 'Not In' } as const;

/** The one the address names. */
export const quizShowAt = (asked: unknown): QuizShow | null =>
  (['submitted', 'toGrade', 'notIn'] as const).find(show => show === asked) ?? null;

/** Only some of the class, and which. */
export interface OnlyStudents {
  readonly students: readonly QuizStudent[];
  readonly words: string;
}

/** Those whose grade has changed or who sent fixes, for the list opened from the card's line on Assignments. */
export function changedOnly(students: readonly QuizStudent[], plan: QuizPlan): OnlyStudents | null {
  const listed = students.filter(({ id, hasSentFixes }) => hasSentFixes || plan.changed.includes(id));
  if (!listed.length) return null;
  const words = listed.every(({ hasSentFixes }) => hasSentFixes)
    ? `${plural(listed.length, 'Student')} Sent Fixes`
    : plural(listed.length, 'Changed Student');
  return { students: listed, words };
}

/** Null for the whole class: with no Show on, and where it leaves no one. */
export function shownOnly(
  students: readonly QuizStudent[],
  show: QuizShow | null,
  shown: readonly StudentId[],
): OnlyStudents | null {
  const listed = students.filter(({ id }) => shown.includes(id));
  return show && listed.length ? { students: listed, words: SHOWS[show] } : null;
}

interface QuizLine {
  readonly words: string;
  /** Pressed, it opens on just the students it means. */
  readonly onlyChanged: boolean;
}

/** On a quiz's card on Assignments: "18 Answered · Confirm Levels". */
export function lineOf(quiz: Quiz, plan: QuizPlan): QuizLine {
  const answered = quiz.sent ? `${quiz.sent} Answered` : 'No Answers Yet';
  if (plan.confirm) {
    return { words: `${answered} · Confirm ${quiz.scoring === 'levels' ? 'Levels' : 'Scores'}`, onlyChanged: false };
  }
  const fixes = quiz.students.filter(({ hasSentFixes }) => hasSentFixes);
  const others = plan.changed.filter(id => !fixes.some(student => student.id === id)).length;
  const parts = [
    answered,
    fixes.length ? `${fixes.length} Sent Fixes` : '',
    others ? `${others} Changed` : '',
    quiz.toAssess ? `${quiz.toAssess} to Assess` : '',
  ];
  return { words: parts.filter(Boolean).join(' · '), onlyChanged: fixes.length + others > 0 };
}
