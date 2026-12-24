import type { ReactNode } from 'react';
import { useEffect, useEffectEvent, useId, useRef } from 'react';
import { CloseButton } from '../../../ui/CloseButton.tsx';
import css from './Panel.module.css';

/** Over the boxes, with the comment still in view beside it. Escape closes it. */
export function Panel(props: {
  readonly title: string;
  readonly about: string;
  readonly closeName: string;
  /** Takes the keyboard for itself as it opens, in place of ✕. */
  readonly keepsFocus?: boolean;
  readonly onClose: () => void;
  readonly children: ReactNode;
}) {
  const id = useId();
  const panel = useRef<HTMLDivElement>(null);
  const isOwn = props.keepsFocus ?? false;
  useEffect(() => {
    if (!isOwn) panel.current?.querySelector('button')?.focus();
  }, [isOwn]);
  const onKey = useEffectEvent((event: KeyboardEvent) => {
    // Something open over it, or a box being typed in, takes Escape first.
    if (event.key !== 'Escape' || event.defaultPrevented || document.querySelector('[role="dialog"]')) return;
    event.preventDefault();
    props.onClose();
  });
  useEffect(() => {
    const listen = (event: KeyboardEvent) => onKey(event);
    document.addEventListener('keydown', listen);
    return () => document.removeEventListener('keydown', listen);
  }, []);
  return (
    <div ref={panel} role="region" aria-labelledby={id} className={css['panel']}>
      <header className={css['head']}>
        <div>
          <h2 id={id} className={css['title']}>
            {props.title}
          </h2>
          <p className={css['about']}>{props.about}</p>
        </div>
        <CloseButton label={props.closeName} onClose={props.onClose} />
      </header>
      {props.children}
    </div>
  );
}
