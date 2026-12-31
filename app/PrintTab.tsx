import { useEffect, useEffectEvent, useMemo, useState } from 'react';
import type { ClassId, StudentId } from '../data-api/ids.ts';
import { useDoor } from '../data-api/useDoor.ts';
import { badgeOf } from '../features/print-reports/model/fit.ts';
import type { Picks } from '../features/print-reports/model/picking.ts';
import { PrintBar } from '../features/print-reports/web/PrintBar.tsx';
import { PrintReports } from '../features/print-reports/web/PrintReports.tsx';
import type { Comments } from '../features/print-reports/web/useComments.ts';
import { useComments } from '../features/print-reports/web/useComments.ts';
import { usePrint } from '../features/print-reports/web/usePrint.tsx';
import type { PrintReportsPage } from '../features/print-reports/web/usePrintReports.ts';
import { usePrintReports } from '../features/print-reports/web/usePrintReports.ts';
import type { ReportingTab } from '../features/reporting/web/Reporting.tsx';
import { Reporting } from '../features/reporting/web/Reporting.tsx';
import { readGradebookIe } from './gradebookIe.ts';
import { useFound, useTellList } from './printList.ts';
import { usePicking } from './usePicked.tsx';

/** Reporting's second tab: the class's reports as they will print. A name in the class list picks that student. */
export function PrintTab(props: {
  readonly classId: ClassId;
  readonly onTab: (tab: ReportingTab) => void;
  /** Opens a student's comment in Write Comments. */
  readonly onWrite: (id: StudentId) => void;
}) {
  const { classId, onTab, onWrite } = props;
  const gradebookIe = useDoor(() => readGradebookIe(classId));
  const now = usePrintReports(classId, { ...usePicks(classId), found: useFound(), gradebookIe });
  const comments = useComments(now);
  const printing = usePrint(now, comments, onWrite);
  const { page } = printing;
  const [isPanelOpen, setIsPanelOpen] = useState(false);
  const { isHidden, setIsHidden } = useHidden(page);
  const step = (by: 1 | -1) => goTo(by > 0 ? page.next : page.previous, page, comments);
  useClosing(isPanelOpen, () => setIsPanelOpen(false));
  const bar = (
    <PrintBar
      page={page}
      copies={printing.listed}
      copy={printing.copy?.id ?? ''}
      onCopy={printing.open}
      isPanelOpen={isPanelOpen && !isHidden}
      onPanel={() => {
        setIsHidden(false);
        setIsPanelOpen(isHidden || !isPanelOpen);
      }}
      onStep={step}
      onPrint={printing.print}
    />
  );
  return (
    <Reporting tab="progress" onTab={onTab} tools={bar}>
      <PrintReports
        page={page}
        comments={comments}
        copy={printing.copy}
        onCloseCopy={printing.close}
        isPanelOpen={isPanelOpen}
        isHidden={isHidden}
        onHide={() => setIsHidden(!isHidden)}
        onStep={step}
        onView={page.setView}
        onWrite={onWrite}
      />
      {printing.boxes}
    </Reporting>
  );
}

function goTo(id: StudentId | null, page: PrintReportsPage, comments: Comments): void {
  if (id) comments.before(() => page.show(id));
}

function usePicks(classId: ClassId): { readonly picks: Picks; readonly pick: (picks: Picks) => void } {
  const { picked: listed, setPicked: setListed } = usePicking(classId);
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

/** Hide Panels: the parts and the class list, for this visit. The list's own button brings the list back alone. */
function useHidden(page: PrintReportsPage) {
  const [isHidden, setIsHidden] = useState(false);
  const [isListHidden, setIsListHidden] = useState(false);
  useClassList(page, isListHidden, setIsListHidden);
  const hide = (next: boolean) => {
    setIsHidden(next);
    setIsListHidden(next);
  };
  return { isHidden, setIsHidden: hide };
}

/** Marks the class list: whose report is on screen, and who has something to see to. */
function useClassList(
  { classId, filled, shown, view, picks }: PrintReportsPage,
  isListHidden: boolean,
  setIsListHidden: (isHidden: boolean) => void,
): void {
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
  useTellList(
    useMemo(
      () => ({ classId, shown: id, badges, isListHidden, showList: () => setIsListHidden(false) }),
      [classId, id, badges, isListHidden, setIsListHidden],
    ),
  );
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
