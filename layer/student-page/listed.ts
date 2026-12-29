// What of a class a student's page has, as the database tells it (database/functions/student-door.sql). The preview of it is
// written from here, so a teacher sees what a phone would, with no internet too.
import type { Assessments } from '../assessments.ts';
import type { Changes } from '../changes.ts';
import { markKey } from '../change.ts';
import type { MarkState } from '../change.ts';
import type { Handins } from '../handins.ts';
import type { Handouts } from '../handouts.ts';
import type { AssessmentId, ClassId, StudentId } from '../ids.ts';
import { isWithheld } from '../limits.ts';
import type { Markups } from '../markups.ts';
import type { Progress } from '../progress.ts';
import type { Returns } from '../returns.ts';
import type { Rubrics } from '../rubrics.ts';
import type { Students } from '../students.ts';
import type { Teams } from '../teams.ts';
import type { Thing, Things } from '../things.ts';
import type { Tries } from '../tries.ts';

export interface Parts {
  readonly changes: Changes;
  readonly things: Things;
  readonly work: Assessments;
  readonly rubrics: Rubrics;
  readonly teams: Teams;
  readonly students: Students;
  readonly handins: Handins;
  readonly handouts: Handouts;
  readonly markups: Markups;
  readonly tries: Tries;
  readonly progress: Progress;
  readonly returns: Pick<Returns, 'revisionOf'>;
  /** The day it is where the class is. */
  readonly today: (classId: ClassId) => string;
}
export interface Whose {
  readonly classId: ClassId;
  readonly student: StudentId;
}
export type Listed = ReturnType<Assessments['list']>[number];

export class PageOf {
  readonly parts: Parts;
  readonly classId: ClassId;
  readonly student: StudentId;
  readonly today: string;
  readonly course: Thing<'class'>;
  /** Assigned, its day come. The undated first, then the oldest. */
  readonly work: readonly Listed[];

  /** Null: there is no such class here. */
  static open(parts: Parts, whose: Whose): PageOf | null {
    const course = parts.things.read(whose.classId, 'class', whose.classId);
    return course && new PageOf(parts, whose, course);
  }

  private constructor(parts: Parts, { classId, student }: Whose, course: Thing<'class'>) {
    this.parts = parts;
    this.classId = classId;
    this.student = student;
    this.course = course;
    this.today = parts.today(classId);
    this.work = parts.work
      .list(classId)
      .filter(work => this.#isListed(work))
      .sort((one, other) => one.assigned.localeCompare(other.assigned));
  }

  mark = (work: AssessmentId, student = this.student): MarkState =>
    this.parts.changes.read(this.classId, markKey({ student, work }));

  /** Their own, the newest first. */
  sent = (work: AssessmentId, student = this.student) =>
    this.parts.handins.of(this.classId, { student, work }).filter(each => each.student === student);

  /** Who they hand it in with, themselves too. */
  mates(work: AssessmentId): readonly StudentId[] {
    const groups = this.parts.teams.on(this.classId, work).filter(({ isTogether }) => isTogether);
    return groups.find(({ members }) => members.includes(this.student))?.members ?? [this.student];
  }

  /** Those of these still in the class. */
  competencies = (ids: readonly string[]): readonly string[] =>
    this.parts.things
      .list(this.classId, 'competency')
      .flatMap(({ id }) => (ids.includes(id) ? [id] : []))
      .sort();

  isWithheld = (work: AssessmentId, student = this.student): boolean => isWithheld(this.mark(work, student));

  /** When work is still taken: by how late work goes, from the day it is due. */
  window(work: { readonly due: string | null; readonly after: Listed['afterDue']; readonly until: string | null }) {
    const { due, after, until } = work;
    const closes = { keep: null, until, stop: due, term: due && this.#termEnds(due) }[after];
    return { closes, isOpen: !closes || this.today <= closes, isLate: due !== null && this.today > due };
  }

  #termEnds = (day: string): string | null =>
    [...(this.course.terms ?? [])]
      .sort((one, other) => one.number - other.number)
      .find(({ starts, ends }) => starts <= day && day <= ends)?.ends ?? null;

  /** One a student was left out of is there only once something of theirs is on it. */
  #isListed({ id, isDraft, assigned, leftOut }: Listed): boolean {
    if (isDraft || assigned > this.today) return false;
    if (!leftOut.includes(this.student)) return true;
    const { parts, returned } = this.mark(id);
    const hasSent = this.parts.tries.of(this.classId, { student: this.student, work: id }).some(({ sentAt }) => sentAt);
    const isAsked = parts['status/']?.put === 'missing' || Boolean(parts['revision/']);
    return returned.given !== undefined || isAsked || hasSent || this.sent(id).length > 0;
  }
}
