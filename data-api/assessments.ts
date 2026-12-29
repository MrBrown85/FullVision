// A class's assessments and its categories, as every screen lists them: read only.
import { kept } from './changes.ts';
import { fieldsOf, handBack, listOf, numberOf, oneOf, textOf } from './check.ts';
import type { AssessmentId, CategoryId, ClassId, CompetencyId, ModuleId, RowId } from './ids.ts';
import { toAssessmentId, toCategoryId, toCompetencyId, toModuleId, toRowId } from './ids.ts';
import './layer.ts';
import { getAssessmentWeight, pieceTotal, samePieceDateOrder } from '../shared/calc.ts';
import {
  categoryTintByIndex,
  formatFactor,
  isCompletionScored,
  isDibelsScored,
  isPointsScored,
  scoreTagIds,
  UNLINKED_TAG_ID,
} from '../shared/constants.ts';
import { getAssessments, getAssignedAssessments } from '../shared/data-assessments.ts';
import { assessmentNeedsCategory, getCategories } from '../shared/data-categories.ts';
import { getSectionForTag } from '../shared/data-learning-map.ts';
import { scoreKeyInfo } from '../shared/data-lookups.ts';
import { getRubricById } from '../shared/data-rubrics.ts';
import { cssColor, formatShortDate } from '../shared/data-utilities.ts';

/** levels: 1 to 4 on each row. points: out of a total. complete: Complete or Incomplete. dibels: a reading benchmark. */
export type Scoring = 'levels' | 'points' | 'complete' | 'dibels';

/** One thing a level is given on: a competency, or a row of the assessment's rubric. */
interface Row {
  readonly id: RowId;
  readonly name: string;
}

export type Together = 'pair' | 'group';

export interface Assessment {
  readonly id: AssessmentId;
  readonly title: string;
  readonly scoring: Scoring;
  /** The total it is marked out of, for points. */
  readonly outOf: number | null;
  /** For levels. Points and Complete work have one mark for the whole piece. */
  readonly rows: readonly Row[];
  /** Marked on its rubric, row by row: it takes no typed score. */
  readonly onRubric: boolean;
  readonly categoryId: CategoryId | null;
  readonly moduleId: ModuleId | null;
  /** The competencies it is linked to. */
  readonly competencyIds: readonly CompetencyId[];
  /** Days as YYYY-MM-DD, '' when not set. */
  readonly assigned: string;
  readonly due: string;
  /** "Oct 10", with the year in another school year. */
  readonly assignedShort: string;
  readonly dueShort: string;
  /** Done in pairs or groups, once they are set. */
  readonly together: Together | null;
  /** Its grade counts nowhere until it has a category. */
  readonly needsCategory: boolean;
  /** Its first competency's colour, '' with none. */
  readonly colour: string;
  /** Someone in a pair or group is graded on their own. */
  readonly someSeparate: boolean;
  /** "2×", when it counts more or less than once. '' when it counts once. */
  readonly factor: string;
}

/** A pale fill, and words dark enough to read on it. */
interface Pill {
  readonly fill: string;
  readonly words: string;
}

export interface Category {
  readonly id: CategoryId;
  readonly name: string;
  readonly colour: string;
  readonly pill: Pill;
  /** Its share of the grade, as a percent. */
  readonly weight: number;
}

export function scoringOf(piece: Readonly<Record<string, unknown>>): Scoring {
  if (isDibelsScored(piece)) return 'dibels';
  if (isCompletionScored(piece)) return 'complete';
  return isPointsScored(piece) ? 'points' : 'levels';
}

function rowsOf(classId: ClassId, piece: Readonly<Record<string, unknown>>): readonly Row[] {
  const rubric = piece['rubricId'] ? fieldsOf(getRubricById(classId, textOf(piece['rubricId']))) : {};
  const criteria = listOf(rubric['criteria']);
  const nameOf = (id: unknown) => textOf(fieldsOf(scoreKeyInfo(classId, handBack(piece), textOf(id)))['label']);
  // Work whose rubric is gone can still list a competency the class no longer has.
  const linked = () =>
    listOf(scoreTagIds(piece, classId)).filter(id => scoreKeyInfo(classId, handBack(piece), textOf(id)));
  const ids = criteria.length ? criteria.map(c => fieldsOf(c)['id']) : linked();
  return (ids.length ? ids : [UNLINKED_TAG_ID]).map(id => ({ id: toRowId(id), name: nameOf(id) }));
}

function togetherOf(piece: Readonly<Record<string, unknown>>): Together | null {
  const kind = oneOf(piece['collaboration'], ['pair', 'group']);
  const lists = { pair: piece['pairs'], group: piece['groups'] };
  return kind && listOf(lists[kind]).length ? kind : null;
}

