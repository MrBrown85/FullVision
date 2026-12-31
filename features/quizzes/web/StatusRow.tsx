import type { MouseEvent } from 'react';
import { isDoublePress } from '../../../data-api/gradePresses.ts';
import type { Status } from '../../../data-api/marks.ts';
import { changeLaterDay, classToday, giveLaterDay, giveQuizStatus } from '../../../data-api/quizGrading.ts';
import type { QuizStudent } from '../../../data-api/quizzes.ts';
import { Segments } from '../../../ui/Segments.tsx';
import { isRepeatPress } from '../../../ui/isRepeatPress.ts';
import { statusesFor } from '../model/card.ts';
import { LABELS } from '../model/labels.ts';
import css from './StatusRow.module.css';
import type { Grading } from './useGrading.ts';

/** Missing, Excused and Writes Later for a student who hasn't sent it, Excused and Late for one who has. */
export function StatusRow({ grading, student }: { readonly grading: Grading; readonly student: QuizStudent }) {
  const { classId, assessmentId, quiz, act } = grading;
  const cell = { classId, assessmentId, studentId: student.id };
  const isLater = Boolean(student.writesLater) && !student.isSetAside;
  const chosen = isLater ? 'later' : (student.status ?? 'none');
  const choose = (id: Status | 'later' | 'none', press: MouseEvent) => {
    if (isRepeatPress(press) || id === 'none' || (id !== 'later' && isDoublePress(cell, id))) return;
    const work = () =>
      id === 'later' ? giveLaterDay(cell, !isLater) : giveQuizStatus(cell, id === chosen ? null : id);
    act(work).catch(reportError);
  };
  return (
    <div className={css['row']}>
      <Segments
        label={LABELS.status}
        kind="toggles"
        segments={statusesFor(student, quiz)}
        chosen={chosen}
        onChoose={choose}
      />
      {isLater && (
        <label className={css['day']}>
          {LABELS.on}
          <input
            type="date"
            aria-label={`Day ${student.first} writes it`}
            min={classToday(classId)}
            // An emptied box, or a day before today, shows the old day again.
            key={student.laterDay}
            defaultValue={student.laterDay}
            onBlur={event => {
              changeLaterDay(cell, event.target.value);
              event.target.value = student.laterDay;
            }}
            onChange={event => changeLaterDay(cell, event.target.value)}
          />
        </label>
      )}
    </div>
  );
}
