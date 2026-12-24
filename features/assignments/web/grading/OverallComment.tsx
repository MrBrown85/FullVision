import { useState } from 'react';
import type { Cell } from '../../../../data-api/marks.ts';
import { commentLeft } from '../../model/act.ts';
import { refused } from '../../model/told.ts';
import { usePage } from '../pageContext.ts';
import { useTypedBox } from '../useTypedBox.ts';
import css from './OverallComment.module.css';

/** It saves 0.8 seconds after typing stops, or when it is left. */
const RESTS = 800;

/** How the keyboard finds it from the last criterion (keys.ts). */
const OVERALL = { 'data-overall': true };

/** The comment on the whole piece. One line, and three while it is typed in or holds words. Its offers show while the
    keyboard is in it. */
export function OverallComment(props: {
  readonly cell: Cell;
  readonly text: string;
  /** "Hannah", or "Group 1". */
  readonly called: string;
  readonly name: string;
}) {
  const { cell, text, called, name } = props;
  const { tell, commentBox } = usePage();
  const [hasKeyboard, setKeyboard] = useState(false);
  const save = (typed: string) => tell(commentLeft(cell, typed));
  const box = useTypedBox(`comment|${cell.assessmentId}|${cell.studentId}`, text, save, RESTS);
  return (
    <div
      className={css['comment']}
      data-filled={box.value !== '' || undefined}
      onFocus={() => setKeyboard(true)}
      onBlur={({ currentTarget, relatedTarget }) => {
        if (!currentTarget.contains(relatedTarget)) setKeyboard(false);
      }}
    >
      {commentBox({
        cell,
        rowId: null,
        box,
        attributes: {
          ...OVERALL,
          placeholder: `Add an overall comment for ${called}`,
          'aria-label': `Overall comment, ${name}`,
        },
        hasOffers: hasKeyboard,
        save,
        tell: words => tell(refused(words)),
      })}
    </div>
  );
}
