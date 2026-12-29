// Changing a class's competencies, folders and courses. A change is worked out on a copy first, so whose grade it would
// move can be asked (`movesOfMap`) before it is saved (`saveMap`). A competency taken out of the class keeps its scores.
import { may } from './access.ts';
import type { Fields } from './check.ts';
import { fieldsOf, listOf, textOf } from './check.ts';
import type { ClassCompetency } from './classMap.ts';
import { mapOf, readMapColours, rowsIn, tagOf } from './classMap.ts';
import { keepLevelWords } from './levelWords.ts';
import type { GradeMove } from './classMoves.ts';
import { gradeMoves } from './classMoves.ts';
import { saveSettings } from './gradingSetup.ts';
import type { ClassId, CompetencyId, FolderId, SubjectId } from './ids.ts';
import { toCompetencyId, toFolderId, toSubjectId } from './ids.ts';
import './layer.ts';
import {
  getRemovedSections,
  mergeRemovedSectionsFromServer,
  removeCompetencies,
  resolveLearningMapId,
  restoreCompetency,
  saveLearningMap,
} from '../shared/data-learning-map.ts';
import { _rpcOrNoop } from '../shared/data-server-calls.ts';
import { _isUuid, uid } from '../shared/data-utilities.ts';
import { updateCourse } from '../shared/data-courses-terms.ts';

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

export const newCompetencyId = (): CompetencyId => toCompetencyId(uid());
export const newFolderId = (): FolderId => toFolderId(uid());
export const newSubjectId = (): SubjectId => toSubjectId(uid());

interface Map {
  readonly sections: readonly Fields[];
  readonly folders: readonly Fields[];
  readonly subjects: readonly Fields[];
}

const plain = (name: unknown): string => textOf(name).trim().toLowerCase().replaceAll(/\s+/g, ' ');
const changed = (rows: readonly Fields[], id: string, to: (row: Fields) => Fields): readonly Fields[] =>
  rows.map(row => (row['id'] === id ? to(row) : row));

/** As the server's map is read (shared/data-map-helpers.ts). */
function shortNameOf(name: string): string {
  const short = name.replaceAll(/\s*\(.*?\)\s*/g, '').trim();
  return short.length > 20 ? `${short.slice(0, 18)}…` : short;
}

function edited(section: Fields, to: CompetencyEdit): Fields {
  const { name, code, words, source, iCan, subject, colour, bankId } = to;
  const old = tagOf(section);
  // A competency under its own name takes the new one everywhere. One under a wider heading keeps the heading.
  const isOwnName = name && textOf(old['label']) === textOf(section['name']);
  const names = isOwnName ? { name, shortName: shortNameOf(name) } : {};
  const tag = {
    ...old,
    ...names,
    ...(name !== undefined && { label: name }),
    ...(code !== undefined && { code }),
    ...(words !== undefined && { text: words }),
    ...(source !== undefined && { source_text: source || null }),
    ...(iCan !== undefined && { i_can_statements: [...iCan] }),
    ...(bankId !== undefined && { bank_id: bankId || null }),
    ...(subject && { subject }),
    ...(colour !== undefined && { color: colour }),
  };
  const [, ...others] = listOf(section['tags']);
  const about = { ...names, ...(subject && { subject }), ...(colour !== undefined && { color: colour }) };
  return { ...section, ...about, tags: [tag, ...others] };
}

const inFolder = (section: Fields, folder: string | null): Fields => {
  const { groupId: _was, competencyGroupId: _had, ...rest } = section;
  return folder ? { ...rest, groupId: folder } : rest;
};

function placed(map: Map, change: Extract<MapChange, { kind: 'place' }>): Map {
  const isMoving = ({ id }: Fields) => change.ids.some(each => each === id);
  const moving = map.sections.filter(isMoving).map(section => inFolder(section, change.folder));
  const rest = map.sections.filter(section => !isMoving(section));
  const before = rest.findIndex(({ id }) => id === change.before);
  const last = Math.max(
    -1,
    ...rest.map(({ groupId }, at) => (change.folder !== null && groupId === change.folder ? at : -1)),
  );
  // Dropped into a folder and before nothing: after the last one in it. Out of every folder: where they were.
  if (before < 0 && last < 0) {
    return { ...map, sections: map.sections.map(each => (isMoving(each) ? inFolder(each, change.folder) : each)) };
  }
  const at = before < 0 ? last + 1 : before;
  return { ...map, sections: [...rest.slice(0, at), ...moving, ...rest.slice(at)] };
}

/** The folder of this name, made when there is none. */
function withFolder(map: Map, name: string, colour: string): { readonly map: Map; readonly id: string } {
  const own = map.folders.find(folder => plain(folder['name']) === plain(name));
  if (own) return { map, id: textOf(own['id']) };
  const id = uid();
  const folder = { id, name, color: colour, sortOrder: map.folders.length, displayOrder: map.folders.length };
  return { map: { ...map, folders: [...map.folders, folder] }, id };
}

