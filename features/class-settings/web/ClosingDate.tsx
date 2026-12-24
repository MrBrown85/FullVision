import { useState } from 'react';
import type { ClassDetails } from '../../../data-api/classDetails.ts';
import type { Reflection } from '../../../data-api/reflections.ts';
import { setCloses } from '../../../data-api/reflections.ts';
import { todayFor } from '../../../data-api/termDates.ts';
import { LABELS } from '../model/labels.ts';
import { closingProblem } from '../model/reflect.ts';
import { REFLECT_LABELS } from '../model/reflectLabels.ts';
import parts from './Parts.module.css';

/** A reflection's last day, if it has one. */
export function ClosingDate(props: {
  readonly of: ClassDetails;
  readonly reflection: Reflection;
  readonly onSay: (words: string) => void;
  readonly onClose: () => void;
}) {
  const { of, reflection, onSay, onClose } = props;
  const [day, setDay] = useState(reflection.closes);
  const [problem, setProblem] = useState('');
  const save = (to: string) => {
    onClose();
    onSay('');
    setCloses(of.id, reflection.id, to).then(isSaved => onSay(isSaved ? '' : REFLECT_LABELS.cantSave), reportError);
  };
  const check = () => {
    const why = closingProblem(day, todayFor(of.id));
    setProblem(why);
    if (!why) save(day);
  };
  return (
    <div className={parts['row']}>
      <label className={parts['row']}>
        {REFLECT_LABELS.closes}
        <input
          type="date"
          className={parts['input']}
          aria-invalid={problem !== ''}
          value={day}
          onChange={event => setDay(event.target.value)}
        />
      </label>
      <button type="button" className={parts['main']} onClick={check}>
        {REFLECT_LABELS.saveClosing}
      </button>
      {reflection.closes && (
        <button type="button" className={parts['outline']} onClick={() => save('')}>
          {REFLECT_LABELS.noClosing}
        </button>
      )}
      <button type="button" className={parts['outline']} onClick={onClose}>
        {LABELS.cancel}
      </button>
      {problem && (
        <p role="alert" className={parts['problem']}>
          {problem}
        </p>
      )}
    </div>
  );
}
