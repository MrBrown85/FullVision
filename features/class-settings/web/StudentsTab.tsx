import { useState } from 'react';
import type { StudentRow } from '../../../data-api/classStudents.ts';
import { reenrol, withdraw } from '../../../data-api/enrolment.ts';
import { useDoor } from '../../../data-api/useDoor.ts';
import { SearchBox } from '../../../ui/SearchBox.tsx';
import { useSideways } from '../../../ui/WideTable.tsx';
import { LABELS } from '../model/labels.ts';
import type { Places } from '../model/students.ts';
import { readStudentTab } from '../model/students.ts';
import { askWithdraw, withdrawnSays } from '../model/withdrawn.ts';
import { AddButtons, AddStudents } from './AddStudents.tsx';
import { NotRead } from './NotRead.tsx';
import css from './StudentsTab.module.css';
import { StudentsTable } from './StudentsTable.tsx';
import type { Looking, TabProps } from './TabProps.ts';
import { WithdrawnList } from './WithdrawnList.tsx';

const NOWHERE: Places = { all: [], shown: [] };

/** Students: the class list, with each student's details typed in place. */
export function StudentsTab({ of, today, looking, onLook, ask, say, onOpenStudent }: TabProps) {
  const [places, setPlaces] = useState<Places>(NOWHERE);
  const tab = useDoor(() => readStudentTab(of.id, looking.order, places.all, places.shown, looking.find));
  if (tab.places !== places) setPlaces(tab.places);
  const sideways = useSideways();
  const look = (to: Partial<Looking>) => {
    onLook({ ...looking, ...to });
    setPlaces(NOWHERE);
  };
  const withdrawOne = async ({ id, fullName }: StudentRow) => {
    const { title, words, yes } = askWithdraw(fullName);
    if (!(await ask({ title, message: words.join('\n'), yes })) || !withdraw(of.id, id)) return;
    say(withdrawnSays(fullName), () => reenrol(of.id, id));
  };
  if (tab.shows === 'not loaded') return <NotRead classId={of.id} problem="failed" />;
  if (tab.shows === 'add students') {
    return (
      <>
        <AddStudents today={today} classId={of.id} />
        <WithdrawnList classId={of.id} today={today} />
      </>
    );
  }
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
        {tab.canChange && <AddButtons today={today} classId={of.id} />}
      </div>
      <StudentsTable
        {...{ classId: of.id, rows: tab.rows, says: tab.says, canChange: tab.canChange, sideways }}
        order={looking.order}
        onSort={order => look({ order })}
        onOpen={row => onOpenStudent(row.id)}
        onWithdraw={row => void withdrawOne(row).catch(reportError)}
      />
      <WithdrawnList classId={of.id} today={today} />
    </div>
  );
}
