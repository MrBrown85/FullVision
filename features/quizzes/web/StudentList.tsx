import type { KeyboardEvent } from 'react';
import type { StudentId } from '../../../data-api/ids.ts';
import type { Quiz } from '../../../data-api/quizzes.ts';
import { figureOf } from '../model/card.ts';
import { LABELS } from '../model/labels.ts';
import css from './QuizCard.module.css';

/** Everyone in the class, each with their figure. The up and down arrows move through the names. */
export function StudentList(props: {
  readonly students: Quiz['students'];
  readonly scoring: Quiz['scoring'];
  readonly open: StudentId;
  readonly onOpen: (id: StudentId) => void;
}) {
  const { students, scoring, open, onOpen } = props;
  const move = (event: KeyboardEvent<HTMLButtonElement>, at: number) => {
    const by = event.key === 'ArrowDown' ? 1 : event.key === 'ArrowUp' ? -1 : 0;
    const to = by ? students[at + by] : undefined;
    if (!to) return;
    event.preventDefault();
    event.currentTarget.closest('ul')?.querySelectorAll('button')[at + by]?.focus();
    onOpen(to.id);
  };
  return (
    <ul className={css['list']} aria-label={LABELS.students}>
      {students.map((student, at) => (
        <li key={student.id}>
          <button
            type="button"
            className={css['row']}
            aria-current={student.id === open || undefined}
            onClick={() => onOpen(student.id)}
            onKeyDown={event => move(event, at)}
          >
            <span className={css['name']}>{student.name}</span>
            <span className={css['figure']}>{figureOf(student, scoring)}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}
