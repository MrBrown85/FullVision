import type { KeyboardEvent } from 'react';
import { useState } from 'react';
import { LABELS } from '../model/labels.ts';
import css from './Competencies.module.css';
import parts from './Parts.module.css';
import { SavedInput } from './SavedInput.tsx';
import { useSavedAsItGoes } from './useSavedOnLeaving.ts';

/** I Can statements, typed in place. Reports print the first, so they can be dragged into order, or moved with ↑ and ↓. */
export function ICanList(props: {
  readonly statements: readonly string[];
  readonly about: string;
  readonly onSave: (statements: readonly string[]) => void;
}) {
  const { statements, onSave } = props;
  const [dragged, setDragged] = useState<number | null>(null);
  const place = (from: number, to: number) => {
    if (statements[to] !== undefined && from !== to) onSave(moved(statements, from, to));
  };
  const type = (at: number, text: string) => {
    if (text) onSave(statements.map((was, each) => (each === at ? text : was)));
    else drop(at);
    return undefined;
  };
  const drop = (at: number) => onSave(statements.filter((_, each) => each !== at));
  return (
    <div>
      <span className={parts['label']}>{LABELS.iCanStatements}</span>
      {statements.map((statement, at) => (
        <div
          key={`${at}|${statement}`}
          className={css['iCan']}
          onDragOver={event => dragged !== null && event.preventDefault()}
          onDrop={event => {
            if (dragged === null) return;
            event.preventDefault();
            event.stopPropagation();
            place(dragged, at);
            setDragged(null);
          }}
        >
          <Grip at={at} onDrag={() => setDragged(at)} onStep={by => place(at, at + by)} />
          <SavedInput
            about={`${props.about}|ican|${at}`}
            label={`${LABELS.iCanStatements} ${at + 1}`}
            text={statement}
            save={text => type(at, text.trim())}
          />
          <button type="button" aria-label={LABELS.deleteICan} title={LABELS.deleteICan} onClick={() => drop(at)}>
            ✕
          </button>
        </div>
      ))}
      <NewICan onAdd={text => onSave([...statements, text])} />
    </div>
  );
}

function NewICan({ onAdd }: { readonly onAdd: (text: string) => void }) {
  const [typed, setTyped] = useState('');
  const add = () => {
    if (typed.trim()) onAdd(typed.trim());
    setTyped('');
  };
  useSavedAsItGoes(add);
  return (
    <div className={css['iCan']}>
      <span aria-hidden="true">+</span>
      <input
        className={parts['input']}
        aria-label={LABELS.addICan}
        placeholder={LABELS.addICanHint}
        value={typed}
        onChange={event => setTyped(event.target.value)}
        onBlur={add}
        onKeyDown={event => event.key === 'Enter' && !event.nativeEvent.isComposing && add()}
      />
    </div>
  );
}

function Grip(props: { readonly at: number; readonly onDrag: () => void; readonly onStep: (by: -1 | 1) => void }) {
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
    event.preventDefault();
    props.onStep(event.key === 'ArrowUp' ? -1 : 1);
  };
  return (
    <button
      type="button"
      draggable
      className={css['grip']}
      aria-label={`${LABELS.moveICan} ${props.at + 1}`}
      onDragStart={event => {
        event.stopPropagation();
        props.onDrag();
      }}
      onKeyDown={onKeyDown}
    >
      ⠿
    </button>
  );
}

const moved = (all: readonly string[], from: number, to: number): readonly string[] => {
  const rest = all.filter((_, at) => at !== from);
  return [...rest.slice(0, to), all[from] ?? '', ...rest.slice(to)];
};
