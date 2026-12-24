import type { RefObject } from 'react';
import { useEffect, useEffectEvent, useState } from 'react';

/** Where files are held over the Inbox: over one of its places to drop them, by its name, or over none ('' ). */
export interface FilesOver {
  readonly target: string;
}

/** Whatever ends a drag without saying so: the pointer moves freely only once it is over. */
const ENDS = ['dragstart', 'dragend', 'pointermove', 'pointerdown', 'keydown', 'blur'] as const;
const LEFT_ALONE = 'input[type="file"], label, dialog, [role="dialog"], [aria-modal="true"]';

/** Another place on the page has taken it, or takes files of its own. */
const isOthers = ({ defaultPrevented, target }: DragEvent): boolean =>
  defaultPrevented || (target instanceof Element && target.closest(LEFT_ALONE) !== null);

/** Watches files from the computer held over `tile`. One let go anywhere else on the page is refused, so the browser
 * doesn't open it in place of the page. A picture dragged from the page itself is never taken for files, nor are words. */
export function useFileDrag(
  tile: RefObject<HTMLElement | null>,
  /** Where a file let go anywhere on the tile goes, when it has one place for them all. */
  whole: string | null,
  onDrop: (target: string, data: DataTransfer) => void,
): FilesOver | null {
  const [over, setOver] = useState<FilesOver | null>(null);
  const drop = useEffectEvent((target: string, data: DataTransfer) => onDrop(target, data));
  const wholeNow = useEffectEvent(() => whole ?? '');
  useEffect(() => {
    let isOwn = false; // a drag that began on this page
    const hasFiles = (event: DragEvent) => !isOwn && Boolean(event.dataTransfer?.types.includes('Files'));
    const insideOf = (event: DragEvent) => event.target instanceof Element && tile.current?.contains(event.target);
    const targetOf = ({ target }: DragEvent) =>
      (target instanceof Element && target.closest<HTMLElement>('[data-target]')?.dataset['target']) || wholeNow();
    const end = () => setOver(null);
    const move = (event: DragEvent) => {
      if (!hasFiles(event) || isOthers(event)) return;
      event.preventDefault();
      const now = insideOf(event) ? { target: targetOf(event) } : null;
      if (event.dataTransfer) event.dataTransfer.dropEffect = now?.target ? 'copy' : 'none';
      setOver(was => (was?.target === now?.target ? was : now));
    };
    const land = (event: DragEvent) => {
      end();
      if (!hasFiles(event) || isOthers(event)) return;
      event.preventDefault();
      const target = insideOf(event) ? targetOf(event) : '';
      if (target && event.dataTransfer) drop(target, event.dataTransfer);
    };
    const leave = (event: DragEvent) => event.relatedTarget === null && end();
    const own = ({ type }: Event) => {
      isOwn = type === 'dragstart';
      end();
    };
    const listeners = [
      ['dragenter', move],
      ['dragover', move],
      ['drop', land],
      ['dragleave', leave],
    ] as const;
    for (const [name, listener] of listeners) window.addEventListener(name, listener);
    for (const name of ENDS) window.addEventListener(name, own, true);
    return () => {
      for (const [name, listener] of listeners) window.removeEventListener(name, listener);
      for (const name of ENDS) window.removeEventListener(name, own, true);
    };
  }, [tile]);
  return over;
}
