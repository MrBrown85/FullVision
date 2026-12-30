// Whose grade is the group's. Each member keeps a mark of their own, so it is read from who has the same: a student who has
// just come in has nothing yet, or a grade of their own from before
// (docs/decisions/2026-12-29-a-mark-on-one-who-joined-a-group.md).
import { asGroups, rowsApart } from './alone.ts';
import { isAlike } from './change.ts';
import type { Held, MarkState } from './change.ts';
import { scoreIn } from './grades/marked.ts';
import type { StudentId } from './ids.ts';
import { isWithheld } from './limits.ts';
import type { Work } from './work.ts';

/** What makes two members' grades the same. */
const GRADE = new Set(['score', 'level', 'line', 'beyond', 'comment']);
export const isShared = ({ part }: Held): boolean => GRADE.has(part) || part === 'tick';

/** The row a part is about, or - for the whole work. */
export const rowIn = ({ boxes }: Work, held: Held): string =>
  held.criterion ?? held.competency ?? (held.checkbox && boxes[held.checkbox]) ?? '-';

export class GroupGrade {
  readonly #work: Work;
  readonly #members: readonly StudentId[];
  readonly #read: (student: StudentId) => MarkState;

  constructor(work: Work, members: readonly StudentId[], read: (student: StudentId) => MarkState) {
    this.#work = work;
    this.#members = members;
    this.#read = read;
  }

  /** Whether they are graded with the group. */
  isIn = (student: StudentId): boolean =>
    this.#members.includes(student) && !rowsApart(this.#read(student)).includes('');

  isOut = (student: StudentId): boolean => isWithheld(this.#read(student));

  /** The rows that are the student's own. */
  ownRows = (student: StudentId): ReadonlySet<string> =>
    new Set([...this.#work.eachStudent, ...rowsApart(this.#read(student))]);

  /** The rows that are not the group's between these two. */
  apart = (one: StudentId, other: StudentId): ReadonlySet<string> =>
    new Set([...this.ownRows(one), ...this.ownRows(other)]);

  /** Whether the work, as it is scored now, shows this. What it doesn't is kept for when it is scored that way again, and
      is nobody's grade until then. */
  shows(held: Held): boolean {
    const { scoring, rows, besides, boxes } = this.#work;
    if (held.part === 'comment') return true;
    if (held.part === 'score')
      return (scoring === 'points' || scoring === 'complete') && scoreIn({ scoring }, [held]).score !== null;
    if (held.checkbox) return held.checkbox in boxes;
    const row = held.criterion ?? held.competency;
    return row ? rows.includes(row) || besides.includes(row) : scoring === 'levels';
  }

  /** What of the group's is on this mark. */
  sharedOn = (mark: MarkState, apart: ReadonlySet<string>): readonly Held[] =>
    Object.values(asGroups(mark).parts).filter(
      held => isShared(held) && this.shows(held) && !apart.has(rowIn(this.#work, held)),
    );

  gradeOn = (mark: MarkState, apart: ReadonlySet<string>): readonly Held[] =>
    this.sharedOn(mark, apart).filter(held => GRADE.has(held.part));

  has = (student: StudentId): boolean => this.gradeOn(this.#read(student), this.ownRows(student)).length > 0;

  /** `mine`: the mark of `one` to go by, when it isn't the one they have now. */
  isSame(one: StudentId, other: StudentId, mine: MarkState = this.#read(one)): boolean {
    const apart = this.apart(one, other);
    return isAlike(this.gradeOn(this.#read(other), apart), this.gradeOn(mine, apart));
  }

  /** The levels and the score, without the words. */
  isScoredSame(one: StudentId, other: StudentId): boolean {
    const apart = this.apart(one, other);
    const scores = (student: StudentId): readonly Held[] =>
      this.gradeOn(this.#read(student), apart).filter(({ part }) => part === 'score' || part === 'level');
    return isAlike(scores(one), scores(other));
  }

  /** Those whose grade is plainly the group's: the most who have the same, or the only one with any, where Missing or
      Excused took another's copy. What only one of them has can be theirs from before they were a group, and then nobody's
      is. Who is out can have a grade the group no longer has, and counts only when nobody else has one.
      `without`: one who is to take it, so what they have themselves says nothing. */
  holders(without?: StudentId): readonly StudentId[] {
    const linked = this.#members.filter(each => each !== without && this.isIn(each));
    const graded = linked.filter(this.has);
    const here = graded.filter(student => !this.isOut(student));
    const among = here.length ? here : graded;
    const alike = among.map(one => among.filter(other => other === one || this.isSame(one, other)));
    const most = alike.reduce<readonly StudentId[]>((so, each) => (each.length > so.length ? each : so), []);
    const [only] = most;
    const isKept = among.length === 1 && linked.some(other => other !== only && this.isOut(other));
    return most.length > 1 || isKept ? most : [];
  }

  /** Whether the student has a grade of their own that isn't the group's, so that what is given on them is theirs: the
      others have the same as each other, or each has a grade already. */
  isOwn(student: StudentId): boolean {
    if (!this.isIn(student) || this.isOut(student) || !this.has(student)) return false;
    const holders = this.holders();
    if (holders.length) return !holders.includes(student);
    const others = this.#members.filter(each => each !== student && this.isIn(each) && !this.isOut(each));
    return others.length > 0 && others.every(this.has);
  }
}
