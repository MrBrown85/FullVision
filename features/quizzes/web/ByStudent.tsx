import { useState } from 'react';
import type { OnlyStudents } from '../model/card.ts';
import { figureOf, openAt } from '../model/card.ts';
import { LABELS } from '../model/labels.ts';
import css from './QuizCard.module.css';
import { Only } from './Only.tsx';
import { PickRows } from './PickRows.tsx';
import { StudentPanel } from './StudentPanel.tsx';
import type { Grading, Place } from './useGrading.ts';

/** A student at a time: everyone down the left, one student's grade and answers beside them. */
export function ByStudent(props: {
  readonly grading: Grading;
  readonly place: Place;
  /** Null for the whole class. */
  readonly only: OnlyStudents | null;
  readonly onShowAll: () => void;
}) {
  const { grading, place, only } = props;
  const { quiz } = grading;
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
        {only && <Only words={only.words} onShowAll={props.onShowAll} />}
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
