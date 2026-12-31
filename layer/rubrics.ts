// A class's rubrics, each whole: its rows, and the boxes in them. The editor changes a copy in hand and saves it.
//
// No mark is ever moved by a change to a rubric. A mark is kept under its row's `origin`: the row itself, or in a copy the
// row it was first copied from. So work moved to a copy keeps its marks, a row taken out keeps its own for when it comes
// back, and a mark from a device that hasn't heard of either lands in the right place.
import type { Changes } from './changes.ts';
import type { Fields } from './fields.ts';
import type { CheckboxId, ClassId, CriterionId, RubricId } from './ids.ts';
import { openKept } from './kept.ts';
import type { Keep } from './kept.ts';
import { editsOf } from './things.ts';
import type { Thing, Things } from './things.ts';
import { editsTo } from './whole.ts';

interface Box extends Pick<Fields<'checkbox'>, 'level' | 'label'> {
  readonly id: CheckboxId;
  /** What its ticks are kept under. */
  readonly origin: CheckboxId;
}

interface RubricRow extends Omit<Fields<'criterion'>, 'rubric' | 'copyOf' | 'position'> {
  readonly id: CriterionId;
  /** What its marks are kept under. */
  readonly origin: CriterionId;
  readonly boxes: readonly Box[];
}

interface Rubric extends Omit<Thing<'rubric'>, 'position'> {
  readonly rows: readonly RubricRow[];
}

export interface Rubrics {
  /** In the order they were made. */
  list(classId: ClassId): readonly Rubric[];
  /** Null: there is none, or it is deleted. */
  read(classId: ClassId, id: RubricId): Rubric | null;
  /** New, or in place of the one with its id. Null, and nothing is done: its name is blank. */
  save(classId: ClassId, rubric: Rubric): string | null;
  /** A copy in hand, not saved. In this class its marks are the first's; for another class it starts with none. */
  copy(rubric: Rubric, name: string, to: 'this class' | 'another class'): Rubric;
  /** A row and a box in hand, for the editor. */
  newRow(): RubricRow;
  newBox(level: number): Box;
  /** The work on it has no rubric until it is put back, and then has it again, with every mark. */
  remove(classId: ClassId, id: RubricId): string;
  putBack(classId: ClassId, id: RubricId): string;
  /** Deleted work is on it, and would come back without it; or a copy's marks are kept under its rows. */
  isNeeded(classId: ClassId, id: RubricId): boolean;
  /** Delete Forever. There is no Undo. Null, and nothing is done: it isn't deleted, or is needed. */
  deleteForGood(classId: ClassId, id: RubricId): string | null;
}

interface Needs {
  readonly changes: Changes;
  readonly things: Things;
  readonly newId: () => string;
}

const isWritten = ({ text }: { readonly text: string }): boolean => text.trim() !== '';

class OpenRubrics implements Rubrics {
  readonly #needs: Needs;
  readonly #keep: Keep;

  constructor(needs: Needs) {
    this.#needs = needs;
    this.#keep = openKept(needs.changes);
  }

