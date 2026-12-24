// The pictures of students' pages while the Grader is open. Each is kept under the student and the page it was asked for,
// so one that comes late can only be shown for them, and one seen already isn't fetched again.
import type { Cell } from '../../../data-api/marks.ts';
import type { PageId } from '../../../data-api/ids.ts';
import type { PictureSize } from '../../../data-api/studentWork.ts';
import { letGo, openPicture } from '../../../data-api/studentWork.ts';

export interface Picture {
  readonly state: 'opening' | 'here' | 'failed';
  /** '' unless it is here. */
  readonly address: string;
}

const OPENING: Picture = { state: 'opening', address: '' };
const FAILED: Picture = { state: 'failed', address: '' };

/** Whole and small together: a whole page is about half a megabyte. */
const KEPT = 60;

const keyOf = ({ classId, assessmentId, studentId }: Cell, id: PageId, size: PictureSize): string =>
  [classId, assessmentId, studentId, id, size].join('|');

/** What is held, by key. The longest unseen is let go first, and never one on screen. */
function makeHeld(release: (address: string) => void) {
  const held = new Map<string, Picture>();
  const [onScreen, listeners] = [new Map<string, number>(), new Set<() => void>()];
  let opening = 0;
  return {
    /** Goes up each time everything is let go. */
    opening: () => opening,
    get: (key: string): Picture | undefined => held.get(key),
    put: (key: string, picture: Picture) => {
      held.set(key, picture);
      for (const listener of listeners) listener();
    },
    toEnd: (key: string, picture: Picture) => {
      held.delete(key);
      held.set(key, picture);
    },
    makeRoom: () => {
      for (const [key, { state, address }] of held) {
        if (held.size <= KEPT) return;
        if (state === 'opening' || onScreen.has(key)) continue;
        release(address);
        held.delete(key);
      }
    },
    keepOnScreen: (key: string) => {
      onScreen.set(key, (onScreen.get(key) ?? 0) + 1);
      return () => {
        const left = (onScreen.get(key) ?? 1) - 1;
        if (left) onScreen.set(key, left);
        else onScreen.delete(key);
      };
    },
    onChange: (listener: () => void) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    empty: () => {
      opening += 1;
      for (const { address } of held.values()) release(address);
      held.clear();
    },
  };
}

export function makePictures(door = { letGo, openPicture }) {
  const held = makeHeld(address => {
    if (address) door.letGo(address);
  });

  const ask = (cell: Cell, id: PageId, size: PictureSize) => {
    const [key, opening] = [keyOf(cell, id, size), held.opening()];
    const had = held.get(key);
    if (had && had.state !== 'failed') return held.toEnd(key, had);
    held.put(key, OPENING);
    const came = (address: string | null) => {
      // The Grader has closed since.
      if (opening !== held.opening()) {
        if (address) door.letGo(address);
        return;
      }
      held.put(key, address ? { state: 'here', address } : FAILED);
      held.makeRoom();
    };
    door.openPicture(cell, id, size).then(came, () => came(null));
  };

  return {
    ask,
    read: (cell: Cell, id: PageId, size: PictureSize): Picture => held.get(keyOf(cell, id, size)) ?? OPENING,
    /** What came is no picture. */
    broke: (cell: Cell, id: PageId, size: PictureSize) => {
      const key = keyOf(cell, id, size);
      const address = held.get(key)?.address;
      if (address) door.letGo(address);
      held.put(key, FAILED);
    },
    /** Asks for a page and keeps it while it is on screen, until the function it answers with is called. */
    show: (cell: Cell, id: PageId, size: PictureSize) => {
      const hide = held.keepOnScreen(keyOf(cell, id, size));
      ask(cell, id, size);
      return hide;
    },
    onChange: held.onChange,
    /** Lets every picture go. */
    shut: held.empty,
  };
}

export type Pictures = ReturnType<typeof makePictures>;
