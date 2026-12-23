import { useMemo, useRef } from 'react';
import { readCellShown } from '../../../data-api/grades.ts';
import { useDoor } from '../../../data-api/useDoor.ts';
import { longReadings, scoreColumns } from '../model/gridColumns.ts';
import { TITLES } from '../model/gridSize.ts';
import { LABELS } from '../model/labels.ts';
import { stepInScores } from '../model/moves.ts';
import { EdgeHandle } from './EdgeHandle.tsx';
import type { ViewProps } from './Grid.tsx';
import { Grid } from './Grid.tsx';
import { ScoreCell } from './ScoreCell.tsx';
import { Titles, titleUnder } from './Titles.tsx';
import { useGridSizes, useRowHeight } from './useGridSizes.ts';

/** Every student down the side, every assessment across the top, and the scores between. */
export function ScoresGrid(props: ViewProps) {
  const { classId, students, assessments } = props;
  const frame = useRef<HTMLDivElement>(null);
  const { names, titles, reading } = useGridSizes(frame, classId, students, assessments);
  const row = useRowHeight(false);
  const long = useDoor(() =>
    longReadings(assessments, students, (student, piece) => readCellShown(classId, student, piece)).join('|'),
  );
  const columns = useMemo(() => scoreColumns(assessments, long.split('|'), reading), [assessments, long, reading]);
  const sheet = { classId, students, columns, names: names.size, titles: titles.size, row, isTall: false };
  return (
    <Grid
      page={props}
      view="scores"
      step={stepInScores}
      frame={frame}
      names={names}
      sheet={sheet}
      label={LABELS.scores}
      Cell={ScoreCell}
      head={(drawn, lit, menu) => (
        <Titles
          columns={columns}
          drawn={drawn}
          names={names.size}
          height={titles.size}
          lit={lit}
          open={menu.opened?.column}
          onMenu={menu.open}
        />
      )}
      headingAt={event => titleUnder(event, sheet)}
    >
      <EdgeHandle {...titles} {...TITLES} way="down" at={titles.size} from={names.size} label={LABELS.titlesHeight} />
    </Grid>
  );
}
