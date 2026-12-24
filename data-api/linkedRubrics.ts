// The same rubric in several of the teacher's classes: copying one, which classes have it, what the same change would be
// there, and making it. What the other class changed for itself is left alone. The rules are today's
// (teacher/rubric-library.ts); how many students' grades it moves there is Colin's
// (docs/decisions/2026-12-23-how-the-other-pages-work.md, Assignments 5 and 6).
import { may } from './access.ts';
import { kept } from './changes.ts';
import { fieldsOf, listOf } from './check.ts';
import { readClass } from './classes.ts';
import type { ClassId, LinkedTagId, RowId, RubricId } from './ids.ts';
import { toClassId, toRubricId } from './ids.ts';
import './layer.ts';
import { matchTags, plain } from './matching.ts';
import { readOtherClasses } from './otherClasses.ts';
import { clonedTo, lookInClass } from './rubricElsewhere.ts';
import { movesGrades } from './rubricMoves.ts';
import { saveRubricBehind } from './rubricSave.ts';
import { isSame } from './same.ts';
import type { RubricRow, WholeRubric } from './wholeRubric.ts';
import { freeName, newBoxId, newRowId, readRowsScored, readStudentsScored, readWholeRubric } from './wholeRubric.ts';
import { inDemoMode } from '../shared/data-demo.ts';
import { listRubricCopies } from '../shared/data-rpc-wrappers.ts';
import { getRubrics } from '../shared/data-rubrics.ts';

export interface RubricCopyThere {
  readonly classId: ClassId;
  readonly rubricId: RubricId;
  readonly className: string;
}

const copiesIn = (classId: ClassId, group: string): readonly RubricCopyThere[] =>
  listOf(getRubrics(classId))
    .map(fieldsOf)
    .filter(rubric => group !== '' && rubric['copyGroup'] === group)
    .map(rubric => ({
      classId,
      rubricId: toRubricId(rubric['id']),
      className: readClass(classId)?.name ?? '',
    }));

/** The copies in the classes this device has. */
export const readRubricCopies = kept((classId: ClassId, rubricId: RubricId): readonly RubricCopyThere[] => {
  const group = readWholeRubric(classId, rubricId)?.copyGroup ?? '';
  return readOtherClasses(classId).flatMap(({ id }) => copiesIn(id, group));
});

/** How a copy would come out in another class, which has loaded. */
export interface RubricCopyPlan {
  readonly rows: number;
  readonly matched: number;
  readonly total: number;
  /** The names of the competencies left off. */
  readonly dropped: readonly string[];
  readonly name: string;
  /** The class has one of its name, so it takes a number. */
  readonly isRenamed: boolean;
}

export function planRubricCopy(from: ClassId, rubric: WholeRubric, to: ClassId): RubricCopyPlan {
  const matches = rubric.rows.map(row => matchTags(from, to, row.tagIds));
  const name = freeName(to, rubric.name);
  return {
    rows: rubric.rows.length,
    matched: matches.flatMap(({ ids }) => ids).length,
    total: rubric.rows.flatMap(({ tagIds }) => tagIds).length,
    dropped: [...new Set(matches.flatMap(({ dropped }) => dropped))],
    name,
    isRenamed: name !== rubric.name.trim(),
  };
}

/** Copies it to each class, linked to the first, and answers with the copies' ids by class. Scores never go with it. */
export async function copyRubricTo(
  from: ClassId,
  rubricId: RubricId,
  to: readonly ClassId[],
): Promise<Readonly<Record<ClassId, RubricId>>> {
  await Promise.all(to.map(lookInClass));
  const first = readWholeRubric(from, rubricId);
  if (!first) return {};
  const copyGroup = first.copyGroup || crypto.randomUUID();
  if (!first.copyGroup && may(from, 'edit')) saveRubricBehind(from, { ...first, copyGroup });
  const made = to
    .filter(classId => may(classId, 'edit'))
    .map(classId => {
      const copy = { ...clonedTo(classId, from, first, freeName(classId, first.name)), copyGroup };
      saveRubricBehind(classId, copy);
      return [classId, copy.id] as const;
    });
  return Object.fromEntries(made);
}

/** A second one in the same class, linked to nothing. */
export function duplicateRubric(classId: ClassId, rubricId: RubricId): RubricId | null {
  const first = readWholeRubric(classId, rubricId);
  if (!first || !may(classId, 'edit')) return null;
  const copy = { ...clonedTo(classId, classId, first, freeName(classId, first.name)), copyGroup: '' };
  saveRubricBehind(classId, copy);
  return copy.id;
}

/** A row taken off here that students are scored on there. It goes only if the teacher says so. */
interface LinkedRemoval {
  readonly rowId: RowId;
  readonly name: string;
  readonly students: number;
}

export interface LinkedRubricChange {
  readonly copy: RubricCopyThere;
  /** "Weight of “Evidence” → 2". */
  readonly says: readonly string[];
  /** What stays as that class has it: "the weight of “Evidence”". */
  readonly keeps: readonly string[];
  readonly removals: readonly LinkedRemoval[];
  readonly was: WholeRubric;
  readonly next: WholeRubric;
  /** How many students there have grades it moves. */
  readonly moved: number;
}

