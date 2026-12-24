import { Icon } from '../../../ui/Icon.tsx';
import { LABELS } from '../model/labels.ts';
import type { WorkCard } from '../model/list.ts';
import css from './AssignmentCard.module.css';
import { CardChip } from './CardChip.tsx';

/** One piece of work: what it is, when, and how its marking stands. Its title opens it. */
export function AssignmentCard(props: {
  readonly card: WorkCard;
  /** h3 in a module's folder, h2 in a class with none. */
  readonly Title: 'h2' | 'h3';
  /** This work in today's FullVision, where it is graded, edited and returned. */
  readonly todayPage: string;
  readonly onPress: () => void;
}) {
  const { card, Title } = props;
  return (
    <article className={css['card']} data-draft={card.isDraft || undefined} aria-label={card.title}>
      <header className={css['head']}>
        <Title className={css['title']}>
          <button type="button" className={css['toggle']} aria-expanded={card.isOpen} onClick={props.onPress}>
            {card.title}
            <Icon name="chevron" />
          </button>
        </Title>
        <div className={css['about']}>
          {card.chips.map(chip => (
            <CardChip key={chip.look + chip.name} chip={chip} onPress={props.onPress} />
          ))}
          {card.dates && <span className={css['dates']}>{card.dates}</span>}
          {card.counts.map(chip => (
            <CardChip key={chip.look} chip={chip} onPress={props.onPress} />
          ))}
        </div>
      </header>
      {card.isOpen && (
        <div className={css['body']}>
          {card.body && <p className={css['words']}>{card.body}</p>}
          {card.means.length > 0 && (
            <ul className={css['means']}>
              {card.means.map(means => (
                <li key={means}>{means}</li>
              ))}
            </ul>
          )}
          <a className={css['today']} href={props.todayPage}>
            {LABELS.openInTodays}
          </a>
        </div>
      )}
    </article>
  );
}
