import { useEffect, useRef, useState } from 'react';
import type { NewStarter, Starter, TagGroup } from '../../../data-api/observations.ts';
import { Picker } from '../../../ui/Picker.tsx';
import { CONTEXTS, TYPES } from '../model/kinds.ts';
import { LABELS } from '../model/labels.ts';
import { formOf, WORDS } from '../model/myStarters.ts';
import { toggled } from '../model/note.ts';
import { Dot } from './Options.tsx';
import css from './StarterForm.module.css';

const TYPE_CHOICES = [{ id: '', name: 'No Type' }, ...TYPES] as const;
const CONTEXT_CHOICES = [{ id: '', name: 'No Context' }, ...CONTEXTS] as const;

/** Writes a new starter, or changes one. In the words, Enter saves and Escape cancels. */
export function StarterForm(props: {
  /** Null for a new one. */
  readonly starter: Starter | null;
  readonly tagGroups: readonly TagGroup[];
  readonly onSave: (words: NewStarter) => void;
  readonly onCancel: () => void;
}) {
  const { starter, onSave, onCancel } = props;
  const [typed, setTyped] = useState(() => formOf(starter));
  const change = (part: Partial<NewStarter>) => setTyped({ ...typed, ...part });
  const box = useRef<HTMLInputElement>(null);
  useEffect(() => box.current?.focus(), []);
  return (
    <form
      className={css['form']}
      onSubmit={event => {
        event.preventDefault();
        onSave(typed);
      }}
    >
      <label className={css['label']}>
        {starter ? 'Edit Starter' : 'New Starter'}
        <input
          ref={box}
          className={css['words']}
          value={typed.text}
          placeholder="e.g. Explained their thinking to a partner"
          autoComplete="off"
          onChange={event => change({ text: event.target.value })}
          onKeyDown={event => event.key === 'Escape' && !event.nativeEvent.isComposing && onCancel()}
        />
      </label>
      <Kinds typed={typed} onChange={change} />
      <Tags groups={props.tagGroups} chosen={typed.tagIds} onChoose={tagIds => change({ tagIds })} />
      <div className={css['answers']}>
        <button type="submit" className={css['save']} disabled={!typed.text.trim()}>
          {starter ? 'Save' : WORDS.add}
        </button>
        <button type="button" className={css['cancel']} onClick={onCancel}>
          Cancel
        </button>
      </div>
    </form>
  );
}

function Kinds({
  typed,
  onChange,
}: {
  readonly typed: NewStarter;
  readonly onChange: (part: Partial<NewStarter>) => void;
}) {
  return (
    <div className={css['kinds']}>
      <Picker
        label={LABELS.type}
        choices={TYPE_CHOICES}
        chosen={typed.type ?? ''}
        onChoose={type => onChange({ type: type || null })}
      />
      <Picker
        label={LABELS.context}
        choices={CONTEXT_CHOICES}
        chosen={typed.context ?? ''}
        onChoose={context => onChange({ context: context || null })}
      />
    </div>
  );
}

function Tags(props: {
  readonly groups: readonly TagGroup[];
  readonly chosen: NewStarter['tagIds'];
  readonly onChoose: (tagIds: NewStarter['tagIds']) => void;
}) {
  const { chosen } = props;
  return (
    <div className={css['tags']} role="group" aria-label={LABELS.tags}>
      {props.groups.map(group => (
        <div key={group.name} className={css['group']}>
          <p className={css['name']}>{group.name}</p>
          {group.tags.map(({ id, name, colour }) => (
            <button
              key={id}
              type="button"
              className={css['tag']}
              aria-pressed={chosen.includes(id)}
              onClick={() => props.onChoose(toggled(chosen, id))}
            >
              <Dot colour={colour} />
              {name}
            </button>
          ))}
        </div>
      ))}
    </div>
  );
}
