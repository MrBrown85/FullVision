import { useState } from 'react';
import { readResultRows } from '../../../data-api/resultRows.ts';
import { readClassFigure, readLevelCounts, readSpan, readStanding } from '../../../data-api/results.ts';
import { useDoor } from '../../../data-api/useDoor.ts';
import { LevelBar } from '../../../ui/LevelBar.tsx';
import { levelFigures } from '../model/figures.ts';
import { rowsBy } from '../model/look.ts';
import { picked, rowPicks } from '../model/picks.ts';
import { Band, Chips, Figures } from './Band.tsx';
import type { BodyProps } from './body.ts';
import { Compare } from './Compare.tsx';
import { Lists } from './Lists.tsx';
import { ResultsGrid } from './ResultsGrid.tsx';
import { useResults } from './resultsContext.ts';

/** Work marked in levels: the class's spread, then each criterion or competency. */
export function LevelResults({ assessment, look, onLook }: BodyProps) {
  const { classId, assessmentId } = useResults();
  const standing = useDoor(() => readStanding(classId, assessmentId));
  const rubric = useDoor(() => readResultRows(classId, assessmentId, 'rubric'));
  const competency = useDoor(() => readResultRows(classId, assessmentId, 'competency'));
  const [key, setKey] = useState<string | null>(null);
  const { by, rows, hasBoth } = rowsBy(look, rubric, competency);
  const pick = picked(rowPicks(by, rows), key);
  return (
    <>
      <Band>
        <Whole />
        <Chips standing={standing} />
        <Compare assessment={assessment} />
      </Band>
      {rows.length > 0 && (
        <ResultsGrid
          by={by}
          rows={rows}
          hasBoth={hasBoth}
          picked={pick?.key ?? null}
          onBy={next => {
            setKey(null);
            onLook({ ...look, by: next });
          }}
          onPick={next => setKey(next === pick?.key ? null : next)}
        />
      )}
      <Lists standing={standing} picked={pick} onClear={() => setKey(null)} />
    </>
  );
}

function Whole() {
  const { classId, assessmentId } = useResults();
  const figure = useDoor(() => readClassFigure(classId, assessmentId));
  const span = useDoor(() => readSpan(classId, assessmentId));
  const standing = useDoor(() => readStanding(classId, assessmentId));
  const levels = useDoor(() => readLevelCounts(classId, assessmentId));
  return (
    <>
      <Figures of={levelFigures(figure, span, standing)} />
      <LevelBar levels={levels.map(({ level, name, students }) => ({ level, name, count: students.length }))} />
    </>
  );
}
