import type { FormEvent } from 'react';
import { useState } from 'react';
import type { GivenCode, StudentDetails, StudentRefusal } from '../../../data-api/classStudents.ts';
import { readCodes, readPronouns, readStudentDetails, saveStudentDetails } from '../../../data-api/classStudents.ts';
import type { ClassId, StudentId } from '../../../data-api/ids.ts';
import { Box, Foot } from '../../../ui/Box.tsx';
import { Field } from '../../../ui/Field.tsx';
import { Labelled } from '../../../ui/Labelled.tsx';
import { LABELS as SHARED } from '../../../ui/labels.ts';
import { Picker } from '../../../ui/Picker.tsx';
import { LABELS } from '../model/labels.ts';
import css from './EditStudent.module.css';
import { useSaid } from './saidContext.ts';

interface Props {
  readonly classId: ClassId;
  readonly studentId: StudentId;
  readonly name: string;
  readonly shortName: string;
  readonly isOpen: boolean;
  readonly onOpen: (isOpen: boolean) => void;
}

/** Every detail of a student, in one box. Put away with changes in it, it can be brought back as it was. */
export function EditStudent(props: Props) {
  const { classId, studentId, shortName, isOpen, onOpen } = props;
  const say = useSaid();
  /** What was typed when it was last put away, and what that box started with, for Undo. */
  const [kept, setKept] = useState<Started | null>(null);
  const now = isOpen ? readStudentDetails(classId, studentId) : null;
  const start = isOpen ? (kept ?? (now && { typed: now, from: now })) : null;
  if (!start) return null;
  const close = () => {
    setKept(null);
    onOpen(false);
  };
  const putAway = (last: Started, isChanged: boolean) => {
    close();
    if (!isChanged) return;
    say(`Changes to ${shortName} not saved`, () => {
      setKept(last);
      onOpen(true);
    });
  };
  return <Form {...props} start={start} isBack={kept !== null} onPutAway={putAway} onDone={close} />;
}

/** What is typed, and what the box started with: a newer copy may have come since. */
interface Started {
  readonly typed: StudentDetails;
  readonly from: StudentDetails;
}

function Form(
  props: Props & {
    readonly start: Started;
    /** It was brought back by Undo, with changes in it. */
    readonly isBack: boolean;
    readonly onPutAway: (last: Started, isChanged: boolean) => void;
    readonly onDone: () => void;
  },
) {
  const { classId, studentId, onDone } = props;
  const [start] = useState(props.start);
  const [typed, setTyped] = useState(start.typed);
  const [problem, setProblem] = useState<StudentRefusal | null>(null);
  const change = (more: Partial<StudentDetails>) => {
    setTyped({ ...typed, ...more });
    setProblem(null);
  };
  const save = (event: FormEvent) => {
    event.preventDefault();
    const wrong = saveStudentDetails(classId, studentId, typed, start.from);
    setProblem(wrong);
    if (!wrong) onDone();
  };
  return (
    <Box
      title={LABELS.editStudent}
      wide={860}
      head={<span className={css['who']}>{props.name}</span>}
      onClose={() => props.onPutAway({ typed, from: start.from }, props.isBack || typed !== start.typed)}
    >
      <form noValidate onSubmit={save}>
        <Details typed={typed} change={change} isFirstBlank={problem === 'blank first name'} />
        {problem && problem !== 'blank first name' && (
          <p role="alert" className={css['problem']}>
            {LABELS.notSaved}
          </p>
        )}
        <Foot>
          <button type="button" className={css['cancel']} onClick={onDone}>
            {SHARED.cancel}
          </button>
          <button type="submit" className={css['save']}>
            {LABELS.save}
          </button>
        </Foot>
      </form>
    </Box>
  );
}

interface DetailsProps {
  readonly typed: StudentDetails;
  readonly change: (more: Partial<StudentDetails>) => void;
  readonly isFirstBlank: boolean;
}

/** What is typed: the name, and the school's record. */
function Fields({ typed, change, isFirstBlank }: DetailsProps) {
  const field = (detail: Exclude<keyof StudentDetails, 'codes'>, label: string) => (
    <Field label={label} isOptional text={typed[detail]} onType={text => change({ [detail]: text })} />
  );
  return (
    <>
      <h3>{LABELS.name}</h3>
      <Field
        label={LABELS.firstName}
        isFirst
        text={typed.firstName}
        problem={isFirstBlank ? LABELS.enterFirstName : undefined}
        onType={firstName => change({ firstName })}
      />
      {field('lastName', LABELS.lastName)}
      <div className={css['pair']}>
        {field('preferred', LABELS.preferredName)}
        <Pronouns chosen={typed.pronouns} onChoose={pronouns => change({ pronouns })} />
      </div>
      <h3>{LABELS.schoolRecord}</h3>
      <div className={css['pair']}>
        {field('number', LABELS.studentNumber)}
        <Field label={LABELS.dateOfBirth} type="date" isOptional text={typed.born} onType={born => change({ born })} />
      </div>
    </>
  );
}

function Details(props: DetailsProps) {
  const { typed, change } = props;
  const { supports, designations } = readCodes();
  const toggle = (code: string) =>
    change({
      codes: typed.codes.includes(code) ? typed.codes.filter(each => each !== code) : [...typed.codes, code],
    });
  return (
    <div className={css['columns']}>
      <div className={css['column']}>
        <Fields {...props} />
        <Codes name={LABELS.languageSupport} codes={supports} given={typed.codes} onToggle={toggle} />
      </div>
      <div className={css['column']}>
        <Codes
          name={LABELS.designations}
          hint={LABELS.designationsHint}
          codes={designations}
          given={typed.codes}
          onToggle={toggle}
        />
      </div>
    </div>
  );
}

/** Pronouns typed in the roster that aren't in the list stay a choice. */
function Pronouns(props: { readonly chosen: string; readonly onChoose: (pronouns: string) => void }) {
  const { chosen, onChoose } = props;
  const choices = [...new Set(['', ...readPronouns(), chosen])].map(id => ({ id, name: id || LABELS.notSet }));
  return (
    <Labelled label={LABELS.pronouns}>
      {said => <Picker {...said} label={LABELS.pronouns} choices={choices} chosen={chosen} onChoose={onChoose} />}
    </Labelled>
  );
}

/** A row for each, blue once it is given. */
const Codes = (props: {
  readonly name: string;
  readonly hint?: string;
  readonly codes: readonly GivenCode[];
  readonly given: readonly string[];
  readonly onToggle: (code: string) => void;
}) => (
  <>
    <h3>{props.name}</h3>
    {props.hint && <p className={css['who']}>{props.hint}</p>}
    <div role="group" aria-label={props.name} className={css['codes']}>
      {props.codes.map(({ code, name, about }) => (
        <button
          key={code}
          type="button"
          title={about || undefined}
          aria-pressed={props.given.includes(code)}
          onClick={() => props.onToggle(code)}
        >
          <b>{code}</b> <span>{name}</span>
        </button>
      ))}
    </div>
  </>
);
