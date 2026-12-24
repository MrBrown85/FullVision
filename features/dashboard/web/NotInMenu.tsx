import type { KeyboardEvent, ReactNode } from 'react';
import { useRef, useState } from 'react';
import type { Point } from '../../../ui/PointMenu.tsx';
import { PointMenu } from '../../../ui/PointMenu.tsx';
import { LABELS } from '../model/labels.ts';

const LINES = [
  [
    { id: 'paper', name: LABELS.onPaper },
    { id: 'scan', name: LABELS.addScan },
  ],
] as const;

function under(name: HTMLElement): Point {
  const { left, bottom } = name.getBoundingClientRect();
  return { x: left + 12, y: bottom + 4 };
}

/** The name of someone with nothing in, and what can be done about it. Missing is not here: it can change a grade. */
export function NotInMenu(props: {
  readonly className: string | undefined;
  readonly spoken: string;
  readonly tabIndex?: number;
  readonly mark?: string;
  readonly onFocus?: () => void;
  readonly onKeyDown?: (event: KeyboardEvent<HTMLButtonElement>) => void;
  readonly onPaper: () => void;
  readonly onScan: (from: HTMLElement) => void;
  readonly children: ReactNode;
}) {
  const { spoken, onPaper, onScan } = props;
  const name = useRef<HTMLButtonElement>(null);
  const [at, setAt] = useState<Point | null>(null);
  const close = () => {
    setAt(null);
    name.current?.focus({ preventScroll: true });
  };
  const choose = (id: 'paper' | 'scan') => {
    setAt(null);
    if (id === 'paper') onPaper();
    else if (name.current) onScan(name.current);
  };
  return (
    <>
      <button
        ref={name}
        type="button"
        className={props.className}
        tabIndex={props.tabIndex}
        data-mark={props.mark}
        onFocus={props.onFocus}
        onKeyDown={props.onKeyDown}
        aria-label={spoken}
        title={spoken}
        aria-haspopup="menu"
        aria-expanded={at !== null}
        onClick={({ currentTarget }) => setAt(under(currentTarget))}
      >
        {props.children}
      </button>
      {at && <PointMenu label={spoken} at={at} groups={LINES} isByKey onChoose={choose} onClose={close} />}
    </>
  );
}
