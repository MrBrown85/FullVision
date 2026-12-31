// Changes to a class's competencies, folders and courses. Each is worked out on the whole list, so what a change would do
// to grades can be asked before it is saved, and several made together are one save.
import type { Fields } from '../layer/fields.ts';
import type { Edits } from './asIf.ts';
import { classEdits, saveEdits } from './asIf.ts';
import { may } from './access.ts';
import type { ClassCompetency } from './classMap.ts';
import { readMapColours } from './classMap.ts';
import type { GradeMove } from './classMoves.ts';
import { gradeMoves } from './classMoves.ts';
import type { ClassId, CompetencyId, FolderId, SubjectId } from './ids.ts';
import { toCompetencyId, toFolderId, toSubjectId } from './ids.ts';
import { keepLevelWords } from './levelWords.ts';
import type { MapRows } from './mapRows.ts';
import { mapEdits, rowsOf } from './mapRows.ts';
import { layer } from './parts.ts';

/** What can be typed or picked for a competency. */
export type CompetencyEdit = Partial<
  Pick<ClassCompetency, 'name' | 'code' | 'words' | 'source' | 'iCan' | 'subject' | 'colour' | 'bankId'>
>;

/** A competency for the class to have, from the curriculum or a file. */
export interface NewCompetency {
  readonly name: string;
  readonly code: string;
  readonly words: string;
  readonly source: string;
  readonly iCan: readonly string[];
  readonly bankId: string;
  /** Its folder's name. '' for none. */
  readonly folder: string;
  /** Whether that folder is made when the class has none by its name. */
  readonly makesFolder: boolean;
  /** Its BC course. Null for the class's first. */
  readonly course: { readonly key: string; readonly name: string; readonly colour: string } | null;
}

export type MapChange =
  | { readonly kind: 'edit'; readonly id: CompetencyId; readonly to: CompetencyEdit }
  /** Into a folder or out of all, before another or at the end of that folder. */
  | {
      readonly kind: 'place';
      readonly ids: readonly CompetencyId[];
      readonly folder: FolderId | null;
      readonly before: CompetencyId | null;
    }
  | { readonly kind: 'add'; readonly id: CompetencyId; readonly competency: NewCompetency }
  | { readonly kind: 'remove'; readonly ids: readonly CompetencyId[] }
  | { readonly kind: 'put back'; readonly ids: readonly CompetencyId[] }
  /** Into the folder of this name, which is made when the class has none. */
  | { readonly kind: 'into'; readonly id: CompetencyId; readonly folder: string }
  | {
      readonly kind: 'add folder';
      readonly id: FolderId;
      readonly name: string;
      readonly colour: string;
      readonly ids: readonly CompetencyId[];
    }
  | {
      readonly kind: 'folder';
      readonly id: FolderId;
      readonly to: { readonly name?: string; readonly colour?: string; readonly isOne?: boolean };
    }
  | { readonly kind: 'drop folder'; readonly id: FolderId }
  /** Whether the class counts folders as one. With `only`, that folder does and the others don't. */
  | { readonly kind: 'folders'; readonly areOne: boolean; readonly only: FolderId | null }
  | { readonly kind: 'add subject'; readonly id: SubjectId; readonly name: string; readonly colour: string }
  | {
      readonly kind: 'subject';
      readonly id: SubjectId;
      readonly to: { readonly name?: string; readonly colour?: string };
    }
  /** Only one that holds nothing (`isSubjectEmpty`): any other is left, as deleting it there erases its scores. */
  | { readonly kind: 'drop subject'; readonly id: SubjectId }
  | { readonly kind: 'courses'; readonly courses: readonly string[] };

export const newCompetencyId = (): CompetencyId => toCompetencyId(crypto.randomUUID());

export const newFolderId = (): FolderId => toFolderId(crypto.randomUUID());

export const newSubjectId = (): SubjectId => toSubjectId(crypto.randomUUID());

type Competency = MapRows['competencies'][number];

const plain = (name: string): string => name.trim().toLowerCase().replaceAll(/\s+/g, ' ');

const changed = <T extends { readonly id: string }>(rows: readonly T[], id: string, to: (row: T) => T): readonly T[] =>
  rows.map(row => (row.id === id ? to(row) : row));

