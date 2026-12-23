import { useRef } from 'react';
import { flushSync } from 'react-dom';
import type { ClassId } from '../../../data-api/ids.ts';
import { trySavingAgain } from '../../../data-api/saving.ts';
import { Nothing } from '../../../ui/Nothing.tsx';
import { Page } from '../../../ui/Page.tsx';
import type { Day } from '../model/feed.ts';
import { LABELS } from '../model/labels.ts';
import { ObservationCard } from './ObservationCard.tsx';
import css from './Observations.module.css';
import { useFeed } from './useFeed.ts';

const TRY_AGAIN = { name: LABELS.tryAgain, onPress: trySavingAgain };

/** Everything noticed in the class, the newest first, under the day it was written. */
export function Observations(props: {
  readonly classId: ClassId;
  /** This page in today's FullVision, which can do what this one can't yet. */
  readonly todayPage: string;
  readonly onAdd: (opener: HTMLElement) => void;
}) {
  const { feed, limit, showMore, toggle } = useFeed(props.classId);
  const cards = useRef<HTMLDivElement>(null);
  /** The keyboard goes to the first of the new ones. */
  const showAndGo = () => {
    flushSync(showMore);
    cards.current?.querySelectorAll('article')[limit]?.focus();
  };
  return (
    <Page title={LABELS.observations} ref={cards}>
      <div className={css['bar']}>
        <button type="button" className={css['add']} onClick={event => props.onAdd(event.currentTarget)}>
          + {LABELS.addObservation}
        </button>
        <a className={css['today']} href={props.todayPage}>
          {LABELS.searchAndEdit}
        </a>
      </div>
      {feed.empty && <Nothing {...feed.empty} tryAgain={feed.empty.canTryAgain ? TRY_AGAIN : undefined} />}
      {feed.days.map(day => (
        <DayOf key={day.day} day={day} onToggle={toggle} />
      ))}
      {feed.more && (
        <p className={css['more']}>
          {feed.more}
          <button type="button" className={css['button']} onClick={showAndGo}>
            {LABELS.showMore}
          </button>
        </p>
      )}
    </Page>
  );
}

function DayOf({ day, onToggle }: { readonly day: Day; readonly onToggle: (key: string) => void }) {
  return (
    <section className={css['day']}>
      <header className={css['heading']}>
        <h2 className={css['name']}>{day.name}</h2>
        <span className={css['count']}>{day.count}</span>
      </header>
      {day.cards.map(card => (
        <ObservationCard key={card.key} card={card} onToggle={() => onToggle(card.key)} />
      ))}
    </section>
  );
}
