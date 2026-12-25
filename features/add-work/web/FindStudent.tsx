import type { KeyboardEvent } from 'react';
import { useRef, useState } from 'react';
import type { StudentId } from '../../../data-api/ids.ts';
import type { StudentChoice } from '../model/find.ts';
import { returnPressed, studentsFor } from '../model/find.ts';
import { LABELS } from '../model/labels.ts';
import { withClass } from '../model/where.ts';
import css from './FindStudent.module.css';

/** A box to type a name in, with the class under it. Return never takes the first of several. */
export function FindStudent(props: {
  readonly students: readonly StudentChoice[];
  readonly onChoose: (studentId: StudentId) => void;
  readonly onClose: () => void;
  /** Space, in the empty box. */
  readonly onSee: () => void;
}) {
  const { students, onChoose, onClose, onSee } = props;
  const [typed, setTyped] = useState('');
  const [said, setSaid] = useState('');
  const finder = useRef<HTMLDivElement>(null);
  const onKey = (event: KeyboardEvent) => {
    if (event.key === ' ' && !typed && event.currentTarget.tagName === 'INPUT') {
      event.preventDefault();
      return onSee();
    }
    if (event.key !== 'Escape') return stepIn(finder.current, event);
    event.stopPropagation(); // the list alone, not the page
    onClose();
  };
  const press = (event: KeyboardEvent) => {
    event.preventDefault(); // or the same press goes on to the button the keyboard moves to
    const { studentId, said: why } = returnPressed(students, typed);
    setSaid(why);
    if (studentId) onChoose(studentId);
  };
  return (
    <div ref={finder} className={css['finder']}>
      <input
        ref={focusFirst}
        type="text"
        className={css['box']}
        placeholder={LABELS.typeName}
        aria-label={LABELS.find}
        autoComplete="off"
        spellCheck={false}
        value={typed}
        onChange={event => {
          setTyped(event.target.value);
          setSaid('');
        }}
        onKeyDown={event => (event.key === 'Enter' ? press(event) : onKey(event))}
      />
      <Fits students={studentsFor(students, typed)} onKey={onKey} onChoose={onChoose} />
      <p className={css['said']} role="status">
        {said}
      </p>
    </div>
  );
}

/** Up and Down go from the box through the list and back. */
function stepIn(finder: HTMLElement | null, event: KeyboardEvent): void {
  const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
  if (!step) return;
  event.preventDefault();
  const stops = [...(finder?.querySelectorAll<HTMLElement>('input, button') ?? [])];
  stops[Math.max(0, stops.findIndex(stop => stop === event.currentTarget) + step)]?.focus();
}

/** Once, as it opens, with the list under it in view. */
const focusFirst = (box: HTMLInputElement | null) => {
  box?.focus();
  box?.parentElement?.scrollIntoView({ block: 'nearest' });
};

function Fits(props: {
  readonly students: readonly StudentChoice[];
  readonly onKey: (event: KeyboardEvent) => void;
  readonly onChoose: (studentId: StudentId) => void;
}) {
  if (!props.students.length) return <p className={css['none']}>{LABELS.noStudent}</p>;
  return (
    <ul className={css['list']} aria-label={LABELS.students}>
      {props.students.map(({ key, studentId, name, className }) => (
        <li key={key}>
          <button
            type="button"
            className={css['student']}
            onKeyDown={props.onKey}
            onClick={() => props.onChoose(studentId)}
          >
            {withClass({ name, className })}
          </button>
        </li>
      ))}
    </ul>
  );
}
