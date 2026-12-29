// The Assignments page's folders and order: making, naming, colouring, moving and deleting modules, and moving
// work among them.
import { hexColour, readModuleColours } from '../data-api/workOrder.ts';
import type { Edit } from '../layer/change.ts';
import { editsOf } from '../layer/things.ts';
import { cssColor } from '../shared/data-utilities.ts';
import { MODULE_COLOURS } from '../shared/module-colours.ts';
import { may } from './access.ts';
import { keepFolderClosed, readAssignments, readClosedModules } from './classAssignments.ts';
import type { AssessmentId, ClassId, ModuleId } from './ids.ts';
import { toModuleId } from './ids.ts';
import { layer } from './parts.ts';

export { FIRST_COLOUR } from '../data-api/workOrder.ts';
export { hexColour, readModuleColours };

const modulesOf = (classId: ClassId) => layer().things.list(classId, 'unit');

function save(classId: ClassId, edits: readonly Edit[]): void {
  if (edits.length && may(classId, 'edit')) layer().changes.add(classId, edits);
}

/** Makes "Module 4", open and last. Null when the class can't be changed. */
export function addModule(classId: ClassId): ModuleId | null {
  if (!may(classId, 'edit')) return null;
  const all = modulesOf(classId);
  const id = toModuleId(crypto.randomUUID());
  const position = Math.max(-1, ...all.map(each => each.position)) + 1;
  const colour = MODULE_COLOURS[all.length % MODULE_COLOURS.length] ?? MODULE_COLOURS[0];
  save(classId, editsOf('unit', id, { here: true, name: `Module ${all.length + 1}`, colour, position }));
  if (readClosedModules(classId).includes(id)) keepFolderClosed(classId, id, false);
  return id;
}

/** An empty name leaves the old one. */
export function renameModule(classId: ClassId, id: ModuleId, typed: string): void {
  const name = typed.trim();
  const now = layer().things.read(classId, 'unit', id);
  if (now && name && name !== now.name) save(classId, editsOf('unit', id, { name }));
}

/** One of the ten, or any other as "#rrggbb". */
export function colourModule(classId: ClassId, id: ModuleId, colour: string): void {
  const chosen = MODULE_COLOURS.find(each => cssColor(each) === colour) ?? hexColour(colour);
  if (chosen && layer().things.read(classId, 'unit', id)) save(classId, editsOf('unit', id, { colour: chosen }));
}

/** Gives each its number in this order, and saves the ones it moves. */
function numbered<T extends { readonly id: string; readonly position: number }>(
  thing: 'unit' | 'assessment',
  order: readonly T[],
  from: number,
): readonly Edit[] {
  return order.flatMap((each, at) =>
    each.position === at + from ? [] : editsOf(thing, each.id, { position: at + from }),
  );
}

/** Puts one at a place among the others, from 0. */
const putAt = <T>(others: readonly T[], one: T, place: number): readonly T[] => [
  ...others.slice(0, place),
  one,
  ...others.slice(place),
];

/** Moves a module to a place among the others, from 0. */
export function moveModule(classId: ClassId, id: ModuleId, place: number): void {
  const all = modulesOf(classId);
  const moved = all.find(each => each.id === id);
  if (!moved) return;
  const others = all.filter(each => each !== moved);
  save(classId, numbered('unit', putAt(others, moved, place), 0));
}

/** Deletes a module. Its work stays, in none, and keeps its place in the class's order. There is no way back. */
export function deleteModule(classId: ClassId, id: ModuleId): void {
  if (may(classId, 'edit') && layer().things.read(classId, 'unit', id)) layer().things.remove(classId, 'unit', id);
}

/** The class's work in this order, numbered from 1. One not named keeps the place it has. */
function orderedAs(classId: ClassId, order: readonly AssessmentId[]): readonly Edit[] {
  const all = layer().work.list(classId);
  return numbered(
    'assessment',
    order.flatMap(id => all.find(each => each.id === id) ?? []),
    1,
  );
}

/** The whole class's order, numbered from 1. */
export const saveWorkOrder = (classId: ClassId, order: readonly AssessmentId[]): void =>
  save(classId, orderedAs(classId, order));

/** The class's order with one just before or after another. Null: the other isn't there. */
function orderBeside(classId: ClassId, id: AssessmentId, beside: AssessmentId, isAfter: boolean) {
  const others = readAssignments(classId).flatMap(work => (work.id === id ? [] : [work.id]));
  const at = others.indexOf(beside);
  return at < 0 ? null : putAt(others, id, at + Number(isAfter));
}

/** Puts work just before or after another, and in its module. */
export function moveWorkBeside(classId: ClassId, id: AssessmentId, beside: AssessmentId, isAfter: boolean): void {
  const { work } = layer();
  const [moved, target] = [work.read(classId, id), work.read(classId, beside)];
  const order = moved && target && orderBeside(classId, id, beside, isAfter);
  if (!order) return;
  const intoModule = moved.unit === target.unit ? [] : editsOf('assessment', id, { unit: target.unit });
  save(classId, [...orderedAs(classId, order), ...intoModule]);
}

/** Puts work just before or after another in the class's order. It stays in its module. */
export function moveRow(classId: ClassId, id: AssessmentId, beside: AssessmentId, isAfter: boolean): void {
  saveWorkOrder(classId, orderBeside(classId, id, beside, isAfter) ?? []);
}

/** Puts work in a module, or with null in none. It keeps its place in the class's order. */
export function moveWorkTo(classId: ClassId, ids: readonly AssessmentId[], moduleId: ModuleId | null): void {
  const moved = layer()
    .work.list(classId)
    .flatMap(({ id, unit }) => (ids.includes(id) && unit !== moduleId ? [id] : []));
  save(
    classId,
    moved.flatMap(id => editsOf('assessment', id, { unit: moduleId })),
  );
}

/** Two pieces in no module make a new one of them. Null when either is in one. */
export function stackWork(classId: ClassId, one: AssessmentId, other: AssessmentId): ModuleId | null {
  const both = [one, other].flatMap(id => layer().work.read(classId, id) ?? []);
  if (one === other || both.length !== 2 || both.some(({ unit }) => unit)) return null;
  const module = addModule(classId);
  if (module) moveWorkTo(classId, [one, other], module);
  return module;
}
