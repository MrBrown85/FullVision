import type { RefObject } from 'react';
import { useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import type { ClassId, StudentId } from '../../../data-api/ids.ts';
import { trySavingAgain } from '../../../data-api/saving.ts';
import { DaySection } from '../../../ui/DaySection.tsx';
import { Nothing } from '../../../ui/Nothing.tsx';
import type { Feed } from '../model/feed.ts';
import { toggled } from '../model/filters.ts';
import { LABELS } from '../model/labels.ts';
import { FindBar } from './FindBar.tsx';
import type { FilterBy } from './ObservationCard.tsx';
import { ObservationCard } from './ObservationCard.tsx';
import css from './Observations.module.css';
import { useFeed } from './useFeed.ts';

/** Everything noticed in the class, the newest first, under the day it was written, and the bar that finds some of it. */
export function Observations(props: {
  readonly classId: ClassId;
  /** This page in today's FullVision, which can do what this one can't yet. */
  readonly todayPage: string;
  readonly onAdd: (opener: HTMLElement) => void;
  /** The students the feed is narrowed to: the ones picked in the class list. */
  readonly students: readonly StudentId[];
  readonly onStudents: (students: readonly StudentId[]) => void;
}) {
  const page = useFeed(props.classId, props.students, props.onStudents);
  const { feed, limit } = page;
  const cards = useRef<HTMLDivElement>(null);
  const filter = useRef<HTMLButtonElement>(null);
  /** The keyboard goes to the first of the new ones. */
  const showAndGo = () => {
    flushSync(page.showMore);
    cards.current?.querySelectorAll('article')[limit]?.focus();
  };
  const { by, toggle } = useCards(page, filter);
  /** Resting on Open Concerns: the cards it would hide fade (ObservationCard.module.css). */
  const [isPreviewing, setIsPreviewing] = useState(false);
  return (
    <div className={css['page']}>
      <div ref={cards} className={css['column']} data-preview={isPreviewing || undefined}>
        <h1 className={css['title']}>{LABELS.observations}</h1>
        <div className={css['bar']}>
          <button type="button" className={css['add']} onClick={event => props.onAdd(event.currentTarget)}>
            + {LABELS.addObservation}
          </button>
          <a className={css['today']} href={props.todayPage}>
            {LABELS.searchAndEdit}
          </a>
        </div>
        <FindBar page={page} filter={filter} onPreview={setIsPreviewing} />
        <Empty empty={feed.empty} />
        <Days days={feed.days} by={by} onToggle={toggle} />
        {feed.more && (
          <p className={css['more']}>
            {feed.more}
            <button type="button" className={css['button']} onClick={showAndGo}>
              {LABELS.showMore}
            </button>
          </p>
        )}
      </div>
    </div>
  );
}

/** Here before its words are, so a screen reader says them. A page that didn't load is said by Nothing itself. */
function Empty({ empty }: Pick<Feed, 'empty'>) {
  return (
    <div role={empty?.canTryAgain ? undefined : 'status'}>
      {empty && <Nothing {...empty} onTryAgain={empty.canTryAgain ? trySavingAgain : null} />}
    </div>
  );
}

function Days(props: { readonly days: Feed['days']; readonly by: FilterBy; readonly onToggle: (key: string) => void }) {
  return props.days.map(({ day, name, count, cards }) => (
    <DaySection key={day} name={name} count={count}>
      {cards.map(card => (
        <ObservationCard key={card.key} card={card} by={props.by} onToggle={() => props.onToggle(card.key)} />
      ))}
    </DaySection>
  ));
}

/** What the buttons on a card do: its type or a tag puts that filter on, or takes it off, and Show and Hide. The keyboard
    stays on what was pressed, or goes to Filter when its card has gone. */
function useCards(page: ReturnType<typeof useFeed>, filter: RefObject<HTMLButtonElement | null>) {
  const { filters } = page;
  const act = (change: () => void, from: Element | null) => {
    flushSync(change);
    if (from && !from.isConnected) filter.current?.focus();
  };
  const by: FilterBy = {
    type: (type, from) => act(() => page.setFilters({ ...filters, types: toggled(filters.types, type) }), from),
    tag: (tag, from) => act(() => page.setFilters({ ...filters, tags: toggled(filters.tags, tag) }), from),
  };
  // Hidden again, words that a search found are no longer looked in.
  const toggle = (key: string) => act(() => page.toggle(key), document.activeElement);
  return { by, toggle };
}
