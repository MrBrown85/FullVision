// A rubric laid out for a printed sheet: the teacher's own, or one made of what the work is scored on.
import type { SheetRow, SheetRows, SheetRubric } from '../data-api/rubricShown.ts';
import { CompetencyWording } from '../shared/competency-wording.ts';
import { PROF_LABELS } from '../shared/constants.ts';
import { textOf } from '../data-api/check.ts';
import { RubricChecks } from '../shared/rubric-checks.ts';
import { RubricScale } from '../shared/rubric-scale.ts';
import { readAssessment } from './assessments.ts';
import type { Assessment } from './assessments.ts';
import { WHOLE } from './classGrades.ts';
import type { AssessmentId, ClassId, RubricId } from './ids.ts';
import { toCompetencyId, toLinkedTagId } from './ids.ts';
import { levelOrder } from './levelOrder.ts';
import { wordsFor } from './levelWording.ts';
import { layer } from './parts.ts';
import { readRubric } from './rubricOf.ts';
import type { WorkRubric } from './rubricOf.ts';

type Row = Pick<WorkRubric['rows'][number], 'id' | 'name' | 'words' | 'competencies' | 'checks'>;

/** What a sheet is laid out from: a rubric of the teacher's own, or one made of what the work is scored on. */
export interface Shown extends Pick<WorkRubric, 'name' | 'style' | 'scale'> {
  /** Null on one made here. */
  readonly id: RubricId | null;
  readonly is: SheetRows;
  readonly rows: readonly Row[];
}

export function ownRubric(classId: ClassId, id: RubricId): Shown | null {
  const rubric = readRubric(classId, id);
  return rubric && { ...rubric, is: 'criteria' };
}

/** What the four levels mean for no competency in particular. */
const usualWords = (): Row['words'] =>
  Object.fromEntries([1, 2, 3, 4].map(level => [level, textOf(CompetencyWording.levelWording(null, level).text)]));

/** The rubric of work with none of its own: a row for each competency it is scored on, or one Overall. */
function madeRubric(classId: ClassId, piece: Assessment): Shown {
  const linked = piece.rows.filter(({ id }) => layer().things.read(classId, 'competency', toCompetencyId(id)));
  const isWhole = !linked.length;
  const rows = isWhole ? [{ id: WHOLE, name: 'Overall' }] : linked;
  return {
    id: null,
    name: isWhole ? 'General Rubric' : 'Competency Rubric',
    is: isWhole ? 'overall' : 'competencies',
    style: 'standard',
    scale: [],
    rows: rows.map(({ id, name }) => ({
      id,
      name,
      words: isWhole ? usualWords() : wordsFor(classId, toLinkedTagId(id)),
      competencies: isWhole ? [] : [id],
      checks: [],
    })),
  };
}

/** What work marked with levels is marked on. Null for points, and for what is gone or still a draft. */
export function rubricOn(classId: ClassId, assessmentId: AssessmentId): Shown | null {
  const piece = readAssessment(classId, assessmentId);
  if (piece?.scoring !== 'levels') return null;
  const id = layer().work.read(classId, assessmentId)?.rubric;
  return (id && ownRubric(classId, id)) || madeRubric(classId, piece);
}

function codesOf(classId: ClassId, { is }: Shown, { competencies }: Row): readonly string[] {
  return competencies.flatMap(id => {
    const own = layer().things.read(classId, 'competency', toCompetencyId(id));
    // A competency's own row is named for it, so it isn't said again.
    return own?.code || (is === 'competencies' ? '' : own?.name) || [];
  });
}

/** In the class's order. A rubric's own levels are numbered. */
export const levelsOf = (classId: ClassId, rubric: Shown): SheetRubric['levels'] =>
  RubricScale.keys(rubric, [...levelOrder(classId)]).map(key =>
    RubricScale.has(rubric)
      ? { key, name: RubricScale.name(rubric, key), number: String(key) }
      : { key, name: PROF_LABELS[key] ?? '', number: '' },
  );

export function shapeOf(classId: ClassId, rubric: Shown): SheetRubric {
  return {
    name: rubric.name || 'Criteria',
    rows: rubric.is,
    isSinglePoint: rubric.style === 'single_point',
    isAdvanced: rubric.style === 'advanced',
    hasOwnLevels: RubricScale.has(rubric),
    levels: levelsOf(classId, rubric),
    hasCodes: rubric.is !== 'overall' && rubric.rows.some(row => codesOf(classId, rubric, row).length > 0),
  };
}

/** A row with nothing given on it. */
export function bareRow(classId: ClassId, rubric: Shown, row: Row, ticked: readonly string[]): SheetRow {
  return {
    id: row.id,
    name: row.name,
    codes: codesOf(classId, rubric, row),
    cells: levelsOf(classId, rubric).map(({ key }) => ({
      key,
      words: row.words[key] ?? '',
      ticks: RubricChecks.checksAt(row, key).map(({ id, label }) => ({
        words: textOf(label),
        isOn: ticked.includes(textOf(id)),
      })),
    })),
    key: 0,
    given: '',
    mark: '',
    comment: '',
    beyond: '',
  };
}
