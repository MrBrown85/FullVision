import type { CellWaiting } from '../../../data-api/waiting.ts';
import css from './cellBox.module.css';
import type { CellProps } from './gridContext.ts';

/** A score's cell in either view: its place in the grid, and what the grid and its styles ask of it. */
export const cellBox = (props: CellProps, waiting: CellWaiting, look: string | undefined) => ({
  role: 'gridcell',
  id: props.id,
  className: `${css['cell']} ${look}`,
  'aria-colindex': props.at + 2,
  'aria-selected': props.isChosen,
  'data-row': props.row,
  'data-column': props.at,
  'data-chosen': props.isChosen || undefined,
  'data-lit': props.isLit || undefined,
  'data-draft': waiting.draft || undefined,
  'data-to-grade': waiting.toGrade || undefined,
  'data-asked': waiting.asked === null ? undefined : true,
});
