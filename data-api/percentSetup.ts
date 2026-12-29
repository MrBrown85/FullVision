// Course Percentage, and Points and Proficiency: the categories and their weights, how the % is shown, and what each score
// counts as. They are changed together and saved together. shared/calc.ts works out every percent and letter.
import { may } from './access.ts';
import { kept, noteChoice } from './changes.ts';
import type { Fields } from './check.ts';
import { fieldsOf, listOf, numberOf, textOf } from './check.ts';
import type { ClassChange, GradeMove } from './classMoves.ts';
import { gradeMoves } from './classMoves.ts';
import { saveSettings } from './gradingSetup.ts';
import type { AssessmentId, CategoryId, ClassId } from './ids.ts';
import { toAssessmentId, toCategoryId } from './ids.ts';
import './layer.ts';
import { countsAsStepPercents, getRoundWholePercent, percentageToLetter, pointsToProf } from '../shared/calc.ts';
import { BC_LETTER_BAND_PERCENTS, COUNTS_AS_STEPS, DEFAULT_GRADING_SCALE } from '../shared/constants.ts';
import { _assessmentSaveQueue, getAssessments, saveAssessments } from '../shared/data-assessments.ts';
import {
  categoryCalcMode,
  getAssessmentCategoryId,
  getCategories,
  getCategoryDraft,
  saveCategories,
  saveCategoryDraft,
} from '../shared/data-categories.ts';
import { getGradingScale, getReportingTerms } from '../shared/data-courses-terms.ts';
import { uid } from '../shared/data-utilities.ts';
import { courseToday } from '../shared/data.ts';
import { isSame } from './same.ts';

/** points: adds up every assessment's points. percent: each assessment counts the same. */
export type CategoryMode = 'points' | 'percent';
export interface WeightedCategory {
  readonly id: CategoryId;
  readonly name: string;
  readonly weight: number;
  readonly mode: CategoryMode;
}

/** Where Developing, Proficient and Extending start on a points score, and what each step a teacher set counts as in the
    course %: '1' to '4', '3+', '2-'. A + or − left out sits between its neighbours. */
export interface Scale {
  readonly starts: readonly number[];
  readonly percents: Readonly<Record<string, number>>;
}

export interface PercentSetup {
  readonly categories: readonly WeightedCategory[];
  /** Shown as 86%, not 85.9%. */
  readonly isWhole: boolean;
  readonly scale: Scale;
}

const modeOf = (category: unknown): CategoryMode =>
  categoryCalcMode(fieldsOf(category)) === 'percent' ? 'percent' : 'points';

const toCategory = (row: Fields): WeightedCategory => ({
  id: toCategoryId(row['id']),
  name: textOf(row['name']),
  weight: numberOf(row['weight']) ?? 0,
  mode: modeOf(row),
});

/** calc.ts's own steps, whatever is stored. */
function stepsOf(percents: Fields): readonly number[] {
  const numbers = Object.entries(percents).map(([key, percent]) => [key, numberOf(percent)] as const);
  return listOf(countsAsStepPercents(Object.fromEntries(numbers))).map(step => numberOf(step) ?? 0);
}

/** A class's own scale, or the usual one. */
export function toScale(stored: unknown): Scale {
  const { boundaries, percents } = fieldsOf(stored);
  const rows = listOf(boundaries ?? DEFAULT_GRADING_SCALE.boundaries).map(fieldsOf);
  const steps = stepsOf(fieldsOf(percents ?? DEFAULT_GRADING_SCALE.percents));
  const own = COUNTS_AS_STEPS.flatMap(({ key }, at) =>
    key.length === 1 || numberOf(fieldsOf(percents)[key]) !== null ? [[key, steps[at] ?? 0] as const] : [],
  );
  return {
    starts: [2, 3, 4].map(level => numberOf(rows.find(row => row['proficiency'] === level)?.['min']) ?? 0),
    percents: Object.fromEntries(own),
  };
}

const placeOf = (row: Fields): number => numberOf(row['displayOrder']) ?? 0;

export const readPercentSetup = kept((classId: ClassId): PercentSetup => {
  const rows = listOf(getCategories(classId)).map(fieldsOf);
  return {
    categories: rows.sort((one, other) => placeOf(one) - placeOf(other)).map(toCategory),
    isWhole: Boolean(getRoundWholePercent(classId)),
    scale: toScale(getGradingScale(classId)),
  };
});

/** What every step counts as, the lowest first: 1, 1+, 2−, 2, 2+, 3−, 3, 3+, 4−, 4. */
export const stepPercents = ({ percents }: Scale): readonly number[] => stepsOf(percents);
/** The proficiency a percent shows as, 1 to 4. */
export const levelAt = (percent: number, scale: Scale): number =>
  numberOf(pointsToProf(percent, 100, stored(scale))) ?? 0;
/** "B" */
export const letterAt = (percent: number): string => textOf(percentageToLetter(percent));
export const bcBands = (): Readonly<Record<string, number>> => ({ ...BC_LETTER_BAND_PERCENTS });
export const defaultScale = (): Scale => toScale(DEFAULT_GRADING_SCALE);

/** As the data layer keeps it. */
export function stored({ starts, percents }: Scale, labels: unknown = null) {
  const [two = 0, three = 0, four = 0] = starts;
  const boundaries = [
    { min: four, proficiency: 4 },
    { min: three, proficiency: 3 },
    { min: two, proficiency: 2 },
    { min: 0, proficiency: 1 },
  ];
  return { boundaries, percents: { ...percents }, labels };
}

