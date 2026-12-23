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
import type { ViewProps } from './Grid.tsx';
import { Grid } from './Grid.tsx';
import { Headings } from './Headings.tsx';
import { RowScoreCell } from './RowScoreCell.tsx';
import { useNamesEdge, useRowHeight } from './useGridSizes.ts';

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

/** Every student down the side, and under each assessment a column for every competency, or criterion, it is marked on. */
export function CompetenciesGrid(props: Props) {
  const { classId, students, hasRubrics } = props;
  const frame = useRef<HTMLDivElement>(null);
  const [height, setHeight] = useState(0);
  const names = useNamesEdge(frame, classId, students, true);
  const row = useRowHeight(true);
  const { groups, columns, shown } = useGroups(props);
  return (
    <Grid
      page={props}
      view="competencies"
      step={stepInCompetencies}
      frame={frame}
      names={names}
      sheet={{ classId, students, columns, names: names.size, titles: height, row, isTall: true }}
      picker={hasRubrics && <RubricPicker classId={classId} />}
      label="Scores by competency"
      Cell={RowScoreCell}
      head={(_, lit, menu) => (
        <Headings
          classId={classId}
          students={shown}
          groups={groups}
          names={names.size}
          lit={lit}
          hasPicker={hasRubrics}
          assessmentPage={props.assessmentPage}
          onHeight={setHeight}
          onMenu={menu.open}
        />
      )}
    />
  );
}
