import type { PointerEvent, RefObject } from 'react';
import { useMemo, useRef, useState } from 'react';
import type { Assessment } from '../../../data-api/assessments.ts';
import type { ClassId, StudentId } from '../../../data-api/ids.ts';
import type { Student } from '../../../data-api/students.ts';
import type { Waiting } from '../../../data-api/waiting.ts';
import type { Range } from '../model/gridSize.ts';
import { COLUMN, EDGE, titleAt } from '../model/gridSize.ts';
import { kindsWaiting } from '../model/waiting.ts';
import { AverageRow } from './AverageRow.tsx';
import { CellMenu } from './CellMenu.tsx';
import { CellTip } from './CellTip.tsx';
import { GridContext } from './gridContext.ts';
import css from './Sheet.module.css';
import { cellId, StudentRow } from './StudentRow.tsx';
import { Titles } from './Titles.tsx';
import { useCellMenu } from './useCellMenu.ts';
import { useGridKeys } from './useGridKeys.ts';
import { useOnScreen } from './useOnScreen.ts';

interface Props {
  readonly classId: ClassId;
  readonly students: readonly Student[];
  readonly assessments: readonly Assessment[];
  readonly waiting: Waiting;
  readonly studentPage: (studentId: StudentId) => string;
  /** The names' width, the titles' height and a row's height. */
  readonly names: number;
  readonly titles: number;
  readonly row: number;
}

/** The part that scrolls: the titles stay at the top, the names at the left, and only what is in view is drawn. */
export function Sheet(props: Props) {
  const { students, assessments, names, titles } = props;
  const box = useRef<HTMLDivElement>(null);
  const [lit, setLit] = useState<number | null>(null);
  const keys = useGridKeys(box, props);
  const menu = useCellMenu(props, keys);
  const { place, choose } = keys;
  return (
    <>
      <div
        ref={box}
        role="grid"
        tabIndex={0}
        className={css['box']}
        aria-label="Scores"
        aria-rowcount={students.length + 2}
        aria-colcount={assessments.length + 1}
        aria-activedescendant={place ? cellId(place.row, place.column) : undefined}
        onKeyDown={event => {
          menu.open(event);
          keys.onKeyDown(event);
        }}
        onContextMenu={menu.open}
        onFocus={event => {
          const byKeyboard = event.target === event.currentTarget && event.currentTarget.matches(':focus-visible');
          if (byKeyboard && !place) choose({ row: 0, column: 0 });
        }}
        onPointerMove={event => setLit(columnUnder(event, names, titles, assessments.length))}
        onPointerLeave={() => setLit(null)}
        onClick={event => {
          const cell = event.target instanceof Element && event.target.closest<HTMLElement>('[data-row]');
          if (cell) choose({ row: Number(cell.dataset['row']), column: Number(cell.dataset['column']) });
        }}
      >
        <Drawn {...props} box={box} keys={keys} lit={lit} />
      </div>
      <CellMenu menu={menu} />
    </>
  );
}

function Drawn(
  props: Props & {
    readonly box: RefObject<HTMLDivElement | null>;
    readonly keys: ReturnType<typeof useGridKeys>;
    readonly lit: number | null;
  },
) {
  const { classId, students, assessments, names, titles, row, lit } = props;
  const { place, typing, tip, actions } = props.keys;
  const seen = useOnScreen(props.box, { names, titles, row, rows: students.length, columns: assessments.length });
  const rows = useDrawn(seen.rows, place?.row);
  const columns = useDrawn(seen.columns, place?.column);
  const head = titles + EDGE;
  const drawn = { classId, assessments, columns, names, height: row, lit };
  const width = names + assessments.length * COLUMN + titles;
  return (
    <div className={css['sheet']} style={{ width, height: head + (students.length + 1) * row }}>
      <div className={css['names']} style={{ width: names }} />
      <Titles {...drawn} height={titles} />
      <GridContext value={actions}>
        {rows.map(index => {
          const student = students[index];
          const isHere = index === place?.row;
          return (
            student && (
              <StudentRow
                key={student.id}
                {...drawn}
                student={student}
                href={props.studentPage(student.id)}
                row={index}
                top={head + index * row}
                chosen={isHere ? place.column : null}
                typing={isHere ? typing : null}
                waits={kindsWaiting(props.waiting, student.id).join(' ')}
              />
            )
          );
        })}
      </GridContext>
      <AverageRow {...drawn} row={students.length} top={head + students.length * row} />
      {tip && <CellTip tip={tip} box={props.box} names={names} head={head} row={row} />}
    </div>
  );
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

/** The column under the pointer: a score's own, or the title it is on, which leans over its neighbours. */
function columnUnder(event: PointerEvent, names: number, titles: number, columns: number): number | null {
  if (!(event.target instanceof Element)) return null;
  const score = event.target.closest<HTMLElement>('[data-column]');
  if (score) return Number(score.dataset['column']);
  const head = event.target.closest('[data-titles]')?.getBoundingClientRect();
  return head ? titleAt(event.clientX - head.left - names, head.top + titles - event.clientY, columns) : null;
}
