import { useEffect, useEffectEvent, useLayoutEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import css from './HeadingTip.module.css';

/** What a heading stands for. */
export interface About {
  /** '' for a title, or a criterion, whose name is not a code. */
  readonly code: string;
  readonly words: string;
  readonly folder: string;
  readonly iCan: readonly string[];
}

const [GAP, EDGE] = [6, 8];

/** A competency in full under its code, or a long title under itself, kept inside the window. */
export function HeadingTip(props: { readonly on: HTMLElement; readonly about: About; readonly onGone: () => void }) {
  const { on, about } = props;
  const tip = useRef<HTMLDivElement>(null);
  const gone = useEffectEvent(props.onGone);
  useLayoutEffect(() => {
    const bubble = tip.current;
    if (!bubble) return;
    const under = on.getBoundingClientRect();
    const middle = under.left + under.width / 2 - bubble.offsetWidth / 2;
    const [most, lowest] = [window.innerWidth - bubble.offsetWidth, window.innerHeight - bubble.offsetHeight];
    bubble.style.left = `${Math.max(EDGE, Math.min(middle, most - EDGE))}px`;
    bubble.style.top = `${Math.max(EDGE, Math.min(under.bottom + GAP, lowest - EDGE))}px`;
  }, [on, about]);
  useEffect(() => {
    // Escape puts it away wherever the keyboard is.
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && gone();
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);
  return createPortal(
    <div ref={tip} role="tooltip" className={css['tip']}>
      {about.code && <strong>{about.code} </strong>}
      {about.words}
      {about.folder && <div className={css['folder']}>{about.folder}</div>}
      {about.iCan.length > 0 && (
        <ul className={css['iCan']}>
          {about.iCan.map(statement => (
            <li key={statement}>{statement}</li>
          ))}
        </ul>
      )}
    </div>,
    document.body,
  );
}
