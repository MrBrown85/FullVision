import type { ReactNode } from 'react';
import { useEffect, useState, useSyncExternalStore } from 'react';
import type { Cell } from '../../../../data-api/marks.ts';
import { LABELS } from '../../model/labels.ts';
import type { GraderWorkSide } from '../../model/studentWork.ts';
import type { PageSize } from '../../model/view.ts';
import { Drawn } from '../Drawn.tsx';
import type { Pictures } from '../pictures.ts';
import { Said } from '../Said.tsx';
import css from './Sheet.module.css';

export type ShownPage = GraderWorkSide['pages'][number];

/** The page's picture: the small one until the whole one is here. */
function usePicture({ classId, assessmentId, studentId }: Cell, { id }: ShownPage, pictures: Pictures) {
  const cell = { classId, assessmentId, studentId };
  const whole = useSyncExternalStore(pictures.onChange, () => pictures.read(cell, id, 'page'));
  const small = useSyncExternalStore(pictures.onChange, () => pictures.read(cell, id, 'thumb'));
  useEffect(() => {
    const own = { classId, assessmentId, studentId };
    const hides = [pictures.show(own, id, 'page')];
    if (pictures.read(own, id, 'page').state !== 'here') hides.push(pictures.show(own, id, 'thumb'));
    return () => hides.forEach(hide => hide());
  }, [pictures, classId, assessmentId, studentId, id]);
  const size = whole.state === 'here' ? ('page' as const) : ('thumb' as const);
  return {
    address: (whole.state === 'here' ? whole : small).address,
    hasFailed: whole.state === 'failed',
    broke: () => pictures.broke(cell, id, size),
    again: () => pictures.ask(cell, id, 'page'),
  };
}

export interface SheetProps {
  readonly cell: Cell;
  readonly page: ShownPage;
  readonly pictures: Pictures;
  readonly size: PageSize;
  /** Over the sheets after it, so a note that runs off its foot isn't covered by the next. */
  readonly over: number;
  /** In degrees. */
  readonly turn: number;
  /** In Side by Side: what a press on it and its own Rotate do. */
  readonly tile: { readonly onOpen: (() => void) | null; readonly onRotate: () => void } | null;
  /** The picture's own shape, once it is here. */
  readonly onShape: (shape: number) => void;
  /** Over the picture, turning with it. */
  readonly children?: ReactNode;
}

/** One page, at its size, turned inside its sheet. A grey sheet until there is a picture. */
export function Sheet({ cell, page, pictures, size, over, turn, tile, onShape, children }: SheetProps) {
  const { address, hasFailed, broke, again } = usePicture(cell, page, pictures);
  const [isHere, setHere] = useState(false);
  return (
    <figure className={css['sheet']} data-sheet="photo" style={{ ...size.sheet, zIndex: over }} aria-label={page.name}>
      <div
        className={css['page']}
        data-page={page.id}
        data-turn={turn}
        style={{ ...size.page, transform: `translate(-50%, -50%) rotate(${turn}deg)` }}
      >
        {address && (
          <img
            src={address}
            alt={page.name}
            className={css['picture']}
            data-here={isHere || undefined}
            draggable={false}
            onLoad={({ currentTarget: { naturalWidth, naturalHeight } }) => {
              setHere(true);
              onShape(naturalWidth / naturalHeight);
            }}
            onError={broke}
          />
        )}
        {children}
      </div>
      {hasFailed && (
        <div className={css['failed']} data-own-press>
          <Said words={LABELS.pageFailed} onAgain={again} />
        </div>
      )}
      {tile && !hasFailed && <TilePresses name={page.name} tile={tile} />}
    </figure>
  );
}

const TilePresses = ({ name, tile }: { readonly name: string; readonly tile: NonNullable<SheetProps['tile']> }) => (
  <>
    {tile.onOpen && (
      <button type="button" className={css['open']} data-page-press aria-label={name} onClick={tile.onOpen} />
    )}
    <button
      type="button"
      className={css['turn']}
      aria-label={`${LABELS.rotate} ${name}`}
      title={LABELS.rotate}
      onClick={tile.onRotate}
    >
      <Drawn name="rotate" size={16} />
    </button>
  </>
);
