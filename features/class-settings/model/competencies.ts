// The Competencies tab: the class's competencies among their folders, how folders count, and what each change asks.
import type { ClassCompetency, ClassMap, MapFolder } from '../../../data-api/classMap.ts';
import { readMapColours } from '../../../data-api/classMap.ts';
import type { ClassState } from '../../../data-api/classes.ts';
import { readBankPlace } from '../../../data-api/curriculum.ts';
import type { ClassId, CompetencyId, FolderId } from '../../../data-api/ids.ts';
import type { GradeMove } from '../../../data-api/classMoves.ts';
import type { MapChange } from '../../../data-api/mapChanges.ts';
import { movesOfMap, newFolderId } from '../../../data-api/mapChanges.ts';
import { LABELS } from './labels.ts';
import type { SettingsQuestion } from './moves.ts';
import { isCountable, movesSaid } from './moves.ts';

/** A folder, or a run of competencies in none, where their order puts them. */
export interface ListPart {
  readonly key: string;
  readonly folder: MapFolder | null;
  readonly competencies: readonly ClassCompetency[];
}

export function listParts({ competencies, folders }: ClassMap): readonly ListPart[] {
  const placeOf = ({ id }: MapFolder) => {
    const at = competencies.findIndex(({ folder }) => folder === id);
    return at < 0 ? Infinity : at;
  };
  // An empty folder comes after the ones with something in them.
  const inOrder = folders.map(folder => ({ folder, at: placeOf(folder) }));
  const parts: ListPart[] = [];
  let loose: ClassCompetency[] = [];
  const endRun = () => {
    if (loose[0]) parts.push({ key: `loose-${loose[0].id}`, folder: null, competencies: loose });
    loose = [];
  };
  competencies.forEach((competency, at) => {
    const starts = inOrder.find(each => each.at === at);
    if (starts) {
      endRun();
      const its = competencies.filter(({ folder }) => folder === starts.folder.id);
      parts.push({ key: starts.folder.id, folder: starts.folder, competencies: its });
    }
    if (!competency.folder) loose.push(competency);
  });
  endRun();
  const empty = inOrder.filter(({ at }) => at === Infinity);
  return [...parts, ...empty.map(({ folder }) => ({ key: folder.id, folder, competencies: [] }))];
}

export const countSaid = (count: number): string => `${count} ${count === 1 ? 'Competency' : 'Competencies'}`;

/** "BC Curriculum · Drafting 10 · Applied Design › Prototyping" */
export function sourceSaid(competency: ClassCompetency, subject: string): string {
  const { bankId, source, heading, isEdited } = competency;
  const place = bankId ? readBankPlace(bankId) : null;
  const parts = bankId
    ? ['BC Curriculum', place?.course ?? subject, place?.path ?? '']
    : [source ? 'BC Curriculum' : 'Category', heading];
  return [...parts, isEdited ? 'Edited' : ''].filter(Boolean).join(' · ');
}

/** How Folders Count: each folder that holds any, and how many parts the overall has. */
export interface FolderCount {
  readonly folder: MapFolder;
  readonly isOne: boolean;
  /** "4 competencies · 1 part" */
  readonly says: string;
}
const parted = (count: number): string => `${count} ${count === 1 ? 'part' : 'parts'}`;
const competencies = (count: number): string => `${count} ${count === 1 ? 'competency' : 'competencies'}`;

export function folderCounts(map: ClassMap): { readonly folders: readonly FolderCount[]; readonly says: string } {
  const folders = map.folders.flatMap((folder): readonly (FolderCount & { readonly parts: number })[] => {
    const count = map.competencies.filter(each => each.folder === folder.id).length;
    const isOne = map.areFoldersOne && folder.isOne;
    const parts = isOne ? 1 : count;
    return count ? [{ folder, isOne, parts, says: `${competencies(count)} · ${parted(parts)}` }] : [];
  });
  const loose = map.competencies.filter(({ folder }) => !folder).length;
  const parts = folders.reduce((sum, each) => sum + each.parts, loose);
  const more = loose ? `, including ${competencies(loose)} in no folder` : '';
  return { folders, says: `The overall has ${parted(parts)}${more}.` };
}

/** As One or Each for one folder. The last on Each turns folders off for the class; with them off, As One turns them on for
    that folder alone. */
export function countFolder(map: ClassMap, folder: MapFolder, isOne: boolean): readonly MapChange[] {
  if (!map.areFoldersOne) return isOne ? [{ kind: 'folders', areOne: true, only: folder.id }] : [];
  const others = folderCounts(map).folders.some(each => each.isOne && each.folder.id !== folder.id);
  if (!isOne && !others) return [{ kind: 'folders', areOne: false, only: null }];
  return [{ kind: 'folder', id: folder.id, to: { isOne } }];
}

