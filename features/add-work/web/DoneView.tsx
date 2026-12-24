import { useRef } from 'react';
import { flushSync } from 'react-dom';
import type { StudentId } from '../../../data-api/ids.ts';
import type { Done } from '../model/done.ts';
import { LABELS } from '../model/labels.ts';
import { withClass } from '../model/where.ts';
import css from './DoneView.module.css';

/** Once everything is added: who is still Not In, each to set to On Paper or leave. */
export function DoneView(props: {
  readonly done: Done;
  readonly onPaper: (studentId: StudentId) => void;
  readonly onLeaveNotIn: (studentId: StudentId) => void;
}) {
  const { title, lines, stillTitle, still } = props.done;
  const page = useRef<HTMLDivElement>(null);
  /** The keyboard goes to the next student. */
  const then = (place: number, act: () => void) => {
    const next = still.slice(place + 1).find(({ paper }) => !paper)?.key;
    flushSync(act);
    page.current?.querySelector<HTMLElement>(next ? `[data-still="${next}"] button` : 'h2')?.focus();
  };
  return (
    <div ref={page} className={css['done']}>
      <h2 className={css['title']} tabIndex={-1}>
        {title}
      </h2>
      {lines.map(line => (
        <p key={line} className={css['line']} role="status">
          {line}
        </p>
      ))}
      {stillTitle && <h3 className={css['stillTitle']}>{stillTitle}</h3>}
      <ul className={css['list']}>
        {still.map(({ key, studentId, name, className, paper }, place) => (
          <li key={key} className={css['student']} data-still={key}>
            <span className={css['name']}>{withClass({ name, className })}</span>
            <StillActs
              name={name}
              paper={paper}
              onPaper={() => then(place, () => props.onPaper(studentId))}
              onLeave={() => then(place, () => props.onLeaveNotIn(studentId))}
            />
          </li>
        ))}
      </ul>
    </div>
  );
}

function StillActs(props: {
  readonly name: string;
  readonly paper: Done['still'][number]['paper'];
  readonly onPaper: () => void;
  readonly onLeave: () => void;
}) {
  const { name, paper } = props;
  if (paper)
    return (
      <span className={css['paper']} role="status">
        {paper === 'saved' ? LABELS.isOnPaper : LABELS.saving}
      </span>
    );
  const button = (words: string, press: () => void) => (
    <button type="button" className={css['button']} aria-label={`${words}, ${name}`} onClick={press}>
      {words}
    </button>
  );
  return (
    <>
      {button(LABELS.onPaper, props.onPaper)}
      {button(LABELS.leaveNotIn, props.onLeave)}
    </>
  );
}
