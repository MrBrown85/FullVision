// The pages a student has in themselves, small, as the phone app shows them beside what the teacher is adding.
import { whenCame } from '../data-api/addWorkParts.ts';
import type { Cell } from '../data-api/marks.ts';
import type { PagesIn, Pictures } from '../data-api/workPictures.ts';
import type { PageId } from './ids.ts';
import { toPageId } from './ids.ts';
import { layer } from './parts.ts';
import { letGo, openPicture } from './studentWork.ts';
import { pagesIn } from './whatCame.ts';

export type { PagesIn, Pictures } from '../data-api/workPictures.ts';

export function readPagesIn({ classId, studentId, assessmentId }: Cell): PagesIn {
  const sent = layer().handins.latest(classId, { student: studentId, work: assessmentId });
  return { when: whenCame(sent?.at ?? ''), pages: sent ? pagesIn(sent).map(({ id }) => toPageId(id)) : [] };
}

export function holdPictures(): Pictures {
  const held = new Map<PageId, Promise<string | null>>();
  const keepOnly = (shown: readonly (PageId | null)[]) => {
    for (const [id, picture] of held)
      if (!shown.includes(id)) {
        held.delete(id);
        picture.then(address => address && letGo(address)).catch(reportError);
      }
  };
  return {
    show: (root, cell, pageOf) => {
      const images = [...root.querySelectorAll<HTMLImageElement>('img[data-work-pic]')];
      keepOnly(images.map(pageOf));
      for (const img of images) {
        const id = pageOf(img);
        if (!id) continue;
        const picture = held.get(id) ?? openPicture(cell, id, 'thumb');
        held.set(id, picture);
        picture
          .then(address => {
            if (address && img.isConnected && held.get(id) === picture) img.src = address;
          })
          .catch(reportError);
      }
    },
    letGo: () => keepOnly([]),
  };
}
