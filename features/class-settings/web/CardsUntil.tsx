import { useState } from 'react';
import { readUntil } from '../../../data-api/cards.ts';
import type { ClassId } from '../../../data-api/ids.ts';
import { Picker } from '../../../ui/Picker.tsx';
import { untilChoice, untilChoices } from '../model/cards.ts';
import { PAGE_LABELS } from '../model/pageLabels.ts';
import parts from './Parts.module.css';
import type { CardsHere } from './useCards.ts';
import { useRead } from './useRead.ts';

/** Cards Work Until. Pick a Day… changes nothing until a day is in it. */
export function CardsUntil({ classId, cards }: { readonly classId: ClassId; readonly cards: CardsHere }) {
  const days = useRead(() => readUntil(classId));
  const [isPicking, setIsPicking] = useState(false);
  const kind = isPicking ? 'day' : untilChoice(days);
  const stopOn = (day: string | null) => {
    setIsPicking(false);
    if (day !== days.chosen) cards.stopOn(day);
  };
  return (
    <div className={parts['row']}>
      <span className={parts['label']}>{PAGE_LABELS.worksUntil}</span>
      <Picker
        label={PAGE_LABELS.worksUntil}
        isSmall
        isOff={cards.isBusy}
        choices={untilChoices(days)}
        chosen={kind}
        onChoose={to => {
          if (to === 'day') setIsPicking(true);
          else stopOn(to === 'term' ? days.termEnds : null);
        }}
      />
      {kind === 'day' && (
        <input
          key={days.chosen}
          type="date"
          className={parts['input']}
          aria-label={PAGE_LABELS.day}
          disabled={cards.isBusy}
          defaultValue={days.chosen ?? ''}
          onBlur={({ currentTarget: { value } }) => value !== (days.chosen ?? '') && stopOn(value || null)}
          onKeyDown={event => event.key === 'Enter' && event.currentTarget.blur()}
        />
      )}
      <span className={parts['hint']}>
        {PAGE_LABELS.aboutUntil} {days.day < days.today && PAGE_LABELS.dayPassed}
      </span>
    </div>
  );
}
