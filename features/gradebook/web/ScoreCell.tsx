import { memo } from 'react';
import type { CellShown } from '../../../data-api/grades.ts';
import { readCellShown } from '../../../data-api/grades.ts';
import { useDoor } from '../../../data-api/useDoor.ts';
import type { CellWaiting } from '../../../data-api/waiting.ts';
import { readCellWaiting } from '../../../data-api/waiting.ts';
import { cellSpoken, cellTip } from '../model/cellWords.ts';
import { Excused, Late, Missing } from '../../../ui/StatusMark.tsx';
import type { CellProps } from './gridContext.ts';
import { Asked, Photos, Revising, Separate, ToGrade } from './marks.tsx';
import { ScoreBox } from './ScoreBox.tsx';
import css from './ScoreCell.module.css';

/** One student's score on one assessment. It draws again only when that changes. */
export const ScoreCell = memo(function ScoreCell(props: CellProps) {
  const { classId, student } = props;
  const { assessment } = props.column;
  const cell = useDoor(() => readCellShown(classId, student.id, assessment.id));
  const waiting = useDoor(() => readCellWaiting(classId, student.id, assessment.id));
  return (
    <div
      role="gridcell"
      id={props.id}
      className={css['cell']}
      style={{ left: props.left }}
      title={cellTip(waiting) || undefined}
      aria-label={cellSpoken(student, assessment, cell, waiting)}
      aria-colindex={props.at + 2}
      aria-selected={props.isChosen}
      data-row={props.row}
      data-column={props.at}
      data-level={waiting.toGrade || cell.kind === 'status' ? 0 : cell.level}
      data-chosen={props.isChosen || undefined}
      data-lit={props.isLit || undefined}
      data-draft={waiting.draft || undefined}
      data-to-grade={waiting.toGrade || undefined}
      data-asked={waiting.asked === null ? undefined : true}
      data-warning={cell.outOfRange || undefined}
      data-mark={cell.kind === 'complete' ? cell.text : undefined}
    >
      {props.typing ? (
        <ScoreBox
          cell={{ classId, studentId: student.id, assessmentId: assessment.id }}
          studentName={student.name}
          assessment={assessment}
          shown={cell}
          digit={props.typing.digit}
        />
      ) : (
        <>
          <Score cell={cell} waiting={waiting} />
          <Corners waiting={waiting} />
        </>
      )}
    </div>
  );
});

function Score({ cell, waiting }: { readonly cell: CellShown; readonly waiting: CellWaiting }) {
  if (waiting.toGrade) return <ToGrade />;
  if (cell.kind === 'status') return cell.text === 'M' ? <Missing /> : <Excused />;
  if (cell.kind === 'none') return <span className={css['none']}>—</span>;
  const [first, second] = cell.lines;
  return (
    <>
      {second ? (
        <span className={css['both']}>
          <span>{first}</span>
          <small>{second}</small>
        </span>
      ) : (
        cell.text
      )}
      {(cell.late || cell.separate) && (
        <span className={css['after']}>
          {cell.separate && <Separate />}
          {cell.late && <Late />}
        </span>
      )}
    </>
  );
}

const Corners = ({ waiting }: { readonly waiting: CellWaiting }) => (
  <>
    {Boolean(waiting.cameIn?.photos) && (
      <span className={css['photos']}>
        <Photos />
      </span>
    )}
    {waiting.revising && (
      <span className={css['revising']}>
        <Revising />
      </span>
    )}
    {waiting.asked !== null && (
      <span className={css['asked']}>
        <Asked />
      </span>
    )}
  </>
);
