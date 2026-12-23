import { useState } from 'react';
import { flushSync } from 'react-dom';
import type { StudentRow, StudentSort } from '../../../data-api/classStudents.ts';
import { readStudentChoices, saveStudentDetail, setDesignation } from '../../../data-api/classStudents.ts';
import type { ClassId } from '../../../data-api/ids.ts';
import type { Column, useSideways } from '../../../ui/WideTable.tsx';
import { WideRow, WideTable } from '../../../ui/WideTable.tsx';
import type { StudentBox } from '../model/students.ts';
import { says, studentBoxes } from '../model/students.ts';
import { DesignationChips } from './DesignationChips.tsx';
import css from './StudentsTable.module.css';
import { useSavedOnLeaving } from './useSavedOnLeaving.ts';

const WIDTHS = { lastName: 150, firstName: 140, preferred: 110, pronouns: 110, number: 120, born: 125 };
const COLUMNS: readonly Column<StudentSort>[] = [
  ...studentBoxes().map(({ id, head }) => ({
    head,
    width: WIDTHS[id],
    ...((id === 'lastName' || id === 'firstName') && { sorts: id }),
  })),
  { head: 'Designations', width: 220 },
  { head: 'ELL', width: 48 },
];
const PRONOUN_LIST = 'class-settings-pronouns';
/** How long a refused box keeps its red edge, in milliseconds. */
const REFUSED_FOR = 1600;
const NOT_SAVED = 'This wasn’t saved. Reload the page and try again.';

interface Props {
  readonly classId: ClassId;
  readonly rows: readonly StudentRow[];
  /** What is typed in Find a Student. */
  readonly find: string;
  readonly order: StudentSort;
  readonly onSort: (order: StudentSort) => void;
  readonly sideways: ReturnType<typeof useSideways>;
  readonly canChange: boolean;
}

/** The class list. Every box saves as it is left. */
export function StudentsTable({ classId, rows, find, canChange, ...table }: Props) {
  return (
    <WideTable columns={COLUMNS} isReadOnly={!canChange} {...table}>
      {rows.map(row => (
        <WideRow key={row.key}>
          {studentBoxes().map(box => (
            <span key={box.id}>
              <Box classId={classId} row={row} of={box} />
            </span>
          ))}
          <DesignationChips classId={classId} row={row} />
          <Ell classId={classId} row={row} />
        </WideRow>
      ))}
      {!rows.length && (
        <p className={css['none']}>{find ? `No students match “${find}”.` : 'No students in this class yet.'}</p>
      )}
      <datalist id={PRONOUN_LIST}>
        {readStudentChoices().pronouns.map(pronouns => (
          <option key={pronouns}>{pronouns}</option>
        ))}
      </datalist>
    </WideTable>
  );
}

function Ell({ classId, row }: { readonly classId: ClassId; readonly row: StudentRow }) {
  return (
    <span className={css['tick']}>
      <input
        type="checkbox"
        aria-label={says('English language learner', row)}
        checked={row.ell}
        onChange={event => setDesignation(classId, row.id, 'ELL', event.target.checked)}
        onKeyDown={event => {
          if (event.key !== 'Enter') return;
          event.preventDefault();
          setDesignation(classId, row.id, 'ELL', !row.ell);
        }}
      />
    </span>
  );
}

/** One thing typed about a student. Escape puts back what was saved. A blank first name is refused: the saved one
    returns, with a red edge for a moment. Words that could not be saved stay, with the edge. */
function Box({ classId, row, of }: { readonly classId: ClassId; readonly row: StudentRow; readonly of: StudentBox }) {
  const { id } = of;
  const [isRefused, setIsRefused] = useState(false);
  const save = (typed: string) => {
    const why = saveStudentDetail(classId, row.id, id, typed);
    if (why !== 'blank first name') return why ? NOT_SAVED : undefined;
    setIsRefused(true);
    setTimeout(() => setIsRefused(false), REFUSED_FOR);
    return undefined;
  };
  const { text, problem, onType, onLeave } = useSavedOnLeaving(`class-settings|${row.key}|${id}`, row[id], save);
  return (
    <input
      type={id === 'born' ? 'date' : 'text'}
      className={css['box']}
      aria-invalid={isRefused || !!problem}
      title={problem}
      list={id === 'pronouns' ? PRONOUN_LIST : undefined}
      placeholder={id === 'preferred' ? '—' : undefined}
      required={id === 'firstName'}
      aria-label={says(of.says, row)}
      value={text}
      onChange={event => onType?.(event.target.value)}
      onBlur={event => onLeave(event.currentTarget)}
      onKeyDown={event => {
        if (event.key !== 'Escape') return;
        flushSync(() => onType?.(row[id]));
        event.currentTarget.blur();
      }}
    />
  );
}
