import { useEffect, useState } from 'react';
import type { WorkPage } from '../../../data-api/workPages.ts';
import { topOf } from '../../../data-api/workPages.ts';

/** The sharp top of each piece's first page, where the name is. Made one at a time, in the pieces' order; until then, and
 * when one can't be made, there is the small picture. */
export function useTops(firsts: readonly (WorkPage | undefined)[]): (page: WorkPage | undefined) => Blob | undefined {
  const [tops, setTops] = useState<ReadonlyMap<WorkPage, Blob>>(new Map());
  const next = firsts.find(page => page && !tops.has(page));
  useEffect(() => {
    if (!next) return;
    let isLeft = false;
    topOf(next)
      .then(top => (isLeft ? undefined : setTops(was => new Map(was).set(next, top ?? next.thumb))))
      .catch(reportError);
    return () => {
      isLeft = true;
    };
  }, [next]);
  return page => page && (tops.get(page) ?? page.thumb);
}
