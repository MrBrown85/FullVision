import type { ReactNode, Ref } from 'react';
import { useEffect, useEffectEvent, useRef } from 'react';
import { LABELS } from '../model/labels.ts';
import css from './EditButtons.module.css';
import parts from './Parts.module.css';
import type { Percent } from './usePercent.ts';

/** Edit, then Cancel and Save, on either card: they are one edit. */
export function EditButtons(props: {
  readonly percent: Percent;
  readonly canChange: boolean;
  readonly edit?: Ref<HTMLButtonElement>;
  /** What has the cursor once Edit is pressed. */
  readonly first?: () => HTMLElement | null | undefined;
  /** Beside Edit. */
  readonly children?: ReactNode;
}) {
  const { percent, first } = props;
  const isOpen = percent.draft !== null;
  const box = useRef<HTMLDivElement>(null);
  // The two cards are one edit: only the one that was pressed takes the cursor.
  const isMine = useRef(false);
  const goTo = useEffectEvent(() => {
    if (!isMine.current) return;
    isMine.current = false;
    const own = box.current?.querySelector<HTMLElement>('[data-edit]');
    ((isOpen && first?.()) || own)?.focus();
  });
  useEffect(() => goTo(), [isOpen]);
  const press = (act: () => void) => () => {
    isMine.current = true;
    act();
  };
  if (!percent.draft)
    return (
      <div ref={box} className={css['buttons']}>
        {props.children}
        {props.canChange && (
          <button ref={props.edit} type="button" className={parts['tinted']} data-edit onClick={press(percent.edit)}>
            {LABELS.edit}
          </button>
        )}
      </div>
    );
  return (
    <div ref={box} className={css['buttons']}>
      <button type="button" className={parts['outline']} data-edit onClick={press(percent.cancel)}>
        {LABELS.cancel}
      </button>
      <button type="button" className={parts['main']} disabled={!percent.canSave} onClick={press(percent.save)}>
        {LABELS.save}
      </button>
    </div>
  );
}
