import type { ClassId, StudentId } from '../../../data-api/ids.ts';
import type { Printable, PrintedWork } from '../../../data-api/printable.ts';
import type { PrintedStudent } from '../../../data-api/rubricPrints.ts';
import { markNotPrinted } from '../../../data-api/rubricPrints.ts';
import { Choose, OnOff, Part, Toggle } from '../../../ui/PrintBox.tsx';
import type { RubricChoices } from '../model/choices.ts';
import { anyPrinted, chooseWho, chooseWork, copiesOf, MOST_COPIES, NAMES, partsOf } from '../model/choices.ts';
import { pickStudent, SIZE_NAMES, whoChoices, whoChosen } from '../model/choices.ts';
import { LABELS } from '../model/labels.ts';
import { printedWords, standWords } from '../model/words.ts';
import css from './Settings.module.css';

export interface SettingsProps {
  readonly classId: ClassId;
  readonly printable: Printable;
  readonly choices: RubricChoices;
  readonly choose: (choices: RubricChoices) => void;
  readonly students: readonly PrintedStudent[];
  /** The work on this rubric, newest first. */
  readonly uses: readonly PrintedWork[];
  /** The student the box was opened on. */
  readonly one: StudentId | null;
  readonly studentsFor: (work: PrintedWork['id']) => readonly PrintedStudent[];
}

export function Settings(props: SettingsProps) {
  const { printable, choices, choose } = props;
  return (
    <>
      <What {...props} />
      {!choices.isBlank && <Students {...props} />}
      <Part name={LABELS.page}>
        <Toggle
          name={LABELS.perPage}
          of={SIZE_NAMES}
          chosen={choices.size}
          onChoose={size => choose({ ...choices, size, ownSize: size })}
        />
      </Part>
      <Part name={LABELS.include}>
        {partsOf(printable, choices.isBlank).map(({ id, name }) => (
          <OnOff
            key={id}
            name={name}
            isOn={choices.include[id]}
            onChange={isOn => choose({ ...choices, include: { ...choices.include, [id]: isOn } })}
          />
        ))}
      </Part>
    </>
  );
}

const RUBRICS = [
  { id: 'completed', name: LABELS.completed },
  { id: 'blank', name: LABELS.blank },
] as const;

function What({ printable, choices, choose, uses, studentsFor }: SettingsProps) {
  const { isBlank, assessmentId } = choices;
  const work = uses.map(({ id, title, date }) => ({ id, name: date ? `${title} · ${date}` : title }));
  if (printable.kind !== 'rubric') return null;
  return (
    <Part name={LABELS.whatToPrint}>
      <Toggle
        name={LABELS.rubrics}
        of={assessmentId ? RUBRICS : RUBRICS.slice(1)}
        chosen={isBlank ? 'blank' : 'completed'}
        onChoose={id => choose({ ...choices, isBlank: id === 'blank' })}
      />
      {!isBlank && assessmentId && work.length > 1 && (
        <Choose
          name={LABELS.assessment}
          of={work}
          chosen={assessmentId}
          onChoose={id => choose(chooseWork(choices, id, studentsFor(id)))}
        />
      )}
      {isBlank && (
        <label className={css['copies']}>
          {LABELS.copies}
          <input
            type="number"
            min={1}
            max={MOST_COPIES}
            value={choices.copies}
            onChange={({ target }) => choose({ ...choices, copies: copiesOf(target.valueAsNumber) })}
          />
        </label>
      )}
    </Part>
  );
}

function Students(props: SettingsProps) {
  const { printable, choices, choose, students, one } = props;
  const printed = printable.kind === 'rubric' ? printedWords(students) : '';
  return (
    <Part name={LABELS.students}>
      <Choose
        name={LABELS.whichStudents}
        of={whoChoices(students, choices.picked, one)}
        chosen={whoChosen(choices, one)}
        onChoose={who => choose(chooseWho(choices, who, one))}
      />
      {whoChosen(choices, one) === 'pick' && <Picks {...props} />}
      <Toggle name={LABELS.name} of={NAMES} chosen={choices.name} onChoose={name => choose({ ...choices, name })} />
      {printed && (
        <p className={css['printed']}>
          <b>{LABELS.alreadyPrinted}</b> {printed}
        </p>
      )}
    </Part>
  );
}

function Picks({ classId, choices, choose, students }: SettingsProps) {
  const { assessmentId, picked } = choices;
  const isAnyPrinted = anyPrinted(students);
  return (
    <div className={css['picks']} role="group" aria-label={LABELS.pickStudents}>
      {students.map(student => {
        const { id, name, stands } = student;
        const canUnmark = assessmentId && (stands === 'printed' || stands === 'changed');
        return (
          <div key={id} className={css['pick']}>
            <label>
              <input
                type="checkbox"
                checked={picked.includes(id)}
                onChange={({ target }) => choose(pickStudent(choices, id, target.checked))}
              />
              <span>
                {name} <small data-stands={stands}>{standWords(student, isAnyPrinted)}</small>
              </span>
            </label>
            {canUnmark && (
              <button type="button" onClick={() => markNotPrinted(classId, assessmentId, id)}>
                {LABELS.markNotPrinted}
              </button>
            )}
          </div>
        );
      })}
    </div>
  );
}
