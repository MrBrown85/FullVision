import { useId } from 'react';
import { useDoor } from '../../../data-api/useDoor.ts';
import type { HandInAsked } from '../../../data-api/workAsked.ts';
import { readWorkOffer } from '../../../data-api/workAsked.ts';
import { SwitchRow } from '../../../ui/SwitchRow.tsx';
import { LABELS } from '../model/labels.ts';
import { mostWords, withMostStep, withMostTyped } from '../model/studentWork.ts';
import css from './OwnGroups.module.css';
import { TypedStepper } from './TypedStepper.tsx';
import type { Form } from './useNewAssessment.tsx';

/** Students make their own pairs or groups, while the work is sent in FullVision. A pair is two, so only groups ask how
    many. */
export function OwnGroups({ form }: { readonly form: Form }) {
  const { isOffered, hasOwnGroups } = useDoor(() => readWorkOffer(form.classId));
  const id = useId();
  const { work, together } = form.draft;
  if (!isOffered || !hasOwnGroups || !work.takes) return null;
  const isPairs = together.way === 'pair';
  const set = (change: (work: HandInAsked) => HandInAsked) => form.change(now => ({ work: change(now.work) }));
  const isOn = work.ownGroups !== 'no';
  return (
    <div className={css['own']}>
      <SwitchRow
        label={isPairs ? LABELS.ownPairs : LABELS.ownGroups}
        isOn={isOn}
        onChange={on => set(now => ({ ...now, ownGroups: on ? 'ok' : 'no' }))}
      />
      {isOn && (
        <SwitchRow
          label={LABELS.ownPermission}
          isOn={work.ownGroups === 'ok'}
          onChange={on => set(now => ({ ...now, ownGroups: on ? 'ok' : 'yes' }))}
        />
      )}
      {isOn && together.way === 'group' && (
        <div className={css['most']}>
          <label htmlFor={id}>{LABELS.ownMost}</label>
          <TypedStepper
            id={id}
            less={LABELS.oneFewer}
            more={LABELS.oneMore}
            isLeast={work.ownMost === null}
            words={mostWords(work)}
            onTyped={text => set(now => withMostTyped(now, text))}
            onStep={by => set(now => withMostStep(now, by))}
          />
        </div>
      )}
    </div>
  );
}
