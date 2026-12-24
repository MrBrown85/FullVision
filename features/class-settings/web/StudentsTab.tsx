import { useState } from 'react';
import type { StudentRow } from '../../../data-api/classStudents.ts';
import { reenrol, withdraw } from '../../../data-api/enrolment.ts';
import type { StudentId } from '../../../data-api/ids.ts';
import { studentIdNow } from '../../../data-api/ids.ts';
import { useDoor } from '../../../data-api/useDoor.ts';
import { SearchBox } from '../../../ui/SearchBox.tsx';
import { useSideways } from '../../../ui/WideTable.tsx';
import { LABELS } from '../model/labels.ts';
import type { Places } from '../model/students.ts';
import { readStudentTab } from '../model/students.ts';
import { askWithdraw, withdrawnSays } from '../model/withdrawn.ts';
import { AddButtons, AddStudents } from './AddStudents.tsx';
import { ImportDone } from './ImportDone.tsx';
import { NotRead } from './NotRead.tsx';
import css from './StudentsTab.module.css';
import { StudentsTable } from './StudentsTable.tsx';
import type { Looking, TabProps } from './TabProps.ts';
import type { Imported } from './useImport.ts';
import { WithdrawnList } from './WithdrawnList.tsx';

const NOWHERE: Places = { all: [], shown: [] };

async function withdrawOne({ of, ask, say }: TabProps, { id, fullName }: StudentRow): Promise<void> {
  const { title, words, yes } = askWithdraw(fullName);
  if (!(await ask({ title, message: words.join('\n'), yes })) || !withdraw(of.id, id)) return;
  say(withdrawnSays(fullName), () => reenrol(of.id, id));
}

/** Students: the class list, with each student's details typed in place. */
export function StudentsTab(props: TabProps) {
  const { of, today, looking, onLook, onOpenStudent } = props;
  const after = useAfterImport(props);
  const [places, setPlaces] = useState<Places>(NOWHERE);
  const tab = useDoor(() => readStudentTab(of.id, looking.order, places.all, places.shown, looking.find));
  if (tab.places !== places) setPlaces(tab.places);
  const sideways = useSideways();
  const look = (to: Partial<Looking>) => {
    onLook({ ...looking, ...to });
    setPlaces(NOWHERE);
  };
  if (tab.shows === 'not loaded') return <NotRead classId={of.id} problem="failed" />;
  if (tab.shows === 'add students') {
    return (
      <>
        {after.panel}
        <AddStudents today={today} classId={of.id} onDone={after.done} />
        <WithdrawnList classId={of.id} today={today} />
      </>
    );
  }
  return (
    <div className={css['tab']}>
      <Bar
        {...{ of, today, looking, tab }}
        hasMore={sideways.more.any}
        onFind={find => look({ find })}
        onDone={after.done}
      />
      {after.panel}
      <StudentsTable
        {...{
          classId: of.id,
          rows: after.only(tab.rows),
          isNew: after.isNew,
          says: tab.says,
          canChange: tab.canChange,
          sideways,
        }}
        order={looking.order}
        onSort={order => look({ order })}
        onOpen={row => onOpenStudent(row.id)}
        onWithdraw={row => void withdrawOne(props, row).catch(reportError)}
      />
      <WithdrawnList classId={of.id} today={today} />
    </div>
  );
}

interface BarProps extends Pick<TabProps, 'of' | 'today' | 'looking'> {
  readonly tab: ReturnType<typeof readStudentTab>;
  /** The table has columns past its edge. */
  readonly hasMore: boolean;
  readonly onFind: (find: string) => void;
  readonly onDone: (imported: Imported) => void;
}

const Bar = ({ of, today, looking, tab, hasMore, onFind, onDone }: BarProps) => (
  <div className={css['bar']}>
    <div className={css['search']}>
      <SearchBox
        label={LABELS.findStudent}
        placeholder={LABELS.findStudent}
        clearLabel={LABELS.clearSearch}
        text={looking.find}
        onType={onFind}
      />
    </div>
    {hasMore && <span className={css['note']}>{LABELS.scrollSideways}</span>}
    {tab.note && <span className={css['note']}>{tab.note}</span>}
    {tab.canChange && <AddButtons today={today} classId={of.id} onDone={onDone} />}
  </div>
);

/** The panel after an import, those it says have a blank, and the rows it added, marked until the teacher leaves. */
function useAfterImport({ of, onTab }: TabProps) {
  const [imported, setImported] = useState<Imported | null>(null);
  const [onlyIds, setOnlyIds] = useState<readonly StudentId[] | null>(null);
  const [isUndone, setIsUndone] = useState(false);
  const isIn = (ids: readonly StudentId[], row: StudentRow) => ids.some(id => studentIdNow(id) === row.id);
  const start = (to: Imported | null) => {
    setImported(to);
    setOnlyIds(null);
    setIsUndone(false);
  };
  return {
    done: start,
    only: (rows: readonly StudentRow[]) => (onlyIds ? rows.filter(row => isIn(onlyIds, row)) : rows),
    isNew: (row: StudentRow) =>
      imported !== null &&
      !isUndone &&
      isIn(
        imported.added.map(({ id }) => id),
        row,
      ),
    panel: imported && (
      <ImportDone
        {...{ of, imported, onTab }}
        isOnly={onlyIds !== null}
        onOnly={setOnlyIds}
        onUndone={() => {
          setIsUndone(true);
          setOnlyIds(null);
        }}
        onClose={() => start(null)}
      />
    ),
  };
}
