import type { ReactNode, Ref } from 'react';
import { LABELS } from '../model/labels.ts';
import css from './EditButtons.module.css';
import parts from './Parts.module.css';
import type { Percent } from './usePercent.ts';

/** Edit, then Cancel and Save, on either card: they are one edit. */
export function EditButtons(props: {
  readonly percent: Percent;
  readonly canChange: boolean;
  readonly edit?: Ref<HTMLButtonElement>;
  /** Beside Edit. */
  readonly children?: ReactNode;
}) {
  const { percent } = props;
  if (!percent.draft)
    return (
      <div className={css['buttons']}>
        {props.children}
        {props.canChange && (
          <button ref={props.edit} type="button" className={parts['tinted']} onClick={percent.edit}>
            {LABELS.edit}
          </button>
        )}
      </div>
    );
  return (
    <div className={css['buttons']}>
      <button type="button" className={parts['outline']} onClick={percent.cancel}>
        {LABELS.cancel}
      </button>
      <button type="button" className={parts['main']} disabled={!percent.canSave} onClick={percent.save}>
        {LABELS.save}
      </button>
    </div>
  );
}
