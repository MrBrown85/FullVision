import { useMemo, useRef, useState } from 'react';
import { readCategories } from '../../../data-api/assessments.ts';
import { readColumns } from '../../../data-api/columns.ts';
import type { RubricColumns } from '../../../data-api/gradebook.ts';
import { readRubricColumns, setRubricColumns } from '../../../data-api/gradebook.ts';
import type { AssessmentId, ClassId, CompetencyId } from '../../../data-api/ids.ts';
import { useDoor } from '../../../data-api/useDoor.ts';
import { Picker } from '../../../ui/Picker.tsx';
import { competencyGroups } from '../model/gridColumns.ts';
import { stepInCompetencies } from '../model/moves.ts';
import { ClearedMessage } from './ClearedMessage.tsx';
import { Corner } from './Corner.tsx';
import { GridFrame } from './GridFrame.tsx';
import { Headings } from './Headings.tsx';
import { RowAverage } from './RowAverage.tsx';
import { RowScoreCell } from './RowScoreCell.tsx';
import type { ViewProps } from './ScoresGrid.tsx';
import { Sheet } from './Sheet.tsx';
import { useCleared } from './useCleared.ts';
import { useGridKeys } from './useGridKeys.ts';
import { useNamesEdge, useRowHeight } from './useGridSizes.ts';
import { rowKeys } from './rowKeys.ts';

const RUBRICS: readonly { readonly id: RubricColumns; readonly name: string }[] = [
  { id: 'competencies', name: 'Rubrics by Competency' },
  { id: 'criteria', name: 'Rubrics by Criterion' },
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
  return <Picker label="Rubric columns" choices={RUBRICS} chosen={rubrics} isSmall onChoose={choose} />;
}

/** The assessments on the page, each with its columns. */
function useGroups({ classId, assessments, competencies }: Props) {
  const rubrics = useDoor(() => readRubricColumns(classId));
  const ids = useMemo(() => assessments.map(({ id }) => id), [assessments]);
  const rows = useDoor(() => readColumns(classId, ids, rubrics, competencies));
  return useMemo(() => {
    const groups = competencyGroups(assessments, rows);
    return { groups, columns: groups.flatMap(group => group.columns) };
  }, [assessments, rows]);
}

/** Every student down the side, and under each assessment a column for every competency, or criterion, it is marked on. */
export function CompetenciesGrid(props: Props) {
  const { classId, students } = props;
  const frame = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const [height, setHeight] = useState(0);
  const names = useNamesEdge(frame, classId, students, true);
  const row = useRowHeight(true);
  const categories = useDoor(() => readCategories(classId));
  const { groups, columns } = useGroups(props);
  const sheet = { classId, students, columns, names: names.size, titles: height, row, isTall: true };
  const cleared = useCleared();
  const typed = rowKeys(classId, cleared.tell);
  const keys = useGridKeys(box, sheet, { step: stepInCompetencies, typed, opensNext: false });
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
      titles={height}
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
        head={(_, lit) => (
          <Headings
            groups={groups}
            categories={categories}
            names={names.size}
            lit={lit}
            hasPicker={props.hasRubrics}
            assessmentPage={props.assessmentPage}
            onHeight={setHeight}
          />
        )}
      />
      <ClearedMessage cleared={cleared} onBack={keys.show} />
    </GridFrame>
  );
}
