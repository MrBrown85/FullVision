import type { ReactNode, RefObject } from 'react';
import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import type { ClassId, StudentId } from '../../../data-api/ids.ts';
import type { ToKeep } from '../../../data-api/reportCopies.ts';
import { keepCopy, markOfPages, readCopies, readPrinted } from '../../../data-api/reportCopies.ts';
import type { DraftsLeftOut, Unconfirmed } from '../../../data-api/reportPrint.ts';
import {
  draftsLeftOut,
  isAnyRefused,
  isUpToDate,
  readUnconfirmedIn,
  returnDrafts,
} from '../../../data-api/reportPrint.ts';
import { readClassSetup, saveClassSetup } from '../../../data-api/reportSetup.ts';
import type { Student } from '../../../data-api/students.ts';
import { useDoor } from '../../../data-api/useDoor.ts';
import { useQuestion } from '../../../ui/useQuestion.tsx';
import { useWaiting } from '../../../ui/useWaiting.ts';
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
  /** Those on the paper: while a print is under way, whom it was pressed for. */
  readonly onPaper: readonly ToPrint[];
  /** A print is under way. */
  readonly isWaiting: boolean;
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

/** One press of Print: whose reports, and the Returns on them that the server has yet to answer for. */
interface Press {
  readonly students: readonly ToPrint[];
  readonly returned: readonly Unconfirmed[];
}

/** Prints what was pressed, once the class is up to date. When it can't be, a Return waits, and the teacher is asked. */
function usePress(page: PrintReportsPage, paper: RefObject<HTMLDivElement | null>, who: Who) {
  const { classId } = page;
  const [hasFailed, setHasFailed] = useState(false);
  const [pressed, setPressed] = useState<readonly ToPrint[] | null>(null);
  const { box: question, ask } = useQuestion();
  const { isWaiting, begin, end } = useWaiting();
  const stop = useEffectEvent(end);
  // It was for the choice as it was: another ends it. Pressed again, it is for this one.
  const choice = JSON.stringify([who, page.paper, page.setup]);
  useEffect(() => stop, [choice]);
  /** Null when nothing printed: not wanted any more, or refused since. */
  const print = async ({ students, returned }: Press): Promise<string | null> => {
    const isWanted = begin();
    setPressed(students);
    try {
      const isSure = (await isUpToDate(classId)) || (isWanted() && (await ask(STALE)));
      if (!isSure || !isWanted()) return null;
      // The pages would be without the grades the teacher chose to return.
      const isRefused = isAnyRefused(classId, returned);
      setHasFailed(isRefused);
      return isRefused ? null : await printThese(page, students, paper);
    } finally {
      if (isWanted()) end();
    }
  };
  return { hasFailed, setHasFailed, question, isWaiting, print, onPaper: isWaiting ? pressed : null };
}

/** Puts the class's setup back as it was when the box was opened. */
function useSetupBefore(classId: ClassId): () => void {
  const [before] = useState(() => readClassSetup(classId).saved);
  return () => {
    if (JSON.stringify(readClassSetup(classId).saved) !== JSON.stringify(before)) saveClassSetup(classId, before);
  };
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
  const putSetupBack = useSetupBefore(classId);
  const [asked, setAsked] = useState<(Press & { readonly drafts: DraftsLeftOut }) | null>(null);
  const { setHasFailed, print, ...press } = usePress(page, paper, who);
  const unconfirmed = (of: readonly ToPrint[]) => readUnconfirmedIn(classId, report, idsOf(of));
  const printNow = (now: Press): void => {
    const done = (copyId: string | null) =>
      copyId !== null && onPrinted({ copyId, students: idsOf(now.students), who });
    print(now).then(done).catch(reportError);
  };
  return {
    ...whose,
    ...press,
    onPaper: press.onPaper ?? students,
    isCounting: !page.isWhole,
    setName: name => saveClassSetup(classId, choose(page.setup, 'header', 'name', name)),
    paper,
    print: () => {
      if (press.isWaiting) return;
      setHasFailed(false);
      const drafts = draftsLeftOut(classId, report, idsOf(students));
      const now = { students, returned: unconfirmed(students) };
      if (drafts) setAsked({ ...now, drafts });
      else printNow(now);
    },
    asked: asked?.drafts ?? null,
    answer: answer => {
      setAsked(null);
      if (answer === 'cancel' || !asked) return;
      if (answer === 'return' && !returnDrafts(classId, asked.drafts)) return setHasFailed(true);
      // Those on their way when Print was pressed too: one refused while the question was up is a draft again.
      printNow({ ...asked, returned: [...asked.returned, ...unconfirmed(asked.students)] });
    },
    close: () => {
      putSetupBack();
      onClose();
    },
  };
}
const idsOf = (students: readonly ToPrint[]): readonly StudentId[] => students.map(({ id }) => id);
