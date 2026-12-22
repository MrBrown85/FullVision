import type { ReactNode } from 'react';
import { useRef } from 'react';
import type { Assessment } from '../../../data-api/assessments.ts';
import type { ClassId, StudentId } from '../../../data-api/ids.ts';
import type { Student } from '../../../data-api/students.ts';
import type { Waiting } from '../../../data-api/waiting.ts';
import { EDGE, NAMES, TITLES } from '../model/gridSize.ts';
import type { Show } from '../model/waiting.ts';
import { EdgeHandle } from './EdgeHandle.tsx';
import css from './ScoresGrid.module.css';
import { Sheet } from './Sheet.tsx';
import { useGridSizes } from './useGridSizes.ts';

/** Every student down the side, every assessment across the top, and the scores between. The corner and the two edges
    that drag stand over the sheet, which scrolls under them. */
export function ScoresGrid(props: {
  readonly classId: ClassId;
  readonly students: readonly Student[];
  readonly assessments: readonly Assessment[];
  readonly waiting: Waiting;
  /** The kind of work Show's pointer rests on: everything else dims. */
  readonly preview: Show;
  /** Newest First and the sort buttons, in the corner. */
  readonly corner: ReactNode;
  readonly studentPage: (studentId: StudentId) => string;
}) {
  const { classId, students, assessments } = props;
  const grid = useRef<HTMLDivElement>(null);
  const { names, titles, row } = useGridSizes(grid, classId, students, assessments);
  const head = titles.size + EDGE;
  return (
    <div ref={grid} className={css['grid']} data-preview={props.preview}>
      <div className={css['corner']} style={{ width: names.size, height: head }}>
        {props.corner}
      </div>
      <Sheet
        classId={classId}
        students={students}
        assessments={assessments}
        waiting={props.waiting}
        studentPage={props.studentPage}
        names={names.size}
        titles={titles.size}
        row={row}
      />
      <EdgeHandle
        {...names}
        {...NAMES}
        way="across"
        at={names.size}
        label="Names Column Width"
        tip="Drag to widen the names. Double-click to fit them."
      />
      <EdgeHandle {...titles} {...TITLES} way="down" at={head} from={names.size} label="Titles Row Height" />
    </div>
  );
}