interface Carried {
  readonly row: RubricRow;
  readonly says: readonly string[];
  readonly keeps: readonly string[];
}

interface RowPart {
  readonly view: (row: RubricRow) => unknown;
  readonly give: (row: RubricRow, after: RubricRow) => RubricRow;
  readonly says: (before: RubricRow, after: RubricRow) => string;
  /** "the weight of", before the row's name. */
  readonly keeps: string;
}

const byLevel = <T>(row: RubricRow, read: (level: number) => T): readonly T[] => {
  const levels = new Set([...Object.keys(row.words).map(Number), ...row.boxes.map(({ level }) => level), 1, 2, 3, 4]);
  return [...levels].sort((one, other) => one - other).map(read);
};
const written = <T extends { readonly text: string }>(list: readonly T[]) => list.filter(({ text }) => text.trim());

const ROW_PARTS: readonly RowPart[] = [
  {
    view: ({ name }) => plain(name),
    give: (row, { name }) => ({ ...row, name }),
    says: (before, after) => `Criterion “${before.name}” renamed to “${after.name}”`,
    keeps: 'the name of',
  },
  {
    view: row => byLevel(row, level => row.words[level] ?? '').filter(Boolean),
    give: (row, { words }) => ({ ...row, words }),
    says: (_, { name }) => `Descriptors of “${name}” updated`,
    keeps: 'the descriptors of',
  },
  {
    view: ({ points }) => [4, 3, 2, 1].map(level => points?.[level] ?? level),
    give: (row, { points }) => ({ ...row, points }),
    says: (_, { name }) => `Point values of “${name}” updated`,
    keeps: 'the point values of',
  },
  {
    view: ({ weight }) => weight,
    give: (row, { weight }) => ({ ...row, weight }),
    says: (_, { name, weight }) => `Weight of “${name}” → ${weight}`,
    keeps: 'the weight of',
  },
  {
    view: row =>
      byLevel(row, level => row.boxes.filter(box => box.level === level).map(box => plain(box.label))).filter(
        labels => labels.length,
      ),
    // Its ticks stay on the boxes it had: these are new ones.
    give: (row, { boxes }) => ({ ...row, boxes: boxes.map(box => ({ ...box, id: newBoxId() })) }),
    says: (_, { name }) => `Checkboxes of “${name}” updated`,
    keeps: 'the checkboxes of',
  },
  {
    view: ({ isEach }) => isEach,
    give: (row, { isEach }) => ({ ...row, isEach }),
    says: (_, { name, isEach }) => `Grade Individually on “${name}” → ${isEach ? 'On' : 'Off'}`,
    keeps: 'the Grade Individually tick of',
  },
  {
    view: ({ comments }) => written(comments).map(({ level, text }) => [level, plain(text)]),
    give: (row, { comments }) => ({ ...row, comments }),
    says: (_, { name }) => `Comments of “${name}” updated`,
    keeps: 'the comments of',
  },
];

/** Each part that changed here goes over where the copy still had what this one had. */
function carriedRow(before: RubricRow, after: RubricRow, there: RubricRow): Carried {
  const changed = ROW_PARTS.filter(({ view }) => !isSame(view(before), view(after)));
  const goes = changed.filter(({ view }) => isSame(view(there), view(before)));
  return {
    row: goes.reduce((row, { give }) => give(row, after), there),
    says: goes.map(({ says }) => says(before, after)),
    keeps: changed.filter(part => !goes.includes(part)).map(({ keeps }) => `${keeps} “${there.name}”`),
  };
}

/** The copy's row for each of this one's: the one of its name, else the one in its place if no other is named so. */
function pairsOf(before: WholeRubric, there: WholeRubric): ReadonlyMap<RowId, RubricRow> {
  const taken = new Set<RowId>();
  const pairs = new Map<RowId, RubricRow>();
  before.rows.forEach((row, at) => {
    const named = there.rows.find(each => !taken.has(each.id) && plain(each.name) === plain(row.name));
    const inPlace = there.rows[at];
    const isFree =
      inPlace &&
      !taken.has(inPlace.id) &&
      !before.rows.some((each, i) => i !== at && plain(each.name) === plain(inPlace.name));
    const match = named ?? (isFree ? inPlace : undefined);
    if (!match) return;
    taken.add(match.id);
    pairs.set(row.id, match);
  });
  return pairs;
}

const STYLES = { standard: 'Standard', advanced: 'Advanced', single_point: 'Single-Point' } as const;

