// The pictures of the pages students have in, as the phone app shows them: small or whole, many at once.
import { whenCame } from './addWorkParts.ts';
import type { Fields } from './check.ts';
import { fieldsOf, listOf, textOf } from './check.ts';
import type { ClassId, PageId } from './ids.ts';
import { toPageId } from './ids.ts';
import './layer.ts';
import { getStudentSubmission } from '../shared/data-student-work.ts';
import { WorkThumbs } from '../shared/work-thumbs.ts';
import type { Cell } from './marks.ts';
import { pageFor } from './studentWork.ts';

export interface PagesIn {
  /** "Oct 30, 8:41 pm". '' when not known. */
  readonly when: string;
  readonly pages: readonly PageId[];
}

const workOf = ({ classId, studentId, assessmentId }: Cell) =>
  fieldsOf(getStudentSubmission(classId, studentId, assessmentId));

/** The pages a student has in themselves. */
export const readPagesIn = (cell: Cell): PagesIn => ({
  when: whenCame(textOf(workOf(cell)['sent_at'] || workOf(cell)['created_at'])),
  pages: listOf(workOf(cell)['files']).map(file => toPageId(fieldsOf(file)['id'])),
});

/** The page an image is for, and the student whose work it is in. */
export interface PagePlace {
  readonly cell: Cell;
  readonly pageId: PageId;
}

/** One screen's pictures. */
export interface Pictures {
  /** Puts each page's picture in its <img data-work-pic>, once it comes: small, or whole where the image says
      data-work-which="page". With data-work-first="thumb" too, the small one shows while the whole one is on its way. */
  readonly show: (root: Element, classId: ClassId, placeOf: (img: Element) => PagePlace | null) => void;
  /** Lets go of those that no image on the page shows. */
  readonly sweep: () => void;
  readonly letGo: () => void;
}

/** One with no small picture of its own shows whole. */
const pictureOf = (file: Fields) => ({
  id: textOf(file['id']),
  path: textOf(file['path']),
  thumb_path: textOf(file['thumb_path'] || file['path']),
});

/** One already in memory shows with nothing asked. */
export function holdPictures(): Pictures {
  const held = WorkThumbs.holder();
  return {
    show: (root, classId, placeOf) =>
      held.fill(root, classId, img => {
        const place = placeOf(img);
        const file = place && pageFor(place.cell, place.pageId);
        return file && pictureOf(file);
      }),
    sweep: () => held.sweep(),
    letGo: () => held.releaseAll(),
  };
}
