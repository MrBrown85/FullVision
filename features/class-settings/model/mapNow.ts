// The Competencies tab as the Mac app shows it, and each press on it as one plain act: what it would change, what it asks
// first, and the save. The web makes the same changes as it draws.
import type { ClassCompetency, ClassMap, MapFolder } from '../../../data-api/classMap.ts';
import { readClassMap, readMapColours } from '../../../data-api/classMap.ts';
import { readClassState } from '../../../data-api/classes.ts';
import { readCourse } from '../../../data-api/curriculum.ts';
import type { ClassId, CompetencyId, FolderId, SubjectId } from '../../../data-api/ids.ts';
import type { MapChange } from '../../../data-api/mapChanges.ts';
import { saveMap } from '../../../data-api/mapChanges.ts';
import type { FolderCount } from './competencies.ts';
import {
  addFolder,
  askDropFolder,
  askMap,
  askRemove,
  cleanCode,
  countFolder,
  countSaid,
  countTitle,
  folderCounts,
  listParts,
  sourceSaid,
  stepPlace,
} from './competencies.ts';
import { LABELS } from './labels.ts';
import type { SettingsQuestion } from './moves.ts';

export interface MapRow {
  readonly competency: ClassCompetency;
  /** "Wording Edited · 2 I Can" */
  readonly about: string;
  /** "BC Curriculum · Science 8 · Questioning" */
  readonly source: string;
}
export interface MapPart {
  readonly key: string;
  /** Null for a run of competencies in no folder. */
  readonly folder: MapFolder | null;
  /** "4 Competencies" */
  readonly count: string;
  readonly rows: readonly MapRow[];
}
export interface CourseLink {
  readonly key: string;
  readonly name: string;
}
export interface MapNow {
  readonly map: ClassMap;
  readonly parts: readonly MapPart[];
  /** Every competency is in a folder. */
  readonly isAllIn: boolean;
  readonly counts: readonly FolderCount[];
  readonly countsSay: string;
  readonly courses: readonly CourseLink[];
  readonly colours: readonly string[];
}

function rowOf(map: ClassMap, competency: ClassCompetency): MapRow {
  const { isEdited, iCan, subject } = competency;
  const about = [isEdited && LABELS.wordingEdited, iCan.length && `${iCan.length} I Can`].filter(Boolean).join(' · ');
  const name = map.subjects.find(({ id }) => id === subject)?.name ?? '';
  return { competency, about, source: sourceSaid(competency, name) };
}

export function readMapNow(classId: ClassId): MapNow {
  const map = readClassMap(classId);
  const { folders, says } = folderCounts(map);
  return {
    map,
    parts: listParts(map).map(({ key, folder, competencies }) => ({
      key,
      folder,
      count: countSaid(competencies.length),
      rows: competencies.map(each => rowOf(map, each)),
    })),
    isAllIn: map.folders.length > 0 && !map.competencies.some(({ folder }) => !folder),
    counts: folders,
    countsSay: says,
    courses: map.courses.map(key => ({
      key,
      name: readCourse(key)?.name ?? map.subjects.find(({ id }) => String(id) === key)?.name ?? '',
    })),
    colours: readMapColours(),
  };
}

export type MapActKind =
  | 'add'
  | 'name'
  | 'code'
  | 'words'
  | 'restore'
  | 'i can'
  | 'colour'
  | 'course'
  | 'remove'
  | 'place'
  | 'up'
  | 'down'
  | 'add folder'
  | 'folder name'
  | 'folder colour'
  | 'folder counts'
  | 'drop folder'
  | 'add subject'
  | 'subject name';

/** One press, or one box as it is left. Each kind reads only what it needs. */
export interface MapAct {
  readonly kind: MapActKind;
  /** The competencies it is about. For `add`, the new one's. */
  readonly ids: readonly CompetencyId[];
  readonly folder: FolderId | null;
  /** The competency it is put before. Null for the end. */
  readonly before: CompetencyId | null;
  readonly subject: SubjectId | null;
  /** What was typed, or a colour. */
  readonly text: string;
  /** I Can statements. */
  readonly lines: readonly string[];
  /** The folder counts as one. */
  readonly isOne: boolean;
}

const BLANK = {
  code: '',
  words: '',
  source: '',
  iCan: [],
  bankId: '',
  folder: '',
  makesFolder: false,
  course: null,
};

