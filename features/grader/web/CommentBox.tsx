import type { ComponentProps } from 'react';
import css from './CommentBox.module.css';
import type { BoxProps } from './useTyped.ts';

/** A box to type a comment in. */
export const CommentBox = ({ box, ...props }: ComponentProps<'textarea'> & { readonly box: BoxProps }) => (
  <div className={css['grows']} data-text={box.value}>
    <textarea {...box} {...props} rows={1} className={css['comment']} data-keys="comment" />
  </div>
);
