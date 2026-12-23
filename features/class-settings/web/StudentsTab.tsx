import { useEffect, useRef, useState } from 'react';
import { may } from '../../../data-api/access.ts';
import type { StudentOrder } from '../../../data-api/classStudents.ts';
import { readStudentRows } from '../../../data-api/classStudents.ts';
import { useDoor } from '../../../data-api/useDoor.ts';
import { SearchBox } from '../../../ui/SearchBox.tsx';
import { found, inPlace, studentsNote } from '../model/students.ts';
import { AddStudent } from './AddStudent.tsx';
import css from './StudentsTab.module.css';
import { StudentsTable } from './StudentsTable.tsx';
import type { TabProps } from './TabProps.ts';

const FIND = { label: 'Find a Student', placeholder: 'Find a Student', clearLabel: 'Clear Search' };

/** Whether the table has columns past its edge, and past its right edge now. */
function useSideways(hasTable: boolean) {
  const scroller = useRef<HTMLDivElement>(null);
  const [more, setMore] = useState({ any: false, right: false });
  useEffect(() => {
    const box = scroller.current;
    if (!box) return;
    const measure = () => {
      const [any, right] = [
        box.scrollWidth > box.clientWidth + 1,
        box.scrollLeft + box.clientWidth < box.scrollWidth - 1,
      ];
      setMore(was => (was.any === any && was.right === right ? was : { any, right }));
    };
    const watch = new ResizeObserver(measure);
    watch.observe(box);
    box.addEventListener('scroll', measure, { passive: true });
    return () => {
      watch.disconnect();
      box.removeEventListener('scroll', measure);
    };
  }, [hasTable]);
  return { scroller, more };
}

/** Students: the class list, each student's details typed in place, and adding one. */
export function StudentsTab({ of, today, looking, onLook }: TabProps) {
  const sorted = useDoor(() => readStudentRows(of.id, looking.order));
  const [places, setPlaces] = useState(() => sorted.map(({ id }) => id));
  const [isAdding, setIsAdding] = useState(false);
  const add = useRef<HTMLButtonElement>(null);
  const placed = inPlace(places, sorted);
  if (!placed) setPlaces(sorted.map(({ id }) => id));
  const rows = found(placed ?? sorted, looking.find);
  const { scroller, more } = useSideways(rows.length > 0);
  const note = studentsNote(sorted);
  const canChange = may(of.id, 'manage');
  const sort = (order: StudentOrder) => {
    onLook({ ...looking, order });
    setPlaces([]);
  };
  const close = () => {
    setIsAdding(false);
    add.current?.focus();
  };
  return (
    <div className={css['tab']}>
      <div className={css['bar']}>
        <div className={css['search']}>
          <SearchBox {...FIND} text={looking.find} onType={find => onLook({ ...looking, find })} />
        </div>
        {more.any && <span className={css['note']}>Scroll sideways for more columns.</span>}
        {note && <span className={css['note']}>{note}</span>}
        {/* TEMPORARY until 2027-06-30: Import Roster's own screens take the link's place. */}
        <a className={css['import']} href={today}>
          Import Roster
        </a>
        {canChange && (
          <button ref={add} type="button" className={css['add']} onClick={() => setIsAdding(true)}>
            Add Student
          </button>
        )}
      </div>
      {isAdding && <AddStudent classId={of.id} onClose={close} />}
      {rows.length > 0 && (
        <StudentsTable
          {...{ classId: of.id, rows, scroller, canChange }}
          order={looking.order}
          onSort={sort}
          hasMore={more.right}
        />
      )}
    </div>
  );
}
