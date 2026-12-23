import { Fragment, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { FilterPanel, ListHeading, Tick, TickList } from '../../../ui/FilterPanel.tsx';
import { SearchBox } from '../../../ui/SearchBox.tsx';
import type { DateChoice } from '../model/filters.ts';
import { cleared, DATES, hasFilters, titled, toggled, withDate, withRange } from '../model/filters.ts';
import { CONTEXTS, TYPES } from '../model/kinds.ts';
import { LABELS } from '../model/labels.ts';
import { found } from '../model/search.ts';
import css from './FindBar.module.css';
import type { useFeed } from './useFeed.ts';

interface Props {
  readonly page: ReturnType<typeof useFeed>;
}

const TITLED_CONTEXTS = CONTEXTS.map(({ id, name }) => ({ id, name: titled(name) }));
const tick = (isOn: boolean) => (isOn ? 'all' : 'none');

/** A row for each choice of one kind, ticked while it is on. */
function ticks<Id extends string>(
  choices: readonly { readonly id: Id; readonly name: string; readonly colour?: string }[],
  on: readonly Id[],
  onTicked: (on: readonly Id[]) => void,
) {
  return choices.map(({ id, name, colour }) => (
    <Tick key={id} name={name} dot={colour} tick={tick(on.includes(id))} onTick={() => onTicked(toggled(on, id))} />
  ));
}

/** What the feed can be filtered by, in three lists: Tag, Type, then Date over Context. */
export function FindPanel({ page }: Props) {
  const { filters, setFilters } = page;
  const from = useRef<HTMLInputElement>(null);
  const chooseDate = (choice: DateChoice) => {
    flushSync(() => setFilters(withDate(filters, choice)));
    from.current?.focus(); // there when Custom Dates has just been chosen
  };
  const day = (side: 'from' | 'to', name: string) => (
    <label>
      {name}
      <input
        ref={side === 'from' ? from : undefined}
        type="date"
        value={filters[side]}
        onChange={event => setFilters(withRange(filters, side, event.target.value))}
      />
    </label>
  );
  return (
    <FilterPanel
      label={LABELS.filter}
      clearLabel={LABELS.clearFilters}
      canClear={hasFilters(filters)}
      onClear={() => setFilters(cleared(filters))}
    >
      <Tags page={page} />
      <TickList name={LABELS.type}>{ticks(TYPES, filters.types, types => setFilters({ ...filters, types }))}</TickList>
      <TickList name={LABELS.dateAndContext} heading={LABELS.date}>
        {DATES.filter(({ id }) => id !== 'term' || page.hasTerms).map(({ id, name }) => (
          <Tick key={id} kind="one" name={name} tick={tick(filters.date === id)} onTick={() => chooseDate(id)} />
        ))}
        {filters.date === 'custom' && (
          <div className={css['range']}>
            {day('from', LABELS.from)}
            {day('to', LABELS.to)}
          </div>
        )}
        <ListHeading>{LABELS.context}</ListHeading>
        {ticks(TITLED_CONTEXTS, filters.contexts, contexts => setFilters({ ...filters, contexts }))}
      </TickList>
    </FilterPanel>
  );
}

/** The class's tags under their headings, with a box to find one by typing. A heading with no match goes. */
function Tags({ page }: Props) {
  const { filters, setFilters } = page;
  const [typed, setTyped] = useState('');
  const all = page.tags.map(({ name, tags }) => ({ name, lines: tags.map(tag => ({ ...tag, seek: tag.name })) }));
  const search = (
    <SearchBox
      label={LABELS.searchTags}
      placeholder={`${LABELS.searchTags}…`}
      clearLabel={LABELS.clearSearch}
      text={typed}
      onType={setTyped}
      keepsOnEscape
    />
  );
  return (
    <TickList name={LABELS.tag} top={search}>
      {found(all, typed).map(({ name, lines }) => (
        <Fragment key={name}>
          <ListHeading>{titled(name ?? '')}</ListHeading>
          {ticks(lines, filters.tags, tags => setFilters({ ...filters, tags }))}
        </Fragment>
      ))}
    </TickList>
  );
}
