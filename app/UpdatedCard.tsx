import { pressLater, pressReload, readUpdated } from '../data-api/updated.ts';
import { useDoor } from '../data-api/useDoor.ts';
import { Answers } from '../ui/Box.tsx';
import { LABELS } from '../ui/labels.ts';
import css from './UpdatedCard.module.css';

/** In the corner of every page when this copy of FullVision is too old to save. It blocks nothing. */
export function UpdatedCard() {
  const words = useDoor(readUpdated);
  const answer = (isReload: boolean) => {
    if (isReload) pressReload().catch(reportError);
    else pressLater();
  };
  return (
    // Always here, so a screen reader hears it fill.
    <div aria-live="polite">
      {words && (
        <section className={css['card']}>
          <h2 className={css['title']}>{LABELS.updated}</h2>
          <p className={css['words']}>{words}</p>
          <Answers yes="Reload" no="Later" onAnswer={answer} />
        </section>
      )}
    </div>
  );
}
