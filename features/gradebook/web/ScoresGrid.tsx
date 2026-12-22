import { useMemo, useRef } from 'react';
import type { Assessment } from '../../../data-api/assessments.ts';
import { readCellShown } from '../../../data-api/grades.ts';
import type { AssessmentId, ClassId, StudentId } from '../../../data-api/ids.ts';
import type { Student } from '../../../data-api/students.ts';
import type { Waiting } from '../../../data-api/waiting.ts';
import { useQuestion } from '../../../ui/useQuestion.tsx';
import { scoreColumns } from '../model/gridColumns.ts';
import { EDGE, TITLES } from '../model/gridSize.ts';
import { stepInScores } from '../model/moves.ts';
import type { RowOrder } from '../model/rowOrder.ts';
import { digitTyped } from '../model/typing.ts';
import type { Show } from '../model/waiting.ts';
import { CellMenu } from './CellMenu.tsx';
import { Corner } from './Corner.tsx';
import { EdgeHandle } from './EdgeHandle.tsx';
import type { Results } from './gridContext.ts';
import { GridFrame } from './GridFrame.tsx';
import { OfferMessage } from './OfferMessage.tsx';
import { ScoreAverage } from './ScoreAverage.tsx';
import { ScoreCell } from './ScoreCell.tsx';
import { Sheet } from './Sheet.tsx';
import { TitleMenu } from './TitleMenu.tsx';
import { Titles, titleUnder } from './Titles.tsx';
import { useCellMenu } from './useCellMenu.ts';
import type { ViewKeys } from './useGridKeys.ts';
import { useGridKeys } from './useGridKeys.ts';
import { useGridSizes, useRowHeight } from './useGridSizes.ts';
import type { Only, OnObserve } from './useNameMenu.ts';
import { useNameMenu } from './useNameMenu.ts';
import type { useOffer } from './useOffer.ts';
import { useTitleMenu } from './useTitleMenu.ts';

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
}

interface Props extends ViewProps {
  readonly editPage: (assessmentId: AssessmentId) => string;
}

/** The sheet's sizes and columns, its keys, and the menus on its scores and titles. */
function useScores({ classId, students, assessments, only, onObserve, offer, results }: Props) {
  const frame = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const { names, titles } = useGridSizes(frame, classId, students, assessments);
  const row = useRowHeight(false);
  const columns = useMemo(() => scoreColumns(assessments), [assessments]);
  const sheet = { classId, students, columns, names: names.size, titles: titles.size, row, isTall: false };
  const typed: ViewKeys['typed'] = (key, student, { assessment }) =>
    /^[0-9]$/.test(key) ? digitTyped(key, assessment, readCellShown(classId, student.id, assessment.id)) : null;
  const keys = useGridKeys(box, sheet, { step: stepInScores, typed, opensNext: true });
  const { box: question, ask } = useQuestion();
  const cellMenu = useCellMenu(sheet, keys, offer, onObserve);
  const titleMenu = useTitleMenu(sheet, offer, ask, results);
  const nameMenu = useNameMenu(sheet, keys, offer, only, onObserve);
  return { frame, box, names, titles, sheet, keys, question, cellMenu, titleMenu, nameMenu };
}

/** Dragged, it makes the slanted titles longer or shorter. */
const TitlesEdge = (props: { readonly titles: ReturnType<typeof useGridSizes>['titles']; readonly from: number }) => (
  <EdgeHandle
    {...props.titles}
    {...TITLES}
    way="down"
    at={props.titles.size + EDGE}
    from={props.from}
    label="Titles Row Height"
  />
);

/** Every student down the side, every assessment across the top, and the scores between. */
export function ScoresGrid(props: Props) {
  const { frame, box, names, titles, sheet, keys, question, cellMenu, titleMenu, nameMenu } = useScores(props);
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
          <Titles
            columns={sheet.columns}
            drawn={drawn}
            names={names.size}
            height={titles.size}
            lit={lit}
            open={titleMenu.opened?.column}
            onMenu={titleMenu.open}
          />
        )}
        headingAt={event => titleUnder(event, sheet)}
        held={titleMenu.opened?.column}
        onMenu={cellMenu.open}
        nameMenu={nameMenu}
        results={props.results}
      />
      <CellMenu menu={cellMenu} />
      <TitleMenu menu={titleMenu} editPage={props.editPage} />
      {question}
      <OfferMessage offer={props.offer} onBack={keys.show} />
      <TitlesEdge titles={titles} from={names.size} />
    </GridFrame>
  );
}
