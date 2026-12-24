import { useState } from 'react';
import { Icon } from '../../../ui/Icon.tsx';
import { changedOnly, figureOf, openAt } from '../model/card.ts';
import { LABELS } from '../model/labels.ts';
import css from './QuizCard.module.css';
import own from './ByStudent.module.css';
import { PickRows } from './PickRows.tsx';
import { StudentPanel } from './StudentPanel.tsx';
import type { Grading, Place } from './useGrading.ts';

/** A student at a time: everyone down the left, one student's grade and answers beside them. */
export function ByStudent(props: {
  readonly grading: Grading;
  readonly place: Place;
  readonly onlyChanged: boolean;
  readonly onShowAll: () => void;
}) {
  const { grading, place } = props;
  const { quiz, plan } = grading;
  const only = props.onlyChanged ? changedOnly(quiz.students, plan) : null;
  const students = only?.students ?? quiz.students;
  // The first who sent it stays open while theirs is the grade being given.
  const [first] = useState(() => openAt(students, null)?.id ?? null);
  const student = openAt(students, place.student ?? first);
  if (!student) return null;
  return (
    <div className={css['split']}>
      <PickRows
        label={LABELS.students}
        rows={students.map(each => ({ id: each.id, name: each.name, figure: figureOf(each, quiz.scoring) }))}
        open={student.id}
        onOpen={id => grading.go({ view: 'student', student: id })}
      >
        {only && (
          <p className={own['only']}>
            {only.words}
            <button type="button" className={own['link']} onClick={props.onShowAll}>
              <Icon name="opensList" />
              {LABELS.showAll}
            </button>
          </p>
        )}
      </PickRows>
      <StudentPanel
        key={student.id}
        grading={grading}
        students={students}
        student={student}
        question={place.question}
      />
    </div>
  );
}