/** Its name, style and overall comments. */
function carriedWhole(before: WholeRubric, after: WholeRubric, there: WholeRubric) {
  const says: string[] = [];
  const keeps: string[] = [];
  const next: { name: string; style: WholeRubric['style']; comments: readonly string[] } = {
    name: there.name,
    style: there.style,
    comments: there.comments,
  };
  if (plain(before.name) !== plain(after.name)) {
    if (plain(there.name) === plain(before.name)) {
      next.name = after.name;
      says.push(`Name → ${after.name}`);
    } else keeps.push('name');
  }
  if (before.style !== after.style) {
    if (there.style === before.style) {
      next.style = after.style;
      says.push(`Style → ${STYLES[after.style]}`);
    } else keeps.push('the style');
  }
  const words = ({ comments }: WholeRubric) => comments.map(plain).filter(Boolean);
  if (!isSame(words(before), words(after))) {
    if (isSame(words(there), words(before))) {
      next.comments = after.comments;
      says.push('Overall comments updated');
    } else keeps.push('the overall comments');
  }
  return { next, says, keeps };
}

const listed = (names: readonly string[]): string =>
  names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)}` : (names[0] ?? '');

/** A row new here, with the competencies that class has. */
function addedRow(from: ClassId, to: ClassId, row: RubricRow): { readonly row: RubricRow; readonly says: string } {
  const { ids, dropped }: { ids: readonly LinkedTagId[]; dropped: readonly string[] } = matchTags(from, to, row.tagIds);
  const boxes = row.boxes.map(box => ({ ...box, id: newBoxId() }));
  return {
    row: { ...row, id: newRowId(), tagIds: ids, boxes },
    says: `Add criterion “${row.name}”${dropped.length ? ` (no match for ${listed(dropped)})` : ''}`,
  };
}

function changeThere(
  classId: ClassId,
  before: WholeRubric,
  after: WholeRubric,
  copy: RubricCopyThere,
): LinkedRubricChange | null {
  const there = readWholeRubric(copy.classId, copy.rubricId);
  if (!there) return null;
  const pairs = pairsOf(before, there);
  const scored = readRowsScored(copy.classId, copy.rubricId);
  const whole = carriedWhole(before, after, there);
  const gone = before.rows.flatMap(row => {
    const match = after.rows.some(({ id }) => id === row.id) ? undefined : pairs.get(row.id);
    return match ? [{ rowId: match.id, name: match.name, students: scored[match.id] ?? 0 }] : [];
  });
  const removals = gone.filter(({ students }) => students > 0);
  const dropped = gone.filter(({ students }) => !students);
  const carried = before.rows.flatMap(row => {
    const [match, now] = [pairs.get(row.id), after.rows.find(({ id }) => id === row.id)];
    return match && now ? [carriedRow(row, now, match)] : [];
  });
  const added = after.rows
    .filter(row => !before.rows.some(({ id }) => id === row.id))
    .map(row => addedRow(classId, copy.classId, row));
  const kept = there.rows
    .filter(({ id }) => !dropped.some(({ rowId }) => rowId === id))
    .map(row => carried.find(each => each.row.id === row.id)?.row ?? row);
  const next = { ...there, ...whole.next, rows: [...kept, ...added.map(({ row }) => row)] };
  const says = [
    ...whole.says,
    ...carried.flatMap(each => each.says),
    ...dropped.map(({ name }) => `Remove criterion “${name}”`),
    ...added.map(each => each.says),
  ];
  if (!says.length && !removals.length) return null;
  const moved = movesGrades(there, next) ? readStudentsScored(copy.classId, copy.rubricId) : 0;
  return {
    copy,
    says,
    keeps: [...whole.keeps, ...carried.flatMap(each => each.keeps)],
    removals,
    was: there,
    next,
    moved,
  };
}

/** Demo Mode has every class on this device. Signed in, the server says which have one. */
async function whereIs(classId: ClassId, group: string): Promise<readonly RubricCopyThere[]> {
  const others = readOtherClasses(classId).map(({ id }) => id);
  const found = inDemoMode()
    ? others
    : listOf(fieldsOf(await listRubricCopies(group))['data'])
        .map(row => toClassId(fieldsOf(row)['course_id']))
        .filter(id => others.includes(id));
  await Promise.all(found.map(lookInClass));
  return found.flatMap(id => copiesIn(id, group));
}

/** What the same change would be in each class with a copy. None when nothing would change there. */
export async function readRubricChanges(
  classId: ClassId,
  before: WholeRubric,
  after: WholeRubric,
): Promise<readonly LinkedRubricChange[]> {
  if (!after.copyGroup) return [];
  const copies = await whereIs(classId, after.copyGroup).catch(() => []);
  return copies
    .filter(copy => may(copy.classId, 'edit'))
    .flatMap(copy => changeThere(classId, before, after, copy) ?? []);
}

/** Makes one, with the scored rows ticked taken off too. Answers with the way back, or null where scores went with it. */
export function makeRubricChange(
  { copy, was, next }: LinkedRubricChange,
  removed: readonly RowId[],
): (() => void) | null {
  const rubric = { ...next, rows: next.rows.filter(({ id }) => !removed.includes(id)) };
  saveRubricBehind(copy.classId, rubric);
  return removed.length ? null : () => saveRubricBehind(copy.classId, was);
}
