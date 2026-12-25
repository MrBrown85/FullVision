import type { ReactNode } from 'react';
import { useState } from 'react';
import { flushSync } from 'react-dom';
import type { StudentId } from '../../../data-api/ids.ts';
import type { Copy } from '../../../data-api/reportCopies.ts';
import { dropCopy } from '../../../data-api/reportCopies.ts';
import { openOn } from '../model/copies.ts';
import { fileName } from '../model/printing.ts';
import { AfterPrint } from './LegalPaper.tsx';
import { PrintBox } from './PrintBox.tsx';
import type { Copies } from './PrintedCopy.tsx';
import { CopyPaper, useCopies } from './PrintedCopy.tsx';
import { printPage } from './printPage.ts';
import type { Comments } from './useComments.ts';
import type { PrintReportsPage } from './usePrintReports.ts';
import type { Printed } from './usePrinting.tsx';
import { usePrinting } from './usePrinting.tsx';

interface After {
  /** Null for a copy printed again, which keeps no other. */
  readonly copyId: string | null;
  readonly isLegal: boolean;
}

/** Prints a copy again, every student in it, on the paper it was printed on. */
function useReprint({ students, filled, reportName }: PrintReportsPage, onDone: (isLegal: boolean) => void) {
  const [copy, setCopy] = useState<Copy | null>(null);
  const print = async (again: Copy) => {
    flushSync(() => setCopy(again));
    const nameOf = (id: StudentId) => students.find(student => student.id === id)?.name ?? '';
    const names = again.students.map(({ studentId: id, name }) => ({ id, name: name || nameOf(id) }));
    const [first] = [...filled.values()];
    await printPage(fileName(names, first?.report.feedback.className ?? '', reportName));
    setCopy(null);
    onDone(again.paper === 'legal');
  };
  return { print, paper: copy && <CopyPaper copy={copy} /> };
}

/** Goes to whom a copy opens on (copies.ts). One nobody picked picks everyone again. */
export function showIn(
  { view, shown, show, setView, picks, pick, picked, students }: PrintReportsPage,
  copy: Copy,
): void {
  if (view === 'all') return;
  const id = openOn(
    copy,
    shown?.id ?? null,
    picked.map(each => each.id),
    students.map(each => each.id),
  );
  if (!id) return setView('all');
  if (picks && picks.length !== 1 && !picks.includes(id)) pick(null);
  show(id);
}

/** The page while a copy is open. Previous and Next go through those in it, and a change to the setup goes back to the
 * reports as they are now, where it shows. */
export function besideCopy(page: PrintReportsPage, { copy, close }: Pick<Copies, 'copy' | 'close'>): PrintReportsPage {
  if (!copy) return page;
  const ids = copy.students.map(({ studentId }) => studentId);
  const { told } = page;
  return {
    ...page,
    previous: page.stepAmong(ids, -1),
    next: page.stepAmong(ids, 1),
    setView: view => {
      page.setView(view);
      if (view === 'one') showIn({ ...page, view }, copy);
    },
    change: (...asked) => {
      close();
      page.change(...asked);
    },
    undoLast: () => {
      const words = page.undoLast();
      if (words !== null) close();
      return words;
    },
    told: told && {
      ...told,
      undo: () => {
        close();
        told.undo();
      },
    },
  };
}

/** Print Reports, its box and what follows it, and the copies kept of each print. `print` prints the copy on screen, or opens
 * the box. */
export function usePrint(page: PrintReportsPage, comments: Comments, onWrite: (id: StudentId) => void) {
  const [isOpen, setIsOpen] = useState(false);
  const [after, setAfter] = useState<After | null>(null);
  const again = useReprint(page, isLegal => setAfter({ copyId: null, isLegal }));
  const copies = useCopies(page, copy => showIn(page, copy));

  const openBox = () => {
    setAfter(null);
    if (comments.mayPrint() && page.picked.length && page.hasGrades) setIsOpen(true);
  };
  const onPrinted = ({ copyId, students, who }: Printed) => {
    setIsOpen(false);
    // Everyone printed goes back to what was picked. Only those who changed stay picked, to be handed out.
    if (who === 'changed') page.pick(students);
    setAfter({ copyId, isLegal: page.paper === 'legal' });
  };
  const dropLast = (id: string | null) => {
    if (id) dropCopy(page.classId, id);
    setAfter(null);
  };
  const toLetter = () => {
    copies.close();
    page.setPaper('letter');
    openBox();
  };
  const boxes: ReactNode = (
    <>
      {isOpen && <OpenBox page={page} onPrinted={onPrinted} onClose={() => setIsOpen(false)} onWrite={onWrite} />}
      {again.paper}
      {after && !isOpen && (
        <AfterPrint
          isRaised={page.told !== null}
          isLegal={after.isLegal}
          onDidNotPrint={after.copyId === null ? null : () => dropLast(after.copyId)}
          onLetter={toLetter}
          onClose={() => setAfter(null)}
        />
      )}
    </>
  );
  return {
    ...copies,
    page: besideCopy(page, copies),
    boxes,
    print: () => {
      if (copies.copy) again.print(copies.copy).catch(reportError);
      else openBox();
    },
  };
}

const OpenBox = (props: {
  readonly page: PrintReportsPage;
  readonly onPrinted: (printed: Printed) => void;
  readonly onClose: () => void;
  readonly onWrite: (id: StudentId) => void;
}) => {
  const printing = usePrinting(props.page, props.onPrinted, props.onClose);
  return <PrintBox page={props.page} printing={printing} onWrite={props.onWrite} />;
};
