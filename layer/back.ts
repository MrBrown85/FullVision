// What Undo puts back of a press on marks, when other things have happened since
// (docs/decisions/2026-12-29-undo-after-something-changed.md). Where withdrawing the press leaves each mark as it should be
// now, it is withdrawn, and a newer mark from another device stays. Otherwise the marks are given, as any others are.
import { isWords, notesBack, toldApart, wordKeys, wordsOn } from './alone.ts';
import type { Words } from './alone.ts';
import { isAlike, isSame, markKey, partKey } from './change.ts';
import type { Edit, Json, MarkEdit, MarkState } from './change.ts';
import type { Changes } from './changes.ts';
import { GroupPress, isApartOn } from './group.ts';
import { isShared, rowIn } from './group-grade.ts';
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
interface Put {
  readonly was: Json;
  readonly left: MarkEdit;
}
/** The same, with whose words they were and are, where it changed some: the group's, the student's own, or both. */
interface Did extends Put {
  /** What was there was the group's, and so was what the press left: only with both does it go back to anyone else. */
  readonly wasGroups: boolean;
  readonly isGroups: boolean;
  readonly words?: { readonly was: Words; readonly left: Words; readonly moved: readonly (keyof Words)[] };
}

const isMark = (edit: Edit): edit is MarkEdit => !('thing' in edit);
const putAt = (mark: MarkState, held: MarkEdit): Json => mark.parts[partKey(held)]?.put ?? null;

class MarksBack implements Back {
  readonly #needs: BackNeeds;
  readonly #made: Made;
  readonly #did: readonly Did[];
  /** Part by part, as the server has it: a text and the note on it are two. */
  readonly #puts: readonly Put[];
  /** Everyone's marks on the work it touched, as it left them. */
  readonly #left: ReadonlyMap<string, MarkState>;
  /** The marks it changed, as they were before, and which of the words there were the group's. */
  readonly #then = new Map<string, { readonly mark: MarkState; readonly groups: readonly string[] }>();

