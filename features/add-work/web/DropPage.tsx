import type { DragEvent, ReactNode } from 'react';
import { useState } from 'react';
import type { PieceShown } from '../model/split.ts';
import css from './DropPage.module.css';
import { SCAN_PAGE } from './drops.ts';

/** The page held now: a browser tells what is dragged only once it is dropped. */
let held: number | null = null;

export const holdPage = (no: number | null): void => {
  held = no;
};

/** Takes a page of this scan dragged from another piece, and nothing else: a file, a picture or words do nothing. */
export function DropPage(props: {
  readonly piece: PieceShown;
  readonly isOff: boolean;
  readonly onPage: (no: number) => void;
  readonly children: ReactNode;
}) {
  const { piece, isOff, onPage } = props;
  const [isOver, setIsOver] = useState(false);
  const mayTake = ({ dataTransfer }: DragEvent) =>
    held !== null && dataTransfer.types.includes(SCAN_PAGE) && !piece.pages.includes(held) && !piece.isFull && !isOff;
  return (
    <div role="listitem" data-piece={piece.at}>
      <div
        className={css['zone']}
        role="presentation"
        data-twice={piece.isTwice || undefined}
        data-over={isOver || undefined}
        onDragOver={event => {
          if (!mayTake(event)) return;
          event.preventDefault();
          event.dataTransfer.dropEffect = 'move';
          setIsOver(true);
        }}
        onDragLeave={event => {
          const to = event.relatedTarget;
          if (!(to instanceof Node) || !event.currentTarget.contains(to)) setIsOver(false);
        }}
        onDrop={event => {
          setIsOver(false);
          const no = Number(event.dataTransfer.getData(SCAN_PAGE));
          if (mayTake(event) && no === held) onPage(no);
        }}
      >
        {isOver && <p className={css['words']}>{`Drop to ${piece.makeIt}`}</p>}
        {props.children}
      </div>
    </div>
  );
}
