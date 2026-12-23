import type { RefObject } from 'react';
import { FilterChips } from '../../../ui/FilterChips.tsx';
import { SearchFilter } from '../../../ui/SearchFilter.tsx';
import { Segments } from '../../../ui/Segments.tsx';
import { hasFilters } from '../model/filters.ts';
import { LABELS } from '../model/labels.ts';
import css from './FindBar.module.css';
import { FindPanel } from './FindPanel.tsx';
import type { useFeed } from './useFeed.ts';

/** One row over the feed: Search with Filter at its end, Show, then a chip for each filter that is on. */
export function FindBar(props: {
  readonly page: ReturnType<typeof useFeed>;
  /** The Filter button, which takes the keyboard when a filter's own control has gone. */
  readonly filter: RefObject<HTMLButtonElement | null>;
}) {
  const { page, filter } = props;
  const { filters, setFilters } = page;
  const isOnConcerns = filters.openConcerns;
  const search = {
    label: LABELS.searchObservations,
    placeholder: LABELS.search,
    clearLabel: LABELS.clearSearch,
    text: page.typed,
    onType: page.setTyped,
  };
  const concerns = {
    id: 'concerns',
    name: LABELS.openConcerns,
    tip: isOnConcerns ? LABELS.showingConcerns : LABELS.showConcerns,
    badge: { count: page.feed.concerns, look: 'amber', hidesNone: true },
  } as const;
  return (
    <div className={css['bar']}>
      <SearchFilter search={search} filterLabel={LABELS.filter} isOn={hasFilters(filters)} button={filter}>
        <FindPanel page={page} />
      </SearchFilter>
      <Segments
        label={LABELS.show}
        kind="toggles"
        segments={[{ id: 'all', name: LABELS.all }, concerns]}
        chosen={isOnConcerns ? 'concerns' : 'all'}
        // All does nothing when it is on. Open Concerns, pressed again, lets go.
        onChoose={id => (id === 'concerns' || isOnConcerns) && setFilters({ ...filters, openConcerns: !isOnConcerns })}
      />
      <FilterChips
        chips={page.chips.map(chip => ({
          ...chip,
          tip: LABELS.removeFilter,
          label: `${LABELS.removeFilter}: ${chip.text}`,
        }))}
        onRemove={({ without }) => {
          setFilters(without);
          filter.current?.focus();
        }}
      />
    </div>
  );
}
