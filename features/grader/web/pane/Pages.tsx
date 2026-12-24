import { useState } from 'react';
import type { PageId } from '../../../../data-api/ids.ts';
import type { Cell } from '../../../../data-api/marks.ts';
import type { GraderWorkSide } from '../../model/studentWork.ts';
import type { Room } from '../../model/view.ts';
import { LETTER, pageSize, rowsWidth } from '../../model/view.ts';
import type { Pictures } from '../pictures.ts';
import { PageMarks } from './PageMarks.tsx';
import type { ShownPage } from './Sheet.tsx';
import { Sheet } from './Sheet.tsx';
import css from './StudentWork.module.css';
import type { Look } from './useLook.ts';
import type { Marking } from './useMarking.ts';
import type { WorkPane } from './useWorkPane.ts';
import { Writing } from './Writing.tsx';

/** The pages' own shapes, once their pictures say: the hand-in may not. */
function useShapes() {
  const [shapes, setShapes] = useState<Readonly<Record<PageId, number>>>({});
  return {
    shapeOf: ({ id, shape }: ShownPage) => shapes[id] ?? shape,
    shaped: (page: ShownPage) => (shape: number) => {
      const now = shapes[page.id] ?? page.shape;
      if (Math.abs(shape / now - 1) > 0.01) setShapes({ ...shapes, [page.id]: shape });
    },
  };
}

/** The writing first, then the photos. */
export function Pages(props: {
  readonly cell: Cell;
  readonly work: GraderWorkSide;
  readonly pictures: Pictures;
  readonly look: Look;
  readonly at: WorkPane;
  readonly room: Room;
  readonly marking: Marking;
}) {
  const { cell, work, pictures, look, at, room, marking } = props;
  const { shapeOf, shaped } = useShapes();
  const sizeOf = (shape: number, turn: number) => pageSize(at, room, shape, turn, at.count);
  const sheet = sizeOf(LETTER, 0).sheet;
  const photos = work.pages.map(page => ({ page, size: sizeOf(shapeOf(page), look.turnOf(page.id)) }));
  const widths = [...work.writings.map(() => sheet.width), ...photos.map(({ size }) => size.sheet.width)];
  return (
    <div
      className={css['pages']}
      data-fit={at.fit}
      style={at.fit === 'all' ? { minWidth: rowsWidth(widths) } : undefined}
    >
      {work.writings.map(({ id, by }) => (
        <Writing key={id} cell={cell} id={id} by={by} size={sheet} zoom={at.zoom} />
      ))}
      {photos.map(({ page, size }) => {
        const tile = {
          onOpen: marking.tools.isDown ? null : () => at.open(page.id),
          onRotate: () => at.rotate(page.id),
        };
        return (
          <Sheet
            key={page.id}
            cell={cell}
            page={page}
            pictures={pictures}
            size={size}
            turn={look.turnOf(page.id)}
            tile={at.fit === 'all' ? tile : null}
            onShape={shaped(page)}
          >
            <PageMarks page={page.id} marking={marking} tall={1 / shapeOf(page)} turn={look.turnOf(page.id)} />
          </Sheet>
        );
      })}
    </div>
  );
}
