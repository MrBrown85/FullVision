// Choose a Rubric: the class's rubrics in groups, those that score what is ticked first.
import { readChoosable } from '../../../data-api/choosable.ts';
import type { ClassId, CompetencyId, RubricId } from '../../../data-api/ids.ts';
import type { Rubric } from '../../../data-api/newAssessment.ts';
import { readRubrics } from '../../../data-api/newAssessment.ts';
import { readRubricUses } from '../../../data-api/wholeRubric.ts';
import { LABELS } from './labels.ts';

export interface PickRow {
  readonly id: RubricId;
  readonly name: string;
  /** "C1 C2" */
  readonly codes: string;
  /** The last work it was on: "Density Lab, Oct 10". */
  readonly last: string;
}

export interface PickGroup {
  /** '' for no heading. */
  readonly name: string;
  readonly rows: readonly PickRow[];
}

const MOST_SUGGESTED = 3;
const MOST_RECENT = 4;

export const codesOf = (classId: ClassId, ids: readonly CompetencyId[] | null): string =>
  readChoosable(classId)
    .flatMap(({ id, code }) => (ids?.includes(id) ? code : []))
    .join(' ');

/** A search looks at names, competency codes and the work a rubric was used on. */
export function pickGroups(classId: ClassId, search: string, ticked: readonly CompetencyId[]): readonly PickGroup[] {
  const sought = search.trim().toLowerCase();
  const all = readRubrics(classId).map((rubric, at) => {
    const uses = readRubricUses(classId, rubric.id);
    const [last] = uses;
    const codes = codesOf(classId, rubric.competencyIds);
    const day = last?.day ? `, ${last.day}` : '';
    const row = { id: rubric.id, name: rubric.name, codes, last: last ? last.title + day : LABELS.notUsed };
    const seek = [rubric.name, codes, ...uses.map(({ title }) => title)].join('\n').toLowerCase();
    return { row, seek, shared: sharedWith(rubric, ticked), usedAt: last ? last.assigned || '0' : '', at };
  });
  const found = all.filter(({ seek }) => seek.includes(sought));
  const suggested = found
    .filter(({ shared }) => shared > 0)
    .sort((a, b) => b.shared - a.shared)
    .slice(0, MOST_SUGGESTED);
  const recent = found
    .filter(each => each.usedAt && !suggested.includes(each))
    .sort((a, b) => b.usedAt.localeCompare(a.usedAt))
    .slice(0, MOST_RECENT);
  const rest = found.filter(each => !suggested.includes(each) && !recent.includes(each));
  return [
    { name: LABELS.suggested, rows: suggested },
    { name: LABELS.recent, rows: recent },
    { name: LABELS.others, rows: rest },
  ].flatMap(({ name, rows }) => (rows.length ? [{ name, rows: rows.map(({ row }) => row) }] : []));
}

const sharedWith = ({ competencyIds }: Rubric, ticked: readonly CompetencyId[]): number =>
  ticked.filter(id => competencyIds?.includes(id)).length;

/** Under the grid: where it has been used. */
export function usedWords(classId: ClassId, id: RubricId): string {
  const titles = readRubricUses(classId, id).map(({ title }) => title);
  if (!titles.length) return LABELS.notUsedYet;
  const more = titles.length > 3 ? ` and ${titles.length - 3} more.` : '.';
  return `Used in ${titles.slice(0, 3).join(', ')}${more}`;
}

/** Under a rubric of another class: what a copy brings. */
export const copyWords = (from: string, isSame: boolean): string =>
  isSame
    ? `${from} is linked to the same curriculum, so its competencies come with the copy.`
    : `${from} is linked to a different curriculum, so the copy brings its criteria and wording. Connect this class’s competencies with Edit Rubric after.`;
