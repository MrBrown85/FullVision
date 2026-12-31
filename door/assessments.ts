// A class's assessments and its categories, as every screen lists them: read only.
import type { Fields } from '../layer/fields.ts';
import { categoryTintByIndex, formatFactor } from '../shared/constants.ts';
import { cssColor, formatShortDate } from '../shared/data-utilities.ts';
import { kept } from './changes.ts';
import { classGrades, onPiece, WHOLE } from './classGrades.ts';
import type { AssessmentId, ClassId, CategoryId, CompetencyId, ModuleId, RowId } from './ids.ts';
import { toRowId } from './ids.ts';
import { layer } from './parts.ts';
import { isSeparate } from './separate.ts';

export { printName } from '../data-api/workRules.ts';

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

type Work = ReturnType<ReturnType<typeof layer>['work']['list']>[number];

export const scoringIn = ({ scoring }: Pick<Fields<'assessment'>, 'scoring'>): Scoring =>
  scoring === 'reading' ? 'dibels' : scoring;

function rowsOf(classId: ClassId, { rubric, competencies }: Work): Assessment['rows'] {
  const { rubrics, things } = layer();
  const rows = (rubric && rubrics.read(classId, rubric)?.rows) || [];
  if (rows.length) return rows.map(({ origin, name }) => ({ id: toRowId(origin), name: name || 'Criterion' }));
  const linked = competencies.map(id => ({
    id: toRowId(id),
    name: things.read(classId, 'competency', id)?.name ?? '',
  }));
  return linked.length ? linked : [{ id: WHOLE, name: 'Overall' }];
}

/** Groups the students made count too, on work set to be done alone. */
function togetherOf(classId: ClassId, { id, way }: Work): Together | null {
  if (!layer().teams.on(classId, id).length) return null;
  return way === 'pair' ? 'pair' : 'group';
}

function isAnySeparate(classId: ClassId, { id }: Work): boolean {
  const groups = layer().teams.on(classId, id);
  return groups.some(({ members }) =>
    members.some(student => isSeparate({ classId, studentId: student, assessmentId: id })),
  );
}

function toAssessment(classId: ClassId, work: Work): Assessment {
  const scoring = scoringIn(work);
  const { id, competencies, assigned, due, factor } = work;
  const [first] = competencies;
  return {
    id,
    title: work.title,
    scoring,
    outOf: scoring === 'points' ? onPiece(classId, id, null, (_, { outOf }) => outOf) : null,
    rows: scoring === 'levels' ? rowsOf(classId, work) : [],
    onRubric: scoring === 'levels' && work.rubric !== null,
    categoryId: work.category,
    moduleId: work.unit,
    competencyIds: competencies,
    assigned,
    due: due ?? '',
    assignedShort: formatShortDate(assigned),
    dueShort: formatShortDate(due ?? ''),
    together: togetherOf(classId, work),
    needsCategory: scoring !== 'dibels' && !work.category && layer().things.list(classId, 'category').length > 0,
    colour: first ? (layer().things.read(classId, 'competency', first)?.colour ?? '') : '',
    someSeparate: isAnySeparate(classId, work),
    factor: factor === 1 ? '' : formatFactor(factor),
  };
}

/** The class's work, in its own order. A draft is left out: it takes no marks until it is assigned. */
export const readAssessments = kept((classId: ClassId): readonly Assessment[] =>
  layer()
    .work.list(classId)
    .filter(({ isDraft }) => !isDraft)
    .map(work => toAssessment(classId, work)),
);

/** The same, the newest first. Of two on one day, the one made later comes first. */
export const readNewestFirst = kept((classId: ClassId): readonly Assessment[] => {
  const made = new Map(classGrades(classId)?.of.work.map(({ id }, at) => [id, at]));
  const placeOf = ({ id }: Assessment): number => made.get(id) ?? 0;
  return [...readAssessments(classId)].sort(
    (one, other) => other.assigned.localeCompare(one.assigned) || placeOf(other) - placeOf(one),
  );
});

/** How many there are, with the drafts `readAssessments` leaves out. */
export const readAssessmentCount = kept((classId: ClassId): number => layer().work.list(classId).length);

export const readAssessment = kept(
  (classId: ClassId, assessmentId: AssessmentId): Assessment | null =>
    readAssessments(classId).find(piece => piece.id === assessmentId) ?? null,
);

/** How many competencies each is linked to, by itself or its rubric, which the phone app's list says. */
export const readLinesLinked = kept((classId: ClassId): Readonly<Record<AssessmentId, number>> => {
  const { rubrics, work } = layer();
  const linked = work.list(classId).map(({ id, competencies, rubric: on }): [AssessmentId, number] => {
    const rubric = on && rubrics.read(classId, on);
    const its = rubric ? [...rubric.competencies, ...rubric.rows.flatMap(row => row.competencies)] : [];
    return [id, new Set([...competencies, ...its]).size];
  });
  return Object.fromEntries<number>(linked);
});

export const readCategories = kept((classId: ClassId): readonly Category[] => {
  const all = layer().things.list(classId, 'category');
  return all
    .map((category, place) => ({ ...category, tint: categoryTintByIndex(place, category.name) }))
    .sort((one, other) => one.position - other.position || one.name.localeCompare(other.name))
    .map(({ id, name, weight, tint }) => ({
      id,
      name,
      colour: cssColor(tint.fg),
      pill: { fill: tint.bg, words: tint.fg },
      weight,
    }));
});
