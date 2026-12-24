import type { ReactNode } from 'react';
import button from '../../../../ui/Button.module.css';
import { LABELS } from '../../model/labels.ts';

/** Close, and the one that takes the rubric chosen. */
export const PickButtons = (props: {
  readonly use: string;
  readonly canUse: boolean;
  readonly onUse: () => void;
  readonly onClose: () => void;
  /** Before them. */
  readonly children?: ReactNode;
}) => (
  <>
    {props.children}
    <button type="button" className={button['outline']} onClick={props.onClose}>
      {LABELS.close}
    </button>
    <button type="button" className={button['main']} disabled={!props.canUse} onClick={props.onUse}>
      {props.use}
    </button>
  </>
);
