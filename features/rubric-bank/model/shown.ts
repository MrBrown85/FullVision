// The rubric chosen in the Rubric Bank: its head, its grid, and how the class has scored on it.
import { keptAsked } from '../../../data-api/changes.ts';
import { readClass } from '../../../data-api/classes.ts';
import type { AssessmentId, ClassId, RowId, RubricId } from '../../../data-api/ids.ts';
import { readRubricCopies } from '../../../data-api/linkedRubrics.ts';
import { matchTags, tagsOf } from '../../../data-api/matching.ts';
import { levelName, levelsOf } from '../../../data-api/rubricLevels.ts';
import type { LevelTally } from '../../../data-api/rubricStats.ts';
import { readRubricStats, readShowsStats } from '../../../data-api/rubricStats.ts';
import { readAssignments } from '../../../data-api/classAssignments.ts';
import { levelOrder } from '../../../data-api/rubricLevels.ts';
import type { RubricRow, RubricUse, WholeRubric } from '../../../data-api/wholeRubric.ts';
import { readRubricUses, readWholeRubric } from '../../../data-api/wholeRubric.ts';
import { styleName } from './bank.ts';
import { counted, LABELS } from './labels.ts';

interface ShownTag {
  readonly id: string;
  readonly name: string;
  /** This class has none by the name. Only on another class's rubric. */
  readonly isMissing: boolean;
}

interface ShownCell {
  readonly key: number;
  readonly words: string;
  readonly boxes: readonly string[];
  /** "Value 5". '' while every row has the plain ones. */
  readonly value: string;
}

/** How many of the scores are at each level, in the class's order. */
export interface Spread {
  readonly counts: readonly { readonly level: number; readonly name: string; readonly count: number }[];
  /** "Extending 14, Proficient 38" */
  readonly words: string;
}

export interface ShownRow {
  readonly id: RowId;
  readonly name: string;
  readonly tags: readonly ShownTag[];
  readonly weight: number;
  readonly cells: readonly ShownCell[];
  /** Null with nothing scored, or while the stats are off. */
  readonly spread: Spread | null;
}

interface ShownHead {
  readonly key: number;
  readonly name: string;
  readonly tone: number;
  /** "4". '' when each box says its own. */
  readonly value: string;
}

interface SoFar {
  /** "42 scores across 3 assessments" */
  readonly words: string;
  readonly isOn: boolean;
  /** To look at one, where there is more than one. */
  readonly works: readonly { readonly id: AssessmentId; readonly title: string }[];
  readonly overall: Spread | null;
  readonly isSeveral: boolean;
}

export interface ShownRubric {
  readonly classId: ClassId;
  readonly id: RubricId;
  readonly name: string;
  readonly style: string;
  /** "3 Criteria · 24 Checkboxes" */
  readonly about: string;
  /** "Linked With Block B". '' for not. */
  readonly linked: string;
  readonly isAdvanced: boolean;
  readonly heads: readonly ShownHead[];
  readonly rows: readonly ShownRow[];
  readonly uses: readonly RubricUse[];
  /** Null when nobody has been scored on it. */
  readonly soFar: SoFar | null;
  /** Of another class. */
  readonly elsewhere: Elsewhere | null;
}

interface Elsewhere {
  readonly className: string;
  /** "Competencies are matched to Block A by name. 1 of 2 match." '' with none linked. */
  readonly note: string;
  readonly hasMissing: boolean;
}

export interface ShownAsked {
  readonly from: ClassId;
  readonly rubricId: RubricId;
  /** One assessment to count, or '' for all. */
  readonly only: AssessmentId | '';
}

function spreadOf(classId: ClassId, tally: LevelTally | null | undefined): Spread | null {
  if (!tally) return null;
  const counts = levelOrder(classId).map(level => ({ level, name: levelName(level), count: tally[level] ?? 0 }));
  if (!counts.some(({ count }) => count)) return null;
  return { counts, words: counts.map(({ name, count }) => `${name} ${count}`).join(', ') };
}

function cellsOf(row: RubricRow, keys: readonly number[], isPlain: boolean, isAdvanced: boolean): readonly ShownCell[] {
  return keys.map(key => ({
    key,
    words: row.words[key] ?? '',
    boxes: isAdvanced ? row.boxes.filter(({ level }) => level === key).map(({ label }) => label) : [],
    value: isPlain ? '' : `Value ${row.points?.[key] ?? key}`,
  }));
}

