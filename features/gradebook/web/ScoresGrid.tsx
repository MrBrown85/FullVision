import type { PointerEvent } from 'react';
import { useMemo, useRef } from 'react';
import type { Assessment } from '../../../data-api/assessments.ts';
import { readCellShown } from '../../../data-api/grades.ts';
import type { ClassId, StudentId } from '../../../data-api/ids.ts';
import type { Student } from '../../../data-api/students.ts';
import type { Waiting } from '../../../data-api/waiting.ts';
import { scoreColumns } from '../model/gridColumns.ts';
import { EDGE, titleAt, TITLES } from '../model/gridSize.ts';
import { stepInScores } from '../model/moves.ts';
import type { RowOrder } from '../model/rowOrder.ts';
import { digitTyped } from '../model/typing.ts';
import type { Show } from '../model/waiting.ts';
import { CellMenu } from './CellMenu.tsx';
import { ClearedMessage } from './ClearedMessage.tsx';
import { Corner } from './Corner.tsx';
import { EdgeHandle } from './EdgeHandle.tsx';
import { GridFrame } from './GridFrame.tsx';
import { ScoreAverage } from './ScoreAverage.tsx';
import { ScoreCell } from './ScoreCell.tsx';
import { Sheet } from './Sheet.tsx';
import { Titles } from './Titles.tsx';
import { useCellMenu } from './useCellMenu.ts';
import type { GridSheet } from './useChosen.ts';
import { useCleared } from './useCleared.ts';
import type { ViewKeys } from './useGridKeys.ts';
import { useGridKeys } from './useGridKeys.ts';
import { useGridSizes, useRowHeight } from './useGridSizes.ts';

/** What either view is given. */
export interface ViewProps {
  readonly classId: ClassId;
  readonly students: readonly Student[];
  readonly assessments: readonly Assessment[];
  readonly waiting: Waiting;
  readonly preview: Show;
  readonly order: RowOrder;
  readonly onOrder: (order: RowOrder) => void;
  readonly studentPage: (studentId: StudentId) => string;
}

/** The slanted title the pointer is on. */
function titleUnder({ target, clientX, clientY }: PointerEvent, { names, titles, columns }: GridSheet): number | null {
  const head = target instanceof Element && target.closest('[data-titles]')?.getBoundingClientRect();
  return head ? titleAt(clientX - head.left - names, head.top + titles - clientY, columns.length) : null;
}

/** Every student down the side, every assessment across the top, and the scores between. */
export function ScoresGrid(props: ViewProps) {
  const { classId, students, assessments } = props;
  const frame = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const { names, titles } = useGridSizes(frame, classId, students, assessments);
  const row = useRowHeight(false);
  const columns = useMemo(() => scoreColumns(assessments), [assessments]);
  const sheet = { classId, students, columns, names: names.size, titles: titles.size, row, isTall: false };
  const typed: ViewKeys['typed'] = (key, student, { assessment }) =>
    /^[0-9]$/.test(key) ? digitTyped(key, assessment, readCellShown(classId, student.id, assessment.id)) : null;
  const keys = useGridKeys(box, sheet, { step: stepInScores, typed, opensNext: true });
  const cleared = useCleared();
  const menu = useCellMenu(sheet, keys, cleared);
  return (
    <GridFrame
      frame={frame}
      preview={props.preview}
      corner={<Corner order={props.order} onOrder={props.onOrder} />}
      names={names}
      titles={titles.size}
    >
      <Sheet
        {...sheet}
        label="Scores"
        waiting={props.waiting}
        studentPage={props.studentPage}
        box={box}
        keys={keys}
        Cell={ScoreCell}
        Average={ScoreAverage}
        head={(drawn, lit) => (
          <Titles columns={columns} drawn={drawn} names={names.size} height={titles.size} lit={lit} />
        )}
        headingAt={event => titleUnder(event, sheet)}
        onMenu={menu.open}
      />
      <CellMenu menu={menu} />
      <ClearedMessage cleared={cleared} onBack={keys.show} />
      <EdgeHandle
        {...titles}
        {...TITLES}
        way="down"
        at={titles.size + EDGE}
        from={names.size}
        label="Titles Row Height"
      />
    </GridFrame>
  );
}
