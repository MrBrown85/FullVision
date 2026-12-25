import type { ReactNode } from 'react';
import { Segments } from '../../../ui/Segments.tsx';
import { LABELS } from '../model/labels.ts';
import css from './Reporting.module.css';

/** By today's names, which links and saved addresses hold. */
export type ReportingTab = 'questionnaire' | 'progress';

const TABS = [
  { id: 'questionnaire', name: LABELS.writeComments, tip: LABELS.writeCommentsTip },
  { id: 'progress', name: LABELS.printReports, tip: LABELS.printReportsTip },
] as const;

/** Reporting's bar, over whichever tab is open. */
export function Reporting(props: {
  readonly tab: ReportingTab;
  readonly onTab: (tab: ReportingTab) => void;
  /** What else stands in the bar. */
  readonly tools?: ReactNode;
  readonly children: ReactNode;
}) {
  return (
    <div className={css['page']}>
      <div className={css['bar']}>
        <Segments label={LABELS.tabs} kind="tabs" segments={TABS} chosen={props.tab} onChoose={props.onTab} />
        {props.tools}
      </div>
      {props.children}
    </div>
  );
}
