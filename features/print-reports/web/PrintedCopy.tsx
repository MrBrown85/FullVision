import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { StudentId } from '../../../data-api/ids.ts';
import type { Copy } from '../../../data-api/reportCopies.ts';
import { loadCopies, openCopy, readCopies } from '../../../data-api/reportCopies.ts';
import { useDoor } from '../../../data-api/useDoor.ts';
import { RawHtml } from '../../../ui/RawHtml.tsx';
import { WIDTH } from '../model/sides.ts';
import { SPACE } from '../model/zoom.ts';
import { isIn } from '../model/copies.ts';
import css from './PrintedCopy.module.css';
import { ruleOldCopy } from './copyPages.ts';
import type { PrintReportsPage } from './usePrintReports.ts';

/** How a copy's pages stand beside each other. Its own styles, or today's, draw what is on them. */
const LAYOUT = `
  :host { display: block; }
  [data-own-looks], .sheet-student { display: flex; flex-wrap: wrap; gap: 22px; }
  .sheet-student-head, .sheet-label { display: none; }
  @media print {
    [data-own-looks], .sheet-student { display: block; width: auto; }
    article[data-paper], .report-sheet { break-after: page; }
  }
`;
/** What a copy of today's app stood in besides its own styles: what every element starts from (app/base.css), and on paper
 * the type and sizes that app prints in (teacher/styles.css, @media print). */
const START = `
  *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
  @media print {
    :host {
      --font-base: 'Helvetica Neue', Helvetica, Arial, sans-serif;
      --font-mono: Menlo, Consolas, 'Courier New', monospace;
      --text-2xs: 0.625rem;
      --text-xs: 0.6875rem;
      --text-sm: 0.75rem;
      --text-base: 0.8125rem;
      --text-md: 0.875rem;
      font-family: var(--font-base);
    }
  }
`;

const Pages = ({ copy, html }: { readonly copy: Copy; readonly html: string }) => (
  <RawHtml html={html} looks={(copy.looks && START + copy.looks) + LAYOUT} finish={ruleOldCopy} />
);

interface Opened {
  /** The one on screen. Null for the reports as they are now. */
  readonly copy: Copy | null;
  readonly put: (copy: Copy) => void;
  /** Back to the reports as they are now. */
  readonly close: () => void;
}

/** The copy that is open. Another report closes it, and so does a student who isn't in it (`shown`, null for everyone): a page
 * never shows one student's report under another's name. */
export function useOpened(page: PrintReportsPage, onOpen: (copy: Copy) => void): Opened {
  const { report, view, shown } = page;
  const [opened, setOpened] = useState<{ readonly copy: Copy; readonly report: number } | null>(null);
  const isStill = opened?.report === report && (view === 'all' || isIn(opened.copy, shown?.id ?? null));
  if (opened && !isStill) setOpened(null);
  return {
    copy: isStill ? opened.copy : null,
    put: copy => {
      setOpened({ copy, report });
      onOpen(copy);
    },
    close: () => setOpened(null),
  };
}

export interface Copies extends Omit<Opened, 'put'> {
  readonly listed: ReturnType<typeof readCopies>;
  readonly open: (id: string) => void;
}

/** What was printed of this report, and the one that is open. */
export function useCopies(page: PrintReportsPage, onOpen: (copy: Copy) => void): Copies {
  const { classId, report } = page;
  const listed = useDoor(() => readCopies(classId, String(report)));
  const { copy, put, close } = useOpened(page, onOpen);
  /** The one asked for last. One that comes in after it is not shown. */
  const asked = useRef('');
  useEffect(() => {
    loadCopies(classId).catch(reportError);
  }, [classId]);
  return {
    listed,
    copy,
    close,
    open: id => {
      asked.current = id;
      if (!id) return close();
      openCopy(classId, id).then(found => {
        if (asked.current !== id) return;
        if (found) put(found);
        else close();
      }, reportError);
    },
  };
}

/** A copy on the screen, as it went home: nothing on it can be changed. `student` alone, or with null everyone in it. */
export function CopyShown(props: {
  readonly copy: Copy;
  readonly student: StudentId | null;
  readonly scale: number;
  /** How many sides stand in a row. */
  readonly across: number;
}) {
  const { copy, student, scale, across } = props;
  const width = student ? across * WIDTH + (across - 1) * SPACE.across : undefined;
  return (
    <div className={css['shown']} style={{ zoom: scale || 1, width }} data-copy>
      {copy.students
        .filter(({ studentId }) => !student || studentId === student)
        .map(({ studentId, html }) => (
          <Pages key={studentId} copy={copy} html={html} />
        ))}
    </div>
  );
}

/** Everyone in the copy, for the printer. */
export const CopyPaper = ({ copy }: { readonly copy: Copy }) =>
  createPortal(
    <div className={css['paper']} data-paper-size={copy.paper} data-copy-paper>
      {copy.students.map(({ studentId, html }) => (
        <Pages key={studentId} copy={copy} html={html} />
      ))}
    </div>,
    document.body,
  );