const sectionsOf = (classId: ClassId, piece: Readonly<Record<string, unknown>>) =>
  listOf(piece['tagIds']).map(id => fieldsOf(getSectionForTag(classId, textOf(id))));

const shortDays = new Map<string, string>();
/** "Oct 10". Kept, for the class's work is read again after every tap of a level, and these were most of that time. */
function shortDay(day: string): string {
  const key = `${day} on ${new Date().toDateString()}`; // which school year it is decides whether the year is said
  const words = shortDays.get(key) ?? textOf(formatShortDate(day));
  shortDays.set(key, words);
  return words;
}

function toAssessment(classId: ClassId, value: unknown): Assessment {
  const piece = fieldsOf(value);
  const scoring = scoringOf(piece);
  const sections = sectionsOf(classId, piece);
  return {
    id: toAssessmentId(piece['id']),
    title: textOf(piece['title']),
    scoring,
    outOf: scoring === 'points' ? numberOf(pieceTotal(piece)) : null,
    rows: scoring === 'levels' ? rowsOf(classId, piece) : [],
    onRubric: scoring === 'levels' && Boolean(piece['rubricId'] || piece['rubric_id']),
    categoryId: piece['categoryId'] ? toCategoryId(piece['categoryId']) : null,
    moduleId: piece['moduleId'] ? toModuleId(piece['moduleId']) : null,
    competencyIds: [...new Set(sections.flatMap(({ id }) => (id ? [toCompetencyId(id)] : [])))],
    assigned: textOf(piece['date']),
    due: textOf(piece['dueDate']),
    assignedShort: shortDay(textOf(piece['date'])),
    dueShort: shortDay(textOf(piece['dueDate'])),
    together: togetherOf(piece),
    needsCategory: Boolean(assessmentNeedsCategory(classId, handBack(piece))),
    colour: textOf(sections.find(section => section['id'])?.['color']),
    someSeparate: listOf(piece['gradedSeparately']).length > 0,
    factor: getAssessmentWeight(piece) === 1 ? '' : formatFactor(getAssessmentWeight(piece)),
  };
}

/** The class's work, in its own order. A draft is left out: it takes no marks until it is assigned. */
export const readAssessments = kept((classId: ClassId): readonly Assessment[] =>
  listOf(getAssignedAssessments(classId)).map(piece => toAssessment(classId, piece)),
);

/** The same, the newest first. Of two on one day, the one made later comes first. */
export const readNewestFirst = kept((classId: ClassId): readonly Assessment[] =>
  [...readAssessments(classId)].sort(
    (a, b) => b.assigned.localeCompare(a.assigned) || samePieceDateOrder(classId, b.id, a.id),
  ),
);

/** How many there are, with the drafts `readAssessments` leaves out. */
export const readAssessmentCount = kept((classId: ClassId): number => listOf(getAssessments(classId)).length);

export const readAssessment = kept(
  (classId: ClassId, assessmentId: AssessmentId): Assessment | null =>
    readAssessments(classId).find(piece => piece.id === assessmentId) ?? null,
);

/** How many lines of the class's map each is linked to, which the phone app's list says. Two can be one competency's. */
export const readLinesLinked = kept((classId: ClassId): Readonly<Record<AssessmentId, number>> =>
  Object.fromEntries(
    listOf(getAssignedAssessments(classId))
      .map(fieldsOf)
      .map(piece => [toAssessmentId(piece['id']), listOf(piece['tagIds']).length]),
  ),
);

/** As the teacher put them, then by name. */
function inTheirOrder(categories: readonly Readonly<Record<string, unknown>>[]) {
  const placeOf = (category: Readonly<Record<string, unknown>>) => numberOf(category['displayOrder']) ?? 0;
  return [...categories].sort((a, b) => placeOf(a) - placeOf(b) || textOf(a['name']).localeCompare(textOf(b['name'])));
}

export const readCategories = kept((classId: ClassId): readonly Category[] => {
  const asMade = listOf(getCategories(classId)).map(fieldsOf);
  return inTheirOrder(asMade).map(category => {
    const name = textOf(category['name']);
    const { bg, fg } = categoryTintByIndex(asMade.indexOf(category), name);
    return {
      id: toCategoryId(category['id']),
      name,
      colour: cssColor(category['color']),
      pill: { fill: bg, words: fg },
      weight: numberOf(category['weight']) ?? 0,
    };
  });
});

/** What its own print box is called. '' for a reading benchmark, whose class sheet prints from Assignments. */
export function printName(scoring: Assessment['scoring']): string {
  if (scoring === 'dibels') return '';
  return scoring === 'levels' ? 'Print Rubrics' : 'Print Scores';
}
