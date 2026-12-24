import { useState } from 'react';
import type { ClassId } from '../data-api/ids.ts';
import type { ReportingTab } from '../features/reporting/web/Reporting.tsx';
import { Reporting } from '../features/reporting/web/Reporting.tsx';
import type { Picks } from '../features/print-reports/model/picking.ts';
import { PrintBar } from '../features/print-reports/web/PrintBar.tsx';
import { PrintReports } from '../features/print-reports/web/PrintReports.tsx';
import { usePrintReports } from '../features/print-reports/web/usePrintReports.ts';
import { usePicking } from './usePicked.tsx';

/** Reporting's second tab: the class's reports as they will print. A name in the class list picks that student. */
export function PrintTab(props: { readonly classId: ClassId; readonly onTab: (tab: ReportingTab) => void }) {
  const { classId, onTab } = props;
  const [listed, setListed] = usePicking(classId);
  // The class list has no way to say nobody is ticked: with none picked there it is everyone.
  const [isNobody, setIsNobody] = useState(false);
  const picks = listed.length ? listed : isNobody ? [] : null;
  const pick = (next: Picks) => {
    setIsNobody(next?.length === 0);
    setListed(next ?? []);
  };
  const page = usePrintReports(classId, { picks, pick, found: null });
  const step = (by: 1 | -1) => {
    const to = by > 0 ? page.next : page.previous;
    if (to) page.show(to);
  };
  const bar = (
    <PrintBar
      page={page}
      copies={[]}
      copy=""
      onCopy={() => {}}
      isPanelOpen={false}
      onPanel={() => {}}
      onStep={step}
      onPrint={() => {}}
    />
  );
  return (
    <Reporting tab="progress" onTab={onTab} tools={bar}>
      <PrintReports page={page} />
    </Reporting>
  );
}
