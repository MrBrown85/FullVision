import { useState } from 'react';
import { may } from '../../../data-api/access.ts';
import { readClassState } from '../../../data-api/classes.ts';
import { readStudentRows } from '../../../data-api/classStudents.ts';
import { useDoor } from '../../../data-api/useDoor.ts';
import { SearchBox } from '../../../ui/SearchBox.tsx';
import { useSideways } from '../../../ui/WideTable.tsx';
import { LABELS } from '../model/labels.ts';
import type { Places } from '../model/students.ts';
import { studentTable } from '../model/students.ts';
import { AddButtons, AddStudents } from './AddStudents.tsx';
import { isNotLoaded } from '../model/words.ts';
import { NotRead } from './NotRead.tsx';
import css from './StudentsTab.module.css';
import { StudentsTable } from './StudentsTable.tsx';
import type { Looking, TabProps } from './TabProps.ts';

/** Students: the class list, with each student's details typed in place. */
export function StudentsTab({ of, today, looking, onLook }: TabProps) {
  const students = useDoor(() => readStudentRows(of.id, looking.order));
  const state = useDoor(() => readClassState(of.id));
  const [places, setPlaces] = useState<Places | null>(null);
  const table = studentTable(students, looking.find, places, state);
  if (table.places !== places) setPlaces(table.places);
  const sideways = useSideways();
  const canChange = may(of.id, 'manage');
  const look = (to: Partial<Looking>) => {
    onLook({ ...looking, ...to });
    setPlaces(null);
  };
  if (isNotLoaded(of, state)) return <NotRead classId={of.id} problem="failed" />;
  if (table.isEmpty && canChange) return <AddStudents today={today} />;
  return (
    <div className={css['tab']}>
      <div className={css['bar']}>
        <div className={css['search']}>
          <SearchBox
            label={LABELS.findStudent}
            placeholder={LABELS.findStudent}
            clearLabel={LABELS.clearSearch}
            text={looking.find}
            onType={find => look({ find })}
          />
        </div>
        {sideways.more.any && <span className={css['note']}>{LABELS.scrollSideways}</span>}
        {table.note && <span className={css['note']}>{table.note}</span>}
        {canChange && <AddButtons today={today} />}
      </div>
      <StudentsTable
        {...{ classId: of.id, rows: table.rows, says: table.says, sideways, canChange }}
        order={looking.order}
        onSort={order => look({ order })}
      />
    </div>
  );
}
