import { useState } from 'react';
import { readClassFigure, readSpan, readStanding } from '../../../data-api/results.ts';
import { readScoreSpread } from '../../../data-api/scoreSpread.ts';
import { useDoor } from '../../../data-api/useDoor.ts';
import { picked, spreadPicks } from '../model/picks.ts';
import { Band, Chips, Stat, Stats } from './Band.tsx';
import type { BodyProps } from './body.ts';
import { Compare } from './Compare.tsx';
import { Lists } from './Lists.tsx';
import { useResults } from './resultsContext.ts';
import { Spread } from './Spread.tsx';

/** Work scored in points: how the scores spread over the total. */
export function PointsResults({ assessment, look, onLook }: BodyProps) {
  const { classId, assessmentId } = useResults();
  const standing = useDoor(() => readStanding(classId, assessmentId));
  const spread = useDoor(() => readScoreSpread(classId, assessmentId));
  const [key, setKey] = useState<string | null>(null);
  const pick = spread && picked(spreadPicks(spread), key);
  return (
    <>
      <Band>
        <Figures />
        <Chips standing={standing} lead={`${standing.scored} of ${standing.total} Scored`} />
        <Compare assessment={assessment} />
      </Band>
      {spread && (
        <Spread
          spread={spread}
          chart={look.chart}
          picked={pick?.key ?? null}
          onChart={chart => {
            setKey(null);
            onLook({ ...look, chart });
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
  const { text, level } = useDoor(() => readClassFigure(classId, assessmentId));
  const span = useDoor(() => readSpan(classId, assessmentId));
  // "7.3/10 · 73%", or the percent alone where students' totals differ.
  const [points, percent] = text.split(' · ');
  return (
    <Stats count={4} isPoints>
      <Stat name="Class Average" level={level}>
        {points || '—'}
        {percent && <small> · {percent}</small>}
      </Stat>
      <Stat name="Median">{span?.median ?? '—'}</Stat>
      <Stat name="Lowest">{span?.lowest ?? '—'}</Stat>
      <Stat name="Highest">{span?.highest ?? '—'}</Stat>
    </Stats>
  );
}
