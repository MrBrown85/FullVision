// What Undo puts back of a press on marks, when other things have happened since
// (docs/decisions/2026-12-29-undo-after-something-changed.md). Where withdrawing the press leaves each mark as it should be
// now, it is withdrawn, and a newer mark from another device stays. Otherwise the marks are given, as any others are.
import { isAlike, isSame, markKey, partKey } from './change.ts';
import type { Edit, Json, MarkEdit, MarkState } from './change.ts';
import type { Changes } from './changes.ts';
import { GroupPress, isApartOn, isShared, rowIn } from './group.ts';
import type { AssessmentId, ClassId, StudentId } from './ids.ts';
import { isWithheld } from './limits.ts';
import { Press } from './press.ts';
import type { Cell, Work } from './work.ts';

export interface BackNeeds {
  readonly changes: Changes;
  readonly workOf: (classId: ClassId, work: AssessmentId) => Work | null;
  readonly isOnRoster: (classId: ClassId, student: StudentId) => boolean;
  /** Students see a grade only once it is returned. */
  readonly holdsGrades: (classId: ClassId) => boolean;
}

/** The changes one press made, and the one mark it was for. Null: it was for many. */
interface Made {
  readonly classId: ClassId;
  readonly ids: readonly string[];
  readonly cell: Cell | null;
}

/** The way back from one press. */
export interface Back {
  stands(): boolean;
  /** Takes it back, and answers with the changes that did. */
  turn(): readonly string[];
}

/** One part, as it was before the press and as that left it. */
interface Did {
  readonly was: Json;
  readonly left: MarkEdit;
}

const isMark = (edit: Edit): edit is MarkEdit => !('thing' in edit);
const putAt = (mark: MarkState, held: MarkEdit): Json => mark.parts[partKey(held)]?.put ?? null;

class MarksBack implements Back {
  readonly #needs: BackNeeds;
  readonly #made: Made;
  readonly #did: readonly Did[];
  /** Everyone's marks on the work it touched, as it left them. */
  readonly #left: ReadonlyMap<string, MarkState>;

