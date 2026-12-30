// A class's work as a screen reads and changes it: assignments, quizzes and reading benchmarks, Drafts too. It also
// answers what the marks need to know of each piece.
import { noteAllOwn, notesApart, notesCarried, notesFor } from './alone.ts';
import { isSame, markKey, partKey } from './change.ts';
import type { Json, MarkEdit, PartOf } from './change.ts';
import type { Changes } from './changes.ts';
import type { Fields } from './fields.ts';
import { settled } from './joining.ts';
import type { AssessmentId, ClassId, StudentId } from './ids.ts';
import { questionEdits, questionsOf } from './quizzes.ts';
import type { Questions } from './quizzes.ts';
import { Press } from './press.ts';
import type { Rubrics } from './rubrics.ts';
import type { Teams } from './teams.ts';
import { editsOf } from './things.ts';
import type { Thing, Things } from './things.ts';
import { layEdit, madeAt } from './view.ts';
import type { Work } from './work.ts';
import { newestFirst } from './when.ts';

type Puts = Partial<Fields<'assessment'>>;
const NO_EDITS: readonly MarkEdit[] = [];

interface Assessment extends Thing<'assessment'> {
  /** By the server's clock: of two on one day, the later made counts later. Null: not sent yet. */
  readonly madeAt: string | null;
}

/** Those not sent yet are the last made. The server's times are compared as written: a Date would drop the microseconds
    that tell apart what went in one send. */
function madeFirst({ madeAt: one }: Assessment, { madeAt: other }: Assessment): number {
  if (one === other) return 0;
  return other === null || (one !== null && one < other) ? -1 : 1;
}

export interface Assessments {
  /** A category, unit, rubric or competency since deleted is left out of each, and is there again once put back. */
  /** As the teacher put them, then the first made first. */
  list(classId: ClassId): readonly Assessment[];
  read(classId: ClassId, id: AssessmentId): Assessment | null;
  /** What Change Groups gives the marks, for these groups of the teacher's. */
  regrouped(classId: ClassId, id: AssessmentId, groups: Assessment['groups']): readonly MarkEdit[];
  /** The latest first. */
  deleted(classId: ClassId): readonly (Assessment & { readonly goneAt: string | null })[];
  questions(classId: ClassId, id: AssessmentId): Questions;
  /** Null, and nothing is done: its title is blank. With no day it is assigned today. */
  make(
    classId: ClassId,
    puts: NewWork,
    quiz?: Questions,
  ): { readonly id: AssessmentId; readonly change: string } | null;
  /** Null, and nothing is done: the title would be blank, or it is not in the class. */
  set(classId: ClassId, id: AssessmentId, puts: Puts, quiz?: Questions): string | null;
  /** Gives out the Drafts among these. A day already past moves to today. Null: there were none. */
  assign(classId: ClassId, ids: readonly AssessmentId[]): string | null;
  /** Whether a student has a mark on it, or has handed something in. */
  isBegun(classId: ClassId, id: AssessmentId): boolean;
  /** Null, and nothing is done: a student has begun it. */
  toDraft(classId: ClassId, id: AssessmentId): string | null;
  remove(classId: ClassId, ids: readonly AssessmentId[]): string;
  /** With its marks, and with its rubric if that was deleted after it. */
  putBack(classId: ClassId, id: AssessmentId): string;
  /** Delete Forever. There is no Undo. Null, and nothing is done: it isn't deleted. */
  deleteForGood(classId: ClassId, id: AssessmentId): string | null;
  /** For marks (`work.ts`). Null: it is not in the class. */
  readonly workOf: (classId: ClassId, id: AssessmentId) => Work | null;
  /** The same of a piece as it was, or as it would be. */
  readonly workAs: (classId: ClassId, piece: Told) => Work;
}

type Told = Pick<Assessment, 'id' | 'scoring' | 'outOf' | 'rubric' | 'competencies' | 'eachStudent'>;

interface NewWork extends Puts {
  /** From a form, which has given it one so that saving twice makes one. */
  readonly id?: AssessmentId;
  readonly title: string;
  readonly scoring: Fields<'assessment'>['scoring'];
}

