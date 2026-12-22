import { useState } from 'react';
import type { ResultsBy } from '../../../data-api/resultRows.ts';
import { readResultRows } from '../../../data-api/resultRows.ts';
import { readClassFigure, readLevelCounts, readSpan, readStanding } from '../../../data-api/results.ts';
import { useDoor } from '../../../data-api/useDoor.ts';
import { LevelBar } from '../../../ui/LevelBar.tsx';
import { picked, rowPicks } from '../model/picks.ts';
import { Band, Chips, Stat, Stats } from './Band.tsx';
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
  const by: ResultsBy = look.by === 'competency' || !rubric.length ? 'competency' : 'rubric';
  const rows = by === 'rubric' ? rubric : competency;
  const pick = picked(rowPicks(by, rows), key);
  return (
    <>
      <Band>
        <Figures />
        <Chips standing={standing} />
        <Compare assessment={assessment} />
      </Band>
      {rows.length > 0 && (
        <ResultsGrid
          by={by}
          rows={rows}
          hasBoth={rubric.length > 0 && competency.length > 0}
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

function Figures() {
  const { classId, assessmentId } = useResults();
  const figure = useDoor(() => readClassFigure(classId, assessmentId));
  const span = useDoor(() => readSpan(classId, assessmentId));
  const { scored, total } = useDoor(() => readStanding(classId, assessmentId));
  const levels = useDoor(() => readLevelCounts(classId, assessmentId));
  return (
    <>
      <Stats count={4}>
        <Stat name="Class Average" level={figure.level}>
          {figure.text || '—'}
        </Stat>
        <Stat name="Median">{span?.median ?? '—'}</Stat>
        <Stat name="Range">{span?.range ?? '—'}</Stat>
        <Stat name="Scored">{`${scored} of ${total}`}</Stat>
      </Stats>
      <LevelBar levels={levels.map(({ level, name, students }) => ({ level, name, count: students.length }))} />
    </>
  );
}
