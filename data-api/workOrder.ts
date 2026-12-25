// The Assignments page's folders and order: making, naming, colouring, moving and deleting modules, and moving
// work among them.
import { may } from './access.ts';
import { kept } from './changes.ts';
import { fieldsOf, listOf, numberOf, textOf } from './check.ts';
import { readClosedModules, readAssignments, keepFolderClosed } from './classAssignments.ts';
import type { AssessmentId, ClassId, ModuleId } from './ids.ts';
import { moduleIdNow, toModuleId } from './ids.ts';
import './layer.ts';
import { getAssessments, saveAssessments } from '../shared/data-assessments.ts';
import { getModules, saveModules } from '../shared/data-student-records.ts';
import { cssColor, uid } from '../shared/data-utilities.ts';
import { MODULE_COLOURS } from '../shared/module-colours.ts';

/** What a module can be coloured. */
export const readModuleColours = kept((): readonly string[] => MODULE_COLOURS.map(colour => textOf(cssColor(colour))));

type Fields = Readonly<Record<string, unknown>>;
/** A module as the data layer keeps it: an id, a name, and whatever else it holds. */
type Kept = Fields & { readonly id: string; readonly name: string };
const isKept = (row: unknown): row is Kept => typeof fieldsOf(row)['id'] === 'string' && 'name' in fieldsOf(row);
const rowsOf = (classId: ClassId): readonly Kept[] => listOf(getModules(classId)).filter(isKept);

/** Makes "Module 4", open and last. Null when the class can't be changed. */
export function addModule(classId: ClassId): ModuleId | null {
  if (!may(classId, 'edit')) return null;
  const rows = rowsOf(classId);
  const module = {
    id: toModuleId(uid()),
    name: `Module ${rows.length + 1}`,
    color: MODULE_COLOURS[rows.length % MODULE_COLOURS.length] ?? MODULE_COLOURS[0],
    sortOrder: rows.length,
    created: new Date().toISOString(),
  };
  saveModules(classId, [...rows, module]);
  if (readClosedModules(classId).includes(module.id)) keepFolderClosed(classId, module.id, false);
  return module.id;
}

function change(classId: ClassId, id: ModuleId, to: { readonly name?: string; readonly color?: string }): void {
  if (!may(classId, 'edit')) return;
  saveModules(
    classId,
    rowsOf(classId).map(row => (row['id'] === id ? { ...row, ...to } : row)),
  );
}

/** An empty name leaves the old one. */
export function renameModule(classId: ClassId, id: ModuleId, typed: string): void {
  const now = moduleIdNow(id); // the server's, when it came while the name was typed
  const name = typed.trim();
  if (name && rowsOf(classId).some(row => row.id === now && row.name !== name)) change(classId, now, { name });
}

/** "#rrggbb", from what was typed: with or without its #, or the short "#abc". Null for anything else. */
export function hexColour(typed: string): string | null {
  const hex = typed.trim().replace(/^#/, '').toLowerCase();
  if (/^[0-9a-f]{3}$/.test(hex)) return `#${hex.replaceAll(/./g, '$&$&')}`;
  return /^[0-9a-f]{6}$/.test(hex) ? `#${hex}` : null;
}

/** One of the ten, or any other as "#rrggbb". */
export function colourModule(classId: ClassId, id: ModuleId, colour: string): void {
  const chosen = MODULE_COLOURS.find(each => textOf(cssColor(each)) === colour) ?? hexColour(colour);
  if (chosen) change(classId, id, { color: chosen });
}

/** Moves a module to a place among the others, from 0, and numbers them all so the move is kept. */
export function moveModule(classId: ClassId, id: ModuleId, place: number): void {
  if (!may(classId, 'edit')) return;
  const rows = rowsOf(classId);
  const moved = rows.find(row => row['id'] === id);
  if (!moved) return;
  const others = rows.filter(row => row !== moved);
  const next = [...others.slice(0, place), moved, ...others.slice(place)];
  saveModules(
    classId,
    next.map((row, sortOrder) => ({ ...row, sortOrder })),
  );
}

/** Saves the class's work with some of it changed. */
function changeWork(classId: ClassId, to: (piece: Fields) => Fields): void {
  if (may(classId, 'edit')) saveAssessments(classId, listOf(getAssessments(classId)).map(fieldsOf).map(to));
}

/** Deletes a module. Its work stays, in none, and keeps its place in the class's order. There is no way back. */
export function deleteModule(classId: ClassId, id: ModuleId): void {
  const rows = rowsOf(classId);
  if (!may(classId, 'edit') || !rows.some(row => row['id'] === id)) return;
  saveModules(
    classId,
    rows.filter(row => row['id'] !== id),
  );
  changeWork(classId, piece => {
    if (piece['moduleId'] !== id) return piece;
    const { moduleId: _gone, ...rest } = piece;
    return rest;
  });
}

/** The whole class's order, numbered from 1. */
export function saveWorkOrder(classId: ClassId, order: readonly AssessmentId[]): void {
  const places = new Map<unknown, number>(order.map((id, at) => [id, at + 1]));
  changeWork(classId, piece => ({ ...piece, display_order: places.get(piece['id']) ?? piece['display_order'] }));
}

/** Puts work just before or after another, and in its module. */
export function moveWorkBeside(classId: ClassId, id: AssessmentId, beside: AssessmentId, isAfter: boolean): void {
  const all = readAssignments(classId);
  const target = all.find(work => work.id === beside);
  if (!target || id === beside || !all.some(work => work.id === id)) return;
  const order = all.map(work => work.id).filter(each => each !== id);
  order.splice(order.indexOf(beside) + Number(isAfter), 0, id);
  const places = new Map<unknown, number>(order.map((each, at) => [each, at + 1]));
  changeWork(classId, piece => ({
    ...piece,
    display_order: places.get(piece['id']) ?? numberOf(piece['display_order']) ?? 0,
    ...(piece['id'] === id && { moduleId: target.moduleId ?? undefined }),
  }));
}

/** Puts work just before or after another in the class's order. It stays in its module. */
export function moveRow(classId: ClassId, id: AssessmentId, beside: AssessmentId, isAfter: boolean): void {
  const order = readAssignments(classId).flatMap(work => (work.id === id ? [] : [work.id]));
  const at = order.indexOf(beside);
  if (at < 0) return;
  saveWorkOrder(classId, [...order.slice(0, at + Number(isAfter)), id, ...order.slice(at + Number(isAfter))]);
}

/** Puts work in a module, or with null in none. It keeps its place in the class's order. */
export function moveWorkTo(classId: ClassId, ids: readonly AssessmentId[], moduleId: ModuleId | null): void {
  const moved: ReadonlySet<unknown> = new Set(ids);
  changeWork(classId, piece => (moved.has(piece['id']) ? { ...piece, moduleId: moduleId ?? undefined } : piece));
}

/** Two pieces in no module make a new one of them. Null when either is in one. */
export function stackWork(classId: ClassId, one: AssessmentId, other: AssessmentId): ModuleId | null {
  const both = readAssignments(classId).filter(({ id }) => id === one || id === other);
  if (both.length !== 2 || both.some(({ moduleId }) => moduleId)) return null;
  const module = addModule(classId);
  if (module) moveWorkTo(classId, [one, other], module);
  return module;
}

/** What a module nobody gave a colour is drawn in. */
export const FIRST_COLOUR = MODULE_COLOURS[0];
