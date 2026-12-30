// Pair and group work is graded once: what is given to one member reaches everyone still graded with the group
// (docs/decisions/2026-12-02-group-rows-and-student-rows.md). Each member keeps a mark of their own, so a grade reads
// like anyone's. Their own are a status, the Note for the Report and the line for one student.
import {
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
import { GroupGrade, isShared, rowIn } from './group-grade.ts';
import type { StudentId } from './ids.ts';
import { isWithheld } from './limits.ts';
import type { Whose } from './limits.ts';
import type { Press } from './press.ts';
import type { Cell, Work } from './work.ts';

const SCORES = new Set(['score', 'level', 'line', 'beyond']);

/** Whether the student is on their own for a row, or for the whole work. */
export const isApartOn = (mark: MarkState, row: string): boolean =>
  rowsApart(mark).some(each => each === '' || each === row);

/** The work of one press on one piece, for the group `cell`'s student is in. */
export class GroupPress {
  readonly #press: Press;
  readonly #work: Work;
  readonly #cell: Cell;
  readonly #members: readonly StudentId[];
  readonly #grade: GroupGrade;

  constructor(press: Press, work: Work, cell: Cell, isOnRoster: (student: StudentId) => boolean) {
    this.#press = press;
    this.#work = work;
    this.#cell = cell;
    this.#members = (work.groups.find(group => group.includes(cell.student)) ?? []).filter(isOnRoster);
    this.#grade = new GroupGrade(work, this.#members, this.#read);
  }

  /** A part given to the student, and to everyone who shares it. */
  give(edit: MarkEdit, whose?: Whose): void {
    this.#noted(() => this.#give(edit, whose));
  }

  #give(edit: MarkEdit, whose?: Whose): void {
    this.#settle();
    let was = this.#read();
    const row = this.#rowOf(edit);
    const isGroupsRow = isShared(edit) && !this.#ownRows().has(row);
    if ((edit.part === 'status' || (isGroupsRow && whose !== 'student')) && this.#standsApart(edit)) {
      this.#edit(edit.student, { part: 'separate', put: true });
      return this.#putOn(edit.student, edit);
    }
    if (edit.part === 'status') {
      this.#press.put(edit);
      return this.#afterStatus(isWithheld(was));
    }
    if (isWords(edit) && this.#worksAlone()) return this.#say(edit.student, edit, wordsAlone(was.parts, edit));
    const isOut = isWithheld(was) && edit.part === 'comment' && this.#isLinked();
    if (isWords(edit) && (whose === 'student' || (isOut && !whose)))
      return this.#say(edit.student, edit, { own: wordsIn(edit.put) });
    if (isOut) return this.#giveWhileOut(edit);
    const isGroups = isShared(edit) && this.#isLinked();
    if (isGroups && isGroupsRow && !isWithheld(was)) {
      if (this.#catchUp(edit) === 'nothing to take off') return this.#putOn(edit.student, edit);
      was = this.#read();
    }
    this.#putOn(edit.student, edit, isGroups && isGroupsRow);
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

  /** A mark for a blank cell, from Set Everyone To or Set Unmarked To. It writes over nobody's: one who has come into the
      group with nothing takes the group's grade as it is, and not the mark pressed.
      TO BE CONFIRMED BY COLIN. Without `#catchUp` here it is the mark pressed, for the whole group. */
  fill(edit: MarkEdit): void {
    this.#noted(() => {
      if (isShared(edit) && !this.#ownRows().has(this.#rowOf(edit)) && !isWithheld(this.#read())) this.#catchUp(edit);
      const now = this.#read().parts[partKey(edit)];
      if (!now || !this.#grade.shows(now)) this.#give(edit);
    });
  }

  /** One who has come into the group since it was graded, and has nothing yet, takes the group's grade first: so a mark given
      on them is the group's, as on anyone in it. Emptied, it takes nothing off the others. */
  #catchUp({ put }: MarkEdit): 'ready' | 'nothing to take off' {
    const from = this.#hasGrade(this.#cell.student) ? undefined : this.#grade.holders()[0];
    if (!from) return 'ready';
    if (put === null || put === false || (typeof put === 'string' && !put.trim())) return 'nothing to take off';
    this.#bring(this.#read(from), this.#cell.student, this.#apartFrom(from));
    return 'ready';
  }

  /** Whether this press is on one with a grade of their own that isn't the group's: it is theirs, and they are the one graded
      separately. `edit`: only where that does something. */
  #standsApart(edit?: Held): boolean {
    const { student } = this.#cell;
    const isNew = !edit || !isSame(this.#read().parts[partKey(edit)]?.put ?? null, edit.put);
    return isNew && this.#grade.isOwn(student);
  }

  /** Clears the student's grade, and that of everyone who shares it. Only a student with a grade that isn't the group's is
      moved to Graded Separately by it. */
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
    if (this.#standsApart()) this.#edit(student, { part: 'separate', put: true });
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
    const from = isWithheld(this.#read()) ? null : this.#groupsFor(only);
    // Nobody to take the group's from: what was written for them stays theirs, and is no one else's once they are back.
    if (!from) return this.#keepWords(only);
    for (const held of this.#wordsOf(only)) {
      const own = lineLeft(this.#read().parts, partKey(held));
      this.#say(student, held, { groups: null, own });
    }
    if (from === 'nothing') this.#bring({ ...this.#read(), parts: {} }, student, this.#ownRows(), only);
    else this.#bring(this.#read(from), student, this.#apartFrom(from), only);
  }

  /** After Undo of Missing or Excused: the group's grade as it is now, where theirs was the group's (`had`: the mark it was on)
      or they had none. */
  comeBack(had: MarkState | null): void {
    this.#noted(() => this.#comeBack(had));
  }

  #comeBack(had: MarkState | null): void {
    if (!this.#isLinked() || (!had && this.#hasGrade(this.#cell.student))) return;
    const from = this.#source() ?? (had && this.#receivers().find(peer => this.#isAsMine(peer, had)));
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
    for (const student of here) {
      const { parts } = this.#read(student);
      // One who has just come in, or has a grade of their own, has none of the group's words to put right.
      if (!here.some(peer => peer !== student && this.#grade.isScoredSame(student, peer))) continue;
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

  /** The mark a student takes the group's grade from, back in it: an empty one where nobody plainly has it. Null: nobody is
      there to take it from. */
  #groupsFor(only: string | undefined): StudentId | 'nothing' | null {
    if (!only) return this.#source() ?? (this.#receivers().length ? 'nothing' : null);
    const on = this.#receivers().filter(peer => !this.#apartFrom(peer).has(only));
    const holders = this.#grade.holders(this.#cell.student);
    const rowOn = (peer: StudentId): readonly Held[] =>
      this.#shared(this.#read(peer), new Set()).filter(held => this.#rowOf(held) === only);
    const [first, ...more] = holders.length ? on.filter(peer => holders.includes(peer)) : on;
    if (first && more.every(peer => isAlike(rowOn(first), rowOn(peer)))) return first;
    return on.length ? 'nothing' : null;
  }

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

  #isLinked = (student: StudentId = this.#cell.student): boolean => this.#grade.isIn(student);

  /** The others still graded with the group. */
  #peers = (): readonly StudentId[] =>
    this.#members.filter(member => member !== this.#cell.student && this.#isLinked(member));

  #receivers = (): readonly StudentId[] => this.#peers().filter(peer => !isWithheld(this.#read(peer)));

  #ownRows = (student: StudentId = this.#cell.student): ReadonlySet<string> => this.#grade.ownRows(student);

  /** The rows that are not the group's between the student and this member. */
  #apartFrom = (peer: StudentId): ReadonlySet<string> => this.#grade.apart(this.#cell.student, peer);

  #shared = (mark: MarkState, apart: ReadonlySet<string>): readonly Held[] => this.#grade.sharedOn(mark, apart);

  #hasGrade = (peer: StudentId): boolean => this.#grade.has(peer);

  #isAsMine = (peer: StudentId, mine: MarkState): boolean => this.#grade.isSame(this.#cell.student, peer, mine);

  /** A grade that is neither the group's before this press, nor after it, nor nothing. It is never written over. */
  #hasOwn(peer: StudentId, was: MarkState, apart: ReadonlySet<string>): boolean {
    if (!this.#grade.gradeOn(this.#read(peer), apart).length) return false;
    return !this.#isAsMine(peer, was) && !this.#isAsMine(peer, this.#read());
  }

  /** Who the student's group grade is taken from: a member who has it, else, for a student with none on the group's rows,
      one who is Missing or Excused and was the last to hold it. Nobody, where the others' grades differ and none is plainly
      the group's: one of them is a student's own. */
  #source(): StudentId | undefined {
    const [here, student] = [this.#receivers(), this.#cell.student];
    const holder = this.#grade.holders(student).find(peer => here.includes(peer));
    const [first, ...more] = here.filter(this.#hasGrade);
    if (holder || first)
      return holder ?? (more.every(peer => this.#grade.isSame(first ?? peer, peer)) ? first : undefined);
    if (this.#grade.gradeOn(this.#read(), this.#apartFrom(student)).length) return undefined;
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
    } else if (holders.length && this.#grade.gradeOn(mine, new Set(this.#work.eachStudent)).length) {
      this.#edit(student, { part: 'separate', put: true });
    }
  }
}
