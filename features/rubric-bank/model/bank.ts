// The Rubric Bank's list: the class's rubrics, or every class's, and what a search leaves. Today's rules
// (teacher/rubric-bank.ts).
import { keptAsked } from '../../../data-api/changes.ts';
import { readClass } from '../../../data-api/classes.ts';
import type { ClassId, RubricId } from '../../../data-api/ids.ts';
import { tagsOf } from '../../../data-api/matching.ts';
import { readRubrics } from '../../../data-api/newAssessment.ts';
import { readOtherClasses } from '../../../data-api/otherClasses.ts';
import type { WholeRubric } from '../../../data-api/wholeRubric.ts';
import { readRubricUses, readWholeRubric } from '../../../data-api/wholeRubric.ts';
import { counted, LABELS } from './labels.ts';

export interface BankAsked {
  readonly isAll: boolean;
  readonly search: string;
  /** Opened, of all the classes. */
  readonly open: readonly ClassId[];
}

export interface BankRow {
  readonly classId: ClassId;
  readonly id: RubricId;
  readonly name: string;
  /** "Advanced". '' for Standard. */
  readonly style: string;
  /** "3 Criteria · 2 Assessments" */
  readonly about: string;
}

export interface BankGroup {
  readonly key: string;
  readonly name: string;
  /** A class's own, which opens and closes. Null for the two of This Class. */
  readonly classId: ClassId | null;
  readonly isOpen: boolean;
  readonly rows: readonly BankRow[];
  /** What it says when it is open with no rows. '' for nothing. */
  readonly none: string;
}

export interface Bank {
  readonly groups: readonly BankGroup[];
  /** In place of the groups: no rubrics, or none that match. '' when there are some. */
  readonly none: string;
  /** The rows as they are listed. */
  readonly rows: readonly BankRow[];
}

export const styleName = ({ style }: Pick<WholeRubric, 'style'>): string =>
  style === 'advanced' ? LABELS.advanced : style === 'single_point' ? LABELS.singlePoint : '';

const plain = (words: string): string => words.toLowerCase().replaceAll(/\s+/g, ' ').trim();

/** Every rubric of the class, in its own order. */
const rubricsOf = (classId: ClassId): readonly WholeRubric[] =>
  readRubrics(classId).flatMap(({ id }) => readWholeRubric(classId, id) ?? []);

/** By its name, or by a competency linked to it. */
function matches(classId: ClassId, rubric: WholeRubric, search: string): boolean {
  if (plain(rubric.name).includes(search)) return true;
  const linked: readonly string[] = [...rubric.tagIds, ...rubric.rows.flatMap(row => row.tagIds)];
  return tagsOf(classId).some(({ id, label }) => linked.includes(id) && plain(label).includes(search));
}

function toRow(classId: ClassId, rubric: WholeRubric): BankRow {
  const { id, name, rows } = rubric;
  const uses = readRubricUses(classId, id).length;
  const used = uses ? counted(uses, 'Assessment') : LABELS.notUsed;
  return {
    classId,
    id,
    name,
    style: styleName(rubric),
    about: `${counted(rows.length, 'Criterion', 'Criteria')} · ${used}`,
  };
}

const foundIn = (classId: ClassId, search: string): readonly BankRow[] =>
  rubricsOf(classId)
    .filter(rubric => matches(classId, rubric, search))
    .map(rubric => toRow(classId, rubric));

function thisClass(classId: ClassId, search: string): readonly BankGroup[] {
  const rows = foundIn(classId, search);
  const isUsed = ({ id }: BankRow) => readRubricUses(classId, id).length > 0;
  const group = (key: string, name: string, own: readonly BankRow[]): readonly BankGroup[] =>
    own.length ? [{ key, name: `${name} · ${own.length}`, classId: null, isOpen: true, rows: own, none: '' }] : [];
  return [
    ...group('used', `Used in ${readClass(classId)?.name ?? ''}`, rows.filter(isUsed)),
    ...group(
      'unused',
      'Not Used Yet',
      rows.filter(row => !isUsed(row)),
    ),
  ];
}

/** One for each class, this one first. A search opens every class with a match. `hasOthers`: they have loaded. */
function everyClass(classId: ClassId, { search, open }: BankAsked, hasOthers: boolean): readonly BankGroup[] {
  const words = plain(search);
  const own = { id: classId, name: `${readClass(classId)?.name ?? ''} (${LABELS.thisClass})` };
  return [own, ...readOtherClasses(classId)].flatMap(({ id, name }) => {
    const isHere = id === classId || hasOthers;
    const rows = isHere ? foundIn(id, words) : [];
    if (words && !rows.length) return [];
    return {
      key: id,
      name: isHere ? `${name} · ${rows.length}` : name,
      classId: id,
      isOpen: words !== '' || open.includes(id),
      rows,
      none: isHere ? LABELS.none : LABELS.loading,
    };
  });
}

const bankNow = keptAsked((classId: ClassId, { asked, hasOthers }: BankRead): Bank => {
  const groups = asked.isAll ? everyClass(classId, asked, hasOthers) : thisClass(classId, plain(asked.search));
  const rows = groups.flatMap(group => (group.isOpen ? group.rows : []));
  return { groups, rows, none: groups.length ? '' : asked.search.trim() ? LABELS.noMatch : LABELS.none };
});
interface BankRead {
  readonly asked: BankAsked;
  readonly hasOthers: boolean;
}

export const readBank = (classId: ClassId, asked: BankAsked, hasOthers: boolean): Bank =>
  bankNow(classId, { asked, hasOthers });
