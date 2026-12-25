import { useEffect, useRef, useState } from 'react';
import type { RowId, StudentId } from '../../../../data-api/ids.ts';
import type { Cell } from '../../../../data-api/marks.ts';
import { LABELS } from '../../model/labels.ts';
import type { AloneLine } from '../../model/rowComments.ts';
import css from './LineRow.module.css';
import { RowComment } from './RowComment.tsx';

/** The lines for one student alone, under a group's comment. With the comment open each is a box, and there is a button for
    everyone in the group without one. */
export function Alone(props: {
  readonly cell: Cell;
  readonly rowId: RowId;
  readonly lines: readonly AloneLine[];
  readonly isOpen: boolean;
}) {
  const { cell, rowId, lines, isOpen } = props;
  const [added, setAdded] = useState<readonly StudentId[]>([]);
  const boxes = useRef<HTMLDivElement>(null);
  const newest = added.at(-1);
  useEffect(() => {
    if (newest) boxes.current?.querySelector<HTMLElement>(`[data-alone="${CSS.escape(newest)}"] textarea`)?.focus();
  }, [newest]);
  // Put away with the comment: the next time it opens, only those with words have a box.
  if (!isOpen && added.length) setAdded([]);
  const shown = lines.filter(({ studentId, comment }) => comment.text || added.includes(studentId));
  if (!isOpen)
    return shown.map(({ studentId, first, comment }) => (
      <p key={studentId} className={css['own']}>
        <b>{first}</b> {comment.text}
      </p>
    ));
  const others = lines.filter(line => !shown.includes(line));
  return (
    <div ref={boxes} className={css['alone']}>
      {shown.map(({ studentId, comment }) => (
        <div key={studentId} data-alone={studentId}>
          <RowComment cell={{ ...cell, studentId }} rowId={rowId} comment={comment} isOpen hasLabel />
        </div>
      ))}
      {others.length > 0 && (
        <div className={css['add']}>
          <span>{LABELS.lineForOne}</span>
          {others.map(({ studentId, called, tip }) => (
            <button key={studentId} type="button" title={tip} onClick={() => setAdded([...added, studentId])}>
              {called}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
