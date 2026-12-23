import { Icon } from '../../../ui/Icon.tsx';
import { Dot } from '../../../ui/Options.tsx';
import { PrivateWords } from '../../../ui/PrivateWords.tsx';
import type { Card } from '../model/feed.ts';
import { typeName } from '../model/kinds.ts';
import { LABELS } from '../model/labels.ts';
import css from './ObservationCard.module.css';

/** One note about one student. */
export function ObservationCard({ card, onToggle }: { readonly card: Card; readonly onToggle: () => void }) {
  const { name, type, privacy, isCovered } = card;
  return (
    <article className={css['card']} aria-label={name} tabIndex={-1}>
      <span className={css['type']} data-type={type}>
        {type && typeName(type)}
      </span>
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
        <About card={card} />
      </div>
    </article>
  );
}

/** What goes with the note: whether it is private, what it is about, its tags, and the reports that quote it. */
function About({ card }: { readonly card: Card }) {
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
      {work && <span className={css['work']}>{work}</span>}
      {competency && (
        <span className={css['work']} title={LABELS.linkedCompetency}>
          {competency}
        </span>
      )}
      {tags.map(tag => (
        <span key={tag.id} className={css['tag']}>
          <Dot colour={tag.colour} />
          {tag.name}
        </span>
      ))}
      {quoted && <span className={css['quoted']}>{quoted}</span>}
    </div>
  );
}
