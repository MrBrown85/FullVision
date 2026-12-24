// What a class's setup says, and each change to it, which answers with a new one. Nothing here changes a grade.
import type { StudentId } from '../../../data-api/ids.ts';
import type { LeftOff, OptionValue, SavedSetup, StudentChanges, Wording } from '../../../data-api/reportSetup.ts';
import type { ClassKind, FeedbackKey, Option, PartKey, WordedKey } from './partList.ts';
import { PART_ORDER, partKey, PARTS, SETUPS } from './partList.ts';

/** A row of a part, by its own id and by the name it prints (LeftOff, data-api/reportSetup.ts). */
export interface RowRef {
  readonly id: string;
  readonly name: string;
}

/** Who a change is for: one student, or null for the class. */
type For = StudentId | null;

const NO_CHANGES: StudentChanges = { on: [], off: [], removed: {}, removedIds: {} };
const RESPONSE = 'parent-response';

export const isOffered = (key: PartKey, kind: ClassKind): boolean => PARTS[key].isOffered?.(kind) ?? true;
export const nameOf = (key: PartKey, kind: ClassKind): string => PARTS[key].nameIn?.(kind) ?? PARTS[key].name;

/** The response stands at the foot of the last side, unless it goes after the part above it. */
export const isAtFoot = (setup: SavedSetup): boolean => setup.options[RESPONSE]?.['place'] !== 'follow';

const inserted = (list: readonly string[], at: number, key: string): readonly string[] => [
  ...list.slice(0, at),
  key,
  ...list.slice(at),
];

/** Puts a part switched on in its usual place: after the last of those that come before it. */
function placed(parts: readonly string[], key: PartKey): readonly string[] {
  const usual = PART_ORDER.indexOf(key);
  const isBefore = parts.map(each => PART_ORDER.slice(0, usual).some(other => other === each));
  return inserted(parts, isBefore.lastIndexOf(true) + 1, key);
}

/** The parts on the report, in the order they print. One the class can't print stays saved, and isn't here. */
export function partsOn(setup: SavedSetup, kind: ClassKind, studentId: For): readonly PartKey[] {
  const own = studentId ? (setup.perStudent[studentId] ?? NO_CHANGES) : NO_CHANGES;
  const kept = setup.parts.filter(key => !own.off.includes(key));
  const all = own.on
    .flatMap(key => partKey(key) ?? [])
    .reduce<readonly string[]>((parts, key) => (parts.includes(key) ? parts : placed(parts, key)), kept);
  const last = isAtFoot(setup) && all.includes(RESPONSE) ? [...all.filter(key => key !== RESPONSE), RESPONSE] : all;
  return last.flatMap(each => {
    const key = partKey(each);
    return key && isOffered(key, kind) ? [key] : [];
  });
}

export function isPartOn(setup: SavedSetup, key: PartKey, studentId: For): boolean {
  const own = studentId ? (setup.perStudent[studentId] ?? NO_CHANGES) : NO_CHANGES;
  return own.on.includes(key) || (setup.parts.includes(key) && !own.off.includes(key));
}

export const partsOff = (setup: SavedSetup, kind: ClassKind, studentId: For): readonly PartKey[] => {
  const on = partsOn(setup, kind, studentId);
  return PART_ORDER.filter(key => !on.includes(key) && isOffered(key, kind));
};

export const canMove = (setup: SavedSetup, key: PartKey): boolean =>
  key !== 'header' && !(key === RESPONSE && isAtFoot(setup)) && setup.parts.includes(key);

const changeOwn = (setup: SavedSetup, studentId: StudentId, change: Partial<StudentChanges>): SavedSetup => {
  const own = { ...(setup.perStudent[studentId] ?? NO_CHANGES), ...change };
  const { [studentId]: _was, ...others } = setup.perStudent;
  const isEmpty = !own.on.length && !own.off.length && !Object.keys(own.removed).length;
  return { ...setup, perStudent: isEmpty ? others : { ...others, [studentId]: own } };
};

