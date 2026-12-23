import { useId, useState } from 'react';
import { flushSync } from 'react-dom';
import type { StudentRefusal, StudentRow, StudentSort } from '../../../data-api/classStudents.ts';
import { readPronouns, saveStudentDetail, setDesignation } from '../../../data-api/classStudents.ts';
import type { ClassId } from '../../../data-api/ids.ts';
import type { Column, useSideways } from '../../../ui/WideTable.tsx';
import { WideRow, WideTable } from '../../../ui/WideTable.tsx';
import { LABELS } from '../model/labels.ts';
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
  { head: LABELS.designations, width: 220 },
  { head: LABELS.ell, width: 48 },
];
const PRONOUN_LIST = 'class-settings-pronouns';
/** How long a refused box keeps its red edge, in milliseconds. */
const REFUSED_FOR = 1600;

interface Props {
  readonly classId: ClassId;
  readonly rows: readonly StudentRow[];
  /** What stands in place of rows. */
  readonly says: string;
  readonly order: StudentSort;
  readonly onSort: (order: StudentSort) => void;
  readonly sideways: ReturnType<typeof useSideways>;
  readonly canChange: boolean;
}

/** The class list. Every box saves as it is left. */
export function StudentsTable({ classId, rows, says: words, canChange, ...table }: Props) {
  return (
    <WideTable columns={COLUMNS} isReadOnly={!canChange} {...table}>
      {rows.map(row => (
        <Row key={row.key} classId={classId} row={row} />
      ))}
      {words && <p className={css['none']}>{words}</p>}
      <datalist id={PRONOUN_LIST}>
        {readPronouns().map(pronouns => (
          <option key={pronouns}>{pronouns}</option>
        ))}
      </datalist>
    </WideTable>
  );
}

/** A student. When a change is refused, the row says so until one is saved, and typed words stay in their box. A blank
    first name's words go when its box is next entered. */
function Row({ classId, row }: { readonly classId: ClassId; readonly row: StudentRow }) {
  const [refused, setRefused] = useState<StudentRefusal | null>(null);
  const why = useId();
  const heard = (answer: StudentRefusal | null) => {
    setRefused(answer);
    return answer;
  };
  const give = (code: string, has: boolean) => heard(setDesignation(classId, row.id, code, has));
  return (
    <WideRow>
      {studentBoxes().map(box => (
        <span key={box.id}>
          <Box
            row={row}
            of={box}
            why={why}
            isBlank={refused === 'blank first name' && box.id === 'firstName'}
            onReadIt={() => setRefused(null)}
            save={typed => heard(saveStudentDetail(classId, row.id, box.id, typed))}
          />
        </span>
      ))}
      <DesignationChips row={row} onGive={give} />
      <span className={css['tick']}>
        <input
          type="checkbox"
          aria-label={says(LABELS.englishLearner, row)}
          checked={row.ell}
          onChange={event => give('ELL', event.target.checked)}
          onKeyDown={event => {
            if (event.key !== 'Enter') return;
            event.preventDefault();
            give('ELL', !row.ell);
          }}
        />
      </span>
      {refused && (
        <p id={why} role="alert" className={css['unsaved']}>
          {refused === 'blank first name' ? LABELS.needsFirstName : LABELS.notSaved}
        </p>
      )}
    </WideRow>
  );
}

/** One thing typed about a student. Escape puts back what was saved. A blank first name is refused: the saved one
    returns, with a red edge for a moment. */
function Box(props: {
  readonly row: StudentRow;
  readonly of: StudentBox;
  /** The id of the row's words for why it was refused. */
  readonly why: string;
  readonly isBlank: boolean;
  readonly onReadIt: () => void;
  readonly save: (typed: string) => StudentRefusal | null;
}) {
  const { row, of } = props;
  const [isRefused, setIsRefused] = useState(false);
  const save = (typed: string) => {
    const why = props.save(typed);
    if (why !== 'blank first name') return why ? LABELS.notSaved : undefined;
    setIsRefused(true);
    setTimeout(() => setIsRefused(false), REFUSED_FOR);
    return undefined;
  };
  const { text, problem, onType, onLeave } = useSavedOnLeaving(`class-settings|${row.key}|${of.id}`, row[of.id], save);
  return (
    <input
      type={of.id === 'born' ? 'date' : 'text'}
      className={css['box']}
      aria-invalid={isRefused || !!problem}
      aria-describedby={props.isBlank || problem ? props.why : undefined}
      onFocus={() => props.isBlank && props.onReadIt()}
      list={of.id === 'pronouns' ? PRONOUN_LIST : undefined}
      placeholder={of.id === 'preferred' ? '—' : undefined}
      required={of.id === 'firstName'}
      aria-label={says(of.says, row)}
      value={text}
      onChange={event => onType?.(event.target.value)}
      onBlur={event => onLeave(event.currentTarget)}
      onKeyDown={event => {
        if (event.key !== 'Escape') return;
        flushSync(() => onType?.(row[of.id]));
        event.currentTarget.blur();
      }}
    />
  );
}
