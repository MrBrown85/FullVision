import type { ComponentProps } from 'react';
import css from './CommentBox.module.css';
import type { BoxProps } from './useTyped.ts';

interface Props extends ComponentProps<'textarea'> {
  readonly box: BoxProps;
  /** What an empty box is offered, whole, in place of its placeholder. It is never the box's own words. */
  readonly grey?: string;
}

/** A box to type a comment in. */
export const CommentBox = ({ box, grey = '', placeholder, ...props }: Props) => (
  <div className={css['grows']} data-text={grey || box.value} data-grey={grey !== '' || undefined}>
    <textarea
      {...box}
      {...props}
      placeholder={grey || placeholder}
      rows={1}
      className={css['comment']}
      data-keys="comment"
    />
  </div>
);
