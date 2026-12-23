import type { RefObject } from 'react';
import { useEffect, useMemo, useRef } from 'react';
import {
  followBulletins,
  readBulletins,
  readBulletinsState,
  readDeviceDay,
  readReaders,
} from '../../../data-api/bulletins.ts';
import type { ClassId } from '../../../data-api/ids.ts';
import { isLocked } from '../../../data-api/open.ts';
import { useDoor } from '../../../data-api/useDoor.ts';
import { feedOf } from '../model/feed.ts';
import css from './BulletinCard.module.css';

/** The class's bulletins, asked for again while they are on screen. Nothing is asked until the class is open. */
export function useBulletins(classId: ClassId) {
  const state = useDoor(() => readBulletinsState(classId));
  const bulletins = useDoor(() => readBulletins(classId));
  const readers = useDoor(() => readReaders(classId));
  const today = useDoor(readDeviceDay);
  const isWaiting = useDoor(isLocked);
  useEffect(() => (isWaiting ? undefined : followBulletins(classId)), [classId, isWaiting]);
  const feed = useMemo(() => feedOf(state, bulletins, today), [state, bulletins, today]);
  return { state, readers, feed };
}

/** A bulletin that comes while the page is open glides in. The ones it opened with don't. */
export function useGlide(column: RefObject<HTMLElement | null>, isHere: boolean, feed: unknown): void {
  const known = useRef<ReadonlySet<string> | null>(null);
  useEffect(() => {
    if (!isHere) return;
    const cards = [...(column.current?.querySelectorAll('article') ?? [])];
    for (const { id, classList } of cards)
      if (known.current && !known.current.has(id)) classList.add(css['glide'] ?? '');
    known.current = new Set(cards.map(({ id }) => id));
  }, [column, isHere, feed]);
}
