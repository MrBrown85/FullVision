import { useRef, useState } from 'react';
import { LABELS } from '../model/labels.ts';
import type { Viewed } from './PageView.tsx';
import { PageView } from './PageView.tsx';
import { PieceCard } from './PieceCard.tsx';
import css from './Pieces.module.css';
import { Sheets } from './Sheets.tsx';
import { useGlide } from './useGlide.ts';
import { usePieceActs } from './usePieceActs.ts';
import type { Split } from './useSplit.ts';
import { useTops } from './useTops.ts';

/** The pieces, each with its name and pages. */
export function Pieces({ split }: { readonly split: Split }) {
  const { page, scan, pages } = split;
  const list = useRef<HTMLDivElement>(null);
  const [viewed, setViewed] = useState<Viewed | null>(null);
  /** The page being dragged. */
  const [dragged, setDragged] = useState<number | null>(null);
  const topOf = useTops(page.pieces.map(({ first }) => pages.get(first)));
  const acts = usePieceActs(list, split, setViewed);
  useGlide(list, '[data-sheet]', '[data-piece]');
  return (
    <div className={css['scroll']}>
      <div ref={list} className={css['grid']} role="list" aria-label={LABELS.pieces}>
        {page.pieces.map(piece => (
          <PieceCard
            key={piece.first}
            piece={piece}
            split={split}
            acts={acts}
            top={topOf(pages.get(piece.first))}
            dragged={dragged}
            onDrag={setDragged}
          />
        ))}
        {!page.pieces.length && (
          <div className={css['none']} role="listitem">
            <p>{LABELS.everyPageOut}</p>
            <Sheets
              sheets={scan.sheets.map(({ no }) => ({ no, isOut: true, mayLeaveOut: false, isUpsideDown: false }))}
              piece={null}
              split={split}
              acts={acts}
              onDrag={setDragged}
            />
          </div>
        )}
      </div>
      {viewed && <PageView viewed={viewed} onClose={() => setViewed(null)} />}
    </div>
  );
}