function edited(row: Competency, to: CompetencyEdit): Competency {
  const { name, code, words, source, iCan, subject, colour, bankId } = to;
  return {
    ...row,
    // One under a wider heading keeps the heading.
    ...(name !== undefined && { name, heading: row.heading === row.name ? null : row.heading }),
    ...(code !== undefined && { code: code || null }),
    ...(words !== undefined && { words: words || null }),
    ...(source !== undefined && { source: source || null }),
    ...(iCan !== undefined && { iCan }),
    ...(bankId !== undefined && { bankId: bankId || null }),
    ...(subject && { course: subject }),
    ...(colour !== undefined && { colour }),
  };
}

function placed(map: MapRows, { ids, folder, before }: Extract<MapChange, { kind: 'place' }>): MapRows {
  const isMoving = ({ id }: Competency): boolean => ids.includes(id);
  const into = (row: Competency): Competency => ({ ...row, folder });
  const rest = map.competencies.filter(row => !isMoving(row));
  const next = rest.findIndex(({ id }) => id === before);
  const last = folder === null ? -1 : rest.map(row => row.folder).lastIndexOf(folder);
  // Dropped into a folder and before nothing: after the last one in it. Out of every folder: where they were.
  if (next < 0 && last < 0) {
    return { ...map, competencies: map.competencies.map(row => (isMoving(row) ? into(row) : row)) };
  }
  const at = next < 0 ? last + 1 : next;
  const moving = map.competencies.filter(isMoving).map(into);
  return { ...map, competencies: [...rest.slice(0, at), ...moving, ...rest.slice(at)] };
}

/** The folder of this name, made when there is none. */
function withFolder(
  map: MapRows,
  name: string,
  colour: string | null,
): { readonly map: MapRows; readonly id: FolderId } {
  const own = map.folders.find(folder => plain(folder.name) === plain(name));
  if (own) return { map, id: own.id };
  const id = newFolderId();
  return { map: { ...map, folders: [...map.folders, { id, name, colour, isOne: true, position: 0 }] }, id };
}

/** The class's course for a BC one: by its name, else a new one. */
function withCourse(map: MapRows, course: NewCompetency['course']) {
  const own = course
    ? map.courses.find(({ id, name }) => String(id) === course.key || plain(name) === plain(course.name))
    : (map.courses.find(({ id }) => map.competencies.some(each => each.course === id)) ?? map.courses[0]);
  if (own) return { map, course: own };
  const colour = course?.colour ?? readMapColours()[0] ?? null;
  const made = { id: newSubjectId(), name: course?.name ?? 'General', colour, position: 0 };
  return { map: { ...map, courses: [...map.courses, made] }, course: made };
}

const BLANK = { heading: null, code: null, words: null, source: null, iCan: [], bankId: null, position: 0 };

function added(map: MapRows, id: CompetencyId, competency: NewCompetency): MapRows {
  const { map: withIts, course } = withCourse(map, competency.course);
  const { folder, makesFolder, name, code, words, source, iCan, bankId } = competency;
  const has = withIts.folders.some(each => plain(each.name) === plain(folder));
  const into = folder && (has || makesFolder) ? withFolder(withIts, folder, course.colour) : { map: withIts, id: null };
  const row = { ...BLANK, id, name, colour: course.colour, course: course.id, folder: into.id };
  return {
    ...into.map,
    competencies: [...into.map.competencies, edited(row, { code, words, source, iCan, bankId })],
  };
}

type Of<K extends MapChange['kind']> = Extract<MapChange, { kind: K }>;

const GROUP_KINDS = [
  'add folder',
  'folder',
  'drop folder',
  'folders',
  'add subject',
  'subject',
  'drop subject',
  'courses',
] as const satisfies readonly MapChange['kind'][];

type GroupChange = Of<(typeof GROUP_KINDS)[number]>;

const isGroupChange = (change: MapChange): change is GroupChange => GROUP_KINDS.some(kind => kind === change.kind);

const without = <T extends { readonly id: string }>(rows: readonly T[], ids: readonly string[]): readonly T[] =>
  rows.filter(({ id }) => !ids.includes(id));

