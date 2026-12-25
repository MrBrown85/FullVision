// Before new terms are saved: whose grades they would change. After: which classes took them.
import { readClass } from '../../../data-api/classes.ts';
import type { ClassId } from '../../../data-api/ids.ts';
import type { TermsAnswer, TermsPlan, TermsRefusal } from '../../../data-api/saveTerms.ts';
import { LABELS } from './labels.ts';
import type { SettingsQuestion } from './moves.ts';
import { movesSaid } from './moves.ts';

const nameOf = (classId: ClassId): string => readClass(classId)?.name ?? '';

/** Null when no grade would change in any of the classes: save at once. With several, each says its own, and one that
    hasn't loaded says that it can't tell. The plan is `planTerms`'. */
export function askTerms(plan: TermsPlan): SettingsQuestion | null {
  const { classes } = plan;
  const said = classes.flatMap(({ classId, moves }) => {
    const says = moves ? movesSaid(moves) : LABELS.cantSayMoves;
    return says ? [classes.length > 1 ? `${nameOf(classId)}: ${says}` : says] : [];
  });
  return said.length
    ? { title: LABELS.changeTerms, words: [...said, LABELS.aboutTermGrades], yes: LABELS.change }
    : null;
}

const WHY: Readonly<Record<TermsRefusal, string>> = {
  'not allowed': LABELS.cantChange,
  'not loaded': LABELS.termsNotLoaded,
  'not taken': '',
  'not tried': '',
};

/** What to say after `saveTerms`, a line each. None when every class took them. */
export function termsSavedSays(answer: TermsAnswer): readonly string[] {
  const { saved, notSaved } = answer;
  if (!notSaved.length) return [];
  const missed = notSaved.map(({ classId, why, problem }) =>
    problem ? `Terms not saved: ${problem}` : `Not saved in ${nameOf(classId)}. ${WHY[why]}`.trim(),
  );
  return saved.length ? [`Saved in ${saved.map(nameOf).join(', ')}.`, ...missed] : missed;
}
