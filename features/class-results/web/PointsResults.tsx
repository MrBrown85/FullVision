import { useState } from 'react';
import { readClassFigure, readSpan, readStanding } from '../../../data-api/results.ts';
import { readScoreSpread } from '../../../data-api/scoreSpread.ts';
import { useDoor } from '../../../data-api/useDoor.ts';
import { pointsFigures } from '../model/figures.ts';
import { picked, spreadPicks } from '../model/picks.ts';
import { scoredLead } from '../model/words.ts';
import { Band, Chips, Figures } from './Band.tsx';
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
        <Whole />
        <Chips standing={standing} lead={scoredLead(standing)} />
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

function Whole() {
  const { classId, assessmentId } = useResults();
  const figure = useDoor(() => readClassFigure(classId, assessmentId));
  const span = useDoor(() => readSpan(classId, assessmentId));
  return <Figures of={pointsFigures(figure, span)} isPoints />;
}
