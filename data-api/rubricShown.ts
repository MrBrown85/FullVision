// A rubric as a printed sheet shows it, before anything is marked on it.
import type { Fields } from './check.ts';
import { fieldsOf, listOf, numberOf, textOf } from './check.ts';
import type { ClassId } from './ids.ts';
import './layer.ts';
import { CompetencyWording } from '../shared/competency-wording.ts';
import { isPointsScored, levelOrderFor, PROF_LABELS, scoreTagIds, UNLINKED_TAG_ID } from '../shared/constants.ts';
import { getTagById } from '../shared/data-learning-map.ts';
import { getRubricById, rubricStyle } from '../shared/data-rubrics.ts';
import { _isUuid } from '../shared/data-utilities.ts';
import { RubricChecks } from '../shared/rubric-checks.ts';
import { RubricScale } from '../shared/rubric-scale.ts';

/** criteria: a rubric of the teacher's own. competencies: work with none, a row for each it is scored on. overall: work
    with none of those either. */
export type SheetRows = 'criteria' | 'competencies' | 'overall';

interface SheetTick {
  readonly words: string;
  readonly isOn: boolean;
}

/** What a row says at one level. */
interface SheetCell {
  readonly key: number;
  readonly words: string;
  readonly ticks: readonly SheetTick[];
}

export interface SheetRow {
  readonly id: string;
  readonly name: string;
  readonly codes: readonly string[];
  readonly cells: readonly SheetCell[];
  /** The level given, by its key. 0 for none, and the lowest where its competencies differ. */
  readonly key: number;
  /** "Proficient +". '' for none. */
  readonly given: string;
  /** "✓+", in the level's box. '' for none. */
  readonly mark: string;
  readonly comment: string;
  /** Went Beyond, on a single-point rubric. */
  readonly beyond: string;
}

interface SheetLevel {
  readonly key: number;
  readonly name: string;
  /** A rubric's own levels are numbered. '' on the four every class has. */
  readonly number: string;
}

export interface SheetRubric {
  readonly name: string;
  readonly rows: SheetRows;
  readonly isSinglePoint: boolean;
  readonly isAdvanced: boolean;
  readonly hasOwnLevels: boolean;
  /** In the class's order. */
  readonly levels: readonly SheetLevel[];
  readonly hasCodes: boolean;
}

export const ownRubric = (classId: ClassId, id: string): Fields | null => {
  const rubric = fieldsOf(id && getRubricById(classId, id));
  return rubric['id'] ? rubric : null;
};

/** What a competency means at each level: the teacher's words, else the bank's, else the scale's. */
const wordsAt = (tag: Fields | null): Fields =>
  Object.fromEntries([1, 2, 3, 4].map(level => [level, CompetencyWording.levelWording(tag, level).text]));

/** The rubric of work with none of its own: a row for each competency it is scored on, or one Overall. */
function madeRubric(classId: ClassId, piece: Fields): Fields {
  const tags = listOf(scoreTagIds(piece, classId)).flatMap(id => {
    const tag = fieldsOf(id === UNLINKED_TAG_ID ? null : getTagById(classId, textOf(id)));
    return tag['id'] ? [{ id: textOf(id), tag }] : [];
  });
  if (!tags.length)
    return {
      name: 'General Rubric',
      kind: 'general',
      criteria: [{ id: UNLINKED_TAG_ID, name: 'Overall', tagIds: [], levels: wordsAt(null) }],
    };
  const criteria = tags.map(({ id, tag }) => ({
    id,
    name: textOf(tag['label']) || textOf(tag['name']) || textOf(tag['code']),
    tagIds: [id],
    levels: wordsAt(tag),
  }));
  return { name: 'Competency Rubric', kind: 'tags', criteria };
}

/** What work marked with levels is marked on. Null for points, and for what is gone. */
export function rubricOn(classId: ClassId, piece: Fields | null): Fields | null {
  if (!piece || isPointsScored(piece)) return null;
  return ownRubric(classId, textOf(piece['rubricId'])) ?? madeRubric(classId, piece);
}

export const rowsOf = (rubric: Fields): SheetRows =>
  rubric['kind'] === 'tags' ? 'competencies' : rubric['kind'] === 'general' ? 'overall' : 'criteria';

function codesOf(classId: ClassId, rubric: Fields, row: Fields): readonly string[] {
  return listOf(row['tagIds']).flatMap(id => {
    const tag = fieldsOf(getTagById(classId, textOf(id)));
    const code = textOf(tag['code']) || (_isUuid(textOf(id)) ? '' : textOf(tag['id']));
    // A competency's own row is named for it, so it isn't said again.
    return code || (rowsOf(rubric) === 'competencies' ? '' : textOf(tag['label'])) || [];
  });
}

export const levelsOf = (classId: ClassId, rubric: Fields): readonly SheetLevel[] =>
  listOf(RubricScale.keys(rubric, levelOrderFor(classId))).map(each => {
    const key = numberOf(each) ?? 0;
    return RubricScale.has(rubric)
      ? { key, name: textOf(RubricScale.name(rubric, key)), number: String(key) }
      : { key, name: textOf(fieldsOf(PROF_LABELS)[key]), number: '' };
  });

export function shapeOf(classId: ClassId, rubric: Fields): SheetRubric {
  const rows = rowsOf(rubric);
  const style = rows === 'criteria' ? rubricStyle({ style: textOf(rubric['style']) }) : 'standard';
  const criteria = listOf(rubric['criteria']).map(fieldsOf);
  return {
    name: textOf(rubric['name']) || 'Criteria',
    rows,
    isSinglePoint: style === 'single_point',
    isAdvanced: style === 'advanced',
    hasOwnLevels: RubricScale.has(rubric),
    levels: levelsOf(classId, rubric),
    hasCodes: rows !== 'overall' && criteria.some(row => codesOf(classId, rubric, row).length > 0),
  };
}

export interface ShownOn {
  readonly classId: ClassId;
  readonly rubric: Fields;
  readonly levels: readonly SheetLevel[];
}

/** A row with nothing given on it. */
export function bareRow({ classId, rubric, levels }: ShownOn, row: Fields, ticked: readonly string[]): SheetRow {
  return {
    id: textOf(row['id']),
    name: textOf(row['name']),
    codes: codesOf(classId, rubric, row),
    cells: levels.map(({ key }) => ({
      key,
      words: textOf(fieldsOf(row['levels'])[key]),
      ticks: listOf(RubricChecks.checksAt(row, key)).map(each => {
        const { id, label } = fieldsOf(each);
        return { words: textOf(label), isOn: ticked.includes(textOf(id)) };
      }),
    })),
    key: 0,
    given: '',
    mark: '',
    comment: '',
    beyond: '',
  };
}

/** The bank's words for its competencies, once. Without them the scale's own are printed. */
export async function loadLevelWords(): Promise<void> {
  await CompetencyWording.loadBank();
}
