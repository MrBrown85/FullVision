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
        <ScoreBox cell={at} assessment={assessment} shown={piece} digit={props.typing.digit} hasPercent />
      ) : (
        <Score score={score} row={row} />
      )}
    </div>
  );
}

function Score({ score, row }: { readonly score: RowScore; readonly row: Column }) {
  const { piece, level, points } = score;
  const late = piece.late && <Late />;
  if (piece.kind === 'status') return piece.text === 'M' ? <Missing /> : <Excused />;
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
  if (row.takes === 'piece' && piece.kind !== 'none')
    return (
      <span className={css['whole']} data-mark={piece.kind === 'complete' ? piece.text : undefined}>
        {piece.text}
        {late}
      </span>
    );
  if (row.takes === 'piece') return <span className={css['none']}>—</span>;
  return (
    <span className={css['level']} data-level={level.level || undefined} data-mixed={level.mixed || undefined}>
      {level.level ? level.text : <span className={css['none']}>—</span>}
      {level.level > 0 && late && <span className={css['late']}>{late}</span>}
    </span>
  );
}
