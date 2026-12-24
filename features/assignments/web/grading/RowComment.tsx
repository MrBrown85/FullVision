import type { KeyboardEvent } from 'react';
import { useEffect, useRef } from 'react';
import type { RowId } from '../../../../data-api/ids.ts';
import type { Cell } from '../../../../data-api/marks.ts';
import { rowCommentLeft } from '../../model/act.ts';
import type { LineComment } from '../../model/lines.ts';
import { usePage } from '../pageContext.ts';
import { useTypedBox } from '../useTypedBox.ts';
import css from './LineRow.module.css';

/** A comment on a row, under its levels. Closed, its words show, and a press on them opens the box. Tab or Enter goes to
    the next row; Shift and Enter starts a new line. */
export function RowComment(props: {
  readonly cell: Cell;
  readonly rowId: RowId;
  readonly comment: LineComment;
  readonly isOpen: boolean;
  /** Work On and Went Beyond are always there, each under its name. */
  readonly hasLabel: boolean;
  readonly onOpen: () => void;
  readonly onNext: (from: HTMLElement) => void;
}) {
  const { cell, rowId, comment, isOpen, hasLabel } = props;
  const { tell } = usePage();
  const area = useRef<HTMLTextAreaElement>(null);
  const box = useTypedBox(`${comment.which}|${rowId}|${cell.assessmentId}|${cell.studentId}`, comment.text, typed =>
    tell(rowCommentLeft(cell, rowId, comment.which, typed)),
  );
  useEffect(() => {
    if (isOpen && !hasLabel) area.current?.focus();
  }, [isOpen, hasLabel]);
  if (!isOpen) return comment.text && <Note words={comment.text} onOpen={props.onOpen} />;
  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    event.stopPropagation();
    if (event.key !== 'Enter' || event.shiftKey || event.nativeEvent.isComposing || hasLabel) return;
    event.preventDefault();
    box.leave();
    props.onNext(event.currentTarget);
  };
  return (
    <label className={css['write']}>
      {hasLabel && <span>{comment.label}</span>}
      <textarea
        ref={area}
        className={css['area']}
        rows={2}
        aria-label={comment.spoken}
        placeholder={comment.placeholder}
        value={box.value}
        onChange={box.onChange}
        onBlur={box.onBlur}
        onKeyDown={onKeyDown}
      />
    </label>
  );
}

const Note = ({ words, onOpen }: { readonly words: string; readonly onOpen: () => void }) => (
  <button type="button" className={css['note']} onClick={onOpen}>
    {words}
  </button>
);
