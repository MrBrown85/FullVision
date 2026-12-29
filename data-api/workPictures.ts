// The pages a student has in themselves, small, as the phone app shows them beside what the teacher is adding.
import { whenCame } from './addWorkParts.ts';
import { fieldsOf, listOf, textOf } from './check.ts';
import type { PageId } from './ids.ts';
import { toPageId } from './ids.ts';
import './layer.ts';
import { getStudentSubmission } from '../shared/data-student-work.ts';
import { WorkThumbs } from '../shared/work-thumbs.ts';
import type { Cell } from './marks.ts';

export interface PagesIn {
  /** "Oct 30, 8:41 pm". '' when not known. */
  readonly when: string;
  readonly pages: readonly PageId[];
}

const workOf = ({ classId, studentId, assessmentId }: Cell) =>
  fieldsOf(getStudentSubmission(classId, studentId, assessmentId));
const filesOf = (cell: Cell) => listOf(workOf(cell)['files']).map(fieldsOf);

export const readPagesIn = (cell: Cell): PagesIn => ({
  when: whenCame(textOf(workOf(cell)['sent_at'] || workOf(cell)['created_at'])),
  pages: filesOf(cell).map(({ id }) => toPageId(id)),
});

/** One screen's pictures. */
export interface Pictures {
  /** Puts each page's picture in its <img data-work-pic>, once it comes, and lets go of those no longer shown. */
  readonly show: (root: Element, cell: Cell, pageOf: (img: Element) => PageId | null) => void;
  readonly letGo: () => void;
}

/** One already in memory shows with nothing asked. */
export function holdPictures(): Pictures {
  const held = WorkThumbs.holder();
  return {
    show: (root, cell, pageOf) => {
      held.fill(root, cell.classId, img => {
        const file = filesOf(cell).find(({ id }) => id === pageOf(img));
        return file && { id: textOf(file['id']), path: textOf(file['path']), thumb_path: textOf(file['thumb_path']) };
      });
      held.sweep();
    },
    letGo: () => held.releaseAll(),
  };
}
