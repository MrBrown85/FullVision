// What the card asks before it changes more than one student's marks, or what can't be taken back.
import type { LastConfirm, QuizPlan, QuizUpdated } from '../../../data-api/quizConfirm.ts';
import type { ToReturn } from '../../../data-api/returns.ts';
import { returnWords } from '../../../data-api/returns.ts';
import type { QuizQuestion, QuizRow } from '../../../data-api/quizQuestions.ts';
import type { QuizScoring, QuizStudent } from '../../../data-api/quizzes.ts';
import { plural } from './card.ts';
import { LABELS } from './labels.ts';

interface Ask {
  readonly title: string;
  readonly message: string;
  readonly yes: string;
}

const unitOf = (scoring: QuizScoring) => (scoring === 'levels' ? 'Level' : 'Score');

/** The card's button for scores that have moved. '' when none has. */
export function updateWords(plan: QuizPlan, scoring: QuizScoring): string {
  const { moves, changed, returning } = plan;
  if (!changed.length) return '';
  if (!moves.length) return `Update ${plural(changed.length, 'Student')}`;
  return returning ? `Update and Return ${returning}` : `Update ${plural(moves.length, unitOf(scoring))}`;
}

/** The most moves an update lists before "And 3 more." */
const LISTED = 4;

export function updateAsk(plan: QuizPlan, scoring: QuizScoring, title: string): Ask {
  const { moves, changed, returning, holds } = plan;
  if (!moves.length) {
    const seen = holds
      ? 'Students see the new marks the next time you return their grade.'
      : 'Students see them at once.';
    return {
      title: `Update ${plural(changed.length, 'Student')}`,
      message: `${unitOf(scoring)}s stay as they are; only the marks on each question change. ${seen}`,
      yes: 'Update',
    };
  }
  const list = moves
    .slice(0, LISTED)
    .map(({ first, competency, from, to }) => `${first}${competency && `, ${competency}`}: ${from} to ${to}.`);
  const more = moves.length > LISTED ? [`And ${moves.length - LISTED} more.`] : [];
  const then = returning
    ? `Then return ${title} to ${plural(returning, 'student')}?`
    : 'Students see the update at once.';
  const kept = scoring === 'levels' ? ['Levels you picked yourself stay as they are.'] : [];
  return {
    title: returning
      ? `Update and Return ${plural(returning, 'Student')}`
      : `Update ${plural(moves.length, unitOf(scoring))}`,
    message: [...list, ...more, then, ...kept].join(' '),
    yes: returning ? 'Update and Return' : 'Update',
  };
}

export function updatedWords(updated: QuizUpdated, scoring: QuizScoring): string {
  const { students, returned, hasMoved } = updated;
  const what = hasMoved ? `${unitOf(scoring)}s` : 'Marks';
  const then = returned ? `, and ${plural(returned, 'student')} returned.` : '.';
  return `${what} updated for ${plural(students, 'student')}${then}`;
}

/** What Confirm or an update did, beside its Undo. */
export function confirmedWords(last: LastConfirm, scoring: QuizScoring): string {
  const { deed, count } = last;
  if (deed === 'marks') return updatedWords({ students: count, returned: 0, hasMoved: false }, scoring);
  return `${plural(count, unitOf(scoring).toLowerCase())} ${deed}.`;
}

/** Return 3 Graded: the drafts waiting on this quiz, named, and who is left out with an answer still to assess. */
export function returnAsk({ students, who, leftOut }: ToReturn): Ask {
  const { label, question } = returnWords(students.length);
  return { title: question, message: [who, leftOut].filter(Boolean).join(' '), yes: label };
}

/** On one student: the button for theirs, where Use It beside a level isn't enough. '' for none. */
export function ownUpdateWords(plan: QuizPlan, student: QuizStudent, scoring: QuizScoring): string {
  const own = plan.moves.filter(({ studentId }) => studentId === student.id);
  const [first] = own;
  if (!first) return '';
  if (scoring !== 'levels') return `Update to ${first.toFigure || first.to}`;
  return own.length > 1 ? `Update ${plural(own.length, 'Level')}` : '';
}

export const reopenAsk = (student: QuizStudent): Ask => ({
  title: `Reopen for ${student.name}?`,
  message:
    `${student.name} gets one more try, even after the quiz closes. It stays open until they send it.` +
    (student.hasSeenMarks ? ' Their work was returned showing which were right, so they have seen that.' : ''),
  yes: 'Reopen',
});

export const showAnswersAsk: Ask = {
  title: LABELS.showAnswers,
  message:
    'No one can send fixes after this. Every student sees the right answers as the quiz shows them, and the fixes already sent still count.',
  yes: 'Show Answers',
};

export const fullPointsAsk = (question: QuizQuestion): Ask => ({
  title: LABELS.giveFullPoints,
  message: `Give everyone ${question.worth} of ${question.worth} on Question ${question.number}, whatever they answered? You can put it back.`,
  yes: 'Give Full Points',
});

export function dropAsk(question: QuizQuestion): Ask {
  const { number, ifDropped } = question;
  const { outOf, tooFew } = ifDropped;
  const few = tooFew
    ? ` ${tooFew.competency} would have ${plural(tooFew.left, 'question')} left, too few to suggest a level, so you pick its level yourself.`
    : '';
  return {
    title: `Drop Question ${number}`,
    message: `Drop Question ${number}? It counts for no one and the quiz becomes out of ${outOf}.${few} Every student keeps their answer, and you can bring it back.`,
    yes: 'Drop Question',
  };
}

export function countAsk(question: QuizQuestion, row: QuizRow): Ask {
  const { number, worth } = question;
  const { words, who } = row;
  const get = who.length === 1 ? 'gets' : 'get';
  return {
    title: `Count “${words}” As Right`,
    message: `Count “${words}” as right on Question ${number}? It joins the key, so ${plural(who.length, 'student')} here ${get} ${worth} of ${worth}, and so does anyone who answers it later.`,
    yes: LABELS.countAsRight,
  };
}

/** "Answers Wait for Kim and Lee". */
export function waitWords(names: readonly string[]): string {
  const last = names.at(-1) ?? '';
  return `Answers Wait for ${names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${last}` : last}`;
}