export function countTitle(map: ClassMap, { name }: MapFolder, isOne: boolean, changes: readonly MapChange[]): string {
  if (changes.some(({ kind }) => kind === 'folders'))
    return isOne ? 'Count Each Folder as One?' : 'Count Every Competency the Same?';
  return isOne ? `Count ${name} as One?` : `Count Each Competency in ${name}?`;
}

const example = (moves: readonly GradeMove[]): readonly string[] => {
  const one = moves.find(({ from, to }) => from && to);
  return one ? [`For example, ${one.name} goes from ${one.from} to ${one.to}.`] : [];
};

/** Whose grades a change moves, in words. None when none would move. */
export function mapMoves(classId: ClassId, state: ClassState, changes: readonly MapChange[]): readonly string[] {
  const moves = isCountable(state) ? movesOfMap(classId, changes) : null;
  if (!moves) return [LABELS.cantSayMoves];
  if (!moves.length) return [];
  return [movesSaid(moves), ...example(moves), LABELS.copiedMarks];
}

/** What to ask before a change is saved. Null when no grade would move: it saves at once. */
export function askMap(
  classId: ClassId,
  state: ClassState,
  changes: readonly MapChange[],
  title: string,
  yes: string,
): SettingsQuestion | null {
  const words = mapMoves(classId, state, changes);
  return words.length ? { title, words: [...words, LABELS.sentStays], yes } : null;
}

/** "Questioning and Lab Safety", and past three a count. */
export function namesSaid(names: readonly string[]): string {
  if (names.length > 3) return competencies(names.length);
  return names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;
}

/** Remove always asks. */
export function askRemove(classId: ClassId, state: ClassState, going: readonly ClassCompetency[]): SettingsQuestion {
  const isOne = going.length === 1;
  const change = { kind: 'remove' as const, ids: going.map(({ id }) => id) };
  return {
    title: isOne ? 'Remove Competency' : `Remove ${going.length} Competencies`,
    words: [
      `Remove ${namesSaid(going.map(({ name }) => name))} from the class?`,
      ...mapMoves(classId, state, [change]),
      isOne
        ? 'Its scores are kept, so Re-link can put it back.'
        : 'Their scores are kept, so Re-link can put them back.',
    ],
    yes: LABELS.remove,
  };
}

/** Deleting a folder that holds any always asks. The competencies stay in the class. */
export function askDropFolder(
  classId: ClassId,
  state: ClassState,
  map: ClassMap,
  folder: MapFolder,
): SettingsQuestion | null {
  const count = map.competencies.filter(each => each.folder === folder.id).length;
  if (!count) return null;
  const words = mapMoves(classId, state, [{ kind: 'drop folder', id: folder.id }]);
  return {
    title: 'Delete Folder',
    words: [`${competencies(count)} will leave this folder. Their scores are kept.`, ...words],
    yes: LABELS.deleteFolder,
  };
}

/** Letters, digits, dot, underscore and hyphen, six at most, in capitals. */
export const cleanCode = (typed: string): string =>
  typed
    .trim()
    .toUpperCase()
    .replaceAll(/[^A-Z0-9._-]/g, '')
    .slice(0, 6);

/** A new folder, "Group 7", with these in it. */
export function addFolder({ folders }: ClassMap, ids: readonly CompetencyId[]) {
  const colours = readMapColours();
  const [name, colour] = [`Group ${folders.length + 1}`, colours[folders.length % colours.length] ?? ''];
  return { kind: 'add folder' as const, id: newFolderId(), name, colour, ids };
}

/** ↑ or ↓ on a competency's handle: past the one beside it, in its own folder or run. Null at an end. */
export function stepPlace(map: ClassMap, id: CompetencyId, by: -1 | 1): MapChange | null {
  const part = listParts(map).find(({ competencies: its }) => its.some(each => each.id === id));
  const at = part?.competencies.findIndex(each => each.id === id) ?? -1;
  if (!part || at < 0 || !part.competencies[at + by]) return null;
  const folder: FolderId | null = part.folder?.id ?? null;
  // Down past the last: after it, which is before whatever follows it in the whole list.
  const after = part.competencies[at + 2];
  if (by < 0) return { kind: 'place', ids: [id], folder, before: part.competencies[at - 1]?.id ?? null };
  if (after) return { kind: 'place', ids: [id], folder, before: after.id };
  const last = part.competencies[at + 1];
  return last ? { kind: 'place', ids: [last.id], folder, before: id } : null;
}
