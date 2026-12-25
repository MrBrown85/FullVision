import type { KeyboardEvent } from 'react';
import { useState } from 'react';
import type { GivenCode } from '../../../data-api/classStudents.ts';
import { readCodes, readPronouns } from '../../../data-api/classStudents.ts';
import type { NewStudent } from '../../../data-api/enrolment.ts';
import { addStudent } from '../../../data-api/enrolment.ts';
import type { ClassId } from '../../../data-api/ids.ts';
import { useUnsaved } from '../../../data-api/useDoor.ts';
import { Field } from '../../../ui/Field.tsx';
import { LABELS } from '../model/labels.ts';
import { addedSays, isBlankStudent, NO_STUDENT, studentBoxes } from '../model/students.ts';
import css from './AddStudents.module.css';
import parts from './Parts.module.css';

interface Props {
  readonly classId: ClassId;
  readonly onClose: () => void;
}

/** What is typed, and saving it. `turn` starts the boxes afresh for the next student. */
function useNewStudent({ classId, onClose }: Props) {
  const [typed, setTyped] = useState<NewStudent>(NO_STUDENT);
  const [turn, setTurn] = useState(0);
  const [said, setSaid] = useState('');
  const [problem, setProblem] = useState<string>();
  useUnsaved(`class-settings|${classId}|add-student`, !isBlankStudent(typed));
  const save = (another: boolean) => {
    const why = addStudent(classId, typed);
    if (why) return setProblem(why === 'blank first name' ? LABELS.needsFirstName : LABELS.cantChange);
    if (!another) return onClose();
    setSaid(addedSays(typed));
    setTyped(NO_STUDENT);
    return setTurn(turn + 1);
  };
  const change = (to: Partial<NewStudent>) => {
    setProblem(undefined);
    setTyped({ ...typed, ...to });
  };
  return { typed, turn, said, problem, save, change };
}
type New = ReturnType<typeof useNewStudent>;

/** Add Student's form, over the table. Enter, or Save and Add Another, keeps it open for the next one. */
export function AddStudentForm(props: Props) {
  const student = useNewStudent(props);
  const onKey = (event: KeyboardEvent) => {
    if (event.key === 'Escape' && !event.nativeEvent.isComposing) props.onClose();
  };
  return (
    // oxlint-disable-next-line jsx-a11y/no-noninteractive-element-interactions -- Escape closes it from any box
    <form
      className={css['form']}
      noValidate
      aria-label={LABELS.addStudent}
      onKeyDown={onKey}
      onSubmit={event => {
        event.preventDefault();
        student.save(true);
      }}
    >
      <Words {...student} />
      <Codes {...student} />
      <div className={parts['between']}>
        <p role="status" className={parts['hint']}>
          {student.said}
        </p>
        <div className={parts['row']}>
          <button type="button" className={parts['outline']} onClick={props.onClose}>
            {LABELS.cancel}
          </button>
          <button type="submit" className={parts['tinted']}>
            {LABELS.saveAndAdd}
          </button>
          <button type="button" className={parts['main']} onClick={() => student.save(false)}>
            {LABELS.save}
          </button>
        </div>
      </div>
    </form>
  );
}

const firstNameFirst = (one: { readonly id: string }, other: { readonly id: string }): number =>
  Number(other.id === 'firstName') - Number(one.id === 'firstName');

const Words = ({ typed, turn, problem, change }: New) => (
  <div key={turn} className={parts['pairs']}>
    {[...studentBoxes()].sort(firstNameFirst).map(({ id, says }) => (
      <Field
        key={id}
        label={says}
        type={id === 'born' ? 'date' : 'text'}
        text={typed[id]}
        isFirst={id === 'firstName'}
        isOptional={id !== 'firstName'}
        {...(id === 'pronouns' && { offers: readPronouns() })}
        problem={id === 'firstName' ? problem : undefined}
        onType={text => change({ [id]: text })}
      />
    ))}
  </div>
);

function Codes({ typed, change }: New) {
  const give = (code: string, has: boolean) =>
    change({ codes: has ? [...typed.codes, code] : typed.codes.filter(each => each !== code) });
  const { designations, supports } = readCodes();
  const tick = ({ code, name, about }: GivenCode) => (
    <label key={code} className={css['code']} title={about}>
      <input
        type="checkbox"
        checked={typed.codes.includes(code)}
        onChange={event => give(code, event.target.checked)}
      />
      <strong>{code}</strong> {name}
    </label>
  );
  return (
    <>
      <fieldset className={css['codes']}>
        <legend className={parts['label']}>{LABELS.designations}</legend>
        {designations.map(tick)}
      </fieldset>
      <fieldset className={css['codes']}>
        <legend className={parts['label']}>{LABELS.languageSupport}</legend>
        {supports.map(tick)}
      </fieldset>
    </>
  );
}
