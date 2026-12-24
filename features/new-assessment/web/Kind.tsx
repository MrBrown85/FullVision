import { useRef, useState } from 'react';
import { KIND_LENGTH } from '../../../data-api/newAssessment.ts';
import { Field } from '../../../ui/Field.tsx';
import { Labelled } from '../../../ui/Labelled.tsx';
import { LABELS as SHARED } from '../../../ui/labels.ts';
import { Picker } from '../../../ui/Picker.tsx';
import { kindAdded, kindChoices } from '../model/kinds.ts';
import { LABELS } from '../model/labels.ts';
import css from './NewAssessment.module.css';
import type { Form } from './useNewAssessment.tsx';

const ADD = '+'; // no kind is kept as a sign alone

/** What kind of task it is, or a word of the teacher's own. */
export function Kind({ form }: { readonly form: Form }) {
  const [isAdding, setIsAdding] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const done = () => {
    setIsAdding(false);
    requestAnimationFrame(() => box.current?.querySelector('select')?.focus());
  };
  return (
    <div ref={box}>
      {isAdding ? <AddKind form={form} onDone={done} /> : <KindPicker form={form} onAdd={() => setIsAdding(true)} />}
    </div>
  );
}

function KindPicker({ form, onAdd }: { readonly form: Form; readonly onAdd: () => void }) {
  const { kind } = form.draft;
  const { usual, own } = kindChoices(form.classId, kind);
  const added = own.length ? [{ name: LABELS.thisClass, choices: own }] : [];
  return (
    <Labelled label={LABELS.kind}>
      {said => (
        <Picker
          {...said}
          label={LABELS.kind}
          choices={usual}
          groups={[...added, { name: ' ', choices: [{ id: ADD, name: LABELS.addKind }] }]}
          chosen={kind}
          onChoose={id => (id === ADD ? onAdd() : form.change({ kind: id }))}
        />
      )}
    </Labelled>
  );
}

/** Enter, Add and leaving the box keep the word. Escape and Cancel put the list back as it was. */
function AddKind({ form, onDone }: { readonly form: Form; readonly onDone: () => void }) {
  const [typed, setTyped] = useState('');
  const isDone = useRef(false);
  const end = (isKept: boolean) => {
    if (isDone.current) return;
    isDone.current = true;
    const added = isKept && kindAdded(form.classId, typed, form.draft.kind);
    if (added) form.change({ kind: added });
    onDone();
  };
  return (
    <form
      onSubmit={event => {
        event.preventDefault();
        end(true);
      }}
    >
      <Field
        label={LABELS.newKind}
        placeholder={LABELS.kindExample}
        maxLength={KIND_LENGTH}
        isFirst
        isOptional
        text={typed}
        onType={setTyped}
        onEscape={() => end(false)}
        onLeave={() => end(true)}
      />
      <span className={css['twoLinks']}>
        <button type="submit" className={css['link']}>
          {LABELS.add}
        </button>
        <button
          type="button"
          className={css['link']}
          // The box keeps the keyboard, so leaving it doesn't add the word first.
          onMouseDown={event => event.preventDefault()}
          onClick={() => end(false)}
        >
          {SHARED.cancel}
        </button>
      </span>
    </form>
  );
}
