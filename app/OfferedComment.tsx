import type { ComponentProps, ReactNode } from 'react';
import { LONGEST_KEPT } from '../data-api/keptComments.ts';
import { lastTime } from '../features/grader/model/offers.ts';
import { OfferedBox } from '../features/grader/web/OfferedBox.tsx';
import type { CommentAsked } from '../features/assignments/web/pageContext.ts';
import css from './OfferedComment.module.css';

/** A comment's box on a card of the Assignments page, with what the Grader offers in one: Last Time above it, and Same As
    and the Comment Bank under it. */
export function OfferedComment(props: CommentAsked & { readonly onEditRubric: () => void }): ReactNode {
  const { cell, rowId, box, attributes, hasOffers, save, tell, onEditRubric } = props;
  const last = hasOffers && rowId ? lastTime(cell, rowId) : null;
  const whole: ComponentProps<'textarea'> = rowId ? { ...attributes, maxLength: LONGEST_KEPT } : attributes;
  return (
    <div className={css['whole']}>
      {last && (
        <p className={css['last']} title={last.words}>
          <b>{last.label}</b> {last.words}
        </p>
      )}
      <OfferedBox
        box={box}
        attributes={whole}
        grading={{ tell: told => tell(told?.words ?? ''), typed: { drop: box.drop }, editRubric: onEditRubric }}
        cell={cell}
        rowId={rowId}
        save={text => {
          save(text);
          return null;
        }}
        hasOffers={hasOffers}
      />
    </div>
  );
}
