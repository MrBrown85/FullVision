import { useEffect, useEffectEvent, useRef } from 'react';
import type { KeptWork } from '../../../data-api/keptWork.ts';
import { holdKeptWork, letKeptWorkGo, openKeptWork, readKeptWork } from '../../../data-api/keptWork.ts';
import type { WorkPlace } from '../../../data-api/sameAssessment.ts';
import type { Adding } from '../model/run.ts';
import { broughtBack } from '../model/run.ts';
import { studentsOn } from '../model/where.ts';
import type { Change } from './useNews.ts';
import type { PagesOf } from './usePages.ts';

interface Page {
  readonly setAdding: Change;
  readonly keep: (pages: PagesOf) => void;
  /** There are students to put it on. */
  readonly isReady: boolean;
}

/** Work this device keeps because the server refused it after the teacher had left: back on its student as the page opens,
 * and gone from the device once it is added or taken off. */
export function useKept(places: readonly WorkPlace[], adding: Adding, { setAdding, keep, isReady }: Page): void {
  const { pile, run } = adding;
  const onPage = [...new Set(pile.files.flatMap(({ kept }) => kept || []))];
  const back = useEffectEvent(async (place: WorkPlace, { upload, studentId }: KeptWork, isLeft: () => boolean) => {
    const pages = await openKeptWork(upload);
    if (isLeft() || !pages.length) return;
    const id = crypto.randomUUID();
    const shortName = studentsOn(places).find(each => each.studentId === studentId)?.shortName ?? '';
    const file = { id, name: '', pages: pages.length, refusal: '' };
    keep(new Map([[id, pages]]));
    setAdding(was => {
      const isHere = was.pile.files.some(({ kept }) => kept === upload) || was.run.tries.some(t => t.upload === upload);
      return isHere ? was : broughtBack(was, { ...place, studentId }, shortName, file, upload);
    });
  });
  const where = places.map(({ classId, assessmentId }) => `${classId} ${assessmentId}`).join('|');
  const bringBack = useEffectEvent((isLeft: () => boolean) => {
    for (const place of places) for (const work of readKeptWork(place)) back(place, work, isLeft).catch(reportError);
  });
  useEffect(() => {
    if (!isReady) return;
    let isLeft = false;
    bringBack(() => isLeft);
    return () => {
      isLeft = true;
    };
  }, [where, isReady]);

  const refused = run.tries.flatMap(({ upload, refused: why }) => (why && upload ? upload : [])).join(' ');
  useEffect(() => {
    if (refused) holdKeptWork(refused.split(' '));
  }, [refused]);

  const before = useRef<readonly string[]>([]);
  const now = onPage.join(' ');
  useEffect(() => {
    const here = now.split(' ').filter(Boolean);
    const gone = before.current.filter(upload => !here.includes(upload));
    before.current = here;
    if (gone.length) letKeptWorkGo(gone).catch(reportError);
  }, [now]);
}