export const newCategoryId = (): CategoryId => toCategoryId(uid());

export interface CategorizedWork {
  readonly id: AssessmentId;
  /** Null for none, or one that is gone. */
  readonly categoryId: CategoryId | null;
}

/** Every assessment, drafts too, with its category. */
export const readCategorized = kept((classId: ClassId): readonly CategorizedWork[] => {
  const ids = readPercentSetup(classId).categories.map(({ id }) => id);
  return listOf(getAssessments(classId)).map(row => {
    const id = textOf(getAssessmentCategoryId(fieldsOf(row)));
    return { id: toAssessmentId(fieldsOf(row)['id']), categoryId: ids.find(each => each === id) ?? null };
  });
});

/** What Save changes. Null for a part left as it is. */
export interface PercentChange {
  readonly categories: readonly WeightedCategory[] | null;
  /** Work given another category. */
  readonly moves: readonly CategorizedWork[];
  readonly isWhole: boolean | null;
  readonly scale: Scale | null;
}

export const categoryRows = (categories: readonly WeightedCategory[]) =>
  categories.map(({ id, name, weight, mode }, at) => ({
    id,
    name: name.trim(),
    weight,
    displayOrder: at,
    calcMode: mode,
  }));

export function movedWork(classId: ClassId, moves: readonly CategorizedWork[]) {
  const to = new Map<unknown, CategoryId | null>(moves.map(({ id, categoryId }) => [id, categoryId]));
  return listOf(getAssessments(classId)).map(row => {
    const piece = fieldsOf(row);
    const id = to.get(piece['id']);
    return id ? { ...piece, categoryId: id, category_id: id } : piece;
  });
}

/** With the class's own names for the levels kept. */
export const storedScale = (classId: ClassId, scale: Scale) =>
  stored(scale, fieldsOf(getGradingScale(classId))['labels'] ?? null);

const settingsOf = (classId: ClassId, { isWhole, scale }: PercentChange) => ({
  ...(isWhole !== null && { roundPercent: isWhole }),
  ...(scale && { gradingScale: storedScale(classId, scale) }),
});

/** Whose grade it would change, this year so far and on each report. */
export function movesOfPercent(classId: ClassId, change: PercentChange): readonly GradeMove[] | null {
  const { categories, moves } = change;
  const asked: ClassChange = {
    settings: settingsOf(classId, change),
    lists: {
      ...(categories && { categories: categoryRows(categories) }),
      ...(moves.length && { assessments: movedWork(classId, moves) }),
    },
  };
  return gradeMoves(classId, asked);
}

/** The work goes first, then the whole list, then the settings: the server refuses a list that leaves work with none. */
export async function savePercent(classId: ClassId, change: PercentChange): Promise<boolean> {
  if (!may(classId, 'manage')) return false;
  if (change.moves.length) {
    saveAssessments(classId, movedWork(classId, change.moves));
    await Promise.resolve(fieldsOf(_assessmentSaveQueue)[classId]).catch(() => {}); // the sync dot says if it can't
  }
  if (change.categories) {
    dismissCategoryNotice(classId);
    saveCategories(classId, categoryRows(change.categories));
  }
  const settings = settingsOf(classId, change);
  return !Object.keys(settings).length || saveSettings(classId, settings);
}

/** Puts back the scale from before a save, unless another has been saved since. */
export function undoScale(classId: ClassId, saved: Scale, before: Scale): boolean {
  if (!isSame(readPercentSetup(classId).scale, saved)) return false;
  return saveSettings(classId, { gradingScale: storedScale(classId, before) });
}

/** The first reporting term that has ended: "Term 1". Null when none has. */
export const readEndedTerm = kept((classId: ClassId): string | null => {
  const today = courseToday(classId);
  const ended = listOf(getReportingTerms(classId))
    .map(fieldsOf)
    .find(({ ends_on: ends }) => textOf(ends) && textOf(ends) < today);
  return ended ? textOf(ended['label']) || `Term ${textOf(ended['ordinal'])}` : null;
});

/** Why the categories on screen are not the ones last typed or copied here.
 * changed: another device's list came first. copied: Copy Grading Setup's was not sent. kept: an older FullVision kept them. */
export interface CategoryNotice {
  readonly kind: 'changed' | 'copied' | 'offline' | 'kept';
  /** The class they were being copied from. */
  readonly from: string;
  /** The rest of that copy was made. */
  readonly isRestCopied: boolean;
  readonly typed: readonly WeightedCategory[];
}

export const readCategoryNotice = kept((classId: ClassId): CategoryNotice | null => {
  const draft = fieldsOf(getCategoryDraft(classId));
  const rowsOf = (rows: unknown) =>
    listOf(rows).map((row, at) => toCategory({ ...fieldsOf(row), id: fieldsOf(row)['id'] || `typed-${at}` }));
  const none = { from: '', isRestCopied: false };
  if (listOf(draft['typed']).length) return { ...none, kind: 'changed', typed: rowsOf(draft['typed']) };
  if (listOf(draft['rows']).length) return { ...none, kind: 'kept', typed: rowsOf(draft['rows']) };
  if (!draft['note']) return null;
  const { why, from, rest } = fieldsOf(draft['note']);
  const kind = why === 'changed' ? 'copied' : 'offline';
  return { kind, from: textOf(from), isRestCopied: Boolean(rest), typed: [] };
});

export function dismissCategoryNotice(classId: ClassId): void {
  if (!readCategoryNotice(classId)) return;
  saveCategoryDraft(classId, null);
  noteChoice(); // it is told by nothing else
}
