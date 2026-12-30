import type { ReactNode, RefObject } from 'react';
import { useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import type { ClassId, StudentId } from '../../../data-api/ids.ts';
import type { ToKeep } from '../../../data-api/reportCopies.ts';
import { keepCopy, markOfPages, readCopies, readPrinted } from '../../../data-api/reportCopies.ts';
import type { DraftsLeftOut } from '../../../data-api/reportPrint.ts';
import { areReturned, draftsLeftOut, isUpToDate, returnDrafts } from '../../../data-api/reportPrint.ts';
import { readClassSetup, saveClassSetup } from '../../../data-api/reportSetup.ts';
import type { Student } from '../../../data-api/students.ts';
import { useDoor } from '../../../data-api/useDoor.ts';
import { useQuestion } from '../../../ui/useQuestion.tsx';
import { LABELS, WORDS } from '../model/labels.ts';
import type { PrintWho, ToPrint, Who } from '../model/printing.ts';
import { changedSince, fileName, printed } from '../model/printing.ts';
import { choose } from '../model/setup.ts';
import { copyPages } from './copyPages.ts';
import type { DraftsAnswer } from './DraftsQuestion.tsx';
import { printPage } from './printPage.ts';
import type { PrintReportsPage } from './usePrintReports.ts';

/** What was printed, once the browser's print box has closed. */
export interface Printed {
  /** The copy kept of it. */
  readonly copyId: string;
  readonly students: readonly StudentId[];
  readonly who: Who;
}

export interface Printing {
  readonly who: Who;
  readonly setWho: (who: Who) => void;
  readonly from: PrintWho;
  /** Those the choice prints. */
  readonly students: readonly ToPrint[];
  /** The pages are not all laid out yet, so nothing can print. */
  readonly isCounting: boolean;
  readonly setName: (name: 'preferred' | 'first') => void;
  readonly paper: RefObject<HTMLDivElement | null>;
  readonly print: () => void;
  /** The drafts asked about, and the answer. */
  readonly asked: DraftsLeftOut | null;
  readonly answer: (answer: DraftsAnswer) => void;
  /** Those grades couldn't be returned, so nothing printed. */
  readonly hasFailed: boolean;
  /** Whether to print what this device has. */
  readonly question: ReactNode;
  /** Cancel: the Name goes back to what the class had. */
  readonly close: () => void;
}

const STALE = { title: LABELS.printReports, message: WORDS.printAnyway, yes: LABELS.print };

/** Leaving the page closes the box, and nothing prints after it. */
function useIsOpen(): () => boolean {
  const isOpen = useRef(false);
  useEffect(() => {
    isOpen.current = true;
    return () => {
      isOpen.current = false;
    };
  }, []);
  return () => isOpen.current;
}

/** Each student's pages in the Print box, as a copy keeps them. */
const pagesOf = (paper: HTMLElement | null): ReadonlyMap<string, string> =>
  new Map(
    [...(paper?.querySelectorAll<HTMLElement>('[data-student]') ?? [])].map(at => [
      at.dataset['student'] ?? '',
      copyPages(at),
    ]),
  );

/** The marks of everyone's pages as they would print now. Null until they are laid out. */
function useMarks(page: PrintReportsPage, paper: RefObject<HTMLDivElement | null>, isOpen: boolean) {
  const [marks, setMarks] = useState<ReadonlyMap<StudentId, string> | null>(null);
  const { filled, isWhole, picked } = page;
  useEffect(() => {
    if (!isWhole || !isOpen) return undefined;
    // After the box is on the screen: it takes a moment for a whole class.
    const timer = setTimeout(() => {
      const pages = pagesOf(paper.current);
      setMarks(new Map(picked.map(({ id }) => [id, markOfPages(pages.get(id) ?? '')])));
    }, 0);
    return () => clearTimeout(timer);
  }, [filled, isWhole, picked, paper, isOpen]);
  return marks;
}

export interface PrintedBefore {
  /** Each student's mark in the last copy they were printed in. */
  readonly before: ReturnType<typeof readPrinted>;
  /** "Printed Oct 20, 3:40 p.m.", '' for never. */
  readonly last: string;
}

/** Whose reports the box prints. */
export function useWho(
  page: PrintReportsPage,
  paper: RefObject<HTMLDivElement | null>,
  { before, last }: PrintedBefore,
  /** Who was on screen when the box was opened from One Student. */
  opened: Student | null,
  isOpen = true,
) {
  const { inOrder: picked } = page;
  const [who, setWho] = useState<Who>(opened ? 'one' : 'all');
  const marks = useMarks(page, paper, isOpen);
  const from: PrintWho = { shown: opened, picked, changed: marks ? changedSince(marks, before) : [], last };
  return { who, setWho, from, students: printed(from, who) };
}

/** These students' pages, from the data as it is now, and the copy to keep of exactly them. Null when any is missing. */
export function pagesToPrint(
  page: PrintReportsPage,
  students: readonly ToPrint[],
  paper: RefObject<HTMLElement | null>,
): { readonly name: string; readonly copy: ToKeep } | null {
  const { classId, report, reportName } = page;
  const filled = flushSync(() => page.fillNow());
  const pages = pagesOf(paper.current);
  const kept = students.flatMap(({ id, name }) => {
    const [html, of] = [pages.get(id), filled.get(id)];
    return html && of ? [{ studentId: id, name, sheets: of.fit.sheets, html }] : [];
  });
  // Never some of them: one whose pages aren't there wouldn't be missed until the papers were handed out.
  if (!kept.length || kept.length < students.length) return null;
  const [first] = [...filled.values()];
  return {
    name: fileName(students, first?.report.feedback.className ?? '', reportName),
    copy: { classId, report, reportName, paper: page.paper, setup: page.setup, students: kept },
  };
}

/** Prints them, and keeps the copy. Null when nothing did. */
async function printThese(page: PrintReportsPage, students: readonly ToPrint[], paper: RefObject<HTMLElement | null>) {
  const pages = pagesToPrint(page, students, paper);
  if (!pages) return null;
  await printPage(pages.name);
  return keepCopy(pages.copy);
}

/** Whether to print now. The class is brought up to date first; when it can't be, a Return waits, and the teacher is asked. */
function useCheck(classId: ClassId) {
  const [hasFailed, setHasFailed] = useState(false);
  const { box: question, ask } = useQuestion();
  const isOpen = useIsOpen();
  const isChecking = useRef(false);
  /** `returned`: the drafts just returned, if any. Pressed again before the first is done, it is one print. */
  const mayPrint = async (returned: DraftsLeftOut | null): Promise<boolean> => {
    if (isChecking.current) return false;
    isChecking.current = true;
    try {
      const isSure = (await isUpToDate(classId)) || (isOpen() && (await ask(STALE)));
      if (!isSure || !isOpen()) return false;
      // Refused since: the pages would be without the grades the teacher chose to return.
      const isRefused = returned !== null && !areReturned(classId, returned);
      setHasFailed(isRefused);
      return !isRefused;
    } finally {
      isChecking.current = false;
    }
  };
  return { hasFailed, setHasFailed, question, mayPrint };
}

export function usePrinting(
  page: PrintReportsPage,
  onPrinted: (printed: Printed) => void,
  onClose: () => void,
): Printing {
  const { classId, report } = page;
  const paper = useRef<HTMLDivElement>(null);
  const before = useDoor(() => readPrinted(classId, String(report)));
  const last = useDoor(() => readCopies(classId, String(report))[0]?.name ?? '');
  const [opened] = useState(page.view === 'one' ? page.shown : null);
  const whose = useWho(page, paper, { before, last }, opened);
  const { who, students } = whose;
  const [setupBefore] = useState(() => readClassSetup(classId).saved);
  const [asked, setAsked] = useState<DraftsLeftOut | null>(null);
  const { hasFailed, setHasFailed, question, mayPrint } = useCheck(classId);
  const printNow = async (returned: DraftsLeftOut | null) => {
    const copyId = (await mayPrint(returned)) ? await printThese(page, students, paper) : null;
    if (copyId !== null) onPrinted({ copyId, students: students.map(({ id }) => id), who });
  };
  return {
    ...whose,
    isCounting: !page.isWhole,
    setName: name => saveClassSetup(classId, choose(page.setup, 'header', 'name', name)),
    paper,
    print: () => {
      setHasFailed(false);
      const ids = students.map(({ id }) => id);
      const drafts = draftsLeftOut(classId, report, ids);
      if (drafts) setAsked(drafts);
      else printNow(null).catch(reportError);
    },
    asked,
    answer: answer => {
      setAsked(null);
      if (answer === 'cancel' || !asked) return;
      if (answer === 'return' && !returnDrafts(classId, asked)) setHasFailed(true);
      else printNow(answer === 'return' ? asked : null).catch(reportError);
    },
    hasFailed,
    question,
    close: () => {
      if (JSON.stringify(readClassSetup(classId).saved) !== JSON.stringify(setupBefore))
        saveClassSetup(classId, setupBefore);
      onClose();
    },
  };
}
