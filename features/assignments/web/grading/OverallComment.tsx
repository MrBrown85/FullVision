import type { Cell } from '../../../../data-api/marks.ts';
import { commentLeft } from '../../model/act.ts';
import { usePage } from '../pageContext.ts';
import { useTypedBox } from '../useTypedBox.ts';
import css from './OverallComment.module.css';

/** It saves 0.8 seconds after typing stops, or when it is left. */
const RESTS = 800;

/** The comment on the whole piece. One line, and three while it is typed in or holds words. */
export function OverallComment(props: {
  readonly cell: Cell;
  readonly text: string;
  /** "Hannah", or "Group 1". */
  readonly called: string;
  readonly name: string;
}) {
  const { cell, text, called, name } = props;
  const { tell } = usePage();
  const box = useTypedBox(
    `comment|${cell.assessmentId}|${cell.studentId}`,
    text,
    typed => tell(commentLeft(cell, typed)),
    RESTS,
  );
  return (
    <textarea
      className={css['comment']}
      rows={1}
      data-filled={box.value !== '' || undefined}
      placeholder={`Add an overall comment for ${called}`}
      aria-label={`Overall comment, ${name}`}
      value={box.value}
      onChange={box.onChange}
      onBlur={box.onBlur}
    />
  );
}
