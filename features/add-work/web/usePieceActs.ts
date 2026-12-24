import type { RefObject } from 'react';
import { flushSync } from 'react-dom';
import type { StudentId } from '../../../data-api/ids.ts';
import { blankKept, onePageFewer, onePageMore, pieceNamed } from '../model/scan.ts';
import type { PieceShown, SheetShown } from '../model/split.ts';
import type { Viewed } from './PageView.tsx';
import type { Split } from './useSplit.ts';

/** What the parts of a piece can ask for. */
export interface PieceActs {
  readonly onName: (piece: PieceShown, studentId: StudentId | null, then: 'next' | number) => void;
  /** The next piece with no name, or Match the Named Pieces when there is none. */
  readonly onNext: (piece: PieceShown) => void;
  readonly onPiece: (at: number) => void;
  readonly onFewer: (piece: PieceShown) => void;
  readonly onMore: (piece: PieceShown) => void;
  readonly onSee: (piece: PieceShown, no: number) => void;
  readonly onKeep: (sheet: SheetShown, isKept: boolean) => void;
}

const focus = (element: HTMLElement | null | undefined): void => {
  element?.focus();
  element?.scrollIntoView({ block: 'nearest' });
};

export function usePieceActs(
  list: RefObject<HTMLElement | null>,
  { scan, pages, change }: Split,
  see: (viewed: Viewed) => void,
): PieceActs {
  const boxOf = (at: number) => list.current?.querySelector<HTMLElement>(`[data-piece="${at}"] input`);
  const next = (from: number) => {
    const boxes = [...(list.current?.querySelectorAll<HTMLInputElement>('[data-piece] input') ?? [])];
    const order = [...boxes.slice(from + 1), ...boxes.slice(0, from + 1)];
    const match = document.querySelector<HTMLElement>('[data-match]:enabled');
    focus(order.find(box => !box.value) ?? match ?? boxOf(from));
  };
  return {
    onName: ({ at }, studentId, then) => {
      flushSync(() => change(pieceNamed(scan, at, studentId)));
      if (then === 'next') next(at);
      else focus(boxOf(then) ?? boxOf(at));
    },
    onNext: ({ at }) => next(at),
    onPiece: at => focus(boxOf(at)),
    onFewer: ({ at }) => change(onePageFewer(scan, at)),
    onMore: ({ at }) => change(onePageMore(scan, at)),
    onSee: ({ at, name, pages: own }, no) =>
      see({
        title: [`Piece ${at + 1}`, name].filter(Boolean).join(', '),
        pages: own.flatMap(each => {
          const blob = pages.get(each)?.blob;
          return blob ? [{ blob, label: `Page ${each}` }] : [];
        }),
        at: Math.max(0, own.indexOf(no)),
      }),
    onKeep: ({ no }, isKept) => change(blankKept(scan, no, isKept)),
  };
}
