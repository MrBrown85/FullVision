import type { KeyboardEvent, ReactNode, RefObject } from 'react';
import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { Icon } from './Icon.tsx';
import { SearchBox } from './SearchBox.tsx';
import css from './SearchFilter.module.css';

/** Search, with the Filter button at its right end and the panel it opens under it. Escape, or a press anywhere else,
    shuts the panel. */
export function SearchFilter(props: {
  /** The search box's own words, and what is typed in it. */
  readonly search: Pick<Parameters<typeof SearchBox>[0], 'label' | 'placeholder' | 'clearLabel' | 'text' | 'onType'>;
  /** What the button is called. */
  readonly filterLabel: string;
  /** A filter is on: the button is blue. */
  readonly isOn: boolean;
  /** The Filter button, for the page to give the keyboard to. */
  readonly button: RefObject<HTMLButtonElement | null>;
  /** The panel, drawn only while it is open (`FilterPanel`). */
  readonly children: ReactNode;
}) {
  const { button } = props;
  const [isOpen, setIsOpen] = useState(false);
  const whole = useRef<HTMLDivElement>(null);
  usePressOutside(whole, isOpen, () => setIsOpen(false));

  const closeOnEscape = (event: KeyboardEvent) => {
    if (event.key !== 'Escape' || !isOpen) return;
    event.preventDefault();
    setIsOpen(false);
    button.current?.focus();
  };
  // Safari gives a clicked button no focus, only the nearest part round it that takes any: Escape is heard from there.
  return (
    // oxlint-disable-next-line jsx-a11y/no-static-element-interactions -- Escape, from any control inside it
    <div ref={whole} tabIndex={-1} className={css['whole']} onKeyDown={closeOnEscape}>
      <SearchBox {...props.search} keepsOnEscape={isOpen}>
        <button
          ref={button}
          type="button"
          className={css['filter']}
          title={props.filterLabel}
          aria-label={props.filterLabel}
          aria-expanded={isOpen}
          data-on={props.isOn || undefined}
          onClick={() => setIsOpen(!isOpen)}
        >
          <Icon name="filter" />
        </button>
      </SearchBox>
      {isOpen && props.children}
    </div>
  );
}

function usePressOutside(inside: RefObject<HTMLElement | null>, isOn: boolean, onPress: () => void): void {
  const press = useEffectEvent(onPress);
  useEffect(() => {
    if (!isOn) return undefined;
    const look = (event: PointerEvent) => {
      if (event.target instanceof Node && !inside.current?.contains(event.target)) press();
    };
    document.addEventListener('pointerdown', look);
    return () => document.removeEventListener('pointerdown', look);
  }, [inside, isOn]);
}
