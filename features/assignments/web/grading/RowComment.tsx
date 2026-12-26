import type { KeyboardEvent } from 'react';
import { useEffect, useRef } from 'react';
import type { RowId } from '../../../../data-api/ids.ts';
import { LONGEST_KEPT } from '../../../../data-api/keptComments.ts';
import type { Cell } from '../../../../data-api/marks.ts';
import { rowCommentLeft } from '../../model/act.ts';
import type { LineComment } from '../../model/rowComments.ts';
import { refused } from '../../model/told.ts';
import { usePage } from '../pageContext.ts';
import { useTypedBox } from '../useTypedBox.ts';
import css from './LineRow.module.css';

/** A comment on a row, under its levels. Closed, its words show, and a press on them opens the box. Tab or Enter goes to
    the next row, and from the last one Enter to the Overall Comment; Shift and Enter starts a new line. */
export function RowComment(props: {
  readonly cell: Cell;
  readonly rowId: RowId;
  readonly comment: LineComment;
  readonly isOpen: boolean;
  /** Work On and Went Beyond are always there, each under its name. */
  readonly hasLabel: boolean;
  readonly onOpen?: () => void;
  readonly onNext?: (from: HTMLElement) => void;
}) {
  const { cell, rowId, comment, isOpen, hasLabel } = props;
  const { tell, commentBox } = usePage();
  const whole = useRef<HTMLDivElement>(null);
  const save = (typed: string) => tell(rowCommentLeft(cell, rowId, comment.which, typed));
  const box = useTypedBox(`${comment.which}|${rowId}|${cell.assessmentId}|${cell.studentId}`, comment.text, save);
  useEffect(() => {
    if (isOpen && !hasLabel) whole.current?.querySelector('textarea')?.focus();
  }, [isOpen, hasLabel]);
  if (!isOpen) return comment.text && <Note words={comment.text} onOpen={props.onOpen} />;
  const onKeyDown = (event: KeyboardEvent) => {
    event.stopPropagation();
    // An offer taken with Enter, or a press of one, stays here.
    if (event.defaultPrevented || !(event.target instanceof HTMLTextAreaElement)) return;
    if (event.key !== 'Enter' || event.shiftKey || event.nativeEvent.isComposing || hasLabel) return;
    event.preventDefault();
    box.leave();
    props.onNext?.(event.target);
  };
  return (
    // oxlint-disable-next-line jsx-a11y/no-static-element-interactions -- Enter, from the box inside it
    <div ref={whole} className={css['write']} data-pressed={!hasLabel || undefined} onKeyDown={onKeyDown}>
      {hasLabel && <span aria-hidden="true">{comment.label}</span>}
      {commentBox({
        cell,
        rowId,
        box,
        attributes: { 'aria-label': comment.spoken, placeholder: comment.placeholder },
        hasOffers: !hasLabel,
        save,
        tell: words => tell(refused(words)),
      })}
      {comment.isPrinted && <Count of={box.value} />}
    </div>
  );
}

/** About two printed lines on a quarter sheet, which cuts off what is under them. */
const QUARTER_FIT = 140;

const Count = ({ of }: { readonly of: string }) => {
  const count = of.trim().length;
  return (
    <span
      className={css['count']}
      data-long={count > QUARTER_FIT || undefined}
      title={`Prints under this criterion on the rubric handout. About ${QUARTER_FIT} characters fit in two lines on a quarter sheet.`}
    >
      {count} / {LONGEST_KEPT}
    </span>
  );
};

const Note = ({ words, onOpen }: { readonly words: string; readonly onOpen?: (() => void) | undefined }) => (
  <button type="button" className={css['note']} onClick={onOpen}>
    {words}
  </button>
);
