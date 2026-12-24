import type { StudentId } from '../../../data-api/ids.ts';
import type { Student } from '../../../data-api/students.ts';
import button from '../../../ui/Button.module.css';
import { StudentPicture } from '../../../ui/StudentPicture.tsx';
import { LABELS } from '../model/labels.ts';
import { withLeftOut } from '../model/together.ts';
import css from './Students.module.css';
import type { Form } from './useNewAssessment.tsx';

/** A chip for each student, pressed while the work is for them. */
export function ChooseStudents(props: {
  readonly form: Form;
  readonly students: readonly Student[];
  /** "12 of 28 chosen" */
  readonly count: string;
  readonly onDone: () => void;
}) {
  const { form, students } = props;
  const { leftOut } = form.draft.together;
  const leave = (ids: readonly StudentId[]) => form.change(now => ({ together: withLeftOut(now.together, ids) }));
  const toggle = (id: StudentId) => leave(leftOut.includes(id) ? leftOut.filter(one => one !== id) : [...leftOut, id]);
  return (
    <section className={css['panel']} aria-label={LABELS.chooseStudents}>
      <header className={css['head']}>
        <b>{LABELS.chooseStudents}</b>
        <span role="status">{props.count}</span>
        <span className={css['ways']}>
          <button type="button" className={button['outline']} onClick={() => leave([])}>
            {LABELS.chooseAll}
          </button>
          <button type="button" className={button['outline']} onClick={() => leave(students.map(({ id }) => id))}>
            {LABELS.chooseNone}
          </button>
          <button type="button" className={button['main']} onClick={props.onDone}>
            {LABELS.done}
          </button>
        </span>
      </header>
      <div className={css['chips']}>
        {students.map(({ id, name, initials, colour }) => (
          <button
            key={id}
            type="button"
            className={css['chip']}
            aria-pressed={!leftOut.includes(id)}
            onClick={() => toggle(id)}
          >
            <StudentPicture initials={initials} colour={leftOut.includes(id) ? 'var(--border-2)' : colour} isSmall />
            <span className={css['name']}>{name}</span>
            <span className={css['mark']} aria-hidden="true" />
          </button>
        ))}
      </div>
    </section>
  );
}
