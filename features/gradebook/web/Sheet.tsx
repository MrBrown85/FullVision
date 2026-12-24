import type { ComponentType, DOMAttributes, PointerEvent, ReactNode, RefObject } from 'react';
import { useEffect, useEffectEvent, useMemo, useRef, useState } from 'react';
import type { StudentId } from '../../../data-api/ids.ts';
import type { Waiting } from '../../../data-api/waiting.ts';
import hidden from '../../../ui/Hidden.module.css';
import type { Range } from '../model/gridSize.ts';
import { EDGE } from '../model/gridSize.ts';
import type { Place } from '../model/moves.ts';
import { kindsWaiting } from '../model/waiting.ts';
import { AverageRow } from './AverageRow.tsx';
import { CellTip } from './CellTip.tsx';
import type { CellProps, Results } from './gridContext.ts';
import { GridContext } from './gridContext.ts';
import { NameCard } from './NameCard.tsx';
import { NameMenu } from './NameMenu.tsx';
import css from './Sheet.module.css';
import { cellId, StudentRow } from './StudentRow.tsx';
import type { GridSheet } from './useChosen.ts';
import type { useGridKeys } from './useGridKeys.ts';
import type { useMenus } from './useMenus.ts';
import { useNameCard } from './useNameCard.ts';
import { useOnScreen } from './useOnScreen.ts';
import { useStaysInView } from './useStaysInView.ts';

interface Props extends GridSheet {
  readonly label: string;
  readonly waiting: Waiting;
  readonly studentPage: (studentId: StudentId) => string;
  readonly box: RefObject<HTMLDivElement | null>;
  readonly keys: ReturnType<typeof useGridKeys>;
  /** The view's own score. */
  readonly Cell: ComponentType<CellProps>;
  /** The headings, given the columns to draw and the one the pointer is on. */
  readonly head: (columns: readonly number[], lit: number | null) => ReactNode;
  /** The column of a heading the pointer is on, where that isn't the one it is drawn over. */
  readonly headingAt?: (event: PointerEvent) => number | null;
  readonly menus: ReturnType<typeof useMenus>;
  readonly results: Results;
}

/** Whether a click is the second of a double click whose first was on what was here before, as New Assessment's Create. It
    chooses a score, and opens nothing. Asked of every click, by how many there have been in that place. */
function useLeftover(): (count: number) => boolean {
  const isFirstHere = useRef(false);
  return count => {
    if (count < 2) isFirstHere.current = true; // 0 by the keyboard
    return !isFirstHere.current;
  };
}

/** What the pointer and the keys do on the sheet: the column they light, the cell they choose, and the card and the menu
    on a name. */
function useHands({ keys, students, menus, headingAt }: Props) {
  const [lit, setLit] = useState<number | null>(null);
  const { place, choose, press, onKeyDown } = keys;
  const card = useNameCard(students, place);
  const [isReached, setReached] = useState(false);
  const isLeftover = useLeftover();
  // Asked once what came with the focus is drawn: an undo chooses its own cell as it brings the keyboard here.
  const chooseFirst = useEffectEvent(() => {
    if (!place) choose({ row: 0, column: 0 });
  });
  useEffect(() => {
    if (isReached) chooseFirst();
  }, [isReached]);
  const openMenu: typeof menus.name.open = event => {
    card.close();
    menus.cell.open(event);
    menus.name.open(event);
  };
  const on: DOMAttributes<HTMLElement> = {
    onKeyDown: event => {
      openMenu(event);
      onKeyDown(event);
    },
    onKeyUp: card.onKeyUp,
    onContextMenu: openMenu,
    onFocus: event => {
      setReached(event.target === event.currentTarget && event.currentTarget.matches(':focus-visible'));
    },
    onBlur: () => {
      setReached(false);
      card.close();
    },
    onScroll: card.close,
    onPointerOver: card.onPointerOver,
    onPointerMove: event => setLit(columnUnder(event) ?? headingAt?.(event) ?? null),
    onPointerLeave: () => {
      setLit(null);
      card.onPointerLeave();
    },
    onClick: event => {
      card.close();
      const cell = cellUnder(event.target);
      const isWhole = !isLeftover(event.detail);
      if (isWhole) menus.name.open(event);
      if (cell) (isWhole ? press : choose)(cell);
    },
  };
  return { lit, card, on };
}

/** The score that is pressed. A press in the box being typed in is the box's own. */
function cellUnder(target: EventTarget): Place | null {
  const on = target instanceof Element && !(target instanceof HTMLInputElement) && target.closest('[role="gridcell"]');
  if (!(on instanceof HTMLElement) || !on.dataset['row']) return null;
  return { row: Number(on.dataset['row']), column: Number(on.dataset['column']) };
}

/** The part that scrolls: the headings stay at the top, the names at the left, and only what is in view is drawn. */
export function Sheet(props: Props) {
  const { classId, students, columns, box, menus } = props;
  const { place, tip } = props.keys;
  const { lit, card, on } = useHands(props);
  // Asked here, not in Drawn: a part inside the box is ready before the box is, and would measure nothing.
  const seen = useOnScreen(box, props);
  // The average whose results are open, or else the chosen cell.
  const average = columns.findIndex(({ assessment }) => assessment.id === props.results.openOn);
  useStaysInView(box, props, average < 0 ? place : { row: students.length, column: average });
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
        {...on}
      >
        <Drawn {...props} seen={seen} lit={heldBy(menus)?.column ?? lit} />
      </div>
      {/* Always here, and outside the grid: a screen reader says only what changes in a part it already has. */}
      <p role="status" className={hidden['heard']}>
        {tip && <span key={tip.turn}>{tip.words}</span>}
      </p>
      {card.shown && <NameCard classId={classId} {...card.shown} onGone={card.close} />}
      <NameMenu menu={menus.name} studentPage={props.studentPage} />
    </>
  );
}

/** The score, or the title, whose menu is open: its row and its column stay lit. */
const heldBy = ({ cell, title }: Props['menus']): Partial<Place> | null => cell.opened?.place ?? title.opened;

function Drawn(props: Props & { readonly seen: ReturnType<typeof useOnScreen>; readonly lit: number | null }) {
  const { classId, students, names, titles, row, seen, lit } = props;
  const { place, typing, tip, actions } = props.keys;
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
                isHeld={index === (props.menus.name.opened ?? heldBy(props.menus))?.row}
                waits={kindsWaiting(props.waiting, student.id).join(' ')}
              />
            )
          );
        })}
      </GridContext>
      <AverageRow {...drawn} row={students.length} top={head + students.length * row} results={props.results} />
      {tip && <CellTip tip={tip} box={props.box} names={names} head={head} row={row} columns={props.columns} />}
    </div>
  );
}

/** Slanted titles lean past the last column, and the line that ends it, by their height: the sheet scrolls that much
    further to show them. */
function sheetWidth({ names, columns, titles, headingAt }: Props): number {
  const last = columns.at(-1);
  return names + (last ? last.left + last.width : 0) + (headingAt ? titles + 1 : 0);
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

/** The column of the score under the pointer. */
function columnUnder({ target }: PointerEvent): number | null {
  const on = target instanceof Element && target.closest<HTMLElement>('[role="gridcell"]');
  return on ? Number(on.dataset['column']) : null;
}
