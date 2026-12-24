import type { RefObject } from 'react';
import { useEffect, useEffectEvent } from 'react';
import { markKeyDoes } from '../../model/markUp.ts';
import { focusOf } from '../useKeys.ts';
import type { Marking } from './useMarking.ts';

const BOX = 'textarea, select, [contenteditable="true"], input:not([type="checkbox"])';

/** Mark Up's own keys, before the Grader's. `isOffered`: there are pages to mark. */
export function useMarkKeys(pane: RefObject<HTMLElement | null>, marking: Marking, isOffered: boolean): void {
  const onKeyDown = useEffectEvent((event: KeyboardEvent) => {
    const { target } = event;
    const page = pane.current?.closest<HTMLElement>('[role="dialog"]');
    if (!isOffered || !page || !(target instanceof Element) || event.altKey) return;
    const at = { focus: focusOf(target, page), isTyping: target.matches(BOX), isDown: marking.tools.isDown };
    const held = { hasShift: event.shiftKey, hasCommand: event.metaKey || event.ctrlKey };
    const does = markKeyDoes(event.key, at, held);
    if (!does) return;
    // With no mark to undo, it is the Grader's last change.
    if (does === 'undo' || does === 'redo') {
      if (!marking.step(does)) return;
    } else if (does === 'toggle') marking.tools.toggle();
    else if (does === 'close') marking.tools.close();
    else marking.pick('hand');
    event.preventDefault();
    event.stopPropagation();
  });
  useEffect(() => {
    window.addEventListener('keydown', onKeyDown, { capture: true });
    return () => window.removeEventListener('keydown', onKeyDown, { capture: true });
  }, []);
}
