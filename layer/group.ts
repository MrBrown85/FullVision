// Pair and group work is graded once: what is given to one member reaches everyone still graded with the group
// (docs/decisions/2026-12-02-group-rows-and-student-rows.md). Each member keeps a mark of their own, so a grade reads
// like anyone's. Their own are a status, the Note for the Report and the line for one student.
import {
  asGroups,
  hasJoined,
  isAlone,
  isNotedGroups,
  isWords,
  lineLeft,
  noteApart,
  noteGroups,
  rowsApart,
  saying,
  wordsAlone,
  wordsIn,
  wordsOn,
} from './alone.ts';
import type { Words } from './alone.ts';
import { isAlike, isSame, partKey } from './change.ts';
import type { Held, MarkEdit, MarkState } from './change.ts';
import { scoreIn } from './grades/marked.ts';
import type { StudentId } from './ids.ts';
import { isWithheld } from './limits.ts';
import type { Whose } from './limits.ts';
import type { Press } from './press.ts';
import type { Cell, Work } from './work.ts';

/** What makes two members' grades the same. */
const GRADE = new Set(['score', 'level', 'line', 'beyond', 'comment']);
const SCORES = new Set(['score', 'level', 'line', 'beyond']);
export const isShared = ({ part }: Held): boolean => GRADE.has(part) || part === 'tick';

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
  give(edit: MarkEdit, whose?: Whose): void {
    this.#noted(() => this.#give(edit, whose));
  }

  #give(edit: MarkEdit, whose?: Whose): void {
    this.#settle();
    const isForAll = isShared(edit) && whose !== 'student' && !this.#ownRows().has(this.#rowOf(edit));
    if (isForAll && this.#isWaiting()) {
      // Emptying what is empty takes nothing off the others.
      if (!edit.put || (isWords(edit) && wordsIn(edit.put) === null)) return;
      this.#join();
    }
    const was = this.#read();
    if (edit.part === 'status') {
      this.#press.put(edit);
      return this.#afterStatus(isWithheld(was));
    }
    if (isWords(edit) && this.#worksAlone()) return this.#say(edit.student, edit, wordsAlone(was.parts, edit));
    const isOut = isWithheld(was) && edit.part === 'comment' && this.#isLinked();
    if (isWords(edit) && (whose === 'student' || (isOut && !whose)))
      return this.#say(edit.student, edit, { own: wordsIn(edit.put) });
    if (isOut) return this.#giveWhileOut(edit);
    const row = this.#rowOf(edit);
    const isGroups = isShared(edit) && this.#isLinked();
    this.#putOn(edit.student, edit, isGroups && !this.#ownRows().has(row));
    if (!isGroups || isWithheld(was)) return;
    for (const peer of this.#receivers()) {
      const apart = this.#apartFrom(peer);
      if (apart.has(row)) continue;
      if (this.#hasOwn(peer, was, apart)) this.#edit(peer, { part: 'separate', put: true });
      else {
        this.#putOn(peer, edit);
        this.#bring(this.#read(), peer, apart);
      }
    }
  }

  /** What one is to a group as it is saved. `mates`: those who were together before, or everyone, where nobody was. */
  comesTo(mates: readonly StudentId[], isNewGroup: boolean): 'own' | 'new' | null {
    if (!this.#isLinked()) return null;
    const graded = this.#peers().filter(peer => mates.includes(peer) && this.#hasGrade(peer));
    // What only one of them has can be from before they were a group.
    if (!this.#hasGrade(this.#cell.student)) return isNewGroup && graded.length < 2 ? null : 'new';
    // Who is out can have a grade the group no longer has.
    const now = graded.filter(peer => !isWithheld(this.#read(peer)));
    const isSame = (now.length ? now : graded).every(peer => this.#isAsMine(peer, this.#read()));
    return isSame && (isNewGroup || graded.length) ? null : 'own';
  }

  /** One who joined the group and has none of its grade yet. */
  #isWaiting = (student: StudentId = this.#cell.student): boolean =>
    hasJoined(this.#read(student)) && !isWithheld(this.#read(student)) && !this.#hasGrade(student);

  /** A mark on one who is waiting is the whole group's, so they take what the group has first: then it goes to everyone, and
      sets nobody apart. COLIN'S REVIEW: only this says so. */
  #join(): void {
    const from = this.#isLinked() && this.#source();
    if (!from) return;
    this.#bring(this.#read(from), this.#cell.student, this.#apartFrom(from));
    // The rows they are on their own for there come from someone who is with the group on them.
    for (const row of this.#ownRows(from)) {
      const other = this.#receivers().find(peer => this.#hasGrade(peer) && !this.#ownRows(peer).has(row));
      if (other) this.#bring(this.#read(other), this.#cell.student, this.#apartFrom(other), row);
    }
  }

  /** Clears the student's grade, and that of everyone who shares it. Nobody is moved to Graded Separately by it. */
  clear(part: 'cleared' | 'cleared_all'): void {
    this.#noted(() => this.#clear(part));
  }

  #clear(part: 'cleared' | 'cleared_all'): void {
    this.#settle();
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
      for (const held of this.#shared(this.#read(peer), apart)) {
        const goes =
          SCORES.has(held.part) || held.part === 'tick' || (part === 'cleared_all' && held.part === 'comment');
        if (goes) this.#putOn(peer, { ...held, put: null });
      }
    }
  }

  /** Grade Separately: the whole work, or one row. The student keeps what they have, and it is noted which words of it were
      the group's, for when they go back. */
  leave(row: Omit<Held, 'part' | 'put'>): void {
    this.#noted(() => this.#leave(row));
  }

  #leave(row: Omit<Held, 'part' | 'put'>): void {
    const { student } = this.#cell;
    const isIn = this.#isLinked();
    const words = this.#wordsOf(row.criterion ?? row.competency);
    this.#edit(student, { ...row, part: 'separate', put: true });
    if (!isIn) return;
    for (const held of words) {
      const mark = this.#read();
      const now = wordsOn(mark.parts, partKey(held));
      for (const each of saying(mark, held, now, true)) this.#edit(student, each);
    }
  }

  /** Back to Group Grade: the whole work, or one row. Where the group has no grade yet, the student has none either: one of
      their own left there would set them apart again at the group's next level. A line that was theirs in the group stays
      while it stands in their comment, and what else they were told on their own goes. */
  rejoin(row: Omit<Held, 'part' | 'put'>): void {
    this.#noted(() => this.#rejoin(row));
  }

  #rejoin(row: Omit<Held, 'part' | 'put'>): void {
    const { student } = this.#cell;
    this.#edit(student, { ...row, part: 'separate', put: null });
    if (!this.#isLinked()) return;
    const only = row.criterion ?? row.competency;
    const from = isWithheld(this.#read()) ? undefined : this.#groupsFor(only);
    // Nobody to take the group's from: what was written for them stays theirs, and is no one else's once they are back.
    if (!from) return this.#keepWords(only);
    for (const held of this.#wordsOf(only)) {
      const own = lineLeft(this.#read().parts, partKey(held));
      this.#say(student, held, { groups: null, own });
    }
    this.#bring(this.#read(from), student, this.#apartFrom(from), only);
  }

  /** After Undo of Missing or Excused: the group's grade as it is now, where theirs was the group's (`hadIt`) or they had none. */
  comeBack(hadIt: boolean): void {
    this.#noted(() => this.#comeBack(hadIt));
  }

  #comeBack(hadIt: boolean): void {
    if (!this.#isLinked() || (!hadIt && this.#hasGrade(this.#cell.student))) return;
    const from = this.#source();
    if (from) this.#bring(this.#read(from), this.#cell.student, this.#apartFrom(from));
  }

  /** In a group students made: notes first which words are one member's own, so none of them pass to another, and after the
      press which are the group's though not all of it has them. */
  #noted(act: () => void): void {
    const note = (noteOf: typeof noteApart): void => {
      for (const student of this.#members.filter(each => this.#work.byStudents?.includes(each))) {
        const held = noteOf(this.#work, student, this.#read);
        if (held) this.#press.note({ ...this.#cell, ...held, student });
      }
    };
    note(noteApart);
    act();
    note(noteGroups);
  }

  /** In no group now, where one can come without the teacher saving it. */
  #worksAlone = (): boolean =>
    this.#work.mayGroup === true && this.#members.length < 2 && !rowsApart(this.#read()).includes('');

  #read = (student: StudentId = this.#cell.student): MarkState => this.#press.read({ ...this.#cell, student });

  #edit(student: StudentId, held: Held): void {
    this.#press.put({ ...held, student, work: this.#cell.work });
  }

  /** Changes one side of what is written there, and leaves the other. */
  #say(student: StudentId, at: Held, words: Partial<Words>): void {
    this.#press.say({ ...this.#cell, student }, at, words);
  }

  /** Whoever has a line of their own takes the group's words again from the rest, who agree on them: another device, or an
      app that knows only one text, can have changed one without the other. */
  #settle(): void {
    if (!this.#isLinked()) return;
    const here = [this.#cell.student, ...this.#peers()].filter(member => !isWithheld(this.#read(member)));
    for (const student of here.filter(member => !this.#isWaiting(member))) {
      const { parts } = this.#read(student);
      for (const held of Object.values(parts).filter(each => isAlone(parts, partKey(each)))) {
        const [key, row] = [partKey(held), this.#rowOf(held)];
        const isIn = (member: StudentId): boolean => !this.#ownRows(member).has(row);
        const [groups = null, ...more] = here
          .filter(member => isIn(member) && !isAlone(this.#read(member).parts, key))
          .map(member => wordsOn(this.#read(member).parts, key).groups);
        if (isIn(student) && groups !== null && more.every(each => each === groups))
          this.#say(student, held, { groups });
      }
    }
  }

  #groupsFor = (only: string | undefined): StudentId | undefined =>
    only ? this.#receivers().find(peer => !this.#apartFrom(peer).has(only)) : (this.#source() ?? this.#receivers()[0]);

  /** What is written for the student on this row, or on all that the group shares. */
  #wordsOf = (only: string | undefined): readonly Held[] =>
    Object.values(this.#read().parts).filter(held => {
      const row = this.#rowOf(held);
      return isWords(held) && (only ? row === only : !this.#ownRows().has(row));
    });

  #keepWords(only: string | undefined): void {
    const { student } = this.#cell;
    for (const held of this.#wordsOf(only)) {
      const key = partKey(held);
      const { parts } = this.#read();
      const { groups, own } = wordsOn(parts, key);
      const isGroups =
        isNotedGroups(parts, key) || this.#peers().some(peer => wordsOn(this.#read(peer).parts, key).groups === groups);
      this.#say(student, held, own !== null || isGroups ? {} : { groups: null, own: groups });
    }
  }

  /** The group's comment while nobody in it is there to take it: it is on whoever keeps the group's grade until then. */
  #giveWhileOut(edit: MarkEdit): void {
    for (const peer of this.#peers().filter(this.#hasGrade)) this.#putOn(peer, edit);
    this.#putOn(edit.student, edit);
  }

  /** The group's words go beside the student's own. */
  #putOn(student: StudentId, held: Held, isGroups = true): void {
    if (isGroups) this.#press.share({ ...this.#cell, student }, held);
    else this.#edit(student, held);
  }

  #rowOf = (held: Held): string => rowIn(this.#work, held);

  #isLinked = (student: StudentId = this.#cell.student): boolean =>
    this.#members.includes(student) && !rowsApart(this.#read(student)).includes('');

  /** The others still graded with the group. */
  #peers = (): readonly StudentId[] =>
    this.#members.filter(member => member !== this.#cell.student && this.#isLinked(member));

  #receivers = (): readonly StudentId[] => this.#peers().filter(peer => !isWithheld(this.#read(peer)));

  /** The rows that are the student's own. */
  #ownRows = (student: StudentId = this.#cell.student): ReadonlySet<string> =>
    new Set([...this.#work.eachStudent, ...rowsApart(this.#read(student))]);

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
  #shared = (mark: MarkState, apart: ReadonlySet<string>): readonly Held[] =>
    Object.values(asGroups(mark).parts).filter(
      held => isShared(held) && this.#isShown(held) && !apart.has(this.#rowOf(held)),
    );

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
    const now = this.#shared(this.#read(to), apart).filter(isMeant);
    for (const held of theirs) {
      const has = now.find(each => partKey(each) === partKey(held));
      if (!isSame(has?.put, held.put)) this.#putOn(to, held);
    }
    for (const held of now) {
      if (!theirs.some(each => partKey(each) === partKey(held))) this.#putOn(to, { ...held, put: null });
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
      for (const held of this.#shared(mine, this.#apartFrom(same))) this.#putOn(student, { ...held, put: null });
    } else if (holders.length && this.#gradeOf(mine, new Set(this.#work.eachStudent)).length) {
      this.#edit(student, { part: 'separate', put: true });
    }
  }
}
