// What was printed: a copy of each student's report as it went home, and which students' rubrics have gone out. No mark
// changed later changes a copy. Its pages are too big to come with the class, so they are fetched when it is opened.
import type { Changes } from './changes.ts';
import type { Fields } from './fields.ts';
import type { AssessmentId, ClassId, CopyId, PrintedId, StudentId } from './ids.ts';
import { editsOf } from './things.ts';
import type { Thing, Things } from './things.ts';

type Row = Thing<'printed'>;

interface Copy extends Pick<Row, 'paper' | 'printedAt'> {
  readonly id: CopyId;
  /** In the class's order, those who have withdrawn too. */
  readonly students: readonly { readonly student: StudentId; readonly sheets: number }[];
}

/** One student's pages, as they print. */
interface Pages {
  readonly student: StudentId;
  readonly sheets: number;
  /** What the pages come to, to tell whether they would print differently now. */
  readonly hash: string;
  readonly pages: string;
}

type Of = { readonly report: number } | { readonly work: AssessmentId };

interface Printed {
  /** The latest first. */
  copies(classId: ClassId, report: number): readonly Copy[];
  /** Each student's pages in a copy. Rejects when the server has them and gives no answer. */
  open(classId: ClassId, copy: CopyId): Promise<ReadonlyMap<StudentId, string>>;
  /** Each student's last print of a report, or of their rubric on one piece of work. */
  last(classId: ClassId, of: Of): ReadonlyMap<StudentId, Pick<Row, 'hash' | 'printedAt'>>;
  keep(
    classId: ClassId,
    copy: { readonly report: number } & Pick<Copy, 'paper'>,
    students: readonly Pages[],
  ): { readonly id: CopyId; readonly change: string };
  keepRubrics(classId: ClassId, work: AssessmentId, students: readonly Pick<Pages, 'student' | 'hash'>[]): string;
  /** What was kept didn't print. */
  remove(classId: ClassId, copy: CopyId): string;
  removeRubric(classId: ClassId, work: AssessmentId, student: StudentId): string;
}

interface Needs {
  readonly changes: Changes;
  readonly things: Things;
  /** Asks the server for the pages of these. Throws when there is no answer. */
  readonly pages: (classId: ClassId, ids: readonly PrintedId[]) => Promise<Readonly<Record<PrintedId, string>>>;
  readonly now: () => Date;
  readonly newId: () => string;
}

/** The most sheets a copy counts for one student. A longer report is kept whole, and counts as this many. */
const MOST_SHEETS = 20;

const byLatest = (one: Pick<Row, 'printedAt'>, other: Pick<Row, 'printedAt'>): number =>
  Date.parse(other.printedAt) - Date.parse(one.printedAt);

class OpenPrinted implements Printed {
  readonly #needs: Needs;

  constructor(needs: Needs) {
    this.#needs = needs;
  }

  copies(classId: ClassId, report: number): readonly Copy[] {
    const all = this.#rows(classId, row => row.report === report);
    const order = this.#inClassOrder(classId);
    return [...new Set(all.map(({ copy }) => copy))].flatMap((id): Copy[] => {
      const own = all.filter(({ copy }) => copy === id);
      const [first] = own;
      if (!id || !first) return [];
      const students = own
        .flatMap(({ student, sheets }) => (student ? [{ student, sheets }] : []))
        .sort((one, other) => order.indexOf(one.student) - order.indexOf(other.student));
      return [{ id, paper: first.paper, printedAt: first.printedAt, students }];
    });
  }

  async open(classId: ClassId, copy: CopyId): Promise<ReadonlyMap<StudentId, string>> {
    const all = this.#rows(classId, row => row.copy === copy);
    const away = all.flatMap(({ id, pages }) => (pages === null ? [id] : []));
    const fetched = away.length ? await this.#needs.pages(classId, away) : {};
    return new Map(
      all.flatMap(({ id, student, pages }): [StudentId, string][] => {
        const own = pages ?? fetched[id];
        return student && own !== undefined ? [[student, own]] : [];
      }),
    );
  }

  last(classId: ClassId, of: Of): ReturnType<Printed['last']> {
    const all = this.#rows(classId, row => ('report' in of ? row.report === of.report : row.work === of.work));
    // The latest is put in last, over the ones before it.
    return new Map([...all].reverse().flatMap(row => (row.student ? [[row.student, row] as const] : [])));
  }

  keep(...[classId, { report, paper }, students]: Parameters<Printed['keep']>): ReturnType<Printed['keep']> {
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- a new id, for a copy
    const id = this.#needs.newId() as CopyId;
    const all = students.map(each => ({
      ...each,
      sheets: Math.min(each.sheets, MOST_SHEETS),
      report,
      paper,
      copy: id,
    }));
    return { id, change: this.#make(classId, all) };
  }

  keepRubrics(...[classId, work, students]: Parameters<Printed['keepRubrics']>): string {
    const all = students.map(each => ({ ...each, work }));
    return this.#make(classId, all);
  }

  remove = (classId: ClassId, copy: CopyId): string => this.#drop(classId, row => row.copy === copy);

  removeRubric = (classId: ClassId, work: AssessmentId, student: StudentId): string =>
    this.#drop(classId, row => row.work === work && row.student === student);

  /** The latest first. */
  #rows = (classId: ClassId, isOne: (row: Row) => boolean): readonly Row[] =>
    this.#needs.things.list(classId, 'printed').filter(isOne).sort(byLatest);

  #make(classId: ClassId, all: readonly Partial<Fields<'printed'>>[]): string {
    const { changes, newId, now } = this.#needs;
    const printedAt = now().toISOString();
    const edits = all.flatMap(fields => editsOf('printed', newId(), { here: true, printedAt, ...fields }));
    return changes.add(classId, edits);
  }

  #drop(classId: ClassId, isOne: (row: Row) => boolean): string {
    const edits = this.#rows(classId, isOne).flatMap(({ id }) => editsOf('printed', id, { here: false }));
    return this.#needs.changes.add(classId, edits);
  }

  #inClassOrder(classId: ClassId): readonly StudentId[] {
    const { things } = this.#needs;
    return [...things.list(classId, 'student'), ...things.deleted(classId, 'student')]
      .sort((one, other) => one.position - other.position)
      .map(({ id }) => id);
  }
}

export const openPrinted = (needs: Needs): Printed => new OpenPrinted(needs);