const without = (list: readonly string[], key: string) => list.filter(each => each !== key);

/** The letterhead is always on. Changing the class's parts makes the setup its own. */
export function switchPart(setup: SavedSetup, key: PartKey, isOn: boolean, studentId: For): SavedSetup {
  if (key === 'header') return setup;
  if (studentId) {
    const { on, off } = setup.perStudent[studentId] ?? NO_CHANGES;
    const isClassOn = setup.parts.includes(key);
    return changeOwn(setup, studentId, {
      on: [...without(on, key), ...(isOn && !isClassOn ? [key] : [])],
      off: [...without(off, key), ...(!isOn && isClassOn ? [key] : [])],
    });
  }
  const others = without(setup.parts, key);
  return { ...setup, setup: '', parts: isOn ? placed(others, key) : others };
}

export const switchFeedback = (setup: SavedSetup, key: FeedbackKey, isOn: boolean): SavedSetup => ({
  ...setup,
  feedback: { ...setup.feedback, [key]: isOn },
});

/** Puts a part just before another, or last with null. */
export function movePart(setup: SavedSetup, key: PartKey, before: PartKey | null): SavedSetup {
  if (!canMove(setup, key) || before === key) return setup;
  const others = without(setup.parts, key);
  const foot = isAtFoot(setup) ? others.indexOf(RESPONSE) : -1;
  const at = before ? others.indexOf(before) : foot;
  const place = at < 0 ? others.length : Math.max(1, at);
  return { ...setup, setup: '', parts: inserted(others, place, key) };
}

/** What a choice of a part stands at. */
export const chosen = (setup: SavedSetup, key: PartKey, option: string): OptionValue =>
  setup.options[key]?.[option] ?? PARTS[key].options?.find(each => each.key === option)?.first ?? '';

export const isChosen = (setup: SavedSetup, key: PartKey, option: string): boolean =>
  chosen(setup, key, option) === true;

/** The choices that mean something as the part now stands. */
export function optionsOf(setup: SavedSetup, key: PartKey, kind: ClassKind, studentId: For): readonly Option[] {
  return (PARTS[key].options ?? []).filter(({ key: option, when, isOffered: isAsked }) => {
    // Overall prints once: on its own line when that part is on.
    if (key === 'proficiency' && option === 'overall' && isPartOn(setup, 'course-grade', studentId)) return false;
    if (isAsked && !isAsked(kind)) return false;
    if (!when) return true;
    const now = chosen(setup, key, when.key);
    return 'is' in when ? now === when.is : now !== when.not;
  });
}

export function choose(setup: SavedSetup, key: PartKey, option: string, value: OptionValue): SavedSetup {
  // A response let go of the foot starts where it printed: last.
  const isLetGo = key === RESPONSE && option === 'place' && value === 'follow' && setup.parts.includes(RESPONSE);
  return {
    ...setup,
    parts: isLetGo ? [...without(setup.parts, RESPONSE), RESPONSE] : setup.parts,
    options: { ...setup.options, [key]: { ...setup.options[key], [option]: value } },
  };
}

export const linesOf = (setup: SavedSetup, key: PartKey): number => setup.lines[key] ?? PARTS[key].lines?.first ?? 0;

export function setLines(setup: SavedSetup, key: PartKey, count: number): SavedSetup {
  const { least, most } = PARTS[key].lines ?? { least: 0, most: 0 };
  return { ...setup, lines: { ...setup.lines, [key]: Math.max(least, Math.min(most, count)) } };
}

/** The rows a list leaves off: by id, or by name where today's app saved last. One this student's report hasn't got stays. */
function rowsIn({ removed, removedIds }: LeftOff, key: PartKey, known: readonly RowRef[]): readonly RowRef[] {
  const names = removed[key] ?? [];
  const ids = removedIds[key];
  if (ids) return ids.map((id, i) => known.find(row => row.id === id) ?? { id, name: names[i] ?? id });
  return names.map(name => known.find(row => row.id === name || row.name === name) ?? { id: name, name });
}

