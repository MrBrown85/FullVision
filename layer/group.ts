// Pair and group work is graded once: what is given to one member reaches everyone still graded with the group
// (docs/decisions/2026-12-02-group-rows-and-student-rows.md). Each member keeps a mark of their own, so a grade reads
// like anyone's. Their own are a status, the Note for the Report and the line for one student.
import { groupsUnder, isAlone, noted, unnoted } from './alone.ts';
import { isAlike, isSame, partKey } from './change.ts';
import type { Held, MarkEdit, MarkState } from './change.ts';
import { scoreIn } from './grades/marked.ts';
import type { StudentId } from './ids.ts';
import { isWithheld } from './limits.ts';
import type { Press } from './press.ts';
import type { Cell, Work } from './work.ts';

/** What makes two members' grades the same. */
const GRADE = new Set(['score', 'level', 'line', 'beyond', 'comment']);
const SCORES = new Set(['score', 'level', 'line', 'beyond']);
export const isShared = ({ part }: Held): boolean => GRADE.has(part) || part === 'tick';

/** A student's rows graded apart from the group: `separate` on the row, or the whole work for no row. */
const rowsApart = ({ parts }: MarkState): readonly string[] =>
  Object.values(parts).flatMap(held => (held.part === 'separate' ? [held.criterion ?? held.competency ?? ''] : []));

/** Whether the student is on their own for a row, or for the whole work. */
export const isApartOn = (mark: MarkState, row: string): boolean =>
  rowsApart(mark).some(each => each === '' || each === row);

/** The row a part is about, or - for the whole work. */
export const rowIn = ({ boxes }: Work, held: Held): string =>
  held.criterion ?? held.competency ?? (held.checkbox && boxes[held.checkbox]) ?? '-';

/** The work of one press on one piece, for the group `cell`'s student is in. */
export class GroupPress {
  readonly #press: Press;
  readonly #work: Work;
  readonly #cell: Cell;
  readonly #members: readonly StudentId[];

  constructor(press: Press, work: Work, cell: Cell, isOnRoster: (student: StudentId) => boolean) {
    this.#press = press;
    this.#work = work;
    this.#cell = cell;
    this.#members = (work.groups.find(group => group.includes(cell.student)) ?? []).filter(isOnRoster);
  }