/** The class's course for a BC one: by its key or its name, else a new one. */
function withCourse(map: Map, course: NewCompetency['course']): { readonly map: Map; readonly subject: Fields } {
  const own = course
    ? map.subjects.find(({ id, name }) => id === course.key || plain(name) === plain(course.name))
    : (map.subjects.find(({ id }) => map.sections.some(({ subject }) => subject === id)) ?? map.subjects[0]);
  if (own) return { map, subject: own };
  const at = map.subjects.length;
  const colour = course?.colour ?? readMapColours()[0];
  const subject = { id: uid(), name: course?.name ?? 'General', color: colour, sortOrder: at, displayOrder: at };
  return { map: { ...map, subjects: [...map.subjects, subject] }, subject };
}

function added(map: Map, id: CompetencyId, competency: NewCompetency): Map {
  const { map: withIts, subject } = withCourse(map, competency.course);
  const colour = textOf(subject['color']);
  const has = withIts.folders.some(({ name }) => plain(name) === plain(competency.folder));
  const isIn = competency.folder !== '' && (has || competency.makesFolder);
  const into = isIn ? withFolder(withIts, competency.folder, colour) : { map: withIts, id: null };
  const { name, words } = competency;
  const shortName = name.length > 20 ? `${name.slice(0, 18)}…` : name;
  const tag = { id, name, shortName, color: colour, subject: subject['id'] };
  const section = { id, name, shortName, color: colour, subject: subject['id'], tags: [tag] };
  const { code, source, iCan, bankId } = competency;
  return {
    ...into.map,
    sections: [...into.map.sections, inFolder(edited(section, { name, code, words, source, iCan, bankId }), into.id)],
  };
}

function withoutFolder(map: Map, id: FolderId): Map {
  return {
    ...map,
    folders: map.folders.filter(folder => folder['id'] !== id),
    sections: map.sections.map(section => (section['groupId'] === id ? inFolder(section, null) : section)),
  };
}

const GROUP_KINDS = [
  'add folder',
  'folder',
  'drop folder',
  'folders',
  'add subject',
  'subject',
  'drop subject',
  'courses',
];
const isGroupChange = (change: MapChange): change is GroupChange => GROUP_KINDS.includes(change.kind);

/** The map with one change made. Those to the class's own settings are `settingsOf`'s. */
function applied(classId: ClassId, map: Map, change: MapChange): Map {
  if (isGroupChange(change)) return appliedToGroups(map, change);
  switch (change.kind) {
    case 'edit':
      return { ...map, sections: changed(map.sections, change.id, section => edited(section, change.to)) };
    case 'place':
      return placed(map, change);
    case 'add':
      return added(map, change.id, change.competency);
    case 'remove':
      return { ...map, sections: map.sections.filter(({ id }) => !change.ids.some(each => each === id)) };
    case 'put back': {
      const removed = listOf(getRemovedSections(classId)).map(row => fieldsOf(fieldsOf(row)['section']));
      const back = removed.filter(({ id }) => change.ids.some(each => each === id));
      return { ...map, sections: [...map.sections, ...back] };
    }
    case 'into': {
      const { map: withIt, id } = withFolder(map, change.folder, textOf(map.subjects[0]?.['color']));
      return { ...withIt, sections: changed(withIt.sections, change.id, section => inFolder(section, id)) };
    }
  }
}

type GroupChange = Exclude<MapChange, { kind: 'edit' | 'place' | 'add' | 'remove' | 'put back' | 'into' }>;

function appliedToGroups(map: Map, change: GroupChange): Map {
  switch (change.kind) {
    case 'add folder': {
      const at = map.folders.length;
      const folder = { id: change.id, name: change.name, color: change.colour, sortOrder: at, displayOrder: at };
      const into = map.sections.map(each =>
        change.ids.some(id => id === each['id']) ? inFolder(each, change.id) : each,
      );
      return { ...map, folders: [...map.folders, folder], sections: into };
    }
    case 'folder': {
      const { name, colour, isOne } = change.to;
      const to = {
        ...(name && { name }),
        ...(colour && { color: colour }),
        ...(isOne !== undefined && { countsAsOne: isOne }),
      };
      return { ...map, folders: changed(map.folders, change.id, folder => ({ ...folder, ...to })) };
    }
    case 'drop folder':
      return withoutFolder(map, change.id);
    case 'folders': {
      const { only } = change;
      return only ? { ...map, folders: map.folders.map(each => ({ ...each, countsAsOne: each['id'] === only })) } : map;
    }
    case 'add subject': {
      const at = map.subjects.length;
      const subject = { id: change.id, name: change.name, color: change.colour, sortOrder: at, displayOrder: at };
      return { ...map, subjects: [...map.subjects, subject] };
    }
    case 'subject': {
      const { name, colour } = change.to;
      const to = { ...(name && { name }), ...(colour && { color: colour }) };
      return { ...map, subjects: changed(map.subjects, change.id, subject => ({ ...subject, ...to })) };
    }
    case 'drop subject':
      return { ...map, subjects: map.subjects.filter(({ id }) => id !== change.id) };
    case 'courses':
      return map;
  }
}

const isFoldersChange = (change: MapChange): change is Extract<MapChange, { kind: 'folders' }> =>
  change.kind === 'folders';

