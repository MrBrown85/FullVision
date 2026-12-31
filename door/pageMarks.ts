// The teacher's marks on the pages of a student's work: read and saved a page at a time, each mark kept by itself. They lie
// over the photo, which never changes, and the student has them once they are returned.
import type { PageMark } from '../data-api/markShapes.ts';
import { markOf, stored } from '../data-api/markShapes.ts';
import { may } from './access.ts';
import { kept } from './changes.ts';
import type { AssessmentId, ClassId, PageId } from './ids.ts';
import { layer } from './parts.ts';
import { keepAt, putsAt, spotOf } from './pinned.ts';
import { isInStep } from './sending.ts';
import { holdsGrades } from './standing.ts';

export type { Ink, InkLine, PageMark, PageNote, PagePoint } from '../data-api/markShapes.ts';
export { INKS, LONGEST_NOTE, readLines, settled } from '../data-api/markShapes.ts';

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

const NO_MARKS: readonly PageMark[] = [];

export const readPageMarks = kept((classId: ClassId, pageId: PageId): readonly PageMark[] => {
  const spot = spotOf(classId, pageId);
  return spot ? putsAt(classId, spot).flatMap(markOf) : NO_MARKS;
});

/** Whether this page can have marks yet. One still going up can: they are sent after it. */
export const canMarkPage = kept((classId: ClassId, pageId: PageId): boolean => spotOf(classId, pageId) !== null);

/** Whether the class keeps marks at all. */
export const keepsMarks = (classId: ClassId): boolean => may(classId, 'edit');

/** never: Students See Your Mark Up is off for this piece. now: as each is made. */
export const readWhoSees = kept((classId: ClassId, assessmentId: AssessmentId): 'never' | 'onReturn' | 'now' => {
  if (layer().work.read(classId, assessmentId)?.showsMarkup === false) return 'never';
  return holdsGrades(classId) ? 'onReturn' : 'now';
});

/** The marks as the server has them now: another device may have made some. Answers whether it was asked and said. */
export const loadMarks = (classId: ClassId, _assessmentId: AssessmentId): Promise<boolean> => isInStep(classId);

/** Opens a page to be marked. Each save is kept on this device at once, and sent in its turn. Marks made on another device
    meanwhile stay beside these, and are shown the next time the page is read. */
export function openPage(classId: ClassId, pageId: PageId): MarkedPage {
  const marks = readPageMarks(classId, pageId);
  let had = marks.map(({ id }) => id);
  return {
    marks,
    save: next => {
      const spot = spotOf(classId, pageId);
      if (!spot || !may(classId, 'edit')) return Promise.resolve({ result: spot ? 'failed' : 'gone', marks: NO_MARKS });
      keepAt(classId, spot, next.map(stored), had);
      had = next.map(({ id }) => id);
      return Promise.resolve({ result: 'saved', marks: NO_MARKS });
    },
  };
}
