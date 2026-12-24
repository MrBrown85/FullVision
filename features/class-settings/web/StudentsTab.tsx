import { useState } from 'react';
import { useDoor } from '../../../data-api/useDoor.ts';
import { SearchBox } from '../../../ui/SearchBox.tsx';
import { useSideways } from '../../../ui/WideTable.tsx';
import { LABELS } from '../model/labels.ts';
import type { Places } from '../model/students.ts';
import { readStudentTab } from '../model/students.ts';
import { AddButtons, AddStudents } from './AddStudents.tsx';
import { NotRead } from './NotRead.tsx';
import css from './StudentsTab.module.css';
import { StudentsTable } from './StudentsTable.tsx';
import type { Looking, TabProps } from './TabProps.ts';

const NOWHERE: Places = { all: [], shown: [] };

/** Students: the class list, with each student's details typed in place. */
export function StudentsTab({ of, today, looking, onLook }: TabProps) {
  const [places, setPlaces] = useState<Places>(NOWHERE);
  const tab = useDoor(() => readStudentTab(of.id, looking.order, places.all, places.shown, looking.find));
  if (tab.places !== places) setPlaces(tab.places);
  const sideways = useSideways();
  const look = (to: Partial<Looking>) => {
    onLook({ ...looking, ...to });
    setPlaces(NOWHERE);
  };
  if (tab.shows === 'not loaded') return <NotRead classId={of.id} problem="failed" />;
  if (tab.shows === 'add students') return <AddStudents today={today} />;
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
        {tab.note && <span className={css['note']}>{tab.note}</span>}
        {tab.canChange && <AddButtons today={today} />}
      </div>
      <StudentsTable
        {...{ classId: of.id, rows: tab.rows, says: tab.says, canChange: tab.canChange, sideways }}
        order={looking.order}
        onSort={order => look({ order })}
      />
    </div>
  );
}
