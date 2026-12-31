// Return, Take Back and Return for Revision. What a Return gives is the server's to copy (database/functions/
// mark-return.sql); this says who is given it, and what happens to a revision with it.
import { isAlike, markKey } from './change.ts';
import type { MarkEdit, MarkState } from './change.ts';
import type { Changes } from './changes.ts';
import type { Handins } from './handins.ts';
import type { AssessmentId, ClassId, StudentId } from './ids.ts';
import type { Markups } from './markups.ts';
import { revisionIn } from './revision.ts';
import type { Revision } from './revision.ts';
import type { Things } from './things.ts';
import { copyOf } from './view.ts';
import type { Cell } from './work.ts';

export interface Returns {
  /** An answer still to assess keeps a quiz back from its student, unless the teacher was asked and said so. */
  give(
    classId: ClassId,
    work: AssessmentId,
    students: readonly StudentId[],
    unassessed?: 'unassessed too',
  ): { readonly change: string | null; readonly leftOut: readonly StudentId[] };
  /** Null: none of them has anything to take back. What they were asked to do again is off with it. */
  takeBack(classId: ClassId, work: AssessmentId, students: readonly StudentId[]): string | null;
  /** Returns the work, and asks for it again. Null, and nothing is done: they were asked already. */
  revise(classId: ClassId, cell: Cell, ask: Pick<Revision, 'whatToFix' | 'reviseBy' | 'criteria'>): string | null;
  /** The work stays returned. Null: there is nothing to cancel. */
  cancelRevision(classId: ClassId, cell: Cell): string | null;
  /** open: nothing has come. sent: it is in. grading: and marked since. returned: it is over. Null: none was asked for. */
  revisionOf(
    classId: ClassId,
    cell: Cell,
  ): (Revision & { readonly state: 'open' | 'sent' | 'grading' | 'returned' }) | null;
}

/** Whether students see a grade only once it is returned. */
export function holdsGrades(things: Pick<Things, 'read'>, classId: ClassId): boolean {
  const its = things.read(classId, 'class', classId);
  return Boolean(its?.studentPage) && its?.returns === 'on_return';
}

interface Needs {
  readonly changes: Changes;
  readonly handins: Handins;
  readonly markups: Markups;
  /** Whether the student sent a quiz with an answer only the teacher can mark, and it isn't marked. */
  readonly hasToAssess: (classId: ClassId, cell: Cell) => boolean;
}

class OpenReturns implements Returns {
  readonly #needs: Needs;

  constructor(needs: Needs) {
    this.#needs = needs;
  }

  give(classId: ClassId, work: AssessmentId, students: readonly StudentId[], unassessed?: 'unassessed too') {
    const isHeld = (student: StudentId) => !unassessed && this.#needs.hasToAssess(classId, { student, work });
    const given = students.filter(student => !isHeld(student));
    const change = given.length
      ? this.#returned(
          classId,
          work,
          given,
          given.flatMap(student => this.#ended(classId, { student, work })),
        )
      : null;
    return { change, leftOut: students.filter(isHeld) };
  }

  takeBack(classId: ClassId, work: AssessmentId, students: readonly StudentId[]): string | null {
    const had = students.filter(student => {
      const { parts, returned } = this.#mark(classId, { student, work });
      const hasMore = parts['revision/'] ?? this.#needs.markups.hasAny(classId, work, student);
      return returned.given ?? (hasMore && !returned.takenBackAt);
    });
    const edits = had.map((student): MarkEdit => ({ student, work, part: 'return', put: false }));
    return edits.length ? this.#needs.changes.add(classId, edits) : null;
  }

  revise(classId: ClassId, cell: Cell, ask: Parameters<Returns['revise']>[2]): string | null {
    const now = this.revisionOf(classId, cell);
    if (now && now.state !== 'returned') return null;
    const [latest] = this.#own(classId, cell);
    const { whatToFix, reviseBy, criteria } = ask;
    const first = copyOf(this.#mark(classId, cell)).map(held => ({ ...held }));
    const put = { whatToFix, reviseBy, criteria, version: latest?.version ?? 1, first, isDone: false };
    return this.#returned(classId, cell.work, [cell.student], [{ ...cell, part: 'revision', put }]);
  }

  cancelRevision(classId: ClassId, cell: Cell): string | null {
    const now = revisionIn(this.#mark(classId, cell));
    if (!now || now.isDone) return null;
    return this.#needs.changes.add(classId, [{ ...cell, part: 'revision', put: null }]);
  }

  revisionOf(classId: ClassId, cell: Cell): ReturnType<Returns['revisionOf']> {
    const mark = this.#mark(classId, cell);
    const asked = revisionIn(mark);
    if (!asked) return null;
    if (asked.isDone) return { ...asked, state: 'returned' };
    if (!this.#isIn(classId, cell, asked)) return { ...asked, state: 'open' };
    const isSame = isAlike(copyOf(mark), mark.returned.given ?? []);
    const isMarked = !isSame || this.#needs.markups.isWaiting(classId, cell.work, cell.student);
    return { ...asked, state: isMarked ? 'grading' : 'sent' };
  }

  #mark = (classId: ClassId, cell: Cell): MarkState => this.#needs.changes.read(classId, markKey(cell));

  #isIn = (classId: ClassId, cell: Cell, { version }: Revision): boolean =>
    this.#own(classId, cell).some(each => each.version > version);

  /** What this student sent themselves: in a group each is asked, and each answers for their own. */
  #own = (classId: ClassId, cell: Cell) =>
    this.#needs.handins.of(classId, cell).filter(({ student }) => student === cell.student);

  /** A revision that has come in is over once it is returned, whether or not the grade moved. */
  #ended(classId: ClassId, cell: Cell): readonly MarkEdit[] {
    const mark = this.#mark(classId, cell);
    const asked = revisionIn(mark);
    if (!asked || asked.isDone || !this.#isIn(classId, cell, asked)) return [];
    return [{ ...cell, part: 'revision', put: { ...asked, isDone: true } }];
  }

  #returned(classId: ClassId, work: AssessmentId, students: readonly StudentId[], more: readonly MarkEdit[]): string {
    return this.#needs.changes.add(
      classId,
      [...students.map((student): MarkEdit => ({ student, work, part: 'return', put: true })), ...more],
      { also: students.flatMap(student => this.#needs.markups.asGiven(classId, work, student)) },
    );
  }
}

export const openReturns = (needs: Needs): Returns => new OpenReturns(needs);
