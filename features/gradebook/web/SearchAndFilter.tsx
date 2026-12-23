import type { KeyboardEvent, RefObject } from 'react';
import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { Icon } from '../../../ui/Icon.tsx';
import { FilterPanel } from './FilterPanel.tsx';
import css from './SearchAndFilter.module.css';
import { LABELS } from '../model/labels.ts';
import type { useGradebook } from './useGradebook.ts';

/** Search, with the Filter button at its right end and the panel it opens under it. */
export function SearchAndFilter(props: {
  readonly page: ReturnType<typeof useGradebook>;
  /** The Filter button, for the toolbar to give the keyboard to. */
  readonly button: RefObject<HTMLButtonElement | null>;
}) {
  const { page, button } = props;
  const [isOpen, setIsOpen] = useState(false);
  const whole = useRef<HTMLDivElement>(null);
  usePressOutside(whole, isOpen, () => setIsOpen(false));
  const { filters } = page;
  const hasFilters = filters.categories.length + filters.competencies.length + filters.modules.length > 0;

  const closeOnEscape = (event: KeyboardEvent) => {
    if (event.key !== 'Escape' || !isOpen) return;
    event.preventDefault();
    setIsOpen(false);
    button.current?.focus();
  };
  return (
    // oxlint-disable-next-line jsx-a11y/no-static-element-interactions -- Escape, from any control inside it
    <div ref={whole} className={css['whole']} onKeyDown={closeOnEscape}>
      <div className={css['field']}>
        <SearchField text={page.search} onType={page.setSearch} clears={!isOpen} />
        <button
          ref={button}
          type="button"
          className={css['filter']}
          title={LABELS.filter}
          aria-label={LABELS.filter}
          aria-expanded={isOpen}
          data-on={hasFilters || undefined}
          onClick={() => setIsOpen(!isOpen)}
        >
          <Icon name="filter" />
        </button>
      </div>
      {isOpen && <FilterPanel {...page.has} filters={filters} onFilters={page.setFilters} />}
    </div>
  );
}

function SearchField(props: {
  readonly text: string;
  readonly onType: (text: string) => void;
  /** Escape clears it. Not while the panel is open: then Escape closes that. */
  readonly clears: boolean;
}) {
  const { text, onType } = props;
  const input = useRef<HTMLInputElement>(null);
  const clear = () => {
    onType('');
    input.current?.focus();
  };
  return (
    <>
      <span className={css['glass']}>
        <Icon name="search" />
      </span>
      <input
        ref={input}
        type="text"
        className={css['input']}
        placeholder={LABELS.search}
        aria-label={LABELS.searchStudents}
        value={text}
        onChange={event => onType(event.target.value)}
        onKeyDown={event => {
          if (event.key === 'Escape' && props.clears && text) clear();
        }}
      />
      {text && (
        <button
          type="button"
          className={css['clear']}
          aria-label={LABELS.clearSearch}
          title={LABELS.clearSearch}
          onClick={clear}
        >
          ×
        </button>
      )}
    </>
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
