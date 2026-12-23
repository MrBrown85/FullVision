import { useRef, useState } from 'react';
import type { Designation, NewStudent, StudentRefusal } from '../../../data-api/classStudents.ts';
import { addStudent, DESIGNATIONS, PRONOUNS, SUPPORTS } from '../../../data-api/classStudents.ts';
import type { ClassId } from '../../../data-api/ids.ts';
import { useUnsaved } from '../../../data-api/useDoor.ts';
import { Field } from '../../../ui/Field.tsx';
import { LABELS } from '../../../ui/labels.ts';
import { addedNote } from '../model/students.ts';
import css from './AddStudent.module.css';

const NOBODY: NewStudent = {
  firstName: '',
  lastName: '',
  preferred: '',
  pronouns: '',
  number: '',
  born: '',
  designations: [],
};
/** The boxes, in order. Only the first must be filled. */
const BOXES: readonly {
  readonly part: Exclude<keyof NewStudent, 'designations'>;
  readonly label: string;
  readonly placeholder?: string;
  readonly type?: 'date';
  readonly choices?: readonly string[];
}[] = [
  { part: 'firstName', label: 'First Name *', placeholder: 'e.g. Amara' },
  { part: 'lastName', label: 'Last Name', placeholder: 'e.g. Osei' },
  { part: 'preferred', label: 'Preferred Name', placeholder: 'e.g. Amara' },
  { part: 'pronouns', label: 'Pronouns', choices: PRONOUNS },
  { part: 'number', label: 'Student Number', placeholder: 'e.g. STU-101' },
  { part: 'born', label: 'Date of Birth', type: 'date' },
];
const REFUSED: Readonly<Record<StudentRefusal, string>> = {
  'blank first name': 'First name is required',
  'not allowed': 'This class can’t be changed.',
};

/** Add Student, above the table. Save and Add Another, or Enter in a box, saves and starts the next. */
export function AddStudent({ classId, onClose }: { readonly classId: ClassId; readonly onClose: () => void }) {
  const [typed, setTyped] = useState(NOBODY);
  const [problem, setProblem] = useState<string>();
  const [added, setAdded] = useState<readonly string[]>([]);
  const boxes = useRef<HTMLDivElement>(null);
  useUnsaved('class-settings|add-student', typed !== NOBODY);
  const type = (part: Partial<NewStudent>) => {
    setTyped({ ...typed, ...part });
    setProblem(undefined);
  };
  const save = (isAnother: boolean) => {
    const why = addStudent(classId, typed);
    if (why) {
      setProblem(REFUSED[why]);
      boxes.current?.querySelector('input')?.focus();
      return;
    }
    if (!isAnother) return onClose();
    setAdded([...added, addedNote(typed)]);
    setTyped(NOBODY);
  };
  const tick = (code: string, isOn: boolean) =>
    type({ designations: [...typed.designations.filter(each => each !== code), ...(isOn ? [code] : [])] });
  return (
    // oxlint-disable-next-line jsx-a11y/no-noninteractive-element-interactions -- Escape, from any control inside it
    <form
      className={css['form']}
      aria-label="Add Student"
      // Its own words say what is missing, not the browser's.
      noValidate
      onSubmit={event => {
        event.preventDefault();
        save(true);
      }}
      onKeyDown={event => event.key === 'Escape' && onClose()}
    >
      {/* A fresh set of boxes for each student, with the cursor in the first. */}
      <div key={added.length} ref={boxes} className={css['boxes']}>
        <Boxes {...{ typed, problem }} onType={type} />
      </div>
      <Checklist title="Designations" of={DESIGNATIONS} ticked={typed.designations} onTick={tick} />
      <Checklist title="Language Support" of={SUPPORTS} ticked={typed.designations} onTick={tick} />
      <Foot added={added.at(-1)} onClose={onClose} onSave={() => save(false)} />
    </form>
  );
}

function Boxes(props: {
  readonly typed: NewStudent;
  /** What is wrong with the first. */
  readonly problem: string | undefined;
  readonly onType: (part: Partial<NewStudent>) => void;
}) {
  return BOXES.map(({ part, ...box }, index) => (
    <Field
      key={part}
      {...box}
      text={props.typed[part]}
      problem={index ? undefined : props.problem}
      onType={text => props.onType({ [part]: text })}
      isFirst={!index}
      isOptional={index > 0}
    />
  ));
}

/** Who was added last, and the three ways on. Save and Add Another is what Enter presses. */
function Foot(props: {
  readonly added: string | undefined;
  readonly onClose: () => void;
  readonly onSave: () => void;
}) {
  return (
    <div className={css['foot']}>
      <span role="status" className={css['added']}>
        {props.added}
      </span>
      <button type="button" className={css['button']} onClick={props.onClose}>
        {LABELS.cancel}
      </button>
      <button type="submit" className={css['button']}>
        Save and Add Another
      </button>
      <button type="button" className={css['save']} onClick={props.onSave}>
        Save
      </button>
    </div>
  );
}

function Checklist(props: {
  readonly title: string;
  readonly of: readonly Designation[];
  readonly ticked: readonly string[];
  readonly onTick: (code: string, isOn: boolean) => void;
}) {
  return (
    <fieldset className={css['checks']}>
      <legend className={css['legend']}>{props.title}</legend>
      {props.of.map(({ code, name, about }) => (
        <label key={code} className={css['check']} title={about}>
          <input
            type="checkbox"
            checked={props.ticked.includes(code)}
            onChange={event => props.onTick(code, event.target.checked)}
            // Enter in a tick box saves nothing.
            onKeyDown={event => event.key === 'Enter' && event.preventDefault()}
          />
          <span className={css['code']}>{code}</span> <span className={css['name']}>{name}</span>
        </label>
      ))}
    </fieldset>
  );
}
