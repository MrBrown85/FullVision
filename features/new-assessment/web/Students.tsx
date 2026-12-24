import { useId, useState } from 'react';
import { readStudents } from '../../../data-api/students.ts';
import { useDoor } from '../../../data-api/useDoor.ts';
import { Segments } from '../../../ui/Segments.tsx';
import { LABELS } from '../model/labels.ts';
import { chosenWords, WAYS } from '../model/together.ts';
import { ChooseStudents } from './ChooseStudents.tsx';
import { OwnGroups } from './OwnGroups.tsx';
import css from './Students.module.css';
import { Teams } from './Teams.tsx';
import type { Form } from './useNewAssessment.tsx';

/** Who it is for, and whether they do it alone, in pairs or in groups. */
export function Students({ form }: { readonly form: Form }) {
  const { together } = form.draft;
  const students = useDoor(() => readStudents(form.classId, 'lastName'));
  const [isChoosing, setIsChoosing] = useState(false);
  const id = useId();
  const words = chosenWords(students, together);
  const problem = form.problemAt('students');
  return (
    <div className={css['students']} role="group" aria-labelledby={id}>
      <span id={id} className={css['label']}>
        {LABELS.students}
      </span>
      <div className={css['controls']} data-wrong={!!problem || undefined}>
        <button
          type="button"
          className={css['choose']}
          aria-expanded={isChoosing}
          onClick={() => setIsChoosing(!isChoosing)}
        >
          {words.button} <span aria-hidden="true">▾</span>
        </button>
        <Segments
          label={LABELS.howTogether}
          kind="toggles"
          segments={WAYS}
          chosen={together.way}
          onChoose={way => form.change(now => ({ together: { ...now.together, way } }))}
        />
      </div>
      <p role="status" className={css[problem ? 'problem' : 'names']}>
        {problem ?? (!isChoosing && words.names)}
      </p>
      {isChoosing && (
        <ChooseStudents form={form} students={students} count={words.count} onDone={() => setIsChoosing(false)} />
      )}
      <OwnGroups form={form} />
      {!isChoosing && together.way !== 'individual' && <Teams key={together.way} form={form} students={students} />}
    </div>
  );
}
