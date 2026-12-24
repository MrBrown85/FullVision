import type { KeyboardEvent } from 'react';
import { useState } from 'react';
import { LABELS } from '../model/labels.ts';
import { reportNoteLeft } from '../model/reflection.ts';
import type { GraderShown } from '../model/grader.ts';
import css from './ReportNote.module.css';
import type { Grading } from './useGrader.ts';

/** One line for the student's report, closed until it is wanted, and open for a student who has one. */
export function ReportNote(props: {
  readonly grading: Grading;
  readonly note: NonNullable<GraderShown['reportNote']>;
}) {
  const { grading, note } = props;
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
        onKeyDown={onKeyDown}
      />
    </details>
  );
}
