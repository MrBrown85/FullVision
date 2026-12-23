import { useRef } from 'react';
import { flushSync } from 'react-dom';
import type { ClassId } from '../../../data-api/ids.ts';
import { trySavingAgain } from '../../../data-api/saving.ts';
import { DaySection } from '../../../ui/DaySection.tsx';
import { Nothing } from '../../../ui/Nothing.tsx';
import { LABELS } from '../model/labels.ts';
import { ObservationCard } from './ObservationCard.tsx';
import css from './Observations.module.css';
import { useFeed } from './useFeed.ts';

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
    <div className={css['page']}>
      <div ref={cards} className={css['column']}>
        <h1 className={css['title']}>{LABELS.observations}</h1>
        <div className={css['bar']}>
          <button type="button" className={css['add']} onClick={event => props.onAdd(event.currentTarget)}>
            + {LABELS.addObservation}
          </button>
          <a className={css['today']} href={props.todayPage}>
            {LABELS.searchAndEdit}
          </a>
        </div>
        {feed.empty && <Nothing {...feed.empty} onTryAgain={feed.empty.canTryAgain ? trySavingAgain : null} />}
        {feed.days.map(({ day, name, count, cards: some }) => (
          <DaySection key={day} name={name} count={count}>
            {some.map(card => (
              <ObservationCard key={card.key} card={card} onToggle={() => toggle(card.key)} />
            ))}
          </DaySection>
        ))}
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
