import type { KeyboardEvent, PointerEvent, ReactNode } from 'react';
import { useEffect, useRef, useState } from 'react';
import { readBankHeight, saveBankHeight } from '../../../data-api/ownSentences.ts';
import { LABELS } from '../model/labels.ts';
import css from './BankSheet.module.css';

const LEAST = 160;
const STEP = 24;

/** The list, as tall as the teacher last made it on this device. */
export function Resized({ children }: { readonly children: ReactNode }) {
  const [height, setHeight] = useState(readBankHeight);
  const from = useRef<number | null>(null);
  const set = (next: number) => setHeight(Math.max(LEAST, Math.min(Math.max(LEAST, innerHeight - 300), next)));
  const press = (event: KeyboardEvent) => {
    if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
    event.preventDefault();
    set(height + (event.key === 'ArrowDown' ? STEP : -STEP));
  };
  const down = (event: PointerEvent<HTMLElement>) => {
    event.currentTarget.setPointerCapture(event.pointerId);
    from.current = event.clientY - height;
  };
  useEffect(() => saveBankHeight(height), [height]);
  return (
    <>
      <div className={css['list']} style={{ maxHeight: height }}>
        {children}
      </div>
      <div
        role="separator"
        aria-orientation="horizontal"
        aria-label={LABELS.resize}
        aria-valuenow={height}
        aria-valuemin={LEAST}
        title={LABELS.resizeTip}
        // oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- a separator that moves is a control
        tabIndex={0}
        className={css['edge']}
        onKeyDown={press}
        onPointerDown={down}
        onPointerMove={event => from.current !== null && set(event.clientY - from.current)}
        onPointerUp={() => (from.current = null)}
      />
    </>
  );
}