  constructor(needs: BackNeeds, made: Made, puts: readonly Put[]) {
    this.#needs = needs;
    this.#made = made;
    this.#puts = puts;
    const cells = puts.flatMap(({ left }) => [left, ...this.#mates(left)]);
    this.#left = new Map(cells.map(cell => [markKey(cell), this.#now(cell)]));
    this.#did = [...this.#left.keys()].flatMap(key => this.#didTo(this.#cellAt(key)));
  }

  /** What the press did to one mark: the comments last, by whose words they are. */
  #didTo(cell: Cell): readonly Did[] {
    const now = this.#now(cell);
    const mine = this.#puts.filter(({ left }) => markKey(left) === markKey(cell));
    const work = this.#workOf(cell);
    const before = this.#press();
    for (const { left, was } of this.#puts) before.put({ ...left, put: was });
    const read = (student: StudentId): MarkState => before.read({ ...cell, student });
    const then = work ? toldApart(work, cell.student, read) : before.read(cell);
    const groups = wordKeys(then, now).filter(key => this.#isInOn(then, cell, rowOf(key)));
    if (mine.length) this.#then.set(markKey(cell), { mark: then, groups });
    const others = mine.filter(({ left }) => !isWords(left) && left.part !== 'wrote');
    const all = [...others, ...this.#wordsDid(cell, then, now)];
    return all.map(each => {
      const wasGroups = this.#isIn(then, each.left);
      return { ...each, wasGroups, isGroups: wasGroups && this.#isIn(now, each.left) };
    });
  }

  #wordsDid(cell: Cell, then: MarkState, now: MarkState): readonly Omit<Did, 'wasGroups' | 'isGroups'>[] {
    const texts = new Map([...Object.entries(then.parts), ...Object.entries(now.parts)]);
    return [...texts].flatMap(([key, held]) => {
      if (!isWords(held)) return [];
      const [was, left] = [wordsOn(then.parts, key), wordsOn(now.parts, key)];
      const moved = (['groups', 'own'] as const).filter(side => was[side] !== left[side]);
      const edit = { ...held, ...cell };
      return moved.length ? [{ was: null, left: edit, words: { was, left, moved } }] : [];
    });
  }

  stands(): boolean {
    const { cell } = this.#made;
    const theirs = this.#did.filter(did => !this.#isKept(did));
    if (!cell) return theirs.some(this.#isAsLeft);
    if (!this.#workOf(cell) || !this.#needs.isOnRoster(this.#made.classId, cell.student)) return false;
    if (this.#did.some(({ left }) => this.#isGivenSince(left))) return false;
    const own = theirs.filter(({ left }) => left.student === cell.student);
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
    for (const { left, was } of this.#puts)
      if (isSame(putAt(this.#now(left), left), left.put)) press.put({ ...left, put: was });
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
      this.#putBack(press, did, did.left.student);
      for (const student of this.#joined(did)) this.#putBack(press, did, student);
    }
    for (const cell of freed) {
      const isGroups = back.some(did => isTheirs(did) && isOf(did, cell));
      this.#group(press, cell)?.comeBack((isGroups && this.#then.get(markKey(cell))?.mark) || null);
    }
    if (back.length) this.#noteBack(press);
    return press;
  }

  /** Whose the words are, where they are as they were. */
  #noteBack(press: Press): void {
    for (const [at, { mark: then, groups }] of this.#then) {
      const cell = this.#cellAt(at);
      const [goal, now, left] = [press.read(cell), this.#now(cell), this.#before(cell)];
      const keys = wordKeys(goal, then).filter(key => this.#isInOn(goal, cell, rowOf(key)) === groups.includes(key));
      for (const held of notesBack(goal, { was: then, left, now }, keys)) press.put({ ...held, ...cell });
    }
  }

  /** As it was. Of a comment only what the press changed: the group's words, or the student's own. What was written while
      they were on their own is their own, though they are with a group since. */
  #putBack(press: Press, { left, was, words, wasGroups }: Did, student: StudentId): void {
    const at = { student, work: left.work };
    if (student !== left.student) return press.share(at, { ...left, put: words ? words.was.groups : was });
    if (!words) return press.put({ ...left, put: was });
    if (!wasGroups && words.moved.includes('groups') && this.#isIn(press.read(at), left))
      return press.say(at, left, { groups: null, own: words.was.groups ?? words.was.own });
    press.say(at, left, Object.fromEntries(words.moved.map(side => [side, words.was[side]])));
  }

  #press = (): Press => new Press(key => this.#needs.changes.read(this.#made.classId, key));
  #now = (cell: Cell): MarkState => this.#needs.changes.read(this.#made.classId, markKey(cell));
  #before = (cell: Cell): MarkState => this.#left.get(markKey(cell)) ?? this.#now(cell);
  #workOf = ({ work }: Cell): Work | null => this.#needs.workOf(this.#made.classId, work);
  #isAsLeft = ({ left, words }: Did): boolean => this.#isOn(this.#now(left), left, words);

  /** Whether a mark has what the press left. */
  #isOn(mark: MarkState, left: MarkEdit, words: Did['words'], sides = words?.moved): boolean {
    if (!words || !sides) return isSame(putAt(mark, left), left.put);
    const now = wordsOn(mark.parts, partKey(left));
    return sides.every(side => now[side] === words.left[side]);
  }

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

  /** Whether this part is the group's on this student's mark, as the work is set up now. */
  #isIn(mark: MarkState, held: MarkEdit): boolean {
    const work = this.#workOf(held);
    return work !== null && isShared(held) && this.#isInOn(mark, held, rowIn(work, held));
  }

  #isInOn(mark: MarkState, cell: Cell, row: string): boolean {
    const work = this.#workOf(cell);
    if (!work?.groups.some(group => group.includes(cell.student))) return false;
    return !work.eachStudent.includes(row) && !isApartOn(mark, row);
  }

  /** The student is graded separately since, and keeps the grade they had (Colin, Dec 29, 2026). */
  #isKept = ({ left }: Did): boolean =>
    isShared(left) && !this.#isApart(this.#before(left), left) && this.#isApart(this.#now(left), left);

  /** Undone, this takes Missing or Excused off. */
  #isFreed = ({ left, was }: Did): boolean =>
    left.part === 'status' && isWithheld(this.#now(left)) && was !== 'missing' && was !== 'excused';

  /** Those who had no part in the group's grade, and have it since. */
  #joined({ left, words, isGroups }: Did): readonly StudentId[] {
    if (!isGroups || !this.#isIn(this.#now(left), left) || (words && !words.moved.includes('groups'))) return [];
    const shares = (mark: MarkState): boolean => !isWithheld(mark) && !this.#isApart(mark, left);
    return this.#mates(left)
      .filter(mate => !shares(this.#before(mate)) && shares(this.#now(mate)))
      .filter(mate => this.#isOn(this.#now(mate), left, words, words && ['groups']))
      .map(({ student }) => student);
  }

  #isGivenSince(cell: Cell): boolean {
    const { given } = this.#now(cell).returned;
    if (!given || !this.#needs.holdsGrades(this.#made.classId)) return false;
    return !isAlike(given, this.#before(cell).returned.given ?? []);
  }
}

/** The row that words under this key are on, or - for the whole work. */
const rowOf = (key: string): string => key.split('/')[1] || '-';
const isOf = ({ left }: Did, { student, work }: Cell): boolean => left.student === student && left.work === work;

/** The way back from what these changes, of one press, did. Asked for as the press ends: it goes by what is there then. */
export function backFrom(needs: BackNeeds, made: Made): Back {
  const { changes } = needs;
  const did = new Map<string, Put>();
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
