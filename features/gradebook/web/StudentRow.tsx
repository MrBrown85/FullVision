import type { ComponentType } from 'react';
import { memo } from 'react';
import type { ClassId } from '../../../data-api/ids.ts';
import { readOverall } from '../../../data-api/overall.ts';
import type { Student } from '../../../data-api/students.ts';
import { useDoor } from '../../../data-api/useDoor.ts';
import { Designations } from '../../../ui/Designations.tsx';
import type { GridColumn } from '../model/gridColumns.ts';
import { EDGE } from '../model/gridSize.ts';
import { NAME } from '../model/moves.ts';
import { Grade } from './Grade.tsx';
import type { CellProps, Typing } from './gridContext.ts';
import css from './StudentRow.module.css';

export const cellId = (row: number, column: number): string => `score-${row}-${column}`;

interface Props {
  readonly classId: ClassId;
  readonly student: Student;
  readonly href: string;
  readonly Cell: ComponentType<CellProps>;
  readonly columns: readonly GridColumn[];
  /** The columns to draw. */
  readonly drawn: readonly number[];
  readonly row: number;
  readonly top: number;
  readonly height: number;
  readonly isTall: boolean;
  readonly names: number;
  /** The chosen column on this row, or null. */
  readonly chosen: number | null;
  readonly lit: number | null;
  readonly typing: Typing | null;
  /** The kinds of work this student has waiting. */
  readonly waits: string;
  /** The menu on the name, or on one of its scores, is open: the row stays lit. */
  readonly isHeld: boolean;
}

export const StudentRow = memo(function StudentRow(props: Props) {
  const { classId, student, row, Cell } = props;
  return (
    <div
      role="row"
      aria-rowindex={row + 2}
      className={css['row']}
      style={{ top: props.top, height: props.height }}
      data-alt={row % 2 === 1 || undefined}
      data-held={props.isHeld || undefined}
    >
      <Name {...props} />
      {props.drawn.map(at => {
        const column = props.columns[at];
        return (
          column && (
            <Cell
              key={column.key}
              id={cellId(row, at)}
              classId={classId}
              student={student}
              column={column}
              row={row}
              at={at}
              left={props.names + column.left}
              isChosen={at === props.chosen}
              isLit={at === props.lit}
              typing={at === props.chosen ? props.typing : null}
            />
          )
        );
      })}
    </div>
  );
});

function Name(props: Pick<Props, 'classId' | 'student' | 'row' | 'names' | 'chosen' | 'waits' | 'href' | 'isTall'>) {
  const { classId, student, row } = props;
  const overall = useDoor(() => readOverall(classId, student.id));
  return (
    <div
      role="rowheader"
      id={cellId(row, NAME)}
      aria-colindex={1}
      aria-selected={props.chosen === NAME}
      className={css['name']}
      style={{ width: props.names - EDGE }}
      data-chosen={props.chosen === NAME || undefined}
      data-waits={props.waits}
    >
      <a className={css['link']} href={props.href} tabIndex={-1} data-name={row}>
        {student.name}
        <Designations of={student.designations} />
      </a>
      <Grade {...overall} isLarge={props.isTall} />
    </div>
  );
}
