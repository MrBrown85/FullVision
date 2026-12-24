import type { RefObject } from 'react';
import { useEffect, useState } from 'react';
import { alignRows } from '../model/align.ts';
import { LABELS } from '../model/labels.ts';
import { gapAt } from '../model/bank.ts';
import { sheetOf } from '../model/lines.ts';
import css from './CommentCard.module.css';
import { useWriting } from './writing.ts';

const NOBODY: ReadonlySet<string> = new Set();

/** Add to My Bank, while a sentence of the teacher's own is selected in the typing box. One of the bank's shows none. */
export function OwnFromSelection({
  box,
  text,
}: {
  readonly box: RefObject<HTMLTextAreaElement | null>;
  readonly text: string;
}) {
  const { desk, addToBank } = useWriting();
  const [at, setAt] = useState<number | null>(null);
  useEffect(() => {
    const look = () => {
      const { selectionStart = 0, selectionEnd = 0 } = box.current ?? {};
      setAt(selectionStart === selectionEnd ? null : selectionStart);
    };
    document.addEventListener('selectionchange', look);
    return () => document.removeEventListener('selectionchange', look);
  }, [box]);
  if (at === null) return null;
  const rows = alignRows(desk.rows, text, NOBODY);
  const place = Math.max(0, gapAt(rows, at + 1) - 1);
  const line = sheetOf({ ...desk, rows }).lines[place];
  if (!line?.isYours || line.isInMyBank) return null;
  return (
    <button
      type="button"
      className={css['own']}
      title={LABELS.addToMyBankTip}
      // The box keeps its selection, and its words, until the press is done.
      onPointerDown={event => event.preventDefault()}
      onClick={() => {
        box.current?.blur();
        addToBank(place);
      }}
    >
      {LABELS.addToMyBank}
    </button>
  );
}
