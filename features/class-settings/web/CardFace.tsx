import { cardAddress } from '../../../data-api/cards.ts';
import type { CardFor } from '../model/cards.ts';
import { PAGE_LABELS } from '../model/pageLabels.ts';
import css from './CardFace.module.css';
import { Paper } from './Paper.tsx';
import { QrCode } from './QrCode.tsx';

interface Props {
  /** "Science 8 · A" */
  readonly className: string;
  /** Where the students' page is. */
  readonly site: string;
}

/** One card, as it prints: black on white, the student's name, and the two ways in. */
export function CardFace({ of, className, site }: Props & { readonly of: CardFor }) {
  const { student, card } = of;
  return (
    <div className={css['card']}>
      <div className={css['head']}>
        <span>
          <strong className={css['name']}>{student.name}</strong>
          {className}
        </span>
        <span>
          <strong>{PAGE_LABELS.studentCard}</strong>
          <br />
          {card.number && `Card ${card.number}`}
        </span>
      </div>
      <div className={css['body']}>
        <QrCode text={cardAddress(site, card)} kind="card" label={`QR code for ${student.name}`} />
        <div>
          {PAGE_LABELS.scanMe}
          <div className={css['code']}>
            No camera? Go to {site.replace(/^https?:\/\//, '')}/s and type
            <strong>{card.code}</strong>
          </div>
          {card.password && (
            <div className={css['code']}>
              {PAGE_LABELS.password}
              <strong>{card.password}</strong>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

const TO_A_PAGE = 8;

/** Eight to a letter page, to cut apart. */
export function CardPages({ cards, ...given }: Props & { readonly cards: readonly CardFor[] }) {
  const pages = Array.from({ length: Math.ceil(cards.length / TO_A_PAGE) }, (_, at) =>
    cards.slice(at * TO_A_PAGE, (at + 1) * TO_A_PAGE),
  );
  return (
    <Paper>
      {pages.map(page => (
        <div key={page[0]?.card.id} className={css['page']}>
          {page.map(each => (
            <CardFace key={each.card.id} of={each} {...given} />
          ))}
        </div>
      ))}
    </Paper>
  );
}
