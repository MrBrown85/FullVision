import type { KeyboardEvent } from 'react';
import { useEffect, useRef, useState } from 'react';
import type { ClassId } from '../../../data-api/ids.ts';
import { readWholeRubric } from '../../../data-api/wholeRubric.ts';
import { LABELS } from '../model/labels.ts';
import { renamed } from '../model/saving.ts';
import type { ShownRubric } from '../model/shown.ts';
import css from './RubricBank.module.css';
import type { Saving } from './useSaving.tsx';

/** The rubric's name, or a box to rename it, and what is in it. */
export function Title(props: {
  readonly classId: ClassId;
  readonly shown: ShownRubric;
  readonly isNaming: boolean;
  readonly saving: Saving;
  readonly onDone: () => void;
}) {
  const { shown, isNaming } = props;
  return (
    <div className={css['title']}>
      {isNaming ? (
        <NameBox {...props} />
      ) : (
        <h3>
          {shown.name}
          {shown.style && <span className={css['style']}>{shown.style}</span>}
        </h3>
      )}
      <p className={css['about']}>
        {shown.about}
        {shown.linked && <span className={css['linked']}>{shown.linked}</span>}
      </p>
    </div>
  );
}

/** Return, or leaving it, saves. Escape puts the name back. */
function NameBox({ classId, shown, saving, onDone }: Parameters<typeof Title>[0]) {
  const [name, setName] = useState(shown.name);
  const [isRefused, setRefused] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const isOver = useRef(false);
  useEffect(() => input.current?.select(), []);
  const save = () => {
    const was = readWholeRubric(classId, shown.id);
    if (isOver.current || !was) return;
    if (!renamed(classId, was, name)) return setRefused(true);
    isOver.current = true;
    onDone();
    if (name.trim() !== was.name) saving.offer(was, { ...was, name: name.trim() }).catch(reportError);
    return undefined;
  };
  const keys = (event: KeyboardEvent) => {
    if (event.key === 'Enter') save();
    if (event.key !== 'Escape') return;
    event.preventDefault();
    event.stopPropagation();
    isOver.current = true;
    onDone();
  };
  return (
    <input
      ref={input}
      className={css['nameBox']}
      aria-label={LABELS.rubricName}
      aria-invalid={isRefused}
      maxLength={120}
      value={name}
      onChange={({ target }) => {
        setName(target.value);
        setRefused(false);
      }}
      onBlur={save}
      onKeyDown={keys}
    />
  );
}
