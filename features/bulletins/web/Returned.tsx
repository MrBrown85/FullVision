import { useEffect } from 'react';
import type { Returned as Back } from '../../../data-api/bulletinPosts.ts';
import { dropReturned, readReturned } from '../../../data-api/bulletinPosts.ts';
import { readDeviceDay } from '../../../data-api/bulletins.ts';
import type { ClassId } from '../../../data-api/ids.ts';
import { useDoor } from '../../../data-api/useDoor.ts';
import { useQuestion } from '../../../ui/useQuestion.tsx';
import { isBlank, returnedInto, returnedWords } from '../model/box.ts';
import { LABELS } from '../model/labels.ts';
import { setBox, useBox } from './boxes.ts';
import css from './Composer.module.css';

/** Bulletins that were not posted. The last goes into the box by itself when that is empty. Each of the others waits here,
    and asks before it replaces what is in the box. */
export function Returned({ classId, onRest }: { readonly classId: ClassId; readonly onRest: () => void }) {
  const returned = useDoor(() => readReturned(classId));
  const today = useDoor(readDeviceDay);
  const box = useBox(classId);
  const question = useQuestion();
  const last = returned.at(-1);
  const isFree = isBlank(box) && !box.isBusy;
  const coming = isFree && last ? last : null;
  useEffect(() => {
    if (!coming) return;
    setBox(classId, () => returnedInto(coming, today, true));
    dropReturned(classId, coming.key);
  }, [classId, coming, today]);
  const putBack = async (back: Back) => {
    const asks = { title: LABELS.putBackAsk, message: LABELS.putBackWhy, yes: LABELS.putBackYes, no: LABELS.putBackNo };
    if (!(await question.ask(asks))) return;
    setBox(classId, () => returnedInto(back, today, false));
    dropReturned(classId, back.key);
  };
  return (
    <>
      {!coming &&
        returned.map(back => (
          <div key={back.key} role="status" className={css['returned']}>
            <span>{returnedWords(back, today)}</span>
            <button type="button" className={css['act']} onClick={() => void putBack(back).catch(reportError)}>
              {LABELS.putBack}
            </button>
            <button
              type="button"
              className={css['act']}
              onClick={() => {
                dropReturned(classId, back.key);
                onRest();
              }}
            >
              {LABELS.dismiss}
            </button>
          </div>
        ))}
      {question.box}
    </>
  );
}
