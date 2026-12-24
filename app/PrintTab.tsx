import { useEffect, useEffectEvent, useMemo, useState } from 'react';
import type { ClassId } from '../data-api/ids.ts';
import { badgeOf } from '../features/print-reports/model/fit.ts';
import type { Picks } from '../features/print-reports/model/picking.ts';
import { PrintBar } from '../features/print-reports/web/PrintBar.tsx';
import { PrintReports } from '../features/print-reports/web/PrintReports.tsx';
import { useComments } from '../features/print-reports/web/useComments.ts';
import type { PrintReportsPage } from '../features/print-reports/web/usePrintReports.ts';
import { usePrintReports } from '../features/print-reports/web/usePrintReports.ts';
import type { ReportingTab } from '../features/reporting/web/Reporting.tsx';
import { Reporting } from '../features/reporting/web/Reporting.tsx';
import { useFound, useTellList } from './printList.ts';
import { usePicking } from './usePicked.tsx';

/** Reporting's second tab: the class's reports as they will print. A name in the class list picks that student. */
export function PrintTab(props: { readonly classId: ClassId; readonly onTab: (tab: ReportingTab) => void }) {
  const { classId, onTab } = props;
  const page = usePrintReports(classId, { ...usePicks(classId), found: useFound() });
  const comments = useComments(page);
  const [isHidden, setIsHidden] = useState(false);
  const [isPanelOpen, setIsPanelOpen] = useState(false);
  useClassList(page, isHidden);
  const step = (by: 1 | -1) => {
    const to = by > 0 ? page.next : page.previous;
    if (to) comments.before(() => page.show(to));
  };
  useClosing(isPanelOpen, () => setIsPanelOpen(false));
  const bar = (
    <PrintBar
      page={page}
      copies={[]}
      copy=""
      onCopy={() => {}}
      isPanelOpen={isPanelOpen && !isHidden}
      onPanel={() => {
        setIsHidden(false);
        setIsPanelOpen(isHidden || !isPanelOpen);
      }}
      onStep={step}
      onPrint={() => {}}
    />
  );
  return (
    <Reporting tab="progress" onTab={onTab} tools={bar}>
      <PrintReports
        page={page}
        comments={comments}
        isPanelOpen={isPanelOpen}
        isHidden={isHidden}
        onHide={() => setIsHidden(!isHidden)}
        onStep={step}
      />
    </Reporting>
  );
}

function usePicks(classId: ClassId): { readonly picks: Picks; readonly pick: (picks: Picks) => void } {
  const [listed, setListed] = usePicking(classId);
  // The class list has no way to say nobody is ticked: with none picked there it is everyone.
  const [isNobody, setIsNobody] = useState(false);
  return {
    picks: listed.length ? listed : isNobody ? [] : null,
    pick: next => {
      setIsNobody(next?.length === 0);
      setListed(next ?? []);
    },
  };
}

/** Marks the class list: whose report is on screen, and who has something to see to. */
function useClassList({ classId, filled, shown, view, picks }: PrintReportsPage, isListHidden: boolean): void {
  const id = view === 'one' && picks?.length !== 1 ? (shown?.id ?? null) : null;
  const badges = useMemo(
    () =>
      new Map(
        [...filled].flatMap(([student, { fit }]) => {
          const badge = badgeOf(fit);
          return badge.look === 'ok' ? [] : [[student, badge] as const];
        }),
      ),
    [filled],
  );
  useTellList(useMemo(() => ({ classId, shown: id, badges, isListHidden }), [classId, id, badges, isListHidden]));
}

/** Escape closes the Parts panel and puts the keyboard back on its button, unless something open took the Escape. */
function useClosing(isOpen: boolean, onClose: () => void): void {
  const press = useEffectEvent((event: KeyboardEvent) => {
    if (event.key !== 'Escape' || event.defaultPrevented) return;
    if (document.querySelector('[role="dialog"], [role="alertdialog"], [role="menu"], [role="listbox"]')) return;
    onClose();
    document.querySelector<HTMLElement>('[data-parts-button]')?.focus();
  });
  useEffect(() => {
    if (!isOpen) return undefined;
    const onKey = (event: KeyboardEvent) => press(event);
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [isOpen]);
}
