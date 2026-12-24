// Late Work, as a list of assessments shows and changes it: what each piece's setting reads as, what it can be set to,
// and whether students can send to it now. The rules are shared/late-work.ts's.
import { kept, noteChoice } from './changes.ts';
import { fieldsOf, listOf, textOf } from './check.ts';
import { dueOn, piecesFor } from './gradeQuestions.ts';
import type { AssessmentId, ChangeId, ClassId } from './ids.ts';
import './layer.ts';
import { classTakesWork } from './showLists.ts';
import { getAssessments } from '../shared/data-assessments.ts';
import { termLastDay } from '../shared/data-work-until.ts';
import { LateWork as Rules } from '../shared/late-work.ts';
import type { LateWork } from './workDates.ts';
import { moveDates, storedDates } from './workDates.ts';

export interface LateChoice {
  readonly id: LateWork;
  /** "Until End of Term" */
  readonly name: string;
}

export interface LateShown {
  /** Null where the setting means nothing: no work is taken, or there is no due date. */
  readonly late: LateWork | null;
  /** "Until Feb 7". */
  readonly words: string;
  /** With the last day of a term spelled out, for a tip and a screen reader. */
  readonly fullWords: string;
  /** The last day, for a day of its own. '' for none. */
  readonly until: string;
  readonly choices: readonly LateChoice[];
  /** It takes work, and students can't send now. */
  readonly isClosed: boolean;
}

const LATE: readonly LateWork[] = ['keep', 'term', 'until', 'stop'];

/** By assessment. Empty in a class that takes no work. */
export const readLateWork = kept((classId: ClassId): Readonly<Record<AssessmentId, LateShown>> => {
  if (!classTakesWork(classId)) return {};
  const shownOf = (piece: Readonly<Record<string, unknown>>): LateShown => {
    const id = textOf(piece['id']);
    const isClosed = Rules.closedNow(classId, piece);
    const applies = Rules.applies(classId, piece) || isClosed;
    const chosen = Rules.chosen(classId, piece);
    return {
      late: applies ? (LATE.find(each => each === chosen) ?? 'keep') : null,
      words: applies ? Rules.words(classId, id) : '',
      fullWords: applies ? Rules.fullWords(classId, id) : '',
      until: textOf(Rules.untilDay(classId, id)),
      choices: Rules.CHOICES.filter(choice => Rules.offered(classId, piece, choice)).flatMap(choice => {
        const late = LATE.find(each => each === choice.value);
        return late ? [{ id: late, name: Rules.choiceLabel(classId, id, choice) }] : [];
      }),
      isClosed,
    };
  };
  return Object.fromEntries(
    listOf(getAssessments(classId))
      .map(fieldsOf)
      .map(piece => [textOf(piece['id']), shownOf(piece)]),
  );
});

/** Whether `day` can be the last day for work due on `due`: a whole date, and not before it. */
export const canBeUntil = (day: string, due: string): boolean => Rules.validUntil(day, due);

/** Sets it on each piece it can apply to, and leaves the rest. Answers with how many, and the way back. */
export function setLateWork(
  classId: ClassId,
  ids: readonly AssessmentId[],
  late: LateWork,
  until = '',
): { readonly count: number; readonly change: ChangeId | null } {
  const shown = readLateWork(classId);
  const to = piecesFor(classId, ids).flatMap(piece => {
    const id = ids.find(each => each === piece['id']);
    const [now, own] = [id && storedDates(classId, id), id && shown[id]];
    if (!id || !now || !own?.late || !own.choices.some(choice => choice.id === late)) return [];
    const day = late === 'until' ? until || own.until : '';
    return late === 'until' && !canBeUntil(day, dueOn(piece)) ? [] : [[id, { ...now, late, until: day }] as const];
  });
  const change = moveDates(classId, Object.fromEntries(to));
  noteChoice();
  return { count: to.length, change };
}

/** The last day of the term that holds `day`. '' when none does. */
export const termEndOf = (classId: ClassId, day: string): string => textOf(termLastDay(classId, day));
