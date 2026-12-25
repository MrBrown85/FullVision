import type { RefObject } from 'react';
import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import type { ClassId, StudentId } from '../../../data-api/ids.ts';
import { trySavingAgain } from '../../../data-api/saving.ts';
import { DaySection } from '../../../ui/DaySection.tsx';
import { Nothing } from '../../../ui/Nothing.tsx';
import { Page } from '../../../ui/Page.tsx';
import type { Feed } from '../model/feed.ts';
import { tagTicked, typeTicked } from '../model/filters.ts';
import { LABELS } from '../model/labels.ts';
import { FindBar } from './FindBar.tsx';
import { useOpenLists } from './FollowUps.tsx';
import type { CardActions, FilterBy } from './ObservationCard.tsx';
import { ObservationCard } from './ObservationCard.tsx';
import css from './Observations.module.css';
import { OpenNote } from './OpenNote.tsx';
import { useEditObservation } from './useEditObservation.tsx';
import { useFeed } from './useFeed.ts';
import type { Pressed } from './useNote.ts';

/** Everything noticed in the class, the newest first, under the day it was observed, with the box to add to it above, and
    the bar that finds some of it. */
export function Observations(props: {
  readonly classId: ClassId;
  /** The students the feed is narrowed to: the ones picked in the class list. */
  readonly students: readonly StudentId[];
  readonly onStudents: (students: readonly StudentId[]) => void;
  /** The last press on a name there. */
  readonly pressed: Pressed | null;
  /** A link names this note, by its id. */
  readonly asked: string | null;
  readonly onEditStarters: () => void;
}) {
  const { classId } = props;
  const page = useFeed(classId, props.students, props.onStudents);
  const { feed, limit } = page;
  const cards = useRef<HTMLDivElement>(null);
  const filter = useRef<HTMLButtonElement>(null);
  const { box, lists, by, toggle, on } = useCards(classId, page, filter);
  const revealed = useRevealed(props.asked, page, lists.show, cards);
  /** The keyboard goes to the first of the new ones. */
  const showAndGo = () => {
    flushSync(page.showMore);
    cards.current?.querySelectorAll('article')[limit]?.focus();
  };
  /** Resting on Open Concerns: the cards it would hide fade (ObservationCard.module.css). */
  const [isPreviewing, setIsPreviewing] = useState(false);
  const top = (
    <>
      <OpenNote classId={classId} pressed={props.pressed} onEditStarters={props.onEditStarters} />
      <FindBar page={page} filter={filter} onPreview={setIsPreviewing} />
    </>
  );
  return (
    <Page ref={cards} title={LABELS.observations} isPreviewing={isPreviewing} top={top}>
      <Empty empty={feed.empty} />
      <Days days={feed.days} by={by} on={on} onToggle={toggle} isListOpen={lists.isOpen} revealed={revealed} />
      {feed.more && (
        <p className={css['more']}>
          {feed.more}
          <button type="button" className={css['button']} onClick={showAndGo}>
            {LABELS.showMore}
          </button>
        </p>
      )}
      {box}
    </Page>
  );
}

/** Drawn while there are notes too, with no words, so a screen reader hears them when they come (Nothing). */
const Empty = ({ empty }: Pick<Feed, 'empty'>) => (
  <Nothing {...empty} onTryAgain={empty?.canTryAgain ? trySavingAgain : null} />
);

function Days(props: {
  readonly days: Feed['days'];
  readonly by: FilterBy;
  readonly on: CardActions;
  readonly onToggle: (key: string) => void;
  readonly isListOpen: (key: string) => boolean;
  readonly revealed: string | null;
}) {
  return props.days.map(({ day, name, count, cards }) => (
    <DaySection key={day} name={name} count={count}>
      {cards.map(card => (
        <ObservationCard
          key={card.key}
          card={card}
          by={props.by}
          on={props.on}
          onToggle={() => props.onToggle(card.key)}
          isFollowUpsOpen={props.isListOpen(card.key)}
          isRevealed={card.id === props.revealed}
        />
      ))}
    </DaySection>
  ));
}

/** What the buttons on a card do. The keyboard stays on what was pressed, or goes to Filter when its card has gone. */
function useCards(classId: ClassId, page: ReturnType<typeof useFeed>, filter: RefObject<HTMLButtonElement | null>) {
  const { filters } = page;
  const lists = useOpenLists();
  const back = (to: Element | null) => (to instanceof HTMLElement && to.isConnected ? to : filter.current)?.focus();
  const { box, edit, followUp, remove } = useEditObservation(classId, {
    onFollowUp: (key, isResolved) => {
      lists.show(key);
      if (isResolved && filters.openConcerns) page.stay(key);
    },
    onDeleted: () => filter.current?.focus(),
  });
  const act = (change: () => void, from: Element | null) => {
    flushSync(change);
    if (from && !from.isConnected) back(null);
  };
  const by: FilterBy = {
    type: (type, from) => act(() => page.setFilters(typeTicked(filters, type)), from),
    tag: (tag, from) => act(() => page.setFilters(tagTicked(filters, tag)), from),
  };
  // Hidden again, words that a search found are no longer looked in.
  const toggle = (key: string) => act(() => page.toggle(key), document.activeElement);
  const on: CardActions = {
    edit: (card, from) => edit(card, page.isShown(card.key), () => back(from)),
    followUp: (card, id, from) => followUp(card, id, page.isShown(card.key), () => back(from)),
    remove: card => remove(card, card.followUps.list.length),
    toggleFollowUps: card => lists.toggle(card.key),
  };
  return { box, lists, by, toggle, on };
}

/** Opens a card a link named to its follow-ups, in the middle of the screen. More are shown until it is there. Nothing
    happens when the class has no such note. */
function useRevealed(
  asked: string | null,
  page: ReturnType<typeof useFeed>,
  showList: (key: string) => void,
  cards: RefObject<HTMLDivElement | null>,
): string | null {
  const [revealed, setRevealed] = useState<string | null>(null);
  const isWanted = asked !== null && asked !== revealed;
  const shown = page.feed.days.flatMap(day => day.cards);
  const card = isWanted ? shown.find(({ id }) => id === asked) : undefined;
  const isDeeper = isWanted && !card && page.feed.more !== '';
  const showMore = useEffectEvent(() => page.showMore());
  const reveal = useEffectEvent(() => {
    if (!card) return;
    flushSync(() => {
      setRevealed(card.id);
      showList(card.key);
    });
    cards.current?.querySelector('[data-revealed]')?.scrollIntoView({ block: 'center' });
  });
  const isHere = card !== undefined;
  useEffect(() => {
    // After this drawing: flushSync can't run inside one.
    if (isHere) queueMicrotask(reveal);
  }, [isHere]);
  useEffect(() => {
    if (isDeeper) showMore();
  }, [isDeeper, page.limit]);
  return revealed;
}
