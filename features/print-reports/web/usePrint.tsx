import type { ReactNode } from 'react';
import { useState } from 'react';
import { flushSync } from 'react-dom';
import type { StudentId } from '../../../data-api/ids.ts';
import type { Copy } from '../../../data-api/reportCopies.ts';
import { dropCopy } from '../../../data-api/reportCopies.ts';
import { fileName } from '../model/printing.ts';
import { AfterPrint } from './LegalPaper.tsx';
import { PrintBox } from './PrintBox.tsx';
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

/** A copy opens on the student on screen, or on its first if they aren't in it. */
function showIn({ view, shown, show }: PrintReportsPage, { students }: Copy): void {
  const [first] = students;
  if (view === 'one' && first && !students.some(({ studentId }) => studentId === shown?.id)) show(first.studentId);
}

/** Print Reports, its box and what follows it, and the copies kept of each print. */
export function usePrint(page: PrintReportsPage, comments: Comments, onWrite: (id: StudentId) => void) {
  const [isOpen, setIsOpen] = useState(false);
  const [after, setAfter] = useState<After | null>(null);
  const again = useReprint(page, isLegal => setAfter({ copyId: null, isLegal }));
  const copies = useCopies(page.classId, page.report, copy => showIn(page, copy));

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
    copies.open('');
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
    boxes,
    /** Prints the copy on screen, or opens the box. */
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