interface Needs {
  readonly changes: Changes;
  readonly things: Things;
  readonly rubrics: Rubrics;
  readonly teams: Pick<Teams, 'on' | 'byStudents' | 'mayMake'>;
  readonly newId: () => string;
  /** The day it is where the class is, as YYYY-MM-DD. */
  readonly today: (classId: ClassId) => string;
}

/** What a row holds for a student: a level, and the comments on it. */
const ON_ROW = ['level', 'line', 'beyond', 'own'] as const;
type OnRow = (typeof ON_ROW)[number];
type Row = Pick<PartOf, 'criterion' | 'competency'>;
interface Move {
  /** The first of these with a level. */
  readonly from: readonly Row[];
  readonly to: Row;
  readonly takes: readonly OnRow[];
}

const isBlank = (title: string | undefined): boolean => title !== undefined && !title.trim();

class OpenAssessments implements Assessments {
  readonly #needs: Needs;

  constructor(needs: Needs) {
    this.#needs = needs;
  }

  list = (classId: ClassId): readonly Assessment[] =>
    this.#needs.things
      .list(classId, 'assessment')
      .map(work => this.#asItIs(classId, work))
      .sort((one, other) => one.position - other.position || madeFirst(one, other));

  read(classId: ClassId, id: AssessmentId): Assessment | null {
    const work = this.#needs.things.read(classId, 'assessment', id);
    return work && this.#asItIs(classId, work);
  }

  deleted = (classId: ClassId): ReturnType<Assessments['deleted']> =>
    this.#needs.things
      .deleted(classId, 'assessment')
      .map(({ goneAt, ...work }) => ({ ...this.#asItIs(classId, work), goneAt }))
      .sort((one, other) => newestFirst(one.goneAt, other.goneAt));

  questions = (classId: ClassId, id: AssessmentId): Questions => questionsOf(this.#needs.things, classId, id);

  make(
    classId: ClassId,
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- a new id, for a piece of work
    { id = this.#needs.newId() as AssessmentId, ...puts }: NewWork,
    quiz?: Questions,
  ): ReturnType<Assessments['make']> {
    if (isBlank(puts.title)) return null;
    const dated = { ...puts, assigned: puts.assigned || this.#needs.today(classId) };
    const position = this.#nextPlace(classId, puts.unit ?? null);
    const edits = [
      ...editsOf('assessment', id, { here: true, position, ...dated }),
      ...(quiz ? questionEdits(this.#needs, classId, id, quiz, puts.competencies ?? []) : []),
    ];
    return { id, change: this.#needs.changes.add(classId, edits) };
  }

  /** After the rest of its module. */
  #nextPlace(classId: ClassId, unit: Assessment['unit']): number {
    const beside = this.list(classId).filter(work => work.unit === unit);
    return Math.max(-1, ...beside.map(({ position }) => position)) + 1;
  }

  set(classId: ClassId, id: AssessmentId, puts: Puts, quiz?: Questions): string | null {
    const before = this.read(classId, id);
    if (!before || isBlank(puts.title)) return null;
    const after = { ...before, ...puts };
    const isUndated = puts.assigned !== undefined && !puts.assigned;
    const carried = this.#carried(classId, before, after);
    return this.#needs.changes.add(classId, [
      ...editsOf('assessment', id, { ...puts, ...(isUndated && { assigned: this.#needs.today(classId) }) }),
      ...(quiz ? questionEdits(this.#needs, classId, id, quiz, after.competencies) : []),
      ...carried,
      ...this.#kept(classId, before, after, carried),
    ]);
  }

  assign(classId: ClassId, ids: readonly AssessmentId[]): string | null {
    const today = this.#needs.today(classId);
    const drafts = this.list(classId).filter(({ id, isDraft }) => isDraft && ids.includes(id));
    const edits = drafts.flatMap(({ id, assigned }) =>
      editsOf('assessment', id, { isDraft: false, ...(assigned < today && { assigned: today }) }),
    );
    return edits.length ? this.#needs.changes.add(classId, edits) : null;
  }

  isBegun(classId: ClassId, id: AssessmentId): boolean {
    const { things } = this.#needs;
    return (
      this.#marksOn(classId, id).some(({ parts }) => Object.keys(parts).length > 0) ||
      [...things.list(classId, 'handin'), ...things.list(classId, 'try')].some(({ work }) => work === id)
    );
  }

  toDraft = (classId: ClassId, id: AssessmentId): string | null =>
    this.isBegun(classId, id) ? null : this.set(classId, id, { isDraft: true });

  remove = (classId: ClassId, ids: readonly AssessmentId[]): string =>
    this.#needs.changes.add(
      classId,
      ids.flatMap(id => editsOf('assessment', id, { here: false })),
    );

  putBack(classId: ClassId, id: AssessmentId): string {
    const { changes, things } = this.#needs;
    const work = things.deleted(classId, 'assessment').find(each => each.id === id);
    const rubric = things.deleted(classId, 'rubric').find(each => each.id === work?.rubric);
    const isLater = rubric && newestFirst(rubric.goneAt, work?.goneAt) <= 0;
    return changes.add(classId, [
      ...(isLater ? editsOf('rubric', rubric.id, { here: true }) : []),
      ...editsOf('assessment', id, { here: true }),
    ]);
  }

  deleteForGood(classId: ClassId, id: AssessmentId): string | null {
    const isThere = this.#needs.things.deleted(classId, 'assessment').some(each => each.id === id);
    return isThere ? this.#needs.changes.add(classId, editsOf('assessment', id, { forever: true })) : null;
  }

  workOf = (classId: ClassId, id: AssessmentId): Work | null => {
    const work = this.read(classId, id);
    return work && this.workAs(classId, work);
  };

  workAs = (classId: ClassId, work: Told): Work => {
    const rubric = work.rubric && this.#needs.rubrics.read(classId, work.rubric);
    const rows = rubric ? rubric.rows.map(({ origin }) => origin) : work.competencies;
    const boxes = rubric ? rubric.rows.flatMap(row => row.boxes.map(box => [box.origin, row.origin] as const)) : [];
    const { teams } = this.#needs;
    const groups = teams.on(classId, work.id).map(({ members }) => members);
    const scored = rubric ? [...rubric.competencies, ...rubric.rows.flatMap(row => row.competencies)] : [];
    return {
      scoring: work.scoring,
      total: work.outOf,
      hasOwnLevels: Boolean(rubric && rubric.levels),
      rows: work.scoring === 'levels' ? rows : [],
      besides: rubric?.rows.length ? work.competencies.filter(id => !scored.includes(id)) : [],
      boxes: Object.fromEntries(boxes),
      groups,
      byStudents: teams.byStudents(classId, work.id),
      mayGroup: teams.mayMake(classId, work.id) || groups.some(({ length }) => length < 2),
      eachStudent: work.eachStudent,
    };
  };

  #asItIs<T extends Thing<'assessment'>>(classId: ClassId, work: T): T & Assessment {
    const { things, changes } = this.#needs;
    const { category, unit, rubric, competencies } = work;
    return {
      ...work,
      category: category && things.read(classId, 'category', category) && category,
      unit: unit && things.read(classId, 'unit', unit) && unit,
      rubric: work.scoring === 'levels' && rubric && things.read(classId, 'rubric', rubric) ? rubric : null,
      competencies: competencies.filter(id => things.read(classId, 'competency', id)),
      madeAt: madeAt(changes.read(classId, `assessment/${work.id}`)),
    };
  }

  #marksOn = (classId: ClassId, id: AssessmentId) =>
    this.#needs.changes
      .keys(classId)
      .filter(key => key.endsWith(`/${id}`) && key !== `assessment/${id}`)
      .map(key => ({ key, parts: this.#needs.changes.read(classId, key).parts }));

  /** What was written for a student while they worked alone, noted as theirs when they are put in a group: with what the
      same save `carried` under another row. */
  #kept(classId: ClassId, before: Assessment, after: Assessment, carried: readonly MarkEdit[]): readonly MarkEdit[] {
    const { id, way, groups, selfGroups } = before;
    const opens = selfGroups === 'no' && after.selfGroups !== 'no' ? this.#ownOnly(classId, id) : [];
    if (way === after.way && isSame(groups, after.groups)) return opens;
    if (after.way === 'alone') return this.#settled(classId, before, after, opens);
    const { things, changes, teams } = this.#needs;
    const was = teams.on(classId, id).flatMap(({ members }) => (members.length > 1 ? members : []));
    const work = this.workOf(classId, id);
    const markOf = (student: StudentId) => changes.read(classId, markKey({ student, work: id }));
    const told = work ? notesApart(work, id, markOf) : [];
    const kept = after.groups.flatMap(group => {
      const here = group.filter(student => things.read(classId, 'student', student));
      const marks = here.map(student => {
        const own = carried.filter(edit => edit.student === student);
        return { student, ...own.reduce(layEdit, markOf(student)) };
      });
      return notesFor(id, marks, ({ student }) => !was.includes(student));
    });
    return this.#settled(classId, before, after, [...opens, ...told, ...kept], carried);
  }

  /** `edits`, and what settles whose grade is the group's, with the row changes the same save `carried`. */
  #settled(classId: ClassId, before: Assessment, after: Assessment, edits: readonly MarkEdit[], carried = NO_EDITS) {
    const { things, changes, teams } = this.#needs;
    const press = new Press(key =>
      [...carried, ...edits].filter(edit => markKey(edit) === key).reduce(layEdit, changes.read(classId, key)),
    );
    const now = { ...this.workAs(classId, after), groups: after.way === 'alone' ? [] : after.groups };
    const own = teams.on(classId, before.id).map(({ members }) => members);
    const was = before.way === 'alone' ? own : [...before.groups, ...own];
    const here = things.list(classId, 'student').map(({ id }) => id);
    settled(press, before.id, now, was, here);
    return [...edits, ...press.edits];
  }

  regrouped(classId: ClassId, id: AssessmentId, groups: Assessment['groups']): readonly MarkEdit[] {
    const before = this.read(classId, id);
    return before ? this.#kept(classId, before, { ...before, way: groups.length ? 'group' : 'alone', groups }, []) : [];
  }

  /** From here on students can make groups by themselves: what each who works alone was told is theirs. */
  #ownOnly(classId: ClassId, id: AssessmentId): readonly MarkEdit[] {
    const inGroup = this.#needs.teams.on(classId, id).flatMap(({ members }) => (members.length > 1 ? members : []));
    return this.#marksOn(classId, id).flatMap(({ key, parts }) => {
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- a mark's key starts with its student
      const student = key.split('/')[0] as StudentId;
      const note = inGroup.includes(student) ? null : noteAllOwn({ parts, returned: {} });
      return note ? [{ ...note, student, work: id }] : [];
    });
  }

  /** What each student has under one thing, put under another as well where they have nothing. It stays where it was, for
      when the work is changed back. */
  #carried(classId: ClassId, before: Assessment, after: Assessment): readonly MarkEdit[] {
    const moves = this.#moves(classId, before, after);
    if (!moves.length) return [];
    return this.#marksOn(classId, before.id).flatMap(({ key, parts }) => {
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- a mark's key starts with its student
      const student = key.split('/')[0] as StudentId;
      const put = (part: OnRow, about: Row): Json => parts[partKey({ part, ...about })]?.put ?? null;
      const moved = moves.flatMap(({ from, to, takes }) => {
        const own = from.find(about => put('level', about) !== null);
        if (!own || put('level', to) !== null) return [];
        return takes.flatMap(part => {
          const has = put(part, own);
          return has === null ? [] : [{ part, own, to, has }];
        });
      });
      const notes = notesCarried(
        parts,
        moved.map(({ part, own, to }) => [partKey({ part, ...own }), partKey({ part, ...to })]),
      );
      return [...moved.map(({ part, to, has }) => ({ part, ...to, put: has })), ...notes].map((held): MarkEdit => ({
        ...held,
        student,
        work: before.id,
      }));
    });
  }

  /** One level for the whole of the work goes on each competency it is given. A competency's goes on each row of a rubric
      that is about it, with its comments: from the first of a row's competencies that has one. */
  #moves(classId: ClassId, before: Assessment, after: Assessment): readonly Move[] {
    if (before.scoring !== 'levels' || after.scoring !== 'levels' || before.rubric) return [];
    if (after.rubric) {
      const rows = this.#needs.rubrics.read(classId, after.rubric)?.rows ?? [];
      return rows.map(({ origin, competencies }) => ({
        from: competencies.map(competency => ({ competency })),
        to: { criterion: origin },
        takes: ON_ROW,
      }));
    }
    if (before.competencies.length) return [];
    return after.competencies.map(competency => ({ from: [{}], to: { competency }, takes: ['level'] }));
  }
}

export const openAssessments = (needs: Needs): Assessments => new OpenAssessments(needs);
