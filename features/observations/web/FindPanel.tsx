import { Fragment, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { FilterPanel, ListHeading, Tick, TickList } from '../../../ui/FilterPanel.tsx';
import { SearchBox } from '../../../ui/SearchBox.tsx';
import type { DateChoice } from '../model/filters.ts';
import { cleared, contextTicked, tagTicked, typeTicked, withDate, withRange } from '../model/filters.ts';
import { LABELS } from '../model/labels.ts';
import type { NoteLists } from '../model/panel.ts';
import { noteLists } from '../model/panel.ts';
import css from './FindBar.module.css';
import type { useFeed } from './useFeed.ts';

interface Props {
  readonly page: ReturnType<typeof useFeed>;
}

const tick = (isOn: boolean) => (isOn ? 'all' : 'none');

/** A row for each choice of one kind, ticked while it is on. */
function ticks<Id extends string>(
  choices: readonly { readonly id: Id; readonly name: string; readonly colour?: string }[],
  on: readonly Id[],
  onTick: (id: Id) => void,
) {
  return choices.map(({ id, name, colour }) => (
    <Tick key={id} name={name} dot={colour} tick={tick(on.includes(id))} onTick={() => onTick(id)} />
  ));
}

/** What the feed can be filtered by, in three lists: Tag, Type, then Date over Context. */
export function FindPanel({ page }: Props) {
  // React's compiler would keep the lists it first read, as they were then.
  'use no memo';
  const { classId, filters, setFilters } = page;
  const [typed, setTyped] = useState('');
  const lists = noteLists(classId, typed);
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
      canClear={page.isFiltered}
      onClear={() => setFilters(cleared(filters))}
    >
      <Tags page={page} groups={lists.tags} typed={typed} onType={setTyped} />
      <TickList name={LABELS.type}>
        {ticks(lists.types, filters.types, type => setFilters(typeTicked(filters, type)))}
      </TickList>
      <TickList name={LABELS.dateAndContext} heading={LABELS.date}>
        {lists.dates.map(({ id, name }) => (
          <Tick key={id} kind="one" name={name} tick={tick(filters.date === id)} onTick={() => chooseDate(id)} />
        ))}
        {filters.date === 'custom' && (
          <div className={css['range']}>
            {day('from', LABELS.from)}
            {day('to', LABELS.to)}
          </div>
        )}
        <ListHeading>{LABELS.context}</ListHeading>
        {ticks(lists.contexts, filters.contexts, context => setFilters(contextTicked(filters, context)))}
      </TickList>
    </FilterPanel>
  );
}

/** The class's tags under their headings, with a box to find one by typing. */
function Tags(props: {
  readonly page: Props['page'];
  readonly groups: NoteLists['tags'];
  readonly typed: string;
  readonly onType: (typed: string) => void;
}) {
  const { filters, setFilters } = props.page;
  const search = (
    <SearchBox
      label={LABELS.searchTags}
      placeholder={`${LABELS.searchTags}…`}
      clearLabel={LABELS.clearSearch}
      text={props.typed}
      onType={props.onType}
      keepsOnEscape
    />
  );
  return (
    <TickList name={LABELS.tag} top={search}>
      {props.groups.map(({ name, tags }) => (
        <Fragment key={name}>
          <ListHeading>{name}</ListHeading>
          {ticks(tags, filters.tags, tag => setFilters(tagTicked(filters, tag)))}
        </Fragment>
      ))}
    </TickList>
  );
}
