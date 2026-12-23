import { useMemo, useRef } from 'react';
import type { Assessment } from '../../../data-api/assessments.ts';
import { readCellShown } from '../../../data-api/grades.ts';
import type { AssessmentId, ClassId, StudentId } from '../../../data-api/ids.ts';
import type { Student } from '../../../data-api/students.ts';
import { useDoor } from '../../../data-api/useDoor.ts';
import type { Waiting } from '../../../data-api/waiting.ts';
import { longReadings, scoreColumns } from '../model/gridColumns.ts';
import { TITLES } from '../model/gridSize.ts';
import { LABELS } from '../model/labels.ts';
import { stepInScores } from '../model/moves.ts';
import type { RowOrder } from '../model/rowOrder.ts';
import type { Show } from '../model/waiting.ts';
import { Corner } from './Corner.tsx';
import { EdgeHandle } from './EdgeHandle.tsx';
import type { Results } from './gridContext.ts';
import { GridFrame } from './GridFrame.tsx';
import { Menus } from './Menus.tsx';
import { OfferMessage } from './OfferMessage.tsx';
import { ScoreCell } from './ScoreCell.tsx';
import { Sheet } from './Sheet.tsx';
import { Titles, titleUnder } from './Titles.tsx';
import { useGridKeys } from './useGridKeys.ts';
import { useGridSizes, useRowHeight } from './useGridSizes.ts';
import { useMenus } from './useMenus.ts';
import type { Only, OnObserve } from './useNameMenu.ts';
import type { useOffer } from './useOffer.ts';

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
  readonly only: Only;
  readonly onObserve: OnObserve;
  readonly offer: ReturnType<typeof useOffer>;
  readonly results: Results;
  /** Today's Assignments, open on the work's form or its print box. */
  readonly workPage: (assessmentId: AssessmentId, opens: 'edit' | 'print') => string;
}

/** The sheet's sizes and columns, its keys, and the menus on its scores and titles. */
function useScores(props: ViewProps) {
  const { classId, students, assessments, offer } = props;
  const frame = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const { names, titles, reading } = useGridSizes(frame, classId, students, assessments);
  const row = useRowHeight(false);
  const long = useDoor(() =>
    longReadings(assessments, students, (student, piece) => readCellShown(classId, student, piece)).join('|'),
  );
  const columns = useMemo(() => scoreColumns(assessments, long.split('|'), reading), [assessments, long, reading]);
  const sheet = { classId, students, columns, names: names.size, titles: titles.size, row, isTall: false };
  const keys = useGridKeys(box, sheet, { view: 'scores', step: stepInScores, offer });
  return { frame, box, names, titles, sheet, keys, menus: useMenus(sheet, keys, props) };
}

/** Dragged, it makes the slanted titles longer or shorter. */
const TitlesEdge = (props: { readonly titles: ReturnType<typeof useGridSizes>['titles']; readonly from: number }) => (
  <EdgeHandle
    {...props.titles}
    {...TITLES}
    way="down"
    at={props.titles.size}
    from={props.from}
    label={LABELS.titlesHeight}
  />
);

/** Every student down the side, every assessment across the top, and the scores between. */
export function ScoresGrid(props: ViewProps) {
  const { frame, box, names, titles, sheet, keys, menus } = useScores(props);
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
        label={LABELS.scores}
        waiting={props.waiting}
        studentPage={props.studentPage}
        box={box}
        keys={keys}
        Cell={ScoreCell}
        head={(drawn, lit) => (
          <Titles
            columns={sheet.columns}
            drawn={drawn}
            names={names.size}
            height={titles.size}
            lit={lit}
            open={menus.title.opened?.column}
            onMenu={menus.title.open}
          />
        )}
        headingAt={event => titleUnder(event, sheet)}
        menus={menus}
        results={props.results}
      />
      <Menus menus={menus} workPage={props.workPage} />
      <OfferMessage offer={props.offer} onBack={keys.show} />
      <TitlesEdge titles={titles} from={names.size} />
    </GridFrame>
  );
}
