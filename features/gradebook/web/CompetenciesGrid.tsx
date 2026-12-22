import { useMemo, useRef, useState } from 'react';
import { readColumns } from '../../../data-api/columns.ts';
import type { RubricColumns } from '../../../data-api/gradebook.ts';
import { readRubricColumns, setRubricColumns } from '../../../data-api/gradebook.ts';
import type { AssessmentId, ClassId, CompetencyId } from '../../../data-api/ids.ts';
import { useDoor } from '../../../data-api/useDoor.ts';
import { Picker } from '../../../ui/Picker.tsx';
import { competencyGroups } from '../model/gridColumns.ts';
import { stepInCompetencies } from '../model/moves.ts';
import { LABELS } from '../model/labels.ts';
import { Corner } from './Corner.tsx';
import { GridFrame } from './GridFrame.tsx';
import { Headings } from './Headings.tsx';
import { OfferMessage } from './OfferMessage.tsx';
import { RowAverage } from './RowAverage.tsx';
import { RowScoreCell } from './RowScoreCell.tsx';
import type { ViewProps } from './ScoresGrid.tsx';
import { Sheet } from './Sheet.tsx';
import { useGridKeys } from './useGridKeys.ts';
import { useNamesEdge, useRowHeight } from './useGridSizes.ts';
import { useNameMenu } from './useNameMenu.ts';
import { rowKeys } from './rowKeys.ts';

const RUBRICS: readonly { readonly id: RubricColumns; readonly name: string }[] = [
  { id: 'competencies', name: LABELS.rubricsByCompetency },
  { id: 'criteria', name: LABELS.rubricsByCriterion },
];

interface Props extends ViewProps {
  /** Only these, when the teacher has filtered. */
  readonly competencies: readonly CompetencyId[];
  readonly hasRubrics: boolean;
  readonly assessmentPage: (assessmentId: AssessmentId) => string;
}

function RubricPicker({ classId }: { readonly classId: ClassId }) {
  const rubrics = useDoor(() => readRubricColumns(classId));
  const choose = (chosen: RubricColumns) => setRubricColumns(classId, chosen);
  return <Picker label={LABELS.rubricColumns} choices={RUBRICS} chosen={rubrics} isSmall onChoose={choose} />;
}

/** The assessments on the page, each with its columns, and the students shown. */
function useGroups({ classId, students, assessments, competencies }: Props) {
  const rubrics = useDoor(() => readRubricColumns(classId));
  const ids = useMemo(() => assessments.map(({ id }) => id), [assessments]);
  const rows = useDoor(() => readColumns(classId, ids, rubrics, competencies));
  const shown = useMemo(() => students.map(({ id }) => id), [students]);
  const made = useMemo(() => {
    const groups = competencyGroups(assessments, rows);
    return { groups, columns: groups.flatMap(group => group.columns) };
  }, [assessments, rows]);
  return { ...made, shown };
}

/** The sheet's sizes and columns, its keys, and the menu on its names. */
function useCompetencies(props: Props) {
  const { classId, students, offer } = props;
  const frame = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const [height, setHeight] = useState(0);
  const names = useNamesEdge(frame, classId, students, true);
  const row = useRowHeight(true);
  const { groups, columns, shown } = useGroups(props);
  const sheet = { classId, students, columns, names: names.size, titles: height, row, isTall: true };
  const view = { step: stepInCompetencies, typed: rowKeys(classId, offer), opensNext: false };
  const keys = useGridKeys(box, sheet, view);
  const nameMenu = useNameMenu(sheet, keys, offer, props.only, props.onObserve);
  return { frame, box, names, setHeight, groups, shown, sheet, keys, nameMenu };
}

/** Every student down the side, and under each assessment a column for every competency, or criterion, it is marked on. */
export function CompetenciesGrid(props: Props) {
  const { classId } = props;
  const { frame, box, names, setHeight, groups, shown, sheet, keys, nameMenu } = useCompetencies(props);
  return (
    <GridFrame
      frame={frame}
      preview={props.preview}
      corner={
        <Corner order={props.order} onOrder={props.onOrder}>
          {props.hasRubrics && <RubricPicker classId={classId} />}
        </Corner>
      }
      names={names}
      titles={sheet.titles}
    >
      <Sheet
        {...sheet}
        label="Scores by competency"
        waiting={props.waiting}
        studentPage={props.studentPage}
        box={box}
        keys={keys}
        Cell={RowScoreCell}
        Average={RowAverage}
        nameMenu={nameMenu}
        results={props.results}
        head={(_, lit) => (
          <Headings
            classId={classId}
            students={shown}
            groups={groups}
            names={names.size}
            lit={lit}
            hasPicker={props.hasRubrics}
            assessmentPage={props.assessmentPage}
            onHeight={setHeight}
          />
        )}
      />
      <OfferMessage offer={props.offer} onBack={keys.show} />
    </GridFrame>
  );
}
