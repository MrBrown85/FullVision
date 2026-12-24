import type { RefObject } from 'react';
import { useEffect, useEffectEvent, useState } from 'react';
import { readListeningWays } from '../../../../data-api/recordings.ts';
import type { ListeningKey } from '../../model/listening.ts';
import { listeningKeyDoes, speedBy } from '../../model/listening.ts';
import { focusOf } from '../useKeys.ts';
import type { Session } from './session.ts';

const BOX = 'textarea, select, [contenteditable="true"], input:not([type="checkbox"])';
const BUTTON = 'button, a, [role="separator"], input';

/** The recording's keys, before the Grader's: Space, and those behind ?. None of the Grader's own is taken. */
export function useListeningKeys(pane: RefObject<HTMLElement | null>, session: Session, onComment: () => void) {
  const [isShown, setShown] = useState(false);
  const run = (does: ListeningKey) => {
    const speed = (way: -1 | 1) => session.listenAt({ speed: speedBy(readListeningWays().speed, way) });
    if (typeof does === 'object') {
      const part = session.card?.parts[does.part - 1];
      if (part) session.playPart(part.id);
      return;
    }
    const all = {
      play: session.toggle,
      back: () => session.jump(-1),
      forward: () => session.jump(1),
      comment: onComment,
      loop: session.nextLoop,
      slower: () => speed(-1),
      faster: () => speed(1),
      keys: () => setShown(true),
    };
    all[does]();
  };
  const onKeyDown = useEffectEvent((event: KeyboardEvent) => {
    const { target, shiftKey: hasShift, metaKey, ctrlKey, altKey } = event;
    const page = pane.current?.closest<HTMLElement>('[role="dialog"]');
    if (!session.card || !page || !(target instanceof Element) || focusOf(target, page) === 'question') return;
    const at = { isTyping: target.matches(BOX), isOnButton: target.matches(BUTTON) };
    const does = listeningKeyDoes(event, { hasShift, hasOther: metaKey || ctrlKey || altKey }, at);
    if (!does) return;
    event.preventDefault();
    event.stopPropagation();
    run(does);
  });
  useEffect(() => {
    window.addEventListener('keydown', onKeyDown, { capture: true });
    return () => window.removeEventListener('keydown', onKeyDown, { capture: true });
  }, []);
  return { isShown, show: () => setShown(true), hide: () => setShown(false) };
}
