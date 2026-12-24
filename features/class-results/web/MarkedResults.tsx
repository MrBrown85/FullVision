import type { ReactNode } from 'react';
import type { Assessment } from '../../../data-api/assessments.ts';
import type { Standing } from '../../../data-api/results.ts';
import type { Pick } from '../model/picks.ts';
import { Band, Chips } from './Band.tsx';
import { Compare } from './Compare.tsx';
import { Lists } from './Lists.tsx';
import { QuestionResults } from './QuestionResults.tsx';

/** The results of work marked in levels or points: the class in figures, its chart, then the lists. */
export function MarkedResults(props: {
  readonly assessment: Assessment;
  readonly standing: Standing;
  /** The figures for the whole class. */
  readonly whole: ReactNode;
  readonly lead?: string;
  /** The part of the chart that is picked. */
  readonly picked: Pick | null;
  readonly onClear: () => void;
  /** The chart. */
  readonly children: ReactNode;
}) {
  const { standing, lead = '' } = props;
  return (
    <>
      <Band>
        {props.whole}
        <Chips standing={standing} lead={lead} />
        <Compare assessment={props.assessment} />
      </Band>
      {props.children}
      <QuestionResults />
      <Lists standing={standing} picked={props.picked} onClear={props.onClear} />
    </>
  );
}