/** What is typed or picked for one competency. */
function editOf(map: ClassMap, act: MapAct): readonly MapChange[] {
  const { kind, subject, lines } = act;
  const mine = map.competencies.find(({ id }) => id === act.ids[0]);
  if (!mine) return [];
  const { id } = mine;
  const text = act.text.trim();
  if (kind === 'name') return text ? [{ kind: 'edit', id, to: { name: text } }] : [];
  if (kind === 'code') return cleanCode(text) ? [{ kind: 'edit', id, to: { code: cleanCode(text) } }] : [];
  if (kind === 'words') return [{ kind: 'edit', id, to: { words: text } }];
  if (kind === 'restore') return [{ kind: 'edit', id, to: { words: mine.source } }];
  if (kind === 'i can') return [{ kind: 'edit', id, to: { iCan: lines } }];
  if (kind === 'colour') return [{ kind: 'edit', id, to: { colour: text } }];
  const own = map.subjects.find(each => each.id === subject);
  return subject ? [{ kind: 'edit', id, to: { subject, ...(own && { colour: own.colour }) } }] : [];
}

function folderChange(map: ClassMap, act: MapAct): readonly MapChange[] {
  const { kind, folder: id, isOne } = act;
  const text = act.text.trim();
  const folder = map.folders.find(each => each.id === id);
  if (!folder) return [];
  if (kind === 'folder name') return text ? [{ kind: 'folder', id: folder.id, to: { name: text } }] : [];
  if (kind === 'folder colour') return [{ kind: 'folder', id: folder.id, to: { colour: text } }];
  if (kind === 'folder counts') return countFolder(map, folder, isOne);
  return [{ kind: 'drop folder', id: folder.id }];
}

function changesOfAct(map: ClassMap, act: MapAct): readonly MapChange[] {
  const { kind, ids, folder, before, subject } = act;
  const [first] = ids;
  const text = act.text.trim();
  switch (kind) {
    case 'name':
    case 'code':
    case 'words':
    case 'restore':
    case 'i can':
    case 'colour':
    case 'course':
      return editOf(map, act);
    case 'add':
      return first ? [{ kind, id: first, competency: { ...BLANK, name: LABELS.newCompetency } }] : [];
    case 'remove':
      return ids.length ? [{ kind, ids }] : [];
    case 'place':
      return ids.length ? [{ kind, ids, folder, before }] : [];
    case 'up':
    case 'down': {
      const step = first && stepPlace(map, first, kind === 'up' ? -1 : 1);
      return step ? [step] : [];
    }
    case 'add folder':
      return [{ ...addFolder(map, ids), ...(folder && { id: folder }) }];
    case 'add subject': {
      const colour = readMapColours()[map.subjects.length] ?? '';
      return subject ? [{ kind, id: subject, name: LABELS.newSubject, colour }] : [];
    }
    case 'subject name':
      return subject && text ? [{ kind: 'subject', id: subject, to: { name: text } }] : [];
    case 'folder name':
    case 'folder colour':
    case 'folder counts':
    case 'drop folder':
      return folderChange(map, act);
  }
}

/** Those that can move a grade. The rest save at once. */
const ASKS: readonly MapActKind[] = [
  'course',
  'remove',
  'place',
  'up',
  'down',
  'add folder',
  'folder counts',
  'drop folder',
];

/** What to ask before it is saved. Null when no grade would move. Remove always asks, and so does deleting a folder that
    holds any. */
export function askMapAct(classId: ClassId, act: MapAct): SettingsQuestion | null {
  if (!ASKS.includes(act.kind)) return null;
  const [map, state] = [readClassMap(classId), readClassState(classId)];
  const changes = changesOfAct(map, act);
  if (!changes.length || (act.kind === 'add folder' && !act.ids.length)) return null;
  if (act.kind === 'remove') {
    const going = map.competencies.filter(({ id }) => act.ids.includes(id));
    return askRemove(classId, state, going);
  }
  const folder = map.folders.find(({ id }) => id === act.folder);
  const drops = act.kind === 'drop folder' && folder ? askDropFolder(classId, state, map, folder) : null;
  if (drops) return drops;
  const title =
    act.kind === 'folder counts' && folder ? countTitle(map, folder, act.isOne, changes) : LABELS.changeOverall;
  return askMap(classId, state, changes, title, LABELS.change);
}

/** False when there was nothing to save, or it was refused. */
export function saveMapAct(classId: ClassId, act: MapAct): boolean {
  const changes = changesOfAct(readClassMap(classId), act);
  return changes.length > 0 && saveMap(classId, changes);
}
