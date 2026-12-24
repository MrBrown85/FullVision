// The columns of the Gradebook's Competencies view: under each assessment, one for each thing it is marked on.
import { readAssessment } from './assessments.ts';
import type { Assessment } from './assessments.ts';
import { kept } from './changes.ts';
import { fieldsOf, listOf, textOf } from './check.ts';
import type { RubricColumns } from './gradebook.ts';
import type { AssessmentId, ClassId, CompetencyId, RowId } from './ids.ts';
import { toRowId } from './ids.ts';
import './layer.ts';
import { rubricCriteriaForTag, rubricWholeTagIds } from '../shared/calc.ts';
import { rubricCriterionColumns, scoreTagIds } from '../shared/constants.ts';
import { getSectionForTag, getTagById } from '../shared/data-learning-map.ts';
import { scoreKeyInfo } from '../shared/data-lookups.ts';
import { _isUuid, cssColor } from '../shared/data-utilities.ts';
import { pieceOf } from './piece.ts';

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

type Piece = Readonly<Record<string, unknown>>;

const textsOf = (value: unknown): readonly string[] => listOf(value).map(textOf).filter(Boolean);
const sectionOf = (classId: ClassId, id: string | undefined) => fieldsOf(id ? getSectionForTag(classId, id) : null);
const colourOf = (classId: ClassId, id: string | undefined) =>
  cssColor(sectionOf(classId, id)['color'] ?? 'var(--text-3)');

/** The short code teachers know a competency by. One from the server has a long random id, which is never shown. */
function codeOf(classId: ClassId, id: string): string {
  const tag = fieldsOf(getTagById(classId, id));
  const own = textOf(tag['id']);
  return textOf(tag['code']) || (_isUuid(own) ? '' : own) || textOf(tag['shortName']) || textOf(tag['label']);
}

const unique = (ids: readonly string[]): readonly string[] => [...new Set(ids)];

/** A rubric's criteria, each with the competencies it feeds: its own, then the whole rubric's. */
function criteriaOf(classId: ClassId, piece: Piece) {
  const whole = textsOf(rubricWholeTagIds(classId, piece));
  return listOf(rubricCriterionColumns(piece, classId)).map(row => {
    const criterion = fieldsOf(fieldsOf(row)['criterion']);
    const feeds = unique([...textsOf(criterion['tagIds']), ...whole]);
    return { id: textOf(criterion['id']), name: textOf(criterion['name']) || 'Criterion', feeds };
  });
}

function criterionColumn(classId: ClassId, { id, name, feeds }: ReturnType<typeof criteriaOf>[number]): Column {
  const codes = feeds.map(tag => codeOf(classId, tag)).filter(Boolean);
  return {
    rowId: toRowId(id),
    takes: 'row',
    name,
    isCode: false,
    colour: colourOf(classId, feeds[0]),
    about: codes.length ? `${name} · ${codes.join(', ')}` : `${name}: counts toward the overall grade only`,
    folder: '',
    iCan: [],
  };
}

/** The one column of work with one score. It names the competencies the work feeds, so work that feeds none stands out. */
function pieceColumn(classId: ClassId, { title }: Assessment, ids: readonly string[]): Column {
  const feeds = ids.filter(id => sectionOf(classId, id)['id']);
  const codes = unique(feeds.map(id => codeOf(classId, id)).filter(Boolean));
  return {
    rowId: toRowId(ids[0]),
    takes: 'piece',
    name: codes.join(' ') || 'No Competency',
    isCode: codes.length > 0,
    colour: colourOf(classId, ids[0]),
    about: codes.length ? `${title} counts toward ${codes.join(', ')}` : `${title} counts toward no competency`,
    folder: '',
    iCan: [],
  };
}

function competencyColumn(classId: ClassId, piece: Piece, id: string): Column {
  const key = fieldsOf(scoreKeyInfo(classId, piece, id));
  const section = sectionOf(classId, id);
  const label = textOf(key['label']);
  return {
    rowId: toRowId(id),
    takes: listOf(rubricCriteriaForTag(classId, piece, id)).length ? 'nothing' : 'row',
    name: (key['tag'] ? codeOf(classId, id) : '') || label || '?',
    isCode: Boolean(key['tag']) || !label,
    colour: colourOf(classId, id),
    about: textOf(key['text']) || label || 'No longer in the learning map',
    folder: textOf(section['name']) || textOf(section['shortName']),
    iCan: textsOf(fieldsOf(getTagById(classId, id))['i_can_statements']),
  };
}

function columnsOf(
  classId: ClassId,
  assessmentId: AssessmentId,
  rubrics: RubricColumns,
  fits: (ids: readonly string[]) => boolean,
): readonly Column[] {
  const [piece, assessment] = [pieceOf(classId, assessmentId), readAssessment(classId, assessmentId)];
  if (!piece || !assessment) return [];
  const ids = textsOf(scoreTagIds(piece, classId));
  if (assessment.scoring !== 'levels') return fits(ids) ? [pieceColumn(classId, assessment, ids)] : [];
  const criteria = criteriaOf(classId, piece);
  if (criteria.length && rubrics === 'criteria')
    return criteria.filter(({ feeds }) => fits(feeds)).map(criterion => criterionColumn(classId, criterion));
  // By competency, a criterion that feeds none keeps a column of its own.
  const rows = criteria.length ? criteria.flatMap(({ id, feeds }) => (feeds.length ? feeds : [id])) : ids;
  return unique(rows)
    .filter(id => fits([id]))
    .map(id => competencyColumn(classId, piece, id));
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
    const fits = (ids: readonly string[]) =>
      !only.length || ids.some(id => only.some(chosen => chosen === sectionOf(classId, id)['id']));
    return assessmentIds.map(id => columnsOf(classId, id, rubrics, fits));
  },
);
