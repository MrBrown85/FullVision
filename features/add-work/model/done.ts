// The finishing screen: who was added, who is still Not In, and grading the scan in its own order.
import { rowKeyOf } from '../../../data-api/changes.ts';
import type { StudentId } from '../../../data-api/ids.ts';
import type { WorkPlace } from '../../../data-api/sameAssessment.ts';
import type { StudentChoice } from './find.ts';
import { LABELS } from './labels.ts';
import { stillWords } from './notAdded.ts';
import type { Adding } from './run.ts';
import { goingIds, refusedIn } from './run.ts';
import type { PageStudent } from './where.ts';

type PaperNow = 'saving' | 'saved';

interface StillNotIn extends StudentChoice {
  /** Set to paper here. saving: the answer isn't back. */
  readonly paper: PaperNow | null;
}

/** The Grader on the students just added. */
export interface GradeInOrder extends WorkPlace {
  readonly words: string;
  readonly studentIds: readonly StudentId[];
}

export interface Done {
  /** "Added Work for 3 Students" */
  readonly title: string;
  readonly lines: readonly string[];
  /** "Still Not In (4)", '' for nobody. */
  readonly stillTitle: string;
  readonly still: readonly StillNotIn[];
  readonly grade: readonly GradeInOrder[];
}

const students = (count: number): string => (count === 1 ? '1 Student' : `${count} Students`);
export const paperWords = (count: number): string => `${count} set to Handed in on paper`;

/** How many students have had work added, each counted once. */
export const addedCount = ({ run }: Adding): number => new Set(run.added.map(({ studentId }) => studentId)).size;
export const goingCount = ({ run }: Adding): number =>
  new Set(run.tries.filter(({ refused }) => !refused).map(({ cell }) => cell.studentId)).size;

/** Those off the scan in its order, then any added from files in the list's. None when nothing came off a scan. */
export function scanOrder({ run }: Adding, listed: readonly PageStudent[]): readonly StudentId[] {
  const own = new Map(run.added.filter(({ forId }) => !forId).map(each => [each.studentId, each.scanPlace]));
  const added = listed.filter(({ studentId }) => own.has(studentId)).map(({ studentId }) => studentId);
  const placeOf = (id: StudentId): number => own.get(id) || Infinity;
  if (!added.some(id => own.get(id))) return [];
  const scanned = added.filter(id => own.get(id)).sort((a, b) => placeOf(a) - placeOf(b));
  return [...scanned, ...added.filter(id => !own.get(id))];
}

function gradeOf(
  adding: Adding,
  listed: readonly PageStudent[],
  places: readonly WorkPlace[],
): readonly GradeInOrder[] {
  return places.flatMap(({ classId, assessmentId }) => {
    const own = listed.filter(each => each.classId === classId);
    const studentIds = scanOrder(adding, own);
    const name = own[0]?.className;
    const words = name ? `Grade ${name} in Scan Order` : 'Grade in Scan Order';
    return studentIds.length ? [{ classId, assessmentId, studentIds, words }] : [];
  });
}

/** Null while there is anything left to do on the page. */
export function readDone(adding: Adding, listed: readonly PageStudent[], places: readonly WorkPlace[]): Done | null {
  const { pile, run } = adding;
  const isOut = goingIds(run);
  const isLeft = pile.files.some(({ id, refusal }) => !refusal && !isOut.has(id)) || pile.onPaper.length > 0;
  const [added, going, paper] = [addedCount(adding), goingCount(adding), run.onPaper.length];
  if (!run.hasRun || run.step || isLeft || refusedIn(adding).length || !(added || paper)) return null;
  const paperOf = (id: StudentId) => run.paperNow.find(({ studentId }) => studentId === id);
  const still = listed
    .filter(({ studentId, work }) => !run.leftAlone.includes(studentId) && (!work || paperOf(studentId)))
    .map(({ studentId, name, className }): StillNotIn => {
      const set = paperOf(studentId);
      return {
        key: rowKeyOf(studentId),
        studentId,
        name,
        className,
        paper: set ? (set.isSaved ? 'saved' : 'saving') : null,
      };
    });
  return {
    title: added || !paper ? `Added Work for ${students(added)}` : `Set ${students(paper)} to Handed In on Paper`,
    lines: [
      going ? stillWords(going) : '',
      added && paper ? paperWords(paper) : '',
      run.isPaperLost ? LABELS.paperLost : '',
    ].filter(Boolean),
    stillTitle: still.length ? `Still Not In (${still.length})` : '',
    still,
    grade: gradeOf(adding, listed, places),
  };
}
