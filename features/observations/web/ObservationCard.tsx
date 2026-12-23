import { Icon } from '../../../ui/Icon.tsx';
import { PrivateWords } from '../../../ui/PrivateWords.tsx';
import type { TagId } from '../../../data-api/ids.ts';
import type { ObservationType } from '../../../data-api/observations.ts';
import type { NoteCard } from '../model/feed.ts';
import { typeName } from '../model/kinds.ts';
import { LABELS } from '../model/labels.ts';
import css from './ObservationCard.module.css';
import { Dot } from './Options.tsx';

/** What a press on a card's type, or on one of its tags, does: `from` is the button pressed. */
export interface FilterBy {
  readonly type: (type: ObservationType, from: HTMLElement) => void;
  readonly tag: (tag: TagId, from: HTMLElement) => void;
}

interface Props {
  readonly card: NoteCard;
  readonly onToggle: () => void;
  /** On the Observations page alone, the type and the tags are buttons that filter by themselves. */
  readonly by?: FilterBy | undefined;
}

/** One note about one student. */
export function ObservationCard({ card, onToggle, by }: Props) {
  const { name, type, privacy, isCovered } = card;
  const filterBy = type && `${LABELS.filterBy} ${typeName(type)}`;
  return (
    <article className={css['card']} aria-label={name} tabIndex={-1} data-open={card.isOpenConcern || undefined}>
      {by && type && filterBy ? (
        <button
          type="button"
          className={css['type']}
          data-type={type}
          title={filterBy}
          aria-label={filterBy}
          onClick={event => by.type(type, event.currentTarget)}
        >
          {typeName(type)}
        </button>
      ) : (
        <span className={css['type']} data-type={type}>
          {type && typeName(type)}
        </span>
      )}
      <div className={css['main']}>
        <header className={css['head']}>
          <h3 className={css['name']}>{name}</h3>
          {card.others && <span className={css['others']}>{card.others}</span>}
          <time className={css['time']}>{card.time}</time>
        </header>
        <p className={css['words']}>
          {privacy ? (
            <PrivateWords name={name} text={card.text} isCovered={isCovered} onToggle={onToggle} />
          ) : (
            card.text
          )}
        </p>
        <About card={card} by={by} />
      </div>
    </article>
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
      {tags.map(tag => {
        const look = (
          <>
            <Dot colour={tag.colour} />
            {tag.name}
          </>
        );
        return by ? (
          <button
            key={tag.id}
            type="button"
            className={css['tag']}
            title={LABELS.filterByTag}
            onClick={event => by.tag(tag.id, event.currentTarget)}
          >
            {look}
          </button>
        ) : (
          <span key={tag.id} className={css['tag']}>
            {look}
          </span>
        );
      })}
      {quoted && <span className={css['quoted']}>{quoted}</span>}
    </div>
  );
}
