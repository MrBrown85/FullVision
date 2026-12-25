import type { ReactNode } from 'react';
import type { BoxView } from '../model/boxes.ts';
import { areInComment } from '../model/composed.ts';
import { LABELS } from '../model/labels.ts';
import type { BoxKey } from '../model/parts.ts';
import { Chip } from './Chip.tsx';
import css from './BoxHead.module.css';

/** Each box's glyph, on a square of 16, as the approved board has it. */
const GLYPHS: Readonly<Record<BoxKey, string>> = {
  grade: 'M3.5 13V9.5M8 13V6M12.5 13V3',
  best: 'M8 2.2l1.8 3.7 4 .6-2.9 2.8.7 4L8 11.4l-3.6 1.9.7-4L2.2 6.5l4-.6z',
  strength: 'M3 8.5l3.2 3.2L13 4.8',
  habits: 'M8 2.4a5.6 5.6 0 1 0 0 11.2 5.6 5.6 0 1 0 0-11.2M8 4.8V8l2.2 1.6',
  attendance: 'M3 4h10v9H3zM3 7h10M5.5 2.5v3M10.5 2.5v3',
  voice: 'M2.8 3.5h10.4v7H7.4L4.4 13v-2.5H2.8z',
  observations: 'M2 8s2.2-4 6-4 6 4 6 4-2.2 4-6 4-6-4-6-4zM8 6.4a1.6 1.6 0 1 0 0 3.2 1.6 1.6 0 1 0 0-3.2',
  missing: 'M4 2.5h5.5l3 3v8H4zM9.5 2.5v3h3',
  next: 'M3 8h10M9 4l4 4-4 4',
  class: 'M4 14V2.5M4 3h8l-2 3 2 3H4',
  yours: 'M3 13l.6-2.8L10.8 3 13 5.2l-7.2 7.2z',
};

const Drawn = ({ size, d }: { readonly size: number; readonly d: string }): ReactNode => (
  <svg width={size} height={size} viewBox="0 0 16 16" aria-hidden="true">
    <path d={d} fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

/** A box's name, its main fact and how much of it is in the comment. A press opens or closes it. */
export function BoxHead(props: { readonly view: BoxView; readonly isOpen: boolean; readonly onToggle: () => void }) {
  const { view, isOpen } = props;
  return (
    <h2>
      <button type="button" className={css['head']} aria-expanded={isOpen} onClick={props.onToggle}>
        <span className={css['tile']}>
          <Drawn size={13} d={GLYPHS[view.key]} />
        </span>
        <span className={css['name']}>{view.name}</span>
        {view.key === 'observations' && <Chip title={LABELS.onlyYouTip}>{LABELS.onlyYou}</Chip>}
        {view.head && <span className={css['fact']}>{view.head}</span>}
        {view.said > 0 && <Chip look="own">{areInComment(view.said)}</Chip>}
        <span className={css['arrow']}>
          <Drawn size={12} d="M4 6l4 4 4-4" />
        </span>
      </button>
    </h2>
  );
}
