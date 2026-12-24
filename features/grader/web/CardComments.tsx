import type { Ref } from 'react';
import { LONGEST_KEPT } from '../../../data-api/keptComments.ts';
import { rowCommentLeft } from '../model/act.ts';
import type { CardComment, GraderCard } from '../model/cards.ts';
import type { MemberLine } from '../model/members.ts';
import { lastTime } from '../model/offers.ts';
import type { CardProps } from './Cards.tsx';
import css from './Cards.module.css';
import { CommentBox } from './CommentBox.tsx';
import { OfferedBox } from './OfferedBox.tsx';

interface CommentsProps extends Omit<CardProps, 'hasWords' | 'width' | 'shown'> {
  readonly ref?: Ref<HTMLDivElement>;
  /** The words alone, to read. A press opens their box. */
  readonly isClosed?: boolean;
  readonly onOpen?: () => void;
}

/** The comments on a row, and a line for one student of the group. */
export function Comments({ grading, cell, isLocked, card, ref, isClosed, onOpen }: CommentsProps) {
  const { comments, ownLine } = card;
  const boxes = isClosed ? [] : comments;
  const said = isClosed && comments[0]?.text;
  return (
    <div ref={ref} className={css['comments']}>
      {said && (
        <button type="button" className={css['said']} disabled={isLocked} onClick={onOpen}>
          {said}
        </button>
      )}
      {boxes.map(comment => (
        // Afresh for each student: a box's own Undo must not bring back what was typed for the last one.
        <Comment
          key={cell.studentId + comment.which}
          grading={grading}
          cell={cell}
          isLocked={isLocked}
          card={card}
          comment={comment}
        />
      ))}
      {ownLine && (
        <p className={css['own']}>
          <b>{ownLine.label}</b> {ownLine.text}
        </p>
      )}
    </div>
  );
}

interface CommentProps extends Pick<CardProps, 'grading' | 'cell' | 'isLocked' | 'card'> {
  readonly comment: CardComment;
}

/** One comment's box. A criterion's own comment has its offers too, and holds as many letters as a kept one. */
function Comment({ grading, cell, isLocked, card, comment }: CommentProps) {
  const { rowId, isCommentClosed } = card;
  const { which, label, spoken, placeholder, text } = comment;
  const save = grading.saveRow(rowId, null, (to, typed) => rowCommentLeft(to, rowId, which, typed));
  const box = grading.typed.boxOf(`${rowId} ${which}`, text, save);
  const attributes = { placeholder, 'aria-label': spoken, disabled: isLocked };
  if (!isCommentClosed)
    return (
      <label className={css['comment']}>
        {label}
        <CommentBox box={box} {...attributes} />
      </label>
    );
  const last = lastTime(cell, rowId);
  return (
    <div className={css['offered']}>
      {last && (
        <p className={css['last']} title={last.words}>
          <b>{last.label}</b> {last.words}
        </p>
      )}
      <OfferedBox
        box={box}
        attributes={{ ...attributes, maxLength: LONGEST_KEPT }}
        grading={grading}
        cell={cell}
        rowId={rowId}
        save={save}
        hasOffers={!isLocked}
      />
    </div>
  );
}

/** The comments of a student graded on the row on their own, under their name. They are on that student's sheet and page
    only. */
export function MemberComments({
  grading,
  line,
}: {
  readonly grading: CardProps['grading'];
  readonly line: MemberLine;
}) {
  const { studentId, name, isLocked, card } = line;
  const { rowId } = card;
  return (
    <div className={css['member']} data-member={studentId}>
      <p className={css['name']}>{name}</p>
      {card.comments.map(({ which, label, spoken, placeholder, text }) => {
        const save = grading.saveRow(rowId, studentId, (to, typed) => rowCommentLeft(to, rowId, which, typed));
        const box = grading.typed.boxOf([rowId, which, studentId].join(' '), text, save);
        return (
          <label key={which} className={css['comment']}>
            {label}
            <CommentBox box={box} aria-label={spoken} placeholder={placeholder} disabled={isLocked} />
          </label>
        );
      })}
    </div>
  );
}

export const hasWords = ({ comments }: GraderCard): boolean => comments.some(({ text }) => text);
