// What a quiz's card says of each student. The figures are the door's (data-api/quizzes.ts): no grade is worked out here.
import type { StudentId } from '../../../data-api/ids.ts';
import type { AnswerMark } from '../../../data-api/quizMarks.ts';
import type { Quiz, QuizAnswersCame, QuizStudent, QuizTry } from '../../../data-api/quizzes.ts';
import { LABELS } from './labels.ts';

type Scoring = Quiz['scoring'];

const STATUSES = { NS: 'Missing', EXC: 'Excused', LATE: 'Late' } as const;
const RESULTS = {
  right: { sign: '✓', name: 'Right' },
  partly: { sign: '½', name: 'Partly Right' },
  wrong: { sign: '✗', name: 'Not Right' },
  waiting: { sign: '?', name: 'Not Assessed Yet' },
  out: { sign: '–', name: 'Doesn’t Count' },
} as const;

export interface Notice {
  readonly title: string;
  readonly hint: string;
  readonly canTryAgain: boolean;
}

/** Why there is nothing to read, or why what shows may be old. Null when all is well. */
export function noticeOf(came: QuizAnswersCame, quiz: Quiz | null): Notice | null {
  const say = (title: string, hint: string, canTryAgain = false) => ({ title, hint, canTryAgain });
  if (came === 'failed') {
    const kept = quiz ? 'These are the answers as they were last read. ' : '';
    return say('The Answers Didn’t Load', `${kept}Check your internet connection, then try again.`, true);
  }
  if (came === 'draft')
    return say('Not Assigned Yet', 'This piece is a Draft: students cannot answer it until you assign it.');
  if (came === 'none') return say('No Quiz Here', 'This assessment has no quiz.');
  if (came === 'gone') return say('Quiz Not Found', 'It isn’t in this class. It may have been deleted.');
  return quiz?.hasCorrections
    ? say('This Quiz Has Corrections', 'Its answers open in today’s FullVision for now.')
    : null;
}

/** A student whose work counts for nothing here: their answers stay hidden. */
export const isSetAside = ({ status }: QuizStudent): boolean => status === 'NS' || status === 'EXC';

const statusWords = ({ status }: QuizStudent): string => (status ? STATUSES[status] : '');

const blanksWords = (blanks: number): string => (blanks === 1 ? '1 Blank' : `${blanks} Blanks`);

function sentFigure(student: QuizStudent, scoring: Scoring): string {
  const { complete, score, total } = student;
  if (complete) {
    if (complete.blanks && !complete.isSaved) return blanksWords(complete.blanks);
    return complete.isComplete ? LABELS.complete : LABELS.incomplete;
  }
  if (scoring === 'points') return score ? `${score.score} / ${score.outOf}` : LABELS.toAssess;
  return total || LABELS.toAssess;
}

/** Beside a name in the list: "8 / 10", or why there is no figure. */
export function figureOf(student: QuizStudent, scoring: Scoring): string {
  if (isSetAside(student)) return statusWords(student);
  if (student.writesLater) return student.writesLater;
  if (student.tries.length) return sentFigure(student, scoring);
  return student.isReopened ? 'Reopened' : student.isAnswering ? 'Answering Now' : 'Not Sent';
}

/** Beside the name at the top: the total, with its percent on points. */
export function totalOf(student: QuizStudent, scoring: Scoring): string {
  if (!student.tries.length || student.status === 'EXC' || scoring === 'complete') return '';
  if (scoring === 'levels') return student.total;
  return student.score ? `${sentFigure(student, scoring)} · ${student.score.percent}` : '';
}

/** The tags beside the name: "Best of 2 Tries", "Reopened", "Not Sent" and a status. */
export function tagsOf(student: QuizStudent, counts: Quiz['counts']): readonly string[] {
  const sent = student.tries.length;
  return [
    sent > 1 ? `${counts === 'best' ? 'Best' : 'Latest'} of ${sent} Tries` : '',
    student.isReopened ? 'Reopened' : '',
    sent ? '' : 'Not Sent',
    statusWords(student),
  ].filter(Boolean);
}

/** Why a student shows no answers. '' when they show. */
export function whyNoAnswers(student: QuizStudent): string {
  if (isSetAside(student))
    return student.tries.length ? `Their answers are hidden while they are ${statusWords(student)}.` : '';
  if (student.tries.length) return '';
  if (student.isReopened) return 'One more try is waiting for them.';
  return student.isAnswering ? 'Answering now. You see the answers once they are sent.' : 'Not sent yet.';
}

/** Which of several tries counts. '' with only one. */
export function triesWords({ tries, countedTry }: QuizStudent): string {
  if (tries.length < 2) return '';
  return countedTry ? `Try ${countedTry} counts.` : 'Waiting for a short answer before the best can be told.';
}

/** "Try 1 · 7 / 10". A Complete/Incomplete quiz has no points. */
export const tryName = ({ number, points }: QuizTry, scoring: Scoring): string =>
  scoring === 'complete' ? `Try ${number}` : `Try ${number} · ${points}`;

/** The one the address names, or the first who sent it, or the first. */
export const openAt = (students: readonly QuizStudent[], asked: StudentId | null): QuizStudent | undefined =>
  students.find(({ id }) => id === asked) ?? students.find(({ tries }) => tries.length) ?? students[0];

/** The students either side who sent it. */
export function besides(students: readonly QuizStudent[], { id }: QuizStudent) {
  const at = students.findIndex(student => student.id === id);
  const sent = ({ tries }: QuizStudent) => tries.length > 0;
  return { previous: students.slice(0, at).filter(sent).at(-1), next: students.slice(at + 1).find(sent) };
}

/** An answer's mark, by its sign and its name. A level's sign is its colour alone, so its name is said too. */
export const signOf = ({ result, levelName }: AnswerMark): { readonly sign: string; readonly name: string } =>
  result === 'level' ? { sign: '', name: levelName } : RESULTS[result];
