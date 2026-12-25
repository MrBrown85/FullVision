import type { RefObject } from 'react';
import { useEffect, useRef } from 'react';
import { followBulletins, leaveBulletins } from '../../../data-api/bulletins.ts';
import type { ClassId } from '../../../data-api/ids.ts';
import { isLocked } from '../../../data-api/open.ts';
import { useDoor } from '../../../data-api/useDoor.ts';
import type { BulletinsPage } from '../model/feed.ts';
import { readBulletinsPage } from '../model/feed.ts';
import css from './BulletinCard.module.css';

/** The class's bulletins, asked for again while they are on screen. Nothing is asked until the class is open. */
export function useBulletins(classId: ClassId): BulletinsPage {
  const isWaiting = useDoor(isLocked);
  useEffect(() => {
    if (isWaiting) return;
    const ticket = followBulletins(classId);
    return () => leaveBulletins(ticket);
  }, [classId, isWaiting]);
  return useDoor(() => readBulletinsPage(classId));
}

/** When what had the keyboard goes from a bulletin that is still here, its ⋯ takes it. */
export function useKeyboardKept(column: RefObject<HTMLElement | null>): void {
  useEffect(() => {
    const place = column.current;
    if (!place) return undefined;
    let held: { readonly control: Element; readonly key: string } | null = null;
    const hold = ({ target }: FocusEvent) => {
      const card = target instanceof Element ? target.closest<HTMLElement>('article') : null;
      held = card && target instanceof Element ? { control: target, key: card.dataset['key'] ?? '' } : null;
    };
    const watch = new MutationObserver(() => {
      const { activeElement } = document;
      if (!held || held.control.isConnected || (activeElement && activeElement !== document.body)) return;
      const { key } = held;
      held = null;
      const card = [...place.querySelectorAll<HTMLElement>('article')].find(({ dataset }) => dataset['key'] === key);
      card?.querySelector<HTMLElement>('[aria-haspopup]')?.focus({ preventScroll: true });
    });
    document.addEventListener('focusin', hold);
    watch.observe(place, { childList: true, subtree: true });
    return () => {
      document.removeEventListener('focusin', hold);
      watch.disconnect();
    };
  }, [column]);
}

/** A bulletin that comes while the page is open glides in. The ones it opened with don't. */
export function useGlide(column: RefObject<HTMLElement | null>, isHere: boolean, feed: unknown): void {
  const known = useRef<ReadonlySet<string> | null>(null);
  useEffect(() => {
    if (!isHere) return;
    const cards = [...(column.current?.querySelectorAll('article') ?? [])];
    const keyOf = ({ dataset }: HTMLElement) => dataset['key'] ?? '';
    for (const card of cards)
      if (known.current && !known.current.has(keyOf(card))) card.classList.add(css['glide'] ?? '');
    known.current = new Set(cards.map(keyOf));
  }, [column, isHere, feed]);
}