export interface RowsOff {
  readonly byClass: readonly RowRef[];
  /** Only this student's: not those the class left off too. */
  readonly byStudent: readonly RowRef[];
}

/** Which of a part's rows are left off a student's report. `known`: every row it could have. */
export function rowsOff(setup: SavedSetup, key: PartKey, known: readonly RowRef[], studentId: StudentId): RowsOff {
  const own = setup.perStudent[studentId];
  const byClass = rowsIn(setup, key, known);
  const isClass = ({ id }: RowRef) => byClass.some(row => row.id === id);
  return { byClass, byStudent: own ? rowsIn(own, key, known).filter(row => !isClass(row)) : [] };
}

/** `rows`: every row of the part that is left off now, by the class or by the student asked for. */
export function setRowsOff(setup: SavedSetup, key: PartKey, rows: readonly RowRef[], studentId: For): SavedSetup {
  const was: LeftOff = studentId ? (setup.perStudent[studentId] ?? NO_CHANGES) : setup;
  const [{ [key]: _names, ...removed }, { [key]: _ids, ...removedIds }] = [was.removed, was.removedIds];
  const names = key === 'assessments' ? rows.map(({ id }) => id) : rows.map(({ name }) => name);
  const now: LeftOff = rows.length
    ? { removed: { ...removed, [key]: names }, removedIds: { ...removedIds, [key]: rows.map(({ id }) => id) } }
    : { removed, removedIds };
  return studentId ? changeOwn(setup, studentId, now) : { ...setup, ...now };
}

/** '' brings the part's first heading back. */
export function rename(setup: SavedSetup, key: PartKey, title: string): SavedSetup {
  const { [key]: _was, ...titles } = setup.titles;
  const typed = title.trim();
  return { ...setup, titles: typed ? { ...titles, [key]: typed } : titles };
}

/** Null brings FullVision's words back. */
export function setWording(setup: SavedSetup, key: WordedKey, wording: Wording | null): SavedSetup {
  const { [key]: _was, ...others } = setup.wording;
  return { ...setup, wording: wording ? { ...others, [key]: wording } : others };
}

/** How many things are changed for one student alone. */
export function changeCount(setup: SavedSetup, studentId: StudentId): number {
  const { on, off, removed } = setup.perStudent[studentId] ?? NO_CHANGES;
  return on.length + off.length + Object.values(removed).reduce((sum, rows) => sum + rows.length, 0);
}

/** Whether a part is changed for one student alone. */
export function isChangedFor(setup: SavedSetup, key: string, studentId: StudentId): boolean {
  const { on, off, removed } = setup.perStudent[studentId] ?? NO_CHANGES;
  return on.includes(key) || off.includes(key) || (removed[key]?.length ?? 0) > 0;
}

export const toClassSetting = (setup: SavedSetup, studentId: StudentId): SavedSetup =>
  changeOwn(setup, studentId, NO_CHANGES);

/** Changes the parts and their choices alone. Headings, wording, rows left off and changes for one student stay
 * (docs/decisions/2026-12-23-how-the-other-pages-work.md, "Reporting" 4), and so do the words of Your Own Text. */
export function startFrom(setup: SavedSetup, id: string): SavedSetup {
  const start = SETUPS.find(each => each.id === id);
  if (!start) return setup;
  const { 'text-block': ownText } = setup.options;
  return {
    ...setup,
    setup: start.id,
    parts: start.parts,
    feedback: { rubrics: start.hasFeedback, comments: start.hasFeedback, observations: false },
    options: ownText ? { 'text-block': ownText } : {},
    lines: {},
  };
}

export const setupName = ({ setup }: SavedSetup): string => SETUPS.find(({ id }) => id === setup)?.name ?? 'Your Setup';
