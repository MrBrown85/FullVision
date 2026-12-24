import type { DragEvent, KeyboardEvent } from 'react';
import { useRef, useState } from 'react';
import { Icon } from '../../../ui/Icon.tsx';
import { LABELS } from '../model/labels.ts';
import { nameLetGo } from '../model/scan.ts';
import type { PieceShown } from '../model/split.ts';
import { SCAN_PAGE } from './drops.ts';
import { NameBox } from './NameBox.tsx';
import { Picture } from './Picture.tsx';
import css from './PieceCard.module.css';
import type { PieceActs } from './usePieceActs.ts';
import { Sheets } from './Sheets.tsx';
import type { Split } from './useSplit.ts';

/** One student's piece: the top of its first page, its name, and its pages. */
export function PieceCard(props: {
  readonly piece: PieceShown;
  readonly split: Split;
  readonly acts: PieceActs;
  readonly top: Blob | undefined;
  readonly dragged: number | null;
  readonly onDrag: (no: number | null) => void;
}) {
  const { piece, split, acts, dragged, onDrag } = props;
  const { at } = piece;
  const card = useRef<HTMLDivElement>(null);
  const drop = useDropPage(piece, split, dragged, onDrag);
  const buttons = () => [...(card.current?.querySelectorAll<HTMLButtonElement>('button:enabled') ?? [])];
  /** Up from the first button is the piece's name. */
  const onKey = (event: KeyboardEvent) => stepAmong(buttons(), event, () => acts.onPiece(at));
  return (
    <div
      ref={card}
      className={css['card']}
      role="listitem"
      data-piece={at}
      data-twice={piece.isTwice || undefined}
      data-over={drop.isOver || undefined}
      onKeyDownCapture={onKey}
      {...drop.on}
    >
      <div className={css['top']}>
        <Picture of={props.top} alt={`Top of page ${piece.first}`} />
        <span className={css['range']}>{piece.title}</span>
      </div>
      <NameBox piece={piece} split={split} acts={acts} onButtons={() => buttons()[0]?.focus()} />
      <Sticker piece={piece} split={split} />
      {drop.isOver && <p className={css['drop']}>{`Drop to ${piece.makeIt}`}</p>}
      <Sheets sheets={piece.sheets} piece={piece} split={split} acts={acts} onDrag={onDrag} />
      <Size piece={piece} acts={acts} />
    </div>
  );
}

/** The arrows move among a piece's buttons. */
function stepAmong(buttons: readonly HTMLButtonElement[], event: KeyboardEvent, onOut: () => void): void {
  const by = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[event.key];
  const at = buttons.findIndex(button => button === event.target);
  if (!by || at < 0) return;
  // A page's menu would open with an arrow of its own.
  event.preventDefault();
  event.stopPropagation();
  const next = buttons[at + by];
  if (next) next.focus();
  else if (by < 0) onOut();
}

/** What the sticker on it says. */
function Sticker({ piece, split }: { readonly piece: PieceShown; readonly split: Split }) {
  if (!piece.isBySticker && !piece.sticker) return null;
  return (
    <div className={css['sticker']}>
      {piece.isBySticker && <b>{LABELS.bySticker}</b>}
      {piece.sticker && <span>{piece.sticker}</span>}
      {piece.mayUseSticker && (
        <button type="button" className={css['use']} onClick={() => split.change(nameLetGo(split.scan, piece.at))}>
          {LABELS.useSticker}
        </button>
      )}
    </div>
  );
}

/** ‹ and › give it one page fewer or one more. */
const Size = ({ piece, acts }: { readonly piece: PieceShown; readonly acts: PieceActs }) => (
  <div className={css['size']}>
    <button
      type="button"
      className={css['fewer']}
      aria-label={`Give piece ${piece.at + 1} one page fewer`}
      title={LABELS.pageFewer}
      disabled={!piece.mayFewer}
      onClick={() => acts.onFewer(piece)}
    >
      <Icon name="next" />
    </button>
    <span>{piece.size}</span>
    <button
      type="button"
      aria-label={`Give piece ${piece.at + 1} one more page`}
      title={LABELS.pageMore}
      disabled={!piece.mayMore}
      onClick={() => acts.onMore(piece)}
    >
      <Icon name="next" />
    </button>
  </div>
);

/** Takes a page of this scan dragged from another piece, and nothing else: a file, a picture or words do nothing. */
function useDropPage(piece: PieceShown, split: Split, dragged: number | null, onDrag: (no: number | null) => void) {
  const [isOver, setIsOver] = useState(false);
  const mayTake = dragged !== null && !piece.pages.includes(dragged) && !piece.isFull && !split.turning.isTurningEvery;
  return {
    isOver: isOver && mayTake,
    on: {
      onDragOver: (event: DragEvent) => {
        if (!mayTake || !event.dataTransfer.types.includes(SCAN_PAGE)) return;
        event.preventDefault();
        event.dataTransfer.dropEffect = 'move';
        setIsOver(true);
      },
      onDragLeave: (event: DragEvent) => {
        const to = event.relatedTarget;
        if (!(to instanceof Node) || !event.currentTarget.contains(to)) setIsOver(false);
      },
      onDrop: (event: DragEvent) => {
        setIsOver(false);
        const no = Number(event.dataTransfer.getData(SCAN_PAGE));
        if (!mayTake || no !== dragged) return;
        split.movePage(no, piece.at);
        onDrag(null);
      },
    },
  };
}
