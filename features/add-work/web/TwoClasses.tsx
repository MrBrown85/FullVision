import { useState } from 'react';
import { Switch } from 'react-aria-components';
import { Picker } from '../../../ui/Picker.tsx';
import { LABELS } from '../model/labels.ts';
import type { TwoClasses as Shown } from '../model/page.ts';
import css from './TwoClasses.module.css';
import type { useAdding } from './useAdding.ts';

/** This Pile Has Two Classes, over the students. It shows only when another class has the same assessment. */
export function TwoClasses(props: {
  readonly shown: Shown;
  readonly two: ReturnType<typeof useAdding>['two'];
  readonly isRunning: boolean;
}) {
  const { two } = props;
  const { isOn, others, words } = props.shown;
  const [picked, setPicked] = useState<string | null>(null);
  const other = others.find(({ classId }) => classId === picked) ?? others[0];
  return (
    <section className={css['strip']} aria-label="Two Classes">
      <Switch
        className={css['switch'] ?? ''}
        isSelected={isOn}
        isDisabled={props.isRunning || two.reading !== ''}
        onChange={isNow => (isNow ? other && two.turnOn(other) : two.turnOff())}
      >
        <span className={css['track']} />
        {LABELS.twoClasses}
      </Switch>
      {!isOn && others.length > 1 && other && (
        <Picker
          isSmall
          label={LABELS.otherClass}
          choices={others.map(({ classId, className }) => ({ id: classId, name: className }))}
          chosen={other.classId}
          onChoose={setPicked}
        />
      )}
      <p className={css['words']} role="status">
        {two.said || words}
      </p>
    </section>
  );
}
