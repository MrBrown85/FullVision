import { useEffect, useEffectEvent, useRef, useState } from 'react';
import type { PageId } from '../../../../data-api/ids.ts';
import type { Cell } from '../../../../data-api/marks.ts';
import type { MarkedPage, PageMark } from '../../../../data-api/pageMarks.ts';
import { loadMarks, openPage, readPageMarks } from '../../../../data-api/pageMarks.ts';
import type { Marked } from '../../model/markUp.ts';
import { afterSave, marked, NOTHING_MARKED, stepped } from '../../model/markUp.ts';

/** The marks on a student's pages, with Undo and Redo of those made since the tools came down. Each change is saved as it is made, one after another. */
export function useMarked({ classId, assessmentId }: Cell, isDown: boolean) {
  const [all, setAll] = useState<Marked>(NOTHING_MARKED);
  const pages = useRef(new Map<PageId, MarkedPage>());
  const wasDown = useRef(false);
  const onTurn = useEffectEvent(() => {
    // What is kept is shown once they are away, and is where they start from the next time.
    pages.current = new Map();
    setAll(NOTHING_MARKED);
  });
  useEffect(() => {
    if (wasDown.current === isDown) return;
    wasDown.current = isDown;
    if (isDown) loadMarks(classId, assessmentId).catch(reportError);
    onTurn();
  }, [isDown, classId, assessmentId]);
  const marksOf = (page: PageId) => all.pages[page]?.now ?? readPageMarks(classId, page);
  const keep = (page: PageId, next: Marked) => {
    const open = pages.current.get(page) ?? openPage(classId, page);
    pages.current.set(page, open);
    setAll(next);
    const now = next.pages[page]?.now ?? [];
    open
      .save(now)
      // Only while these tools are the ones down.
      .then(answer => pages.current.get(page) === open && setAll(was => afterSave(was, page, answer)))
      .catch(reportError);
  };
  const step = (does: 'undo' | 'redo'): boolean => {
    const next = stepped(all, does);
    if (next?.last) keep(next.last, next);
    return next !== null;
  };
  return {
    said: all.said,
    marksOf,
    step,
    canStep: { undo: stepped(all, 'undo') !== null, redo: stepped(all, 'redo') !== null },
    put: (page: PageId, next: readonly PageMark[]) => keep(page, marked(all, page, marksOf(page), next)),
  };
}
