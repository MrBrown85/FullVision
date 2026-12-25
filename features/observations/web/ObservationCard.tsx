import { Icon } from '../../../ui/Icon.tsx';
import { Dot } from '../../../ui/Options.tsx';
import { PrivateWords } from '../../../ui/PrivateWords.tsx';
import type { FollowUpId, TagId } from '../../../data-api/ids.ts';
import type { ObservationType } from '../../../data-api/observations.ts';
import type { NoteCard } from '../model/feed.ts';
import { LABELS } from '../model/labels.ts';
import { CardFollowUps } from './FollowUps.tsx';
import css from './ObservationCard.module.css';

/** What a press on a card's type, or on one of its tags, does: `from` is the button pressed. */
export interface FilterBy {
  readonly type: (type: ObservationType, from: HTMLElement) => void;
  readonly tag: (tag: TagId, from: HTMLElement) => void;
}

interface Props {
  readonly card: NoteCard;
  readonly onToggle: () => void;
  /** Null where the card's type and tags filter nothing. */
  readonly by: FilterBy | null;
  readonly isFollowUpsOpen: boolean;
  /** A link led to it. */
  readonly isRevealed: boolean;
  readonly on: CardActions;
}

/** What a press on the card does. `from` is the button pressed. */
export interface CardActions {
  readonly edit: (card: NoteCard, from: HTMLElement) => void;
  readonly remove: (card: NoteCard) => void;
  readonly followUp: (card: NoteCard, id: FollowUpId | null, from: HTMLElement) => void;
  readonly toggleFollowUps: (card: NoteCard) => void;
}

/** One note about one student. */
export function ObservationCard({ card, onToggle, by, on, isFollowUpsOpen, isRevealed }: Props) {
  const { name, privacy, isCovered } = card;
  return (
    <article
      className={css['card']}
      aria-label={name}
      tabIndex={-1}
      data-open={card.isOpenConcern || undefined}
      data-revealed={isRevealed || undefined}
    >
      <Type card={card} by={by} />
      <div className={css['main']}>
        <Head card={card} on={on} />
        <p className={css['words']}>
          {privacy ? (
            <PrivateWords name={name} text={card.text} isCovered={isCovered} onToggle={onToggle} />
          ) : (
            card.text
          )}
        </p>
        <About card={card} by={by} />
        <CardFollowUps
          shown={card.followUps}
          isCovered={isCovered}
          onOpen={(id, from) => on.followUp(card, id, from)}
          isOpen={isFollowUpsOpen}
          onToggle={() => on.toggleFollowUps(card)}
        />
      </div>
    </article>
  );
}

function Type({ card, by }: Pick<Props, 'card' | 'by'>) {
  const { type } = card;
  if (!type) return <span className={css['type']} />;
  if (!by) {
    return (
      <span className={css['type']} data-type={type}>
        {card.typeName}
      </span>
    );
  }
  const filterBy = `${LABELS.filterBy} ${card.typeName}`;
  return (
    <button
      type="button"
      className={css['type']}
      data-type={type}
      title={filterBy}
      aria-label={filterBy}
      onClick={event => by.type(type, event.currentTarget)}
    >
      {card.typeName}
    </button>
  );
}

/** Whom it is about and when, with Edit under the whole card and Delete at its end. */
function Head({ card, on }: Pick<Props, 'card' | 'on'>) {
  const { name } = card;
  return (
    <header className={css['head']}>
      <h3 className={css['name']}>
        <button
          type="button"
          className={css['edit']}
          aria-label={`${LABELS.editFor} ${name}`}
          onClick={event => on.edit(card, event.currentTarget)}
        >
          {name}
        </button>
      </h3>
      {card.others && <span className={css['others']}>{card.others}</span>}
      <time className={css['time']}>{card.time}</time>
      <button
        type="button"
        className={css['delete']}
        title={LABELS.delete}
        aria-label={LABELS.deleteObservation}
        onClick={() => on.remove(card)}
      >
        <Icon name="trash" />
      </button>
    </header>
  );
}

/** What goes with the note: whether it is private, what it is about, its tags, and the reports that quote it. */
function About({ card, by }: Pick<Props, 'card' | 'by'>) {
  const { privacy, context, work, competency, tags, quoted } = card;
  if (!(privacy || context || work || competency || tags.length || quoted)) return null;
  return (
    <div className={css['about']}>
      {privacy && (
        <span className={css['private']} title={LABELS.privateTip}>
          <Icon name="lock" />
          {privacy}
        </span>
      )}
      {context && <span className={css['context']}>{context}</span>}
      {work && (
        <span className={css['work']} title={work}>
          {work}
        </span>
      )}
      {competency && (
        <span className={css['work']} title={LABELS.linkedCompetency}>
          {competency}
        </span>
      )}
      {tags.map(tag => (
        <Tag key={tag.id} tag={tag} by={by} />
      ))}
      {quoted && <span className={css['quoted']}>{quoted}</span>}
    </div>
  );
}

function Tag({ tag, by }: { readonly tag: NoteCard['tags'][number]; readonly by: FilterBy | null }) {
  const words = (
    <>
      <Dot colour={tag.colour} />
      {tag.name}
    </>
  );
  if (!by) return <span className={css['tag']}>{words}</span>;
  return (
    <button
      type="button"
      className={css['tag']}
      title={LABELS.filterByTag}
      onClick={event => by.tag(tag.id, event.currentTarget)}
    >
      {words}
    </button>
  );
}
