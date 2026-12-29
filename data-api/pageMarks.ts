// The teacher's marks on the pages of a student's work: read and saved a page at a time, each page's whole. They lie over
// the photo, which never changes, and the student has them once they are returned (shared/data-markup.ts).
import { may } from './access.ts';
import { kept, noteChoice } from './changes.ts';
import { fieldsOf, numberOf } from './check.ts';
import type { AssessmentId, ClassId, PageId } from './ids.ts';
import './layer.ts';
import { loadAssessmentMarkup } from '../shared/data-feedback-live.ts';
import { getPageMarkup, saveMarkup } from '../shared/data-markup.ts';
import { getAssessmentStudentWork, studentWorkLive } from '../shared/data-student-work.ts';
import { inDemoMode } from '../shared/data-demo.ts';
import type { PageMark } from './markShapes.ts';
import { marksOf, stored } from './markShapes.ts';
import { holdsGrades } from './waiting.ts';

export type { Ink, InkLine, PageMark, PageNote, PagePoint } from './markShapes.ts';
export { INKS, LONGEST_NOTE, readLines, settled } from './markShapes.ts';

const NO_MARKS: readonly PageMark[] = [];

export const readPageMarks = kept((classId: ClassId, pageId: PageId): readonly PageMark[] => {
  const page = getPageMarkup(classId, pageId);
  return page ? marksOf(page.marks) : NO_MARKS;
});

/** Whether this page can have marks yet: one still going up can't. */
export const canMarkPage = kept((classId: ClassId, pageId: PageId): boolean => getPageMarkup(classId, pageId) !== null);

/** Whether the class keeps marks at all. */
export const keepsMarks = kept(
  (classId: ClassId): boolean => may(classId, 'edit') && Boolean(inDemoMode() || studentWorkLive(classId)),
);

/** never: Students See Your Mark Up is off for this piece. now: as each is made. */
export const readWhoSees = kept((classId: ClassId, assessmentId: AssessmentId): 'never' | 'onReturn' | 'now' => {
  const { students_see_markup: sees } = fieldsOf(getAssessmentStudentWork(classId, assessmentId));
  return sees === false ? 'never' : holdsGrades(classId) ? 'onReturn' : 'now';
});

/** The marks as the server has them now: another device may have made some. Answers whether it was asked and said. */
export const loadMarks = async (classId: ClassId, assessmentId: AssessmentId): Promise<boolean> =>
  !inDemoMode() && Boolean(studentWorkLive(classId)) && Boolean(await loadAssessmentMarkup(classId, assessmentId));

/** What became of a save. changed: another device saved first, and `marks` are its. gone: the page isn't handed in any
    more. off: this class keeps none. skipped: made on top of marks that another device's replaced. */
export interface MarksSaved {
  readonly result: 'saved' | 'changed' | 'gone' | 'off' | 'failed' | 'skipped';
  readonly marks: readonly PageMark[];
}

/** One page being marked. */
export interface MarkedPage {
  readonly marks: readonly PageMark[];
  readonly save: (marks: readonly PageMark[]) => Promise<MarksSaved>;
}

const RESULTS = { saved: 'saved', changed: 'changed', not_found: 'gone', not_available: 'off' } as const;

/** Opens a page to be marked. Its saves go one at a time, each on top of the one before. When another device saved first,
    those still waiting are dropped: they were made on top of marks that are gone. */
export function openPage(classId: ClassId, pageId: PageId): MarkedPage {
  const page = getPageMarkup(classId, pageId);
  let [rev, turn, waiting, last] = [page?.rev ?? 0, 0, 0, Promise.resolve()];
  const send = async (marks: readonly PageMark[], own: number): Promise<MarksSaved> => {
    if (own !== turn) return { result: 'skipped', marks: NO_MARKS };
    if (!may(classId, 'edit')) return { result: 'failed', marks: NO_MARKS };
    const whole = { v: 1, marks: marks.map(stored) };
    const answer = fieldsOf(await saveMarkup(classId, pageId, whole, rev, crypto.randomUUID()));
    noteChoice();
    const result = Object.entries(RESULTS).find(([name]) => name === answer['result'])?.[1] ?? 'failed';
    if (result === 'saved' || result === 'changed') rev = numberOf(answer['rev']) ?? rev;
    if (result === 'changed') turn += 1;
    return { result, marks: result === 'changed' ? marksOf(answer['marks']) : NO_MARKS };
  };
  return {
    marks: page ? marksOf(page.marks) : NO_MARKS,
    save: marks => {
      const own = turn;
      // At once with none before it: the page can be on its way out, or a Return come next.
      const sent = waiting ? last.then(() => send(marks, own)) : send(marks, own);
      waiting += 1;
      const done = () => {
        waiting -= 1;
      };
      last = sent.then(done, done);
      return sent;
    },
  };
}