/** The list with one change made. Those to the class's own settings are `settingsOf`'s. */
function applied(classId: ClassId, map: MapRows, change: MapChange): MapRows {
  if (isGroupChange(change)) return appliedToGroups(map, change);
  switch (change.kind) {
    case 'edit':
      return { ...map, competencies: changed(map.competencies, change.id, row => edited(row, change.to)) };
    case 'place':
      return placed(map, change);
    case 'add':
      return added(map, change.id, change.competency);
    case 'remove':
      return { ...map, competencies: without(map.competencies, change.ids) };
    case 'put back': {
      const back = layer()
        .things.deleted(classId, 'competency')
        .filter(({ id }) => change.ids.includes(id));
      return { ...map, competencies: [...map.competencies, ...back.map(({ goneAt: _gone, ...row }) => row)] };
    }
    case 'into': {
      const { map: withIt, id } = withFolder(map, change.folder, map.courses[0]?.colour ?? null);
      return { ...withIt, competencies: changed(withIt.competencies, change.id, row => ({ ...row, folder: id })) };
    }
  }
}

function appliedToGroups(map: MapRows, change: GroupChange): MapRows {
  switch (change.kind) {
    case 'add folder': {
      const { id, name, colour, ids } = change;
      const competencies = map.competencies.map(row => (ids.includes(row.id) ? { ...row, folder: id } : row));
      return { ...map, folders: [...map.folders, { id, name, colour, isOne: true, position: 0 }], competencies };
    }
    case 'folder':
      return { ...map, folders: changed(map.folders, change.id, folder => ({ ...folder, ...change.to })) };
    case 'drop folder': {
      const competencies = map.competencies.map(row => (row.folder === change.id ? { ...row, folder: null } : row));
      return { ...map, folders: without(map.folders, [change.id]), competencies };
    }
    case 'folders': {
      const { only } = change;
      return only ? { ...map, folders: map.folders.map(each => ({ ...each, isOne: each.id === only })) } : map;
    }
    case 'add subject': {
      const { id, name, colour } = change;
      return { ...map, courses: [...map.courses, { id, name, colour, position: 0 }] };
    }
    case 'subject':
      return { ...map, courses: changed(map.courses, change.id, course => ({ ...course, ...change.to })) };
    case 'drop subject':
      return { ...map, courses: without(map.courses, [change.id]) };
    case 'courses':
      return map;
  }
}

function settingsOf(changes: readonly MapChange[]): Partial<Fields<'class'>> {
  return changes.reduce<Partial<Fields<'class'>>>((puts, change) => {
    if (change.kind === 'folders') return { ...puts, foldersAsOne: change.areOne };
    return change.kind === 'courses' ? { ...puts, courses: change.courses } : puts;
  }, {});
}

function editsFor(classId: ClassId, changes: readonly MapChange[]): Edits {
  const now = changes.reduce((map, change) => applied(classId, map, change), rowsOf(classId));
  return [...mapEdits(classId, now), ...classEdits(classId, settingsOf(changes))];
}

/** Whose grade these would change, made together. */
export const movesOfMap = (classId: ClassId, changes: readonly MapChange[]): readonly GradeMove[] | null =>
  gradeMoves(classId, editsFor(classId, changes));

/** False when it was refused. */
export function saveMap(classId: ClassId, changes: readonly MapChange[]): boolean {
  if (!may(classId, 'manage')) return false;
  if (changes.some(change => change.kind === 'drop subject' && !isSubjectEmpty(classId, change.id))) return false;
  const edits = editsFor(classId, changes);
  for (const change of changes) if (change.kind === 'edit') keepLevelWords(classId, change.id, change.to);
  return saveEdits(classId, edits);
}

/** Those removed on another device come with the class. */
export const askForRemoved = (_classId: ClassId): Promise<boolean> => Promise.resolve(true);

/** Whether nothing is under a course, a competency removed earlier included: it is kept for their scores. */
export function isSubjectEmpty(classId: ClassId, subject: SubjectId): boolean {
  const { things } = layer();
  const all = [...things.list(classId, 'competency'), ...things.deleted(classId, 'competency')];
  return !all.some(({ course }) => course === subject);
}
