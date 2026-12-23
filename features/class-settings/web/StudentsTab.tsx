import { useState } from 'react';
import { may } from '../../../data-api/access.ts';
import { readStudentRows } from '../../../data-api/classStudents.ts';
import { useDoor } from '../../../data-api/useDoor.ts';
import { SearchBox } from '../../../ui/SearchBox.tsx';
import { useSideways } from '../../../ui/WideTable.tsx';
import type { Places } from '../model/students.ts';
import { studentTable } from '../model/students.ts';
import { AddStudents } from './AddStudents.tsx';
import css from './StudentsTab.module.css';
import { StudentsTable } from './StudentsTable.tsx';
import type { Looking, TabProps } from './TabProps.ts';

const FIND = { label: 'Find a Student', placeholder: 'Find a Student', clearLabel: 'Clear Search' };

/** Students: the class list, with each student's details typed in place. */
export function StudentsTab({ of, today, looking, onLook }: TabProps) {
  const students = useDoor(() => readStudentRows(of.id, looking.order));
  const [places, setPlaces] = useState<Places | null>(null);
  const table = studentTable(students, looking.find, places);
  if (table.places !== places) setPlaces(table.places);
  const sideways = useSideways();
  const canChange = may(of.id, 'manage');
  const look = (to: Partial<Looking>) => {
    onLook({ ...looking, ...to });
    setPlaces(null);
  };
  if (!students.length) return <AddStudents today={canChange ? today : null} />;
  return (
    <div className={css['tab']}>
      <div className={css['bar']}>
        <div className={css['search']}>
          <SearchBox {...FIND} text={looking.find} onType={find => look({ find })} />
        </div>
        {sideways.more.any && <span className={css['note']}>Scroll sideways for more columns.</span>}
        {table.note && <span className={css['note']}>{table.note}</span>}
        {/* TEMPORARY until 2027-06-30: Import Roster's screens and Add Student's form take the links' places. */}
        {canChange && (
          <>
            <a className={css['import']} href={today}>
              Import Roster
            </a>
            <a className={css['add']} href={today}>
              Add Student
            </a>
          </>
        )}
      </div>
      <StudentsTable
        {...{ classId: of.id, rows: table.rows, sideways, canChange }}
        find={looking.find.trim()}
        order={looking.order}
        onSort={order => look({ order })}
      />
    </div>
  );
}