  list = (classId: ClassId): readonly Rubric[] =>
    this.#keep(classId, 'list', () =>
      this.#needs.things.list(classId, 'rubric').map(rubric => this.#whole(classId, rubric)),
    );

  read = (classId: ClassId, id: RubricId): Rubric | null =>
    this.#keep(classId, `read ${id}`, () => {
      const rubric = this.#needs.things.read(classId, 'rubric', id);
      return rubric && this.#whole(classId, rubric);
    });

  save(classId: ClassId, { id, rows, comments, ...fields }: Rubric): string | null {
    if (!fields.name.trim()) return null;
    const { changes } = this.#needs;
    const boxes = rows.flatMap(row => row.boxes.filter(({ label }) => label.trim()).map(box => ({ row, box })));
    const before = this.read(classId, id);
    const had = before?.rows ?? [];
    const place = before ? {} : { position: this.#nextPlace(classId) };
    const edits = editsTo(
      changes,
      classId,
      [
        { thing: 'rubric', id, fields: { ...fields, ...place, comments: comments.filter(text => text.trim()) } },
        ...rows.map(({ id: row, origin, boxes: _boxes, ...puts }, position) => ({
          thing: 'criterion' as const,
          id: row,
          fields: {
            rubric: id,
            copyOf: origin === row ? null : origin,
            ...puts,
            position,
            comments: puts.comments.filter(isWritten),
          },
        })),
        ...boxes.map(({ row, box: { id: box, origin, level, label } }, position) => ({
          thing: 'checkbox' as const,
          id: box,
          fields: { criterion: row.id, copyOf: origin === box ? null : origin, level, label, position },
        })),
      ],
      had.flatMap(row => [
        { thing: 'criterion' as const, id: row.id },
        ...row.boxes.map(box => ({ thing: 'checkbox' as const, id: box.id })),
      ]),
    );
    return changes.add(classId, edits);
  }

  copy(rubric: Rubric, name: string, to: 'this class' | 'another class'): Rubric {
    const again = <T extends { readonly id: string; readonly origin: string }>(one: T): T => {
      const id = this.#needs.newId();
      return { ...one, id, origin: to === 'this class' ? one.origin : id };
    };
    const rows = rubric.rows.map(row => ({ ...again(row), boxes: row.boxes.map(again) }));
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- a new id, for a rubric
    return { ...rubric, id: this.#needs.newId() as RubricId, name, copyGroup: null, rows };
  }

  newRow(): RubricRow {
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- a new id, for a row
    const id = this.#needs.newId() as CriterionId;
    const blank = { name: '', words: {}, points: null, weight: 1, competencies: [], comments: [], isEach: false };
    return { ...blank, id, origin: id, boxes: [] };
  }

  newBox(level: number): Box {
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- a new id, for a box
    const id = this.#needs.newId() as CheckboxId;
    return { id, origin: id, level, label: '' };
  }

  remove = (classId: ClassId, id: RubricId): string => this.#needs.things.remove(classId, 'rubric', id);
  putBack = (classId: ClassId, id: RubricId): string => this.#needs.things.putBack(classId, 'rubric', id);

  isNeeded(classId: ClassId, id: RubricId): boolean {
    const { things } = this.#needs;
    const rows = [...things.list(classId, 'criterion'), ...things.deleted(classId, 'criterion')];
    const own = new Set(rows.flatMap(row => (row.rubric === id ? [row.id] : [])));
    return (
      things.deleted(classId, 'assessment').some(({ rubric }) => rubric === id) ||
      rows.some(({ rubric, copyOf }) => rubric !== id && copyOf !== null && own.has(copyOf))
    );
  }

  deleteForGood(classId: ClassId, id: RubricId): string | null {
    const { changes, things } = this.#needs;
    const isThere = things.deleted(classId, 'rubric').some(each => each.id === id);
    return isThere && !this.isNeeded(classId, id)
      ? changes.add(classId, editsOf('rubric', id, { forever: true }))
      : null;
  }

  #nextPlace(classId: ClassId): number {
    return Math.max(-1, ...this.#needs.things.list(classId, 'rubric').map(({ position }) => position)) + 1;
  }

  #whole(classId: ClassId, { position: _place, ...rubric }: Thing<'rubric'>): Rubric {
    const { things } = this.#needs;
    const boxes = things.list(classId, 'checkbox');
    const rows = things.list(classId, 'criterion').filter(row => row.rubric === rubric.id);
    return {
      ...rubric,
      rows: rows.map(({ rubric: _rubric, copyOf, position: _position, ...row }) => ({
        ...row,
        origin: copyOf ?? row.id,
        boxes: boxes
          .filter(({ criterion }) => criterion === row.id)
          .map(({ id, copyOf: first, level, label }) => ({ id, origin: first ?? id, level, label })),
      })),
    };
  }
}

export const openRubrics = (needs: Needs): Rubrics => new OpenRubrics(needs);
