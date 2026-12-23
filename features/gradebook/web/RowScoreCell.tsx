import { memo } from 'react';
import { readCellShown } from '../../../data-api/grades.ts';
import type { Column } from '../../../data-api/columns.ts';
import { readPointsShown, readRowShown } from '../../../data-api/rowGrades.ts';
import { useDoor } from '../../../data-api/useDoor.ts';
import { readCellWaiting } from '../../../data-api/waiting.ts';
import type { RowScore } from '../model/rowWords.ts';
import { rowSpoken, rowTip } from '../model/rowWords.ts';
import { Excused, Late, Missing } from '../../../ui/StatusMark.tsx';
import { cellBox } from './cellBox.ts';
import type { CellProps } from './gridContext.ts';
import css from './RowScoreCell.module.css';
import { ScoreBox } from './ScoreBox.tsx';

/** One student's level on one competency or criterion, or their score on work with only one. */
export const RowScoreCell = memo(function RowScoreCell(props: CellProps) {
  const { row } = props.column;
  return row && <Shown {...props} of={row} />;
});

function Shown(props: CellProps & { readonly of: Column }) {
  const { classId, student, of: row } = props;
  const { assessment, width, startsGroup, isAlt } = props.column;
  const at = { classId, studentId: student.id, assessmentId: assessment.id };
  const piece = useDoor(() => readCellShown(classId, student.id, assessment.id));
  const level = useDoor(() => readRowShown(classId, student.id, assessment.id, row.rowId));
  const points = useDoor(() =>
    assessment.scoring === 'points' ? readPointsShown(classId, student.id, assessment.id) : null,
  );
  const waiting = useDoor(() => readCellWaiting(classId, student.id, assessment.id));
  const score = { piece, level, points, isDraft: waiting.draft };
  return (
    <div
      {...cellBox(props, waiting, css['cell'])}
      style={{ left: props.left, width }}
      title={rowTip(row, score) || undefined}
      aria-label={rowSpoken(student, assessment, row, score)}
      data-starts={startsGroup || undefined}
      data-alt={isAlt || undefined}
    >
      {props.typing ? (
        <ScoreBox cell={at} opened={props.typing} />
      ) : (
        <div>
          <Score score={score} row={row} />
        </div>
      )}
    </div>
  );
}

function Score({ score, row }: { readonly score: RowScore; readonly row: Column }) {
  const { piece, level, points } = score;
  const late = piece.late && (
    <span className={css['late']}>
      <Late />
    </span>
  );
  const status = piece.kind === 'missing' ? <Missing /> : piece.kind === 'excused' ? <Excused /> : null;
  if (row.takes !== 'piece')
    return (
      <span className={css['level']} data-level={level.level || undefined} data-mixed={level.mixed || undefined}>
        {status || level.text || <span className={css['none']}>—</span>}
        {level.level > 0 && late}
      </span>
    );
  if (status) return status;
  if (points)
    return (
      <span className={css['points']}>
        <span className={css['score']}>
          {points.points}
          <span className={css['outOf']}>/{points.outOf}</span>
          {late}
        </span>
        <span className={css['percent']}>{points.percent}</span>
      </span>
    );
  if (piece.kind === 'none') return <span className={css['empty']}>—</span>;
  const isMark = piece.kind === 'complete' || piece.kind === 'incomplete';
  return (
    <span className={css[isMark ? 'mark' : 'whole']} data-kind={piece.kind}>
      {piece.text}
      {late}
    </span>
  );
}
