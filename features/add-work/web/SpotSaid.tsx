import type { Choice } from '../model/choices.ts';
import { LABELS } from '../model/labels.ts';
import type { SpotShown } from '../model/rows.ts';
import css from './SpotSaid.module.css';

/** What to do where work is in already, once a file is placed. */
export function Choices({ spot, onChoose }: { readonly spot: SpotShown; readonly onChoose: (choice: Choice) => void }) {
  if (!spot.choices.length) return null;
  return (
    <>
      <div className={css['choices']} role="group" aria-label={spot.choicesFor}>
        {spot.choices.map(({ id, name }) => (
          <button
            key={id}
            type="button"
            className={css['choice']}
            aria-pressed={spot.chosen === id}
            onClick={() => onChoose(id)}
          >
            {name}
          </button>
        ))}
      </div>
      {spot.warning && <p className={css['warning']}>{spot.warning}</p>}
    </>
  );
}

/** How the last try went: still going, or why not, with Try Again when that is all there is to do. */
export const SpotSaid = ({ spot, onTryAgain }: { readonly spot: SpotShown; readonly onTryAgain: () => void }) => (
  <>
    {spot.isAdding && (
      <span className={css['adding']} role="status">
        {LABELS.adding}
      </span>
    )}
    {spot.said && (
      <p className={css['said']} role="alert">
        {spot.said}
      </p>
    )}
    {spot.tryAgain && (
      <button type="button" className={css['again']} disabled={spot.tryAgain.isOff} onClick={onTryAgain}>
        {LABELS.tryAgain}
      </button>
    )}
  </>
);
