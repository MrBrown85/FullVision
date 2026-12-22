import type { ComponentType, KeyboardEvent, MouseEvent, PointerEvent, ReactNode, RefObject } from 'react';
import { useMemo, useState } from 'react';
import type { StudentId } from '../../../data-api/ids.ts';
import type { Waiting } from '../../../data-api/waiting.ts';
import type { Range } from '../model/gridSize.ts';
import { EDGE } from '../model/gridSize.ts';
import { kindsWaiting } from '../model/waiting.ts';
import { AverageRow } from './AverageRow.tsx';
import { CellTip } from './CellTip.tsx';
import type { AverageProps, CellProps } from './gridContext.ts';
import { GridContext } from './gridContext.ts';
import { NameMenu } from './NameMenu.tsx';
import css from './Sheet.module.css';
import { cellId, StudentRow } from './StudentRow.tsx';
import type { GridSheet } from './useChosen.ts';
import type { useGridKeys } from './useGridKeys.ts';
import type { useNameMenu } from './useNameMenu.ts';
import { useOnScreen } from './useOnScreen.ts';

interface Props extends GridSheet {
  readonly label: string;
  readonly waiting: Waiting;
  readonly studentPage: (studentId: StudentId) => string;
  readonly box: RefObject<HTMLDivElement | null>;
  readonly keys: ReturnType<typeof useGridKeys>;
  /** The view's own score, and its Class Average. */
  readonly Cell: ComponentType<CellProps>;
  readonly Average: ComponentType<AverageProps>;
  /** The headings, given the columns to draw and the one the pointer is on. */
  readonly head: (columns: readonly number[], lit: number | null) => ReactNode;
  /** The column of a heading the pointer is on, where that isn't the one it is drawn over. */
  readonly headingAt?: (event: PointerEvent) => number | null;
  /** The column whose menu is open: it stays lit. */
  readonly held?: number | null | undefined;
  readonly onMenu?: (event: MouseEvent<HTMLElement> | KeyboardEvent<HTMLElement>) => void;
  readonly nameMenu: ReturnType<typeof useNameMenu>;
}

/** The part that scrolls: the headings stay at the top, the names at the left, and only what is in view is drawn. */
export function Sheet(props: Props) {
  const { students, columns, box, nameMenu } = props;
  const [lit, setLit] = useState<number | null>(null);
  const { place, choose, onKeyDown } = props.keys;
  const onMenu: typeof nameMenu.open = event => {
    props.onMenu?.(event);
    nameMenu.open(event);
  };
  return (
    <>
      <div
        ref={box}
        role="grid"
        tabIndex={0}
        className={css['box']}
        // A heading the keyboard goes to is not left under the names.
        style={{ scrollPaddingLeft: props.names + 8 }}
        aria-label={props.label}
        aria-rowcount={students.length + 2}
        aria-colcount={columns.length + 1}
        aria-activedescendant={place ? cellId(place.row, place.column) : undefined}
        onKeyDown={event => {
          onMenu(event);
          onKeyDown(event);
        }}
        onContextMenu={onMenu}
        onFocus={event => {
          const byKeyboard = event.target === event.currentTarget && event.currentTarget.matches(':focus-visible');
          if (byKeyboard && !place) choose({ row: 0, column: 0 });
        }}
        onPointerMove={event => setLit(columnUnder(event) ?? props.headingAt?.(event) ?? null)}
        onPointerLeave={() => setLit(null)}
        onClick={event => {
          nameMenu.open(event);
          const cell = event.target instanceof Element && event.target.closest<HTMLElement>('[data-row]');
          if (cell) choose({ row: Number(cell.dataset['row']), column: Number(cell.dataset['column']) });
        }}
      >
        <Drawn {...props} lit={props.held ?? lit} />
      </div>
      <NameMenu menu={nameMenu} studentPage={props.studentPage} />
    </>
  );
}

function Drawn(props: Props & { readonly lit: number | null }) {
  const { classId, students, names, titles, row, lit } = props;
  const { place, typing, tip, actions } = props.keys;
  const seen = useOnScreen(props.box, props);
  const rows = useDrawn(seen.rows, place?.row);
  const drawnColumns = useDrawn(seen.columns, place?.column);
  const head = titles + EDGE;
  const drawn = { classId, columns: props.columns, drawn: drawnColumns, names, height: row, isTall: props.isTall, lit };
  return (
    <div className={css['sheet']} style={{ width: sheetWidth(props), height: head + (students.length + 1) * row }}>
      <div className={css['names']} style={{ width: names }} />
      {props.head(drawnColumns, lit)}
      <GridContext value={actions}>
        {rows.map(index => {
          const student = students[index];
          const isHere = index === place?.row;
          return (
            student && (
              <StudentRow
                key={student.id}
                {...drawn}
                Cell={props.Cell}
                student={student}
                href={props.studentPage(student.id)}
                row={index}
                top={head + index * row}
                chosen={isHere ? place.column : null}
                typing={isHere ? typing : null}
                isHeld={index === props.nameMenu.opened?.row}
                waits={kindsWaiting(props.waiting, student.id).join(' ')}
              />
            )
          );
        })}
      </GridContext>
      <AverageRow {...drawn} Average={props.Average} row={students.length} top={head + students.length * row} />
      {tip && <CellTip tip={tip} box={props.box} names={names} head={head} row={row} columns={props.columns} />}
    </div>
  );
}

/** Slanted titles lean past the last column by their height, and the sheet scrolls that much further to show them. */
function sheetWidth({ names, columns, titles, headingAt }: Props): number {
  const last = columns.at(-1);
  return names + (last ? last.left + last.width : 0) + (headingAt ? titles : 0);
}

/** The ones in view, and the chosen one wherever it is: it keeps the keyboard, and what is typed in it. */
function useDrawn({ from, to }: Range, chosen: number | undefined): readonly number[] {
  const isElsewhere = chosen !== undefined && chosen >= 0 && (chosen < from || chosen >= to);
  const extra = isElsewhere ? chosen : null;
  return useMemo(() => {
    const drawn = Array.from({ length: Math.max(0, to - from) }, (_, i) => from + i);
    return extra === null ? drawn : [...drawn, extra];
  }, [from, to, extra]);
}

/** The column of the score, or the upright heading, under the pointer. */
function columnUnder({ target }: PointerEvent): number | null {
  const on = target instanceof Element && target.closest<HTMLElement>('[data-column]');
  return on ? Number(on.dataset['column']) : null;
}
