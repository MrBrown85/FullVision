import { useEffect, useId, useRef, useState } from 'react';
import { readClass } from '../../../data-api/classes.ts';
import type { ClassId } from '../../../data-api/ids.ts';
import type { LinkedCopy } from '../../../data-api/linkedCopies.ts';
import { findLinked } from '../../../data-api/linkedCopies.ts';
import { readOtherClasses } from '../../../data-api/otherClasses.ts';
import { useDoor } from '../../../data-api/useDoor.ts';
import { Field } from '../../../ui/Field.tsx';
import { Icon } from '../../../ui/Icon.tsx';
import { Segments } from '../../../ui/Segments.tsx';
import { alreadyIn, classesFor, datesIn, withDates, withTicked } from '../model/classes.ts';
import { LABELS } from '../model/labels.ts';
import css from './Classes.module.css';
import type { Form } from './useNewAssessment.tsx';

/** The classes that have a copy of the work being changed. */
function useCopies({ classId, editing }: Form): readonly LinkedCopy[] {
  const [copies, setCopies] = useState<readonly LinkedCopy[]>([]);
  const id = editing?.id;
  useEffect(() => {
    if (!id) return undefined;
    let isGone = false;
    findLinked(classId, id).then(found => !isGone && setCopies(found), reportError);
    return () => {
      isGone = true;
    };
  }, [classId, id]);
  return copies;
}

/** The teacher's other classes, to add it to. No row with no other class. */
export function Classes({ form }: { readonly form: Form }) {
  const { classId, draft, change } = form;
  const id = useId();
  const all = useDoor(() => readOtherClasses(classId));
  const others = all.length ? classesFor(classId) : [];
  const here = useDoor(() => readClass(classId)?.name);
  const copies = useCopies(form);
  const chips = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (form.isToCopy) startAt(chips.current);
  }, [form.isToCopy]);
  if (!others.length) return null;
  const { ticked, isPerClass } = draft.classes;
  return (
    <div className={css['classes']}>
      <div ref={chips} className={css['chips']} role="group" aria-labelledby={id}>
        <span id={id} className={css['label']}>
          {LABELS.classes}
        </span>
        <span className={css['chip']} data-on aria-current="true">
          <Icon name="check" /> {here}
        </span>
        {others.map(({ id: other, name }) => (
          <Chip
            key={other}
            name={name}
            isOn={ticked.includes(other)}
            hasIt={copies.some(copy => copy.classId === other)}
            onPress={() => change(now => ({ classes: withTicked(now.classes, other) }))}
          />
        ))}
      </div>
      <p role="status" className={css['already']}>
        {alreadyIn(copies.map(({ className }) => className))}
      </p>
      {ticked.length > 0 && <SameOrPer form={form} />}
      {isPerClass &&
        others
          .filter(({ id: other }) => ticked.includes(other))
          .map(each => <DatesIn key={each.id} form={form} id={each.id} name={each.name} />)}
    </div>
  );
}

/** The keyboard on the first class that can be ticked, in the middle of the window. */
function startAt(chips: HTMLElement | null): void {
  chips?.querySelector<HTMLElement>('button:enabled')?.focus({ preventScroll: true });
  chips?.scrollIntoView({ block: 'center' });
}

function Chip(props: {
  readonly name: string;
  readonly isOn: boolean;
  /** It has a copy already. */
  readonly hasIt: boolean;
  readonly onPress: () => void;
}) {
  const { name, hasIt } = props;
  const isOn = props.isOn && !hasIt;
  return (
    <button
      type="button"
      className={css['chip']}
      aria-pressed={isOn}
      data-on={isOn || undefined}
      disabled={hasIt}
      title={hasIt ? LABELS.alreadyThere : undefined}
      onClick={props.onPress}
    >
      {isOn && <Icon name="check" />} {name}
    </button>
  );
}

const SameOrPer = ({ form }: { readonly form: Form }) => (
  <div className={css['dates']}>
    <span className={css['label']}>{LABELS.dates}</span>
    <Segments
      label={LABELS.dates}
      kind="toggles"
      segments={[
        { id: 'same', name: LABELS.sameDates },
        { id: 'per', name: LABELS.perClass },
      ]}
      chosen={form.draft.classes.isPerClass ? 'per' : 'same'}
      onChoose={to => form.change(now => ({ classes: { ...now.classes, isPerClass: to === 'per' } }))}
    />
  </div>
);

function DatesIn({ form, id, name }: { readonly form: Form; readonly id: ClassId; readonly name: string }) {
  const { assigned, due } = datesIn(form.draft, id);
  const field = (label: string, which: 'assigned' | 'due', day: string) => (
    <Field
      label={label}
      type="date"
      isOptional
      text={day}
      onType={typed => form.change(now => ({ classes: withDates(now, id, { [which]: typed }) }))}
    />
  );
  return (
    <div className={css['row']} role="group" aria-label={name}>
      <span className={css['name']}>{name}</span>
      {field(LABELS.assigned, 'assigned', assigned)}
      {field(LABELS.due, 'due', due)}
    </div>
  );
}
