import type { ReactNode } from 'react';
import { useEffect, useEffectEvent, useRef } from 'react';
import css from './Editor.module.css';
import { useEditing } from './editing.ts';

/** Settings over the grid, under the button that opened them. Escape and a press elsewhere close them, and Escape gives
    the keyboard back to the button. */
export function Over({ label, children }: { readonly label: string; readonly children: ReactNode }) {
  const { setOpen } = useEditing();
  const box = useRef<HTMLDivElement>(null);
  const opener = useRef<Element | null>(null);
  const pressed = useEffectEvent(({ target }: PointerEvent) => {
    if (!(target instanceof Element) || box.current?.contains(target)) return;
    // A question asked from in here is over the page, and would go unanswered with this closed.
    if (target.closest('[role="alertdialog"]')) return;
    if (!target.closest('[aria-expanded="true"]')) setOpen(null);
  });
  useEffect(() => {
    opener.current = document.activeElement;
    box.current?.querySelector<HTMLElement>('input, select, button')?.focus({ preventScroll: true });
    box.current?.scrollIntoView({ block: 'nearest' });
    const press = (event: PointerEvent) => pressed(event);
    document.addEventListener('pointerdown', press, true);
    return () => document.removeEventListener('pointerdown', press, true);
  }, []);
  return (
    // oxlint-disable-next-line jsx-a11y/no-noninteractive-element-interactions -- Escape, wherever in it the keyboard is
    <div
      ref={box}
      role="group"
      aria-label={label}
      className={css['over']}
      onKeyDown={event => {
        if (event.key !== 'Escape') return;
        event.preventDefault();
        event.stopPropagation();
        setOpen(null);
        if (opener.current instanceof HTMLElement) opener.current.focus();
      }}
    >
      {children}
    </div>
  );
}