function settingsOf(changes: readonly MapChange[]) {
  const folders = changes.filter(isFoldersChange).at(-1);
  return folders ? { foldersCountAsOne: folders.areOne } : null;
}

function afterAll(classId: ClassId, changes: readonly MapChange[]): Fields {
  const was = mapOf(classId);
  const start: Map = {
    sections: rowsIn(was, 'sections'),
    folders: rowsIn(was, 'competencyGroups'),
    subjects: rowsIn(was, 'subjects'),
  };
  const now = changes.reduce((map, change) => applied(classId, map, change), start);
  // The server gives them back in this order, whichever course they are under.
  const sections = now.sections.map((section, at) => ({ ...section, sortOrder: at, displayOrder: at }));
  return { ...was, sections, competencyGroups: now.folders, subjects: now.subjects, _flatVersion: 2 };
}

/** The ids as they are now: the server may have named a new one since it was drawn. */
function named(classId: ClassId, change: MapChange): MapChange {
  const now = (kind: string, id: string) => textOf(resolveLearningMapId(classId, kind, id)) || id;
  const competency = (id: CompetencyId) => toCompetencyId(now('section', id));
  switch (change.kind) {
    case 'edit':
      return { ...change, id: competency(change.id) };
    case 'into':
      return { ...change, id: competency(change.id) };
    case 'place': {
      const folder = change.folder && toFolderId(now('group', change.folder));
      return { ...change, ids: change.ids.map(competency), folder, before: change.before && competency(change.before) };
    }
    case 'remove':
      return { ...change, ids: change.ids.map(competency) };
    case 'folder':
    case 'drop folder':
      return { ...change, id: toFolderId(now('group', change.id)) };
    case 'subject':
    case 'drop subject':
      return { ...change, id: toSubjectId(now('subject', change.id)) };
    case 'add':
    case 'put back':
    case 'add folder':
    case 'folders':
    case 'add subject':
    case 'courses':
      return change;
  }
}

/** Whose grade these would change, made together. */
export function movesOfMap(classId: ClassId, changes: readonly MapChange[]): readonly GradeMove[] | null {
  const now = changes.map(change => named(classId, change));
  const settings = settingsOf(now);
  return gradeMoves(classId, { lists: { learningMaps: afterAll(classId, now) }, ...(settings && { settings }) });
}

/** False when it was refused. Those put back come first, each with its scores, and those removed go last. */
export function saveMap(classId: ClassId, changes: readonly MapChange[]): boolean {
  if (!may(classId, 'manage')) return false;
  const now = changes.map(change => named(classId, change));
  for (const change of now) {
    if (change.kind === 'drop subject' && !isSubjectEmpty(classId, change.id)) return false;
    if (change.kind === 'put back') for (const id of change.ids) restoreCompetency(classId, id);
    if (change.kind === 'edit') keepLevelWords(classId, change.id, change.to);
  }
  const edits = now.filter(({ kind }) => !['put back', 'remove', 'courses'].includes(kind));
  // The outbox sends it, and the sync dot says if it can't.
  if (edits.length) Promise.resolve(saveLearningMap(classId, afterAll(classId, edits))).catch(() => {});
  for (const change of now) {
    if (change.kind === 'remove') removeCompetencies(classId, [...change.ids]);
    if (change.kind === 'courses') updateCourse(classId, { curriculumTags: [...change.courses] });
  }
  const settings = settingsOf(now);
  return settings ? saveSettings(classId, settings) : true;
}

function removedRow(row: unknown) {
  const { id, name, subject_id: subject, competency_group_id: group, removed_at: at, tags } = fieldsOf(row);
  return {
    id: textOf(id),
    name: textOf(name),
    subject_id: textOf(subject),
    competency_group_id: textOf(group) || null,
    removed_at: textOf(at),
    tags: listOf(tags).map(each => {
      const tag = fieldsOf(each);
      return {
        id: textOf(tag['id']),
        code: textOf(tag['code']),
        label: textOf(tag['label']),
        i_can_text: textOf(tag['i_can_text']),
        i_can_statements: listOf(tag['i_can_statements']).map(textOf),
        source_text: textOf(tag['source_text']) || null,
        bank_id: textOf(tag['bank_id']) || null,
      };
    }),
  };
}

/** Those removed on another device are known only to the server. */
export async function askForRemoved(classId: ClassId): Promise<boolean> {
  if (!_isUuid(classId)) return true;
  const { data, error } = fieldsOf(await _rpcOrNoop('list_removed_sections', { p_course_id: classId }));
  if (error) return false;
  if (listOf(data).length) mergeRemovedSectionsFromServer(classId, listOf(data).map(removedRow));
  return true;
}

/** Whether nothing is under a course, a competency removed earlier included: deleting one takes them, scores and all. */
export function isSubjectEmpty(classId: ClassId, subject: SubjectId): boolean {
  const now = textOf(resolveLearningMapId(classId, 'subject', subject)) || subject;
  const removed = listOf(getRemovedSections(classId)).map(row => fieldsOf(fieldsOf(row)['section']));
  return ![...rowsIn(mapOf(classId), 'sections'), ...removed].some(section => section['subject'] === now);
}
