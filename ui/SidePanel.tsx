import type { ReactNode } from 'react';
import { useEffect, useEffectEvent, useRef } from 'react';
import css from './SidePanel.module.css';

/** Something open over the page takes Escape first. */
const OVER = '[role="dialog"], [role="alertdialog"], [role="menu"], [role="listbox"]';

interface Props {
  readonly isOpen: boolean;
  /** The id of its title. */
  readonly labelledBy: string;
  /** What opened it. Escape closes the panel from there too, but not from elsewhere on the page. */
  readonly opener: HTMLElement | null;
  /** For a few facts, and not a page's worth. */
  readonly isNarrow?: boolean;
  readonly onClose: () => void;
  readonly onGone: () => void;
  readonly children: ReactNode;
}

/** The Side Panel: beside the page, which narrows to make room, or over it in a small window. Keep it on the screen with
    `isOpen` false until `onGone`: it slides away first. */
export function SidePanel(props: Props) {
  const { isOpen, opener } = props;
  const look = props.isNarrow ? 'narrow' : 'room';
  const room = useRef<HTMLElement>(null);
  const gone = useEffectEvent(props.onGone);
  const onKey = useEffectEvent((event: KeyboardEvent) => {
    if (event.key !== 'Escape' || event.defaultPrevented || document.querySelector(OVER)) return;
    const at = document.activeElement;
    if (at === null || at === document.body || at === opener || room.current?.contains(at)) props.onClose();
  });
  /** A press can take away its own button, as Clear does. The keyboard goes to the title, not to the top of the page. */
  const onPress = useEffectEvent(() => {
    if (document.activeElement === document.body)
      document.getElementById(props.labelledBy)?.focus({ preventScroll: true });
  });
  useEffect(() => {
    const on = room.current;
    if (isOpen && on) {
      const pressed = () => requestAnimationFrame(() => onPress());
      const listen = (event: KeyboardEvent) => onKey(event);
      on.addEventListener('click', pressed);
      document.addEventListener('keydown', listen);
      return () => {
        on.removeEventListener('click', pressed);
        document.removeEventListener('keydown', listen);
      };
    }
    let isBack = false;
    const moving = room.current?.getAnimations() ?? [];
    Promise.allSettled(moving.map(({ finished }) => finished))
      .then(() => isBack || gone())
      .catch(reportError);
    return () => {
      isBack = true;
    };
  }, [isOpen]);
  return (
    <aside ref={room} className={css[look]} aria-labelledby={props.labelledBy} data-open={isOpen} inert={!isOpen}>
      <div className={css['panel']}>{props.children}</div>
    </aside>
  );
}
