import type { ReactNode, RefObject } from 'react';
import { EDGE, NAMES } from '../model/gridSize.ts';
import { LABELS } from '../model/labels.ts';
import type { Show } from '../model/waiting.ts';
import { EdgeHandle } from './EdgeHandle.tsx';
import css from './GridFrame.module.css';
import type { Edge } from './useGridSizes.ts';

/** Round either view's sheet, which scrolls under it: the corner over the names, and the names' edge, which drags. */
export function GridFrame(props: {
  readonly frame: RefObject<HTMLDivElement | null>;
  /** The kind of work Show's pointer rests on: everything else dims. */
  readonly preview: Show;
  /** Newest First and the sort buttons. */
  readonly corner: ReactNode;
  readonly names: Edge;
  /** The headings' height. */
  readonly titles: number;
  readonly children: ReactNode;
}) {
  const { names } = props;
  return (
    <div ref={props.frame} className={css['grid']} data-preview={props.preview}>
      <div className={css['corner']} style={{ width: names.size, height: props.titles + EDGE }}>
        {props.corner}
      </div>
      {props.children}
      <EdgeHandle
        {...names}
        {...NAMES}
        way="across"
        at={names.size}
        label={LABELS.namesWidth}
        tip={LABELS.namesWidthTip}
      />
    </div>
  );
}
