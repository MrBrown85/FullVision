import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import type { ClassId, StudentId } from '../../../data-api/ids.ts';
import type { Copy } from '../../../data-api/reportCopies.ts';
import { loadCopies, openCopy, readCopies } from '../../../data-api/reportCopies.ts';
import { useDoor } from '../../../data-api/useDoor.ts';
import { RawHtml } from '../../../ui/RawHtml.tsx';
import css from './PrintedCopy.module.css';
import { ruleOldCopy } from './copyPages.ts';

/** How a copy's pages stand beside each other. Its own styles, or today's, draw what is on them. */
const LAYOUT = `
  :host { display: block; }
  [data-own-looks], .sheet-student { display: flex; flex-wrap: wrap; gap: 22px; width: max-content; max-width: 100%; }
  .sheet-student-head, .sheet-label { display: none; }
  @media print {
    [data-own-looks], .sheet-student { display: block; width: auto; }
    article[data-paper], .report-sheet { break-after: page; }
  }
`;
/** What every element starts from (app/base.css), for a copy of today's app. */
const START = '*, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }';

const Pages = ({ copy, html }: { readonly copy: Copy; readonly html: string }) => (
  <RawHtml html={html} looks={(copy.looks && START + copy.looks) + LAYOUT} finish={ruleOldCopy} />
);

export interface Copies {
  readonly listed: ReturnType<typeof readCopies>;
  /** The one on screen. Null for the reports as they are now. */
  readonly copy: Copy | null;
  readonly open: (id: string) => void;
}

/** What was printed of this report, and the one that is open. Another report closes it. */
export function useCopies(classId: ClassId, report: number, onOpen: (copy: Copy) => void): Copies {
  const listed = useDoor(() => readCopies(classId, String(report)));
  const [opened, setOpened] = useState<{ readonly copy: Copy; readonly report: number } | null>(null);
  useEffect(() => {
    loadCopies(classId).catch(reportError);
  }, [classId]);
  return {
    listed,
    copy: opened?.report === report ? opened.copy : null,
    open: id => {
      if (!id) return setOpened(null);
      openCopy(classId, id).then(copy => {
        setOpened(copy && { copy, report });
        if (copy) onOpen(copy);
      }, reportError);
    },
  };
}

/** A copy on the screen, as it went home: nothing on it can be changed. `student` alone, or everyone in it. */
export function CopyShown(props: { readonly copy: Copy; readonly student: StudentId | null; readonly scale: number }) {
  const { copy, student, scale } = props;
  const one = copy.students.find(({ studentId }) => studentId === student) ?? copy.students[0];
  return (
    <div className={css['shown']} style={{ zoom: scale || 1 }} data-copy>
      {(student ? (one ? [one] : []) : copy.students).map(({ studentId, html }) => (
        <Pages key={studentId} copy={copy} html={html} />
      ))}
    </div>
  );
}

/** Everyone in the copy, for the printer. */
export const CopyPaper = ({ copy }: { readonly copy: Copy }) =>
  createPortal(
    <div className={css['paper']} data-paper-size={copy.paper}>
      {copy.students.map(({ studentId, html }) => (
        <Pages key={studentId} copy={copy} html={html} />
      ))}
    </div>,
    document.body,
  );
