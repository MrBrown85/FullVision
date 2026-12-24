// Before new terms are saved: whose grades they would change. After: which classes took them.
import { readClass, readClassState } from '../../../data-api/classes.ts';
import type { ClassId } from '../../../data-api/ids.ts';
import type { TermsAnswer, TermsRefusal } from '../../../data-api/saveTerms.ts';
import { movesOfTerms } from '../../../data-api/saveTerms.ts';
import type { TermDates } from '../../../data-api/termDates.ts';
import { LABELS } from './labels.ts';
import type { Question } from './moves.ts';
import { isCountable, movesSaid } from './moves.ts';

const nameOf = (classId: ClassId): string => readClass(classId)?.name ?? '';

/** Null when no grade would change in any of the classes: save at once. With several, each says its own. Read them first
    (`readClassAgain`): one that hasn't loaded says that it can't tell. */
export function askTerms(classIds: readonly ClassId[], terms: readonly TermDates[]): Question | null {
  const said = classIds.flatMap(classId => {
    const says = isCountable(readClassState(classId)) ? movesSaid(movesOfTerms(classId, terms)) : LABELS.cantSayMoves;
    return says ? [classIds.length > 1 ? `${nameOf(classId)}: ${says}` : says] : [];
  });
  return said.length
    ? { title: LABELS.changeTerms, words: [...said, LABELS.aboutTermGrades], yes: LABELS.change }
    : null;
}

const WHY: Readonly<Record<TermsRefusal, string>> = {
  'not allowed': LABELS.cantChange,
  'not loaded': LABELS.termsNotLoaded,
  'not taken': LABELS.termsWrong,
};

/** What to say after `saveTerms`, a line each. None when every class took them. */
export function termsSavedSays({ saved, notSaved }: TermsAnswer): readonly string[] {
  if (!notSaved.length) return [];
  const missed = notSaved.map(({ classId, why }) => `Not saved in ${nameOf(classId)}. ${WHY[why]}`);
  return saved.length ? [`Saved in ${saved.map(nameOf).join(', ')}.`, ...missed] : missed;
}
