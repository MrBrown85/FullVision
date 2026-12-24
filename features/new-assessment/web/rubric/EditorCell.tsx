import { useRef } from 'react';
import type { RubricLevel } from '../../../../data-api/rubricLevels.ts';
import type { RubricRow } from '../../../../data-api/wholeRubric.ts';
import { LABELS } from '../../model/labels.ts';
import { withBox, withBoxLabel } from '../../model/rubricEdit.ts';
import { RowComments } from './Comments.tsx';
import css from './Editor.module.css';
import { useEditing } from './editing.ts';

/** What one level of a row looks like, with its boxes and its comments under it. */
export function EditorCell({ row, level }: { readonly row: RubricRow; readonly level: RubricLevel }) {
  const { rubric, changeRow } = useEditing();
  const { k, name } = level;
  const type = (text: string) => changeRow(row.id, now => ({ ...now, words: { ...now.words, [k]: text } }));
  return (
    <td>
      <div className={css['cell']}>
        <textarea
          className={css['words']}
          aria-label={`${row.name || LABELS.criterion}, ${name}`}
          placeholder={`What does ${name.toLowerCase()} look like?`}
          value={row.words[k] ?? ''}
          onChange={event => type(event.target.value)}
        />
        {rubric.style === 'advanced' && <Boxes row={row} level={k} />}
        <RowComments row={row} level={k} />
      </div>
    </td>
  );
}

function Boxes({ row, level }: { readonly row: RubricRow; readonly level: number }) {
  const { changeRow } = useEditing();
  const list = useRef<HTMLDivElement>(null);
  const add = () => {
    changeRow(row.id, now => withBox(now, level));
    requestAnimationFrame(() => [...(list.current?.querySelectorAll('textarea') ?? [])].at(-1)?.focus());
  };
  return (
    <div ref={list} className={css['boxes']}>
      {row.boxes
        .filter(box => box.level === level)
        .map(({ id, label }) => (
          <span key={id} className={css['box']}>
            <textarea
              rows={1}
              aria-label={LABELS.checkbox}
              placeholder={LABELS.lookFor}
              value={label}
              onChange={event =>
                changeRow(row.id, now => withBoxLabel(now, id, event.target.value.replaceAll('\n', ' ')))
              }
            />
          </span>
        ))}
      <button type="button" className={css['link']} onClick={add}>
        {LABELS.addBox}
      </button>
    </div>
  );
}