  constructor(needs: BackNeeds, made: Made, did: readonly Did[]) {
    this.#needs = needs;
    this.#made = made;
    this.#did = did;
    const cells = did.flatMap(({ left }) => [left, ...this.#mates(left)]);
    this.#left = new Map(cells.map(cell => [markKey(cell), this.#now(cell)]));
  }

  stands(): boolean {
    const { cell } = this.#made;
    const theirs = this.#did.filter(did => !this.#isKept(did));
    if (!cell) return theirs.some(this.#isAsLeft);
    if (!this.#workOf(cell) || !this.#needs.isOnRoster(this.#made.classId, cell.student)) return false;
    if (this.#did.some(({ left }) => this.#isGivenSince(left))) return false;
    const own = theirs.filter(({ left }) => left.student === cell.student && left.part !== 'wrote');
    return theirs.some(this.#isAsLeft) && own.every(this.#isAsLeft);
  }

  turn(): readonly string[] {
    const { changes } = this.#needs;
    const { classId, ids } = this.#made;
    const [withdrawn, goal] = [this.#withdrawn(), this.#goal()];
    const cells = [...this.#left.keys()].map(key => ({ key, ...this.#cellAt(key) }));
    const isPlain = cells.every(cell =>
      isAlike(Object.values(withdrawn.read(cell).parts), Object.values(goal.read(cell).parts)),
    );
    if (isPlain && !changes.isWrittenOver(ids)) return [...ids].reverse().flatMap(id => changes.undo(id) ?? []);
    const edits = cells.flatMap(({ student, work }) => {
      const [now, then] = [this.#now({ student, work }).parts, goal.read({ student, work }).parts];
      return Object.values({ ...now, ...then })
        .map(held => ({ ...held, put: then[partKey(held)]?.put ?? null, student, work }))
        .filter(edit => !isSame(now[partKey(edit)]?.put, edit.put));
    });
    return edits.length ? [changes.add(classId, edits)] : [];
  }

  /** The marks with the press withdrawn, as the server would leave them. */
  #withdrawn(): Press {
    const press = this.#press();
    for (const { left, was } of this.#did.filter(this.#isAsLeft)) press.put({ ...left, put: was });
    return press;
  }

  /** The marks as they should be. */
  #goal(): Press {
    const press = this.#press();
    const back = this.#did.filter(did => this.#isAsLeft(did) && !this.#isKept(did));
    const freed = back.filter(did => this.#isFreed(did)).map(({ left }) => left);
    const isTheirs = ({ left }: Did): boolean =>
      isShared(left) && freed.some(({ student, work }) => student === left.student && work === left.work);
    for (const did of back) {
      // The group's grade that Missing took off comes from the group.
      if (isTheirs(did) && this.#mates(did.left).length) continue;
      press.put({ ...did.left, put: did.was });
      for (const student of this.#joined(did)) press.put({ ...did.left, put: did.was, student });
    }
    for (const cell of freed) this.#group(press, cell)?.comeBack(back.some(did => isTheirs(did) && isOf(did, cell)));
    return press;
  }

  #press = (): Press => new Press(key => this.#needs.changes.read(this.#made.classId, key));
  #now = (cell: Cell): MarkState => this.#needs.changes.read(this.#made.classId, markKey(cell));
  #before = (cell: Cell): MarkState => this.#left.get(markKey(cell)) ?? this.#now(cell);
  #workOf = ({ work }: Cell): Work | null => this.#needs.workOf(this.#made.classId, work);
  #isAsLeft = ({ left }: Did): boolean => isSame(putAt(this.#now(left), left), left.put);

  #cellAt(key: string): Cell {
    const [student = '', work = ''] = key.split('/');
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- markKey put them there
    return { student, work } as Cell;
  }

  #group(press: Press, cell: Cell): GroupPress | null {
    const { classId } = this.#made;
    const work = this.#workOf(cell);
    return work && new GroupPress(press, work, cell, student => this.#needs.isOnRoster(classId, student));
  }

  /** The others in the student's group. */
  #mates(cell: Cell): readonly Cell[] {
    const members = this.#workOf(cell)?.groups.find(group => group.includes(cell.student)) ?? [];
    return members
      .filter(student => student !== cell.student && this.#needs.isOnRoster(this.#made.classId, student))
      .map(student => ({ student, work: cell.work }));
  }

  #isApart(mark: MarkState, held: MarkEdit): boolean {
    const work = this.#workOf(held);
    return isApartOn(mark, work ? rowIn(work, held) : '');
  }

  /** The student is graded separately since, and keeps the grade they had (Colin, Dec 29, 2026). */
  #isKept = ({ left }: Did): boolean =>
    (isShared(left) || left.part === 'wrote') &&
    !this.#isApart(this.#before(left), left) &&
    this.#isApart(this.#now(left), left);

  /** Undone, this takes Missing or Excused off. */
  #isFreed = ({ left, was }: Did): boolean =>
    left.part === 'status' && isWithheld(this.#now(left)) && was !== 'missing' && was !== 'excused';

  /** Those who had no part in the group's grade, and have it since. */
  #joined({ left }: Did): readonly StudentId[] {
    if (!isShared(left)) return [];
    const shares = (mark: MarkState): boolean => !isWithheld(mark) && !this.#isApart(mark, left);
    return this.#mates(left)
      .filter(mate => !shares(this.#before(mate)) && shares(this.#now(mate)))
      .filter(mate => isSame(putAt(this.#now(mate), left), left.put))
      .map(({ student }) => student);
  }

  #isGivenSince(cell: Cell): boolean {
    const { given } = this.#now(cell).returned;
    if (!given || !this.#needs.holdsGrades(this.#made.classId)) return false;
    return !isAlike(given, this.#before(cell).returned.given ?? []);
  }
}

const isOf = ({ left }: Did, { student, work }: Cell): boolean => left.student === student && left.work === work;

/** The way back from what these changes, of one press, did. Asked for as the press ends: it goes by what is there then. */
export function backFrom(needs: BackNeeds, made: Made): Back {
  const { changes } = needs;
  const did = new Map<string, Did>();
  for (const { edit, was } of changes.did(made.ids)) {
    if (!isMark(edit))
      return {
        stands: () => changes.stands(made.ids.at(-1) ?? ''),
        turn: () => [...made.ids].reverse().flatMap(id => changes.undo(id) ?? []),
      };
    const key = `${markKey(edit)}/${partKey(edit)}`;
    did.set(key, { was: did.has(key) ? (did.get(key)?.was ?? null) : was, left: edit });
  }
  return new MarksBack(needs, made, [...did.values()]);
}
