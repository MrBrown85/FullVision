// Pair and group work graded two ways: its rows are the group's, but for those graded for each student. Setting a row
// back to the group gives its mark to the members with nothing there; members whose marks differ each keep their own.
import { asGroups, toldApart } from './alone.ts';
import { isAlike, markKey } from './change.ts';
import type { Edit, Held, MarkState } from './change.ts';
import type { Assessments } from './assessments.ts';
import type { Changes } from './changes.ts';
import type { Fields } from './fields.ts';
import type { AssessmentId, ClassId, StudentId } from './ids.ts';
import { isWithheld } from './limits.ts';
import { groupsOn } from './teams.ts';
import { editsOf } from './things.ts';
import type { Things } from './things.ts';

/** A piece as it is, or as a save would leave it. */
type Piece = Pick<Fields<'assessment'>, 'way' | 'groups' | 'groupWork' | 'eachStudent'> & { readonly id: AssessmentId };

interface Back {
  readonly takes: readonly { readonly student: StudentId; readonly from: StudentId }[];
  /** Whose marks differ. */
  readonly apart: readonly StudentId[];
  /** What each of them takes. */
  readonly held: readonly Held[];
}

interface Setting {
  /** By what its marks are kept under. */
  readonly row: string;
  readonly isEach: boolean;
}

export interface EachStudent {
  /** What setting the row back to the group would do. Null: it is the group's already. */
  back(classId: ClassId, piece: Piece, row: string): Back | null;
  /** Sets each of these rows, as one change. Null: nothing was different. */
  set(
    classId: ClassId,
    id: AssessmentId,
    settings: readonly Setting[],
  ): { readonly change: string | null; readonly back: readonly (Back & { readonly row: string })[] };
}

interface Needs {
  readonly changes: Changes;
  readonly things: Things;
  readonly work: Assessments;
}

const ON_ROW = new Set(['level', 'line', 'beyond', 'tick']);
const isSeparate = ({ parts }: MarkState): boolean => parts['separate/']?.put === true;

class OpenEachStudent implements EachStudent {
  readonly #needs: Needs;

  constructor(needs: Needs) {
    this.#needs = needs;
  }

  back(classId: ClassId, piece: Piece, row: string): Back | null {
    if (!piece.eachStudent.includes(row)) return null;
    const each = this.#groupsOf(classId, piece).map(group => this.#backIn(classId, piece.id, row, group));
    return {
      takes: each.flatMap(({ takes }) => takes),
      apart: each.flatMap(({ apart }) => apart),
      held: each.flatMap(({ held }) => held),
    };
  }

  set(classId: ClassId, id: AssessmentId, settings: readonly Setting[]): ReturnType<EachStudent['set']> {
    const { changes, work } = this.#needs;
    const piece = work.read(classId, id);
    const rows = work.workOf(classId, id)?.rows ?? [];
    const turned = settings.filter(
      ({ row, isEach }) => rows.includes(row) && piece?.eachStudent.includes(row) !== isEach,
    );
    if (!piece || !turned.length) return { change: null, back: [] };
    const on = turned.flatMap(({ row, isEach }) => (isEach ? row : []));
    const off = turned.flatMap(({ row, isEach }) => (isEach ? [] : row));
    const moves = off.flatMap(row => {
      const move = this.back(classId, piece, row);
      return move ? [{ ...move, row }] : [];
    });
    const eachStudent = [...piece.eachStudent.filter(row => !off.includes(row)), ...on];
    const change = changes.add(classId, [
      ...editsOf('assessment', id, { eachStudent }),
      ...on.flatMap(row => this.#togetherOn(classId, id, row)),
      ...moves.flatMap(move => this.#backEdits(classId, id, move.row, move)),
    ]);
    return { change, back: moves };
  }

  #markOf = (classId: ClassId, student: StudentId, id: AssessmentId): MarkState =>
    this.#needs.changes.read(classId, markKey({ student, work: id }));

  /** What a member holds on the row to share: its level, its comments and its ticks, and no line that is theirs alone. In a
      group students made, what only one of them was told there is theirs. */
  #onRow(classId: ClassId, student: StudentId, id: AssessmentId, row: string): readonly Held[] {
    const work = this.#needs.work.workOf(classId, id);
    const { boxes = {}, groups = [], byStudents = [] } = work ?? {};
    const mark = toldApart({ groups, byStudents, eachStudent: [] }, student, each => this.#markOf(classId, each, id));
    return Object.values(asGroups(mark).parts).filter(
      ({ part, put, criterion, competency, checkbox }) =>
        ON_ROW.has(part) && put !== null && row === (checkbox ? boxes[checkbox] : (criterion ?? competency)),
    );
  }

  #groupsOf(classId: ClassId, piece: Piece): readonly (readonly StudentId[])[] {
    const { things } = this.#needs;
    const teams = things.list(classId, 'team').filter(team => team.work === piece.id);
    const isOnRoster = (student: StudentId): boolean => things.read(classId, 'student', student) !== null;
    return groupsOn(piece, teams, isOnRoster).map(({ members }) => members);
  }

  #backIn(classId: ClassId, id: AssessmentId, row: string, group: readonly StudentId[]): Back {
    const members = group
      .filter(student => !isSeparate(this.#markOf(classId, student, id)))
      .map(student => ({ student, held: this.#onRow(classId, student, id, row) }));
    const holders = members.filter(({ held }) => held.length);
    const [first] = holders;
    if (!first) return { takes: [], apart: [], held: [] };
    if (!holders.every(({ held }) => isAlike(held, first.held)))
      return { takes: [], apart: holders.map(({ student }) => student), held: [] };
    const takes = members
      .filter(({ student, held }) => !held.length && !isWithheld(this.#markOf(classId, student, id)))
      .map(({ student }) => ({ student, from: first.student }));
    return { takes, apart: [], held: takes.length ? first.held : [] };
  }

  /** A row that is each student's is nobody's apart from the group. */
  #togetherOn = (classId: ClassId, id: AssessmentId, row: string): readonly Edit[] =>
    this.#needs.things.list(classId, 'student').flatMap(({ id: student }) =>
      Object.values(this.#markOf(classId, student, id).parts)
        .filter(
          ({ part, put, criterion, competency }) => part === 'separate' && put && (criterion ?? competency) === row,
        )
        .map(held => ({ ...held, student, work: id, put: null })),
    );

  #backEdits(classId: ClassId, id: AssessmentId, row: string, { takes, apart }: Back): readonly Edit[] {
    const kind = this.#needs.work.read(classId, id)?.rubric ? 'criterion' : 'competency';
    return [
      ...takes.flatMap(({ student, from }) =>
        this.#onRow(classId, from, id, row).map(held => ({ ...held, student, work: id })),
      ),
      ...apart.map(student => ({ student, work: id, part: 'separate' as const, [kind]: row, put: true })),
    ];
  }
}

export const openEachStudent = (needs: Needs): EachStudent => new OpenEachStudent(needs);
