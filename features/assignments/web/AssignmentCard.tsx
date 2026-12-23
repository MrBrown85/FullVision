import { Icon } from '../../../ui/Icon.tsx';
import { LABELS } from '../model/labels.ts';
import type { Card, Chip } from '../model/list.ts';
import css from './AssignmentCard.module.css';

/** One piece of work: what it is, when, and how its marking stands. Its title opens it. */
export function AssignmentCard(props: {
  readonly card: Card;
  /** h3 in a module's folder, h2 in a class with none. */
  readonly Title: 'h2' | 'h3';
  /** This work in today's FullVision, where it is graded, edited and returned. */
  readonly todayPage: string;
  readonly onPress: () => void;
}) {
  const { card, Title } = props;
  return (
    <article className={css['card']} aria-label={card.title}>
      <header className={css['head']}>
        <Title className={css['title']}>
          <button type="button" className={css['toggle']} aria-expanded={card.isOpen} onClick={props.onPress}>
            {card.title}
            <Icon name="chevron" />
          </button>
        </Title>
        <div className={css['about']}>
          {card.chips.map(chip => (
            <ChipOf key={chip.look + chip.name} chip={chip} />
          ))}
          {card.dates && <span className={css['dates']}>{card.dates}</span>}
          {card.counts.map(chip => (
            <ChipOf key={chip.look} chip={chip} />
          ))}
        </div>
      </header>
      {card.isOpen && (
        <div className={css['body']}>
          {card.body && <p className={css['words']}>{card.body}</p>}
          <a className={css['today']} href={props.todayPage}>
            {LABELS.openInTodays}
          </a>
        </div>
      )}
    </article>
  );
}

/** A category's and a Core Competency's colours are their own. The tip's first line is the chip's name, as today's. */
function ChipOf({ chip }: { readonly chip: Chip }) {
  const { name, about, tip, fill, words, edge } = chip;
  const said = [about === name ? '' : about, tip].filter(Boolean).join(': ');
  return (
    <span
      className={`${css['chip']} ${css[chip.look]}`}
      style={{ background: fill || undefined, color: words || undefined, borderColor: edge || undefined }}
      title={said || undefined}
    >
      {name}
    </span>
  );
}
