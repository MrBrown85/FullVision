// The columns of the Gradebook's Competencies view: under each assessment, one for each thing it is marked on.
import type { Fields } from '../layer/fields.ts';
import { cssColor } from '../shared/names-and-dates.ts';
import type { Assessment } from './assessments.ts';
import { readAssessment } from './assessments.ts';
import { kept } from './changes.ts';
import { WHOLE } from './classGrades.ts';
import type { RubricColumns } from './gradebook.ts';
import { headingOf, shortHeadingOf } from './competencyNames.ts';
import type { AssessmentId, ClassId, CompetencyId, RowId } from './ids.ts';
import { toRowId } from './ids.ts';
import { layer } from './parts.ts';

export interface Column {
  readonly rowId: RowId;
  /** What a score typed here goes to: the whole piece, this one row, or nothing, since the rubric's criteria decide it. */
  readonly takes: 'piece' | 'row' | 'nothing';
  /** "QAP1", a criterion's name, or "No Competency". */
  readonly name: string;
  /** The name is a competency's code, or a few of them. */
  readonly isCode: boolean;
  readonly colour: string;
  /** The competency in full, or the criterion with the competencies it feeds. */
  readonly about: string;
  readonly folder: string;
  /** A competency's I Can statements. */
  readonly iCan: readonly string[];
}

type Competency = Fields<'competency'> & { readonly id: CompetencyId };

const competencyOf = (classId: ClassId, id: CompetencyId): Competency | null =>
  layer().things.read(classId, 'competency', id);

const competenciesOf = (classId: ClassId, ids: readonly CompetencyId[]): readonly Competency[] =>
  [...new Set(ids)].flatMap(id => competencyOf(classId, id) ?? []);

/** The short code teachers know a competency by, or its heading when it has none. */
const codeOf = (competency: Competency): string => competency.code || shortHeadingOf(competency);

const codesOf = (feeds: readonly Competency[]): readonly string[] => [...new Set(feeds.map(codeOf))];

const colourOf = (feeds: readonly Competency[]): string => cssColor(feeds[0]?.colour);

interface Criterion {
  readonly id: RowId;
  readonly name: string;
  readonly feeds: readonly Competency[];
}

/** A rubric's criteria, each with the competencies it feeds: its own, then the whole rubric's. */
function criteriaOf(classId: ClassId, assessmentId: AssessmentId): readonly Criterion[] {
  const { work, rubrics } = layer();
  const id = work.read(classId, assessmentId)?.rubric;
  const rubric = id ? rubrics.read(classId, id) : null;
  return (rubric?.rows ?? []).map(({ origin, name, competencies }) => ({
    id: toRowId(origin),
    name: name || 'Criterion',
    feeds: competenciesOf(classId, [...competencies, ...(rubric?.competencies ?? [])]),
  }));
}

const PLAIN = { folder: '', iCan: [] };

function criterionColumn({ id, name, feeds }: Criterion): Column {
  const codes = codesOf(feeds);
  return {
    ...PLAIN,
    rowId: id,
    takes: 'row',
    name,
    isCode: false,
    colour: colourOf(feeds),
    about: codes.length ? `${name} · ${codes.join(', ')}` : `${name}: counts toward the overall grade only`,
  };
}

/** The one column of work with one score. It names the competencies the work feeds, so work that feeds none stands out. */
function pieceColumn({ title }: Assessment, feeds: readonly Competency[]): Column {
  const codes = codesOf(feeds);
  return {
    ...PLAIN,
    rowId: feeds[0] ? toRowId(feeds[0].id) : WHOLE,
    takes: 'piece',
    name: codes.join(' ') || 'No Competency',
    isCode: codes.length > 0,
    colour: colourOf(feeds),
    about: codes.length ? `${title} counts toward ${codes.join(', ')}` : `${title} counts toward no competency`,
  };
}

/** `isWorkedOut`: a rubric's criteria decide it. */
const competencyColumn = (competency: Competency, isWorkedOut: boolean): Column => ({
  rowId: toRowId(competency.id),
  takes: isWorkedOut ? 'nothing' : 'row',
  name: codeOf(competency),
  isCode: true,
  colour: cssColor(competency.colour),
  about: competency.words || competency.name,
  folder: headingOf(competency),
  iCan: competency.iCan,
});

const WHOLE_COLUMN: Column = {
  ...PLAIN,
  rowId: WHOLE,
  takes: 'row',
  name: 'Overall',
  isCode: false,
  colour: colourOf([]),
  about: 'Not linked to a competency',
};

function columnsOf(
  classId: ClassId,
  assessmentId: AssessmentId,
  rubrics: RubricColumns,
  fits: (feeds: readonly Competency[]) => boolean,
): readonly Column[] {
  const assessment = readAssessment(classId, assessmentId);
  if (!assessment) return [];
  const linked = competenciesOf(classId, assessment.competencyIds);
  if (assessment.scoring !== 'levels') return fits(linked) ? [pieceColumn(assessment, linked)] : [];
  const criteria = criteriaOf(classId, assessmentId);
  if (criteria.length && rubrics === 'criteria')
    return criteria.filter(({ feeds }) => fits(feeds)).map(criterionColumn);
  // By competency, a criterion that feeds none keeps a column of its own.
  const seen = new Set<CompetencyId>();
  const once = (feeds: readonly Competency[]) => feeds.filter(({ id }) => !seen.has(id) && seen.add(id));
  const rows = criteria.flatMap(each =>
    each.feeds.length
      ? once(each.feeds)
          .filter(one => fits([one]))
          .map(one => competencyColumn(one, true))
      : fits([])
        ? [criterionColumn(each)]
        : [],
  );
  if (criteria.length) return rows;
  if (!linked.length) return fits([]) ? [WHOLE_COLUMN] : [];
  return linked.filter(one => fits([one])).map(one => competencyColumn(one, false));
}

/** Each assessment's columns, left to right, in the order asked. `only` keeps those on some of the class's competencies;
    empty keeps them all. */
export const readColumns = kept(
  (
    classId: ClassId,
    assessmentIds: readonly AssessmentId[],
    rubrics: RubricColumns,
    only: readonly CompetencyId[],
  ): readonly (readonly Column[])[] => {
    const fits = (feeds: readonly Competency[]) => !only.length || feeds.some(({ id }) => only.includes(id));
    return assessmentIds.map(id => columnsOf(classId, id, rubrics, fits));
  },
);
