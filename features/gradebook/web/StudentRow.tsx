import { memo } from 'react';
import type { Assessment } from '../../../data-api/assessments.ts';
import type { ClassId } from '../../../data-api/ids.ts';
import { readOverall } from '../../../data-api/overall.ts';
import type { Student } from '../../../data-api/students.ts';
import { useDoor } from '../../../data-api/useDoor.ts';
import { COLUMN } from '../model/gridSize.ts';
import { NAME } from '../model/moves.ts';
import { Grade } from './Grade.tsx';
import type { Typing } from './ScoreCell.tsx';
import { ScoreCell } from './ScoreCell.tsx';
import css from './StudentRow.module.css';

export const cellId = (row: number, column: number): string => `score-${row}-${column}`;

interface Props {
  readonly classId: ClassId;
  readonly student: Student;
  readonly href: string;
  readonly assessments: readonly Assessment[];
  /** The columns to draw. */
  readonly columns: readonly number[];
  readonly row: number;
  readonly top: number;
  readonly height: number;
  readonly names: number;
  /** The chosen column on this row, or null. */
  readonly chosen: number | null;
  readonly lit: number | null;
  readonly typing: Typing | null;
  /** The kinds of work this student has waiting. */
  readonly waits: string;
}

export const StudentRow = memo(function StudentRow(props: Props) {
  const { classId, student, row } = props;
  return (
    <div
      role="row"
      aria-rowindex={row + 2}
      className={css['row']}
      style={{ top: props.top, height: props.height }}
      data-alt={row % 2 === 1 || undefined}
    >
      <Name {...props} />
      {props.columns.map(column => {
        const assessment = props.assessments[column];
        return (
          assessment && (
            <ScoreCell
              key={assessment.id}
              id={cellId(row, column)}
              classId={classId}
              student={student}
              assessment={assessment}
              row={row}
              column={column}
              left={props.names + column * COLUMN}
              isChosen={column === props.chosen}
              isLit={column === props.lit}
              typing={column === props.chosen ? props.typing : null}
            />
          )
        );
      })}
    </div>
  );
});

function Name(props: Pick<Props, 'classId' | 'student' | 'row' | 'names' | 'chosen' | 'waits' | 'href'>) {
  const { classId, student, row } = props;
  const overall = useDoor(() => readOverall(classId, student.id));
  return (
    <div
      role="rowheader"
      id={cellId(row, NAME)}
      aria-colindex={1}
      aria-selected={props.chosen === NAME}
      className={css['name']}
      style={{ width: props.names }}
      data-chosen={props.chosen === NAME || undefined}
      data-waits={props.waits}
    >
      <a className={css['link']} href={props.href} tabIndex={-1}>
        {student.name}
        {student.designations.map(({ code, words }) => (
          <span key={code} className={css['tag']} title={words}>
            {code}
          </span>
        ))}
      </a>
      <Grade {...overall} />
    </div>
  );
}
