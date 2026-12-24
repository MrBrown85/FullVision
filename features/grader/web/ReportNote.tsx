import type { KeyboardEvent } from 'react';
import { useEffect, useId, useRef, useState } from 'react';
import { loadCommentEngine } from '../../../data-api/commentEngine.ts';
import type { Cell } from '../../../data-api/marks.ts';
import { readNoteRead } from '../../../data-api/reportNoteRead.ts';
import { useDoor } from '../../../data-api/useDoor.ts';
import { dataVersion } from '../../../data-api/changes.ts';
import { LABELS } from '../model/labels.ts';
import { reportNoteLeft } from '../model/reflection.ts';
import type { GraderShown } from '../model/grader.ts';
import css from './ReportNote.module.css';
import type { Grading } from './useGrader.ts';

/** One line for the student's report, closed until it is wanted, and open for a student who has one. */
export function ReportNote(props: {
  readonly grading: Grading;
  readonly cell: Cell;
  readonly note: NonNullable<GraderShown['reportNote']>;
}) {
  const { grading, cell, note } = props;
  const id = useId();
  const [isOpen, setOpen] = useState(note.text !== '');
  const box = grading.typed.boxOf('report note', note.text, grading.saveTo(reportNoteLeft));
  const onKeyDown = ({ key, currentTarget }: KeyboardEvent<HTMLInputElement>) =>
    key === 'Enter' && currentTarget.blur();
  return (
    <details className={css['note']} open={isOpen} onToggle={({ currentTarget }) => setOpen(currentTarget.open)}>
      <summary>
        {LABELS.reportNote} <span>{LABELS.optional}</span>
      </summary>
      <input
        {...box}
        className={css['box']}
        data-keys="comment"
        aria-label={LABELS.reportNote}
        title={note.isOff ? LABELS.reportNoteOffTip : LABELS.reportNoteTip}
        maxLength={300}
        disabled={note.isOff}
        aria-describedby={id}
        onKeyDown={onKeyDown}
      />
      {isOpen && <Reads id={id} cell={cell} note={box.value} />}
    </details>
  );
}

/** The sentence the note makes, as it is typed, or how to start it so it is used. */
function Reads({ id, cell, note }: { readonly id: string; readonly cell: Cell; readonly note: string }) {
  useEffect(() => void loadCommentEngine().catch(reportError), []);
  // Read again once the wording is here, and at each change to the student's marks.
  useDoor(dataVersion);
  const reads = readNoteRead(cell, note);
  const words = useRef<HTMLParagraphElement>(null);
  const isUsed = reads?.isUsed;
  // Under the box, past the Grader's foot, it would go unseen by whoever has just opened the note.
  useEffect(() => {
    if (isUsed !== undefined && words.current?.parentElement?.contains(document.activeElement)) {
      words.current.scrollIntoView({ block: 'nearest' });
    }
  }, [isUsed]);
  return (
    <p ref={words} id={id} className={css['reads']} data-unused={reads?.isUsed === false || undefined}>
      {reads && `${LABELS.noteReads} “${reads.sentence}”`} {reads?.isUsed === false && <span>{LABELS.noteUnused}</span>}
    </p>
  );
}
