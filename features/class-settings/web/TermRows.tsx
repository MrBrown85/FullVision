import type { TermDates } from '../../../data-api/termDates.ts';
import { LABELS } from '../model/labels.ts';
import type { TermField, TermProblem } from '../model/termProblem.ts';
import type { TermStrip } from '../model/termStrip.ts';
import parts from './Parts.module.css';
import css from './TermsTab.module.css';

const FIELDS: readonly { readonly id: TermField; readonly says: string }[] = [
  { id: 'name', says: LABELS.termName },
  { id: 'starts', says: LABELS.startDate },
  { id: 'ends', says: LABELS.endDate },
];

/** The terms to type, a row each. What is wrong with one is said under it. */
export function TermRows(props: {
  readonly terms: readonly TermDates[];
  readonly problem: TermProblem | null;
  readonly onType: (at: number, field: TermField, typed: string) => void;
  readonly onRemove: (at: number) => void;
}) {
  const { terms, problem } = props;
  return terms.map((term, at) => {
    const wrong = problem?.at === at ? problem : null;
    return (
      <div key={at} className={css['term']} data-wrong={wrong ? true : undefined}>
        {FIELDS.map(({ id, says }) => (
          <input
            key={id}
            className={parts['input']}
            type={id === 'name' ? 'text' : 'date'}
            max={id === 'name' ? undefined : '9999-12-31'}
            placeholder={id === 'name' ? LABELS.termName : undefined}
            aria-label={says}
            aria-invalid={wrong?.field === id}
            value={term[id]}
            onChange={event => props.onType(at, id, event.target.value)}
          />
        ))}
        <button
          type="button"
          className={css['remove']}
          aria-label={LABELS.removeTerm}
          title={LABELS.removeTerm}
          onClick={() => props.onRemove(at)}
        >
          ✕
        </button>
        <p className={css['says']} aria-live="polite">
          {wrong?.says}
        </p>
      </div>
    );
  });
}

/** The terms across the school year, an overlap in red. */
export function Strip({ strip }: { readonly strip: TermStrip }) {
  const place = ({ left, width }: { readonly left: number; readonly width: number }) => ({
    left: `${left}%`,
    width: `${width}%`,
  });
  return (
    <div aria-hidden="true">
      <div className={css['bar']}>
        {strip.terms.map(term => (
          <span key={term.title} title={term.title} style={place(term)}>
            {term.name}
          </span>
        ))}
        {strip.overlaps.map(part => (
          <span key={part.left} className={css['overlap']} style={place(part)} />
        ))}
      </div>
      <div className={css['months']}>
        {strip.months.map(({ name, left }) => (
          <span key={name} style={{ left: `${left}%` }}>
            {name}
          </span>
        ))}
      </div>
    </div>
  );
}