function soFarOf(classId: ClassId, rubricId: RubricId, only: AssessmentId | ''): SoFar | null {
  const stats = readRubricStats(classId, rubricId, only ? [only] : []);
  if (!stats.scores && !only) return null;
  const drafts = readAssignments(classId).flatMap(({ id, isDraft }) => (isDraft ? id : []));
  const works = readRubricUses(classId, rubricId).filter(({ id }) => !drafts.includes(id));
  const isOn = readShowsStats();
  return {
    words: `${counted(stats.scores, 'score')} across ${counted(stats.assessments, 'assessment')}`,
    isOn,
    works: works.length > 1 ? works.map(({ id, title }) => ({ id, title: title || 'Untitled' })) : [],
    overall: isOn ? spreadOf(classId, stats.overall) : null,
    isSeveral: stats.assessments > 1,
  };
}

function elsewhereOf(classId: ClassId, from: ClassId, rubric: WholeRubric): Elsewhere {
  const here = readClass(classId)?.name ?? '';
  const tagIds = rubric.rows.flatMap(row => row.tagIds);
  const matched = tagIds.filter(id => matchTags(from, classId, [id]).ids.length).length;
  const missing = tagIds.length - matched;
  const rest = `The ${missing === 1 ? 'other is' : `${missing} others are`} left off the copy; you can add competencies in the editor afterwards.`;
  const note = `Competencies are matched to ${here} by name. ${matched} of ${tagIds.length} match.`;
  return {
    className: readClass(from)?.name ?? '',
    note: tagIds.length ? [note, missing ? rest : ''].filter(Boolean).join(' ') : '',
    hasMissing: missing > 0,
  };
}

function aboutOf(rubric: WholeRubric, className: string, uses: number): string {
  const boxes = rubric.rows.flatMap(row => row.boxes).length;
  const isCustom = rubric.rows.length > 0 && rubric.rows.every(({ tagIds }) => !tagIds.length);
  return [
    className && `From ${className}`,
    counted(rubric.rows.length, 'Criterion', 'Criteria'),
    rubric.style === 'advanced' ? counted(boxes, 'Checkbox', 'Checkboxes') : '',
    !className && isCustom ? LABELS.custom : '',
    className && (uses ? `Used in ${counted(uses, `${className} Assessment`)}` : LABELS.notUsed),
  ]
    .filter(Boolean)
    .join(' · ');
}

function linkedWords(classId: ClassId, id: RubricId): string {
  const [only, ...others] = readRubricCopies(classId, id);
  if (!only) return '';
  return `Linked With ${others.length ? `${others.length + 1} Classes` : only.className}`;
}

/** Null when it is gone. */
export const readShown = keptAsked((classId: ClassId, { from, rubricId, only }: ShownAsked): ShownRubric | null => {
  const rubric = readWholeRubric(from, rubricId);
  if (!rubric) return null;
  const isOther = from !== classId;
  const isAdvanced = rubric.style === 'advanced';
  const levels = levelsOf(classId, rubric);
  const isPlain = rubric.style === 'single_point' || rubric.levels !== null || rubric.rows.every(row => !row.points);
  const uses = readRubricUses(from, rubricId);
  const soFar = isOther ? null : soFarOf(classId, rubricId, only);
  const byRow = soFar?.isOn ? readRubricStats(classId, rubricId, only ? [only] : []).byRow : {};
  const names = tagsOf(from);
  const elsewhere = isOther ? elsewhereOf(classId, from, rubric) : null;
  return {
    classId: from,
    id: rubricId,
    name: rubric.name,
    style: styleName(rubric),
    about: aboutOf(rubric, elsewhere?.className ?? '', uses.length),
    linked: isOther ? '' : linkedWords(classId, rubricId),
    isAdvanced,
    heads: levels.map(({ k, name, tone }) => ({
      key: k,
      name: rubric.style === 'single_point' ? LABELS.proficientStandard : name,
      tone,
      value: isPlain && rubric.style !== 'single_point' ? String(k) : '',
    })),
    rows: rubric.rows.map(row => ({
      id: row.id,
      name: row.name,
      weight: row.weight,
      tags: row.tagIds.flatMap(id => {
        const tag = names.find(each => each.id === id);
        return tag ? [{ id, name: tag.label, isMissing: isOther && !matchTags(from, classId, [id]).ids.length }] : [];
      }),
      cells: cellsOf(
        row,
        levels.map(({ k }) => k),
        isPlain,
        isAdvanced,
      ),
      spread: spreadOf(classId, byRow[row.id]),
    })),
    uses,
    soFar,
    elsewhere,
  };
});