  /** A part given to the student, and to everyone who shares it. */
  give(edit: MarkEdit): void {
    const was = this.#read();
    this.#press.put(edit);
    if (edit.part === 'status') return this.#afterStatus(isWithheld(was));
    if (edit.part === 'comment' && this.#isLinked() && isWithheld(was))
      return this.#edit(edit.student, noted(this.#read(), was, partKey(edit)));
    this.#unnote(edit.student, partKey(edit));
    if (!isShared(edit) || !this.#isLinked() || isWithheld(was)) return;
    const row = this.#rowOf(edit);
    for (const peer of this.#receivers()) {
      const apart = this.#apartFrom(peer);
      if (apart.has(row)) continue;
      if (this.#hasOwn(peer, was, apart)) this.#edit(peer, { part: 'separate', put: true });
      else {
        this.#press.put({ ...edit, student: peer });
        this.#unnote(peer, partKey(edit));
        this.#bring(this.#read(), peer, apart);
      }
    }
  }

  /** Clears the student's grade, and that of everyone who shares it. Nobody is moved to Graded Separately by it. */
  clear(part: 'cleared' | 'cleared_all'): void {
    const { student } = this.#cell;
    const was = this.#read();
    if (part === 'cleared_all' && isWithheld(was) && this.#source()) {
      this.#edit(student, { part: 'note', put: null });
      return this.give({ ...this.#cell, part: 'status', put: null });
    }
    const sharing = this.#isLinked() && !isWithheld(was) ? this.#receivers() : [];
    const alike = sharing.filter(peer => this.#isAsMine(peer, was));
    this.#edit(student, { part, put: true });
    // The server's Clear knows no boxes: a rubric's ticks come off with the score, one by one.
    for (const held of Object.values(was.parts)) if (held.part === 'tick') this.#edit(student, { ...held, put: null });
    for (const peer of alike) {
      const apart = this.#apartFrom(peer);
      for (const held of this.#copies(this.#read(peer), apart)) {
        const goes =
          SCORES.has(held.part) || held.part === 'tick' || (part === 'cleared_all' && held.part === 'comment');
        if (goes) this.#edit(peer, { ...held, put: null });
      }
    }
  }

  /** Back to Group Grade: the whole work, or one row. Where the group has no grade yet, the student has none either: one of
      their own left there would set them apart again at the group's next level. */
  rejoin(row: Omit<Held, 'part' | 'put'>): void {
    this.#edit(this.#cell.student, { ...row, part: 'separate', put: null });
    if (!this.#isLinked() || isWithheld(this.#read())) return;
    const only = row.criterion ?? row.competency;
    for (const held of Object.values(this.#read().parts))
      if (!only || this.#rowOf(held) === only) this.#unnote(this.#cell.student, partKey(held));
    const from = only
      ? this.#receivers().find(peer => !this.#apartFrom(peer).has(only))
      : (this.#source() ?? this.#receivers()[0]);
    if (from) this.#bring(this.#read(from), this.#cell.student, this.#apartFrom(from), only);
  }

  /** After Undo of Missing or Excused: the group's grade as it is now, where theirs was the group's (`hadIt`) or they had none. */
  comeBack(hadIt: boolean): void {
    if (!this.#isLinked() || (!hadIt && this.#hasGrade(this.#cell.student))) return;
    const from = this.#source();
    if (from) this.#bring(this.#read(from), this.#cell.student, this.#apartFrom(from));
  }

  #read = (student: StudentId = this.#cell.student): MarkState => this.#press.read({ ...this.#cell, student });

  #edit(student: StudentId, held: Held): void {
    this.#press.put({ ...held, student, work: this.#cell.work });
  }

  #unnote(student: StudentId, key: string): void {
    const held = unnoted(this.#read(student), key);
    if (held) this.#edit(student, held);
  }

  #rowOf = (held: Held): string => rowIn(this.#work, held);

  #isLinked = (student: StudentId = this.#cell.student): boolean =>
    this.#members.includes(student) && !rowsApart(this.#read(student)).includes('');

  /** The others still graded with the group. */
  #peers = (): readonly StudentId[] =>
    this.#members.filter(member => member !== this.#cell.student && this.#isLinked(member));

  #receivers = (): readonly StudentId[] => this.#peers().filter(peer => !isWithheld(this.#read(peer)));

  /** The rows that are not the group's between the student and this member. */
  #apartFrom = (peer: StudentId): ReadonlySet<string> =>
    new Set([...this.#work.eachStudent, ...rowsApart(this.#read()), ...rowsApart(this.#read(peer))]);

  /** Whether the work, as it is scored now, shows this. What it doesn't is kept for when it is scored that way again, and
      is nobody's grade until then. */
  #isShown(held: Held): boolean {
    const { scoring, rows, besides, boxes } = this.#work;
    if (held.part === 'comment') return true;
    if (held.part === 'score')
      return (scoring === 'points' || scoring === 'complete') && scoreIn({ scoring }, [held]).score !== null;
    if (held.checkbox) return held.checkbox in boxes;
    const row = held.criterion ?? held.competency;
    return row ? rows.includes(row) || besides.includes(row) : scoring === 'levels';
  }

  /** What of the group's is on this member. */
  #copies = ({ parts }: MarkState, apart: ReadonlySet<string>): readonly Held[] =>
    Object.values(parts).filter(
      held => isShared(held) && this.#isShown(held) && !apart.has(this.#rowOf(held)) && !isAlone(parts, partKey(held)),
    );

  /** The same, with the group's words that some for them alone stand over. */
  #shared = (mark: MarkState, apart: ReadonlySet<string>): readonly Held[] => [
    ...this.#copies(mark, apart),
    ...groupsUnder(mark).filter(held => this.#isShown(held) && !apart.has(this.#rowOf(held))),
  ];

  #gradeOf = (mark: MarkState, apart: ReadonlySet<string>): readonly Held[] =>
    this.#shared(mark, apart).filter(held => GRADE.has(held.part));

  #hasGrade = (peer: StudentId): boolean => this.#gradeOf(this.#read(peer), this.#apartFrom(peer)).length > 0;

  #isAsMine(peer: StudentId, mine: MarkState): boolean {
    const apart = this.#apartFrom(peer);
    return isAlike(this.#gradeOf(this.#read(peer), apart), this.#gradeOf(mine, apart));
  }

  /** A grade that is neither the group's before this press, nor after it, nor nothing. It is never written over. */
  #hasOwn(peer: StudentId, was: MarkState, apart: ReadonlySet<string>): boolean {
    if (!this.#gradeOf(this.#read(peer), apart).length) return false;
    return !this.#isAsMine(peer, was) && !this.#isAsMine(peer, this.#read());
  }

  /** Who the student's group grade is taken from: a member who has it, else, for a student with none on the group's rows,
      one who is Missing or Excused and was the last to hold it. */
  #source(): StudentId | undefined {
    const holder = this.#receivers().find(this.#hasGrade);
    if (holder || this.#gradeOf(this.#read(), this.#apartFrom(this.#cell.student)).length) return holder;
    const kept = this.#peers().filter(this.#hasGrade);
    const isScored = (peer: StudentId) =>
      this.#shared(this.#read(peer), this.#apartFrom(peer)).some(({ part }) => SCORES.has(part) || part === 'tick');
    return kept.find(isScored) ?? kept[0];
  }

  /** Makes a member's group rows the same as `from`'s, or only one row. */
  #bring(from: MarkState, to: StudentId, apart: ReadonlySet<string>, only?: string): void {
    const isMeant = (held: Held): boolean => !only || this.#rowOf(held) === only;
    const theirs = this.#shared(from, apart).filter(isMeant);
    const now = this.#copies(this.#read(to), apart).filter(isMeant);
    for (const held of theirs) {
      const [mark, key] = [this.#read(to), partKey(held)];
      // The student's own words stay, over the group's.
      if (isAlone(mark.parts, key)) {
        this.#edit(to, noted(mark, mark, key, held.put));
        continue;
      }
      const has = now.find(each => partKey(each) === partKey(held));
      if (!isSame(has?.put, held.put)) this.#edit(to, held);
    }
    for (const held of now) {
      if (!theirs.some(each => partKey(each) === partKey(held))) this.#edit(to, { ...held, put: null });
    }
  }

  /** Missing or Excused takes a member's copy of the group's grade; taking it off gives it back as it is now. */
  #afterStatus(wasWithheld: boolean): void {
    const { student } = this.#cell;
    const isNow = isWithheld(this.#read());
    if (wasWithheld === isNow || !this.#isLinked()) return;
    if (!isNow) {
      const from = this.#source();
      if (from) this.#bring(this.#read(from), student, this.#apartFrom(from));
      return;
    }
    const mine = this.#read();
    const holders = this.#receivers().filter(this.#hasGrade);
    const same = holders.find(peer => this.#isAsMine(peer, mine));
    if (same) {
      for (const held of this.#copies(mine, this.#apartFrom(same))) this.#edit(student, { ...held, put: null });
    } else if (holders.length && this.#gradeOf(mine, new Set(this.#work.eachStudent)).length) {
      this.#edit(student, { part: 'separate', put: true });
    }
  }
}
