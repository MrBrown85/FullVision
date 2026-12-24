import { useEffect, useState } from 'react';
import type { PageId } from '../../../data-api/ids.ts';
import type { Cell } from '../../../data-api/marks.ts';
import type { PictureSize } from '../../../data-api/studentWork.ts';
import { letGo, openPicture } from '../../../data-api/studentWork.ts';

interface Held {
  readonly asked: Promise<string | null>;
  /** How many places on screen show it now. */
  users: number;
}

/** Pictures seen are kept a while, so another tab and back asks for nothing again. */
const KEPT = 60;
const held = new Map<string, Held>();

const keyOf = ({ classId, assessmentId, studentId }: Cell, id: PageId, size: PictureSize) =>
  [classId, assessmentId, studentId, id, size].join('|');

const release = (address: string | null) => {
  if (address) letGo(address);
};

/** The longest unseen is let go first, and never one on screen. */
function makeRoom(): void {
  for (const [key, { asked, users }] of held) {
    if (held.size <= KEPT) return;
    if (users) continue;
    held.delete(key);
    asked.then(release, () => {});
  }
}

/** Asks for a page's picture, once, so it is here sooner. */
export function askForPicture(cell: Cell, id: PageId, size: PictureSize): Held {
  const key = keyOf(cell, id, size);
  const now = held.get(key) ?? { asked: openPicture(cell, id, size).catch(() => null), users: 0 };
  held.delete(key);
  held.set(key, now); // the last seen
  makeRoom();
  return now;
}

/** The address of one page's picture. Undefined while it is on its way, null when it can't be had. */
export function usePicture({ classId, studentId, assessmentId }: Cell, id: PageId, size: PictureSize) {
  const [came, setCame] = useState<{ readonly of: string; readonly address: string | null } | null>(null);
  const of = keyOf({ classId, studentId, assessmentId }, id, size);
  useEffect(() => {
    let isLeft = false;
    const picture = askForPicture({ classId, studentId, assessmentId }, id, size);
    picture.users += 1;
    picture.asked.then(
      address => {
        // One that didn't come is asked for again the next time.
        if (!address) held.delete(of);
        if (!isLeft) setCame({ of, address });
      },
      () => {},
    );
    return () => {
      isLeft = true;
      picture.users -= 1;
    };
  }, [classId, studentId, assessmentId, id, size, of]);
  return came?.of === of ? came.address : undefined;
}
