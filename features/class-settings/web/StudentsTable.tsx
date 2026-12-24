import { useId, useState } from 'react';
import { flushSync } from 'react-dom';
import type { StudentRefusal, StudentRow, StudentSort } from '../../../data-api/classStudents.ts';
import { readPronouns, saveStudentDetail, setDesignation } from '../../../data-api/classStudents.ts';
import type { ClassId } from '../../../data-api/ids.ts';
import { ActionMenu } from '../../../ui/ActionMenu.tsx';
import { Icon } from '../../../ui/Icon.tsx';
import type { Column, useSideways } from '../../../ui/WideTable.tsx';
import { WideRow, WideTable } from '../../../ui/WideTable.tsx';
import { IMPORT_LABELS } from '../model/importLabels.ts';
import { LABELS } from '../model/labels.ts';
import type { Refused, StudentBox, StudentChange } from '../model/students.ts';
import { refusalSays, refusalsAfter, refusalsLeft, says, studentBoxes } from '../model/students.ts';
import { DesignationChips } from './DesignationChips.tsx';
import css from './StudentsTable.module.css';
import { useSavedOnLeaving } from './useSavedOnLeaving.ts';

const WIDTHS = { lastName: 150, firstName: 140, preferred: 100, pronouns: 110, number: 120, born: 125 };
const COLUMNS: readonly Column<StudentSort>[] = [
  ...studentBoxes().map(({ id, head }) => ({
    head,
    width: WIDTHS[id],
    ...((id === 'lastName' || id === 'firstName') && { sorts: id }),
  })),
  { head: LABELS.designations, width: 176 },
  { head: LABELS.ell, width: 48 },
  { head: '', width: 44 },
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
  /** Just added by an import. */
  readonly isNew: (row: StudentRow) => boolean;
  /** Open Student Page, and Withdraw. */
  readonly onOpen: (row: StudentRow) => void;
  readonly onWithdraw: (row: StudentRow) => void;
}

/** The class list. Every box saves as it is left. */
export function StudentsTable({ classId, rows, says: words, canChange, isNew, onOpen, onWithdraw, ...table }: Props) {
  return (
    <WideTable columns={COLUMNS} isReadOnly={!canChange} {...table}>
      {rows.map(row => (
        <Row key={row.key} {...{ classId, row, onOpen, onWithdraw }} isNew={isNew(row)} />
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

function EllTick(props: { readonly row: StudentRow; readonly onGive: (code: string, has: boolean) => void }) {
  const { row, onGive } = props;
  return (
    <span className={css['tick']}>
      <input
        type="checkbox"
        aria-label={says(LABELS.englishLearner, row)}
        checked={row.ell}
        onChange={event => onGive('ELL', event.target.checked)}
        onKeyDown={event => {
          if (event.key !== 'Enter') return;
          event.preventDefault();
          onGive('ELL', !row.ell);
        }}
      />
    </span>
  );
}

type Acts = Pick<Props, 'onOpen' | 'onWithdraw'>;

const More = ({ row, onOpen, onWithdraw }: Acts & { readonly row: StudentRow }) => (
  <ActionMenu
    label={`${LABELS.moreFor} ${row.fullName}`}
    actions={[
      { name: LABELS.openStudentPage, onChoose: () => onOpen(row) },
      { name: LABELS.withdraw, onChoose: () => onWithdraw(row) },
    ]}
  >
    <Icon name="more" />
  </ActionMenu>
);

interface RowProps {
  readonly classId: ClassId;
  readonly row: StudentRow;
  readonly isNew: boolean;
}

/** A student. When a change is refused, the row says so until it is saved or taken back, and typed words stay in their
    box. A blank first name's words go when its box is next entered. */
function Row({ classId, row, isNew, ...acts }: Acts & RowProps) {
  const [refusals, setRefusals] = useState<readonly Refused[]>([]);
  const why = useId();
  const refused = refusalsLeft(refusals, row);
  if (refused !== refusals) setRefusals(refused);
  const heard = (what: StudentChange, reason: StudentRefusal | null) => {
    setRefusals(now => refusalsAfter(now, row, what, reason));
    return reason;
  };
  const give = (code: string, has: boolean) => heard('given', setDesignation(classId, row.id, code, has));
  const words = refusalSays(refused.map(({ reason }) => reason));
  return (
    <WideRow>
      {studentBoxes().map(box => (
        <span key={box.id} className={isNew && box.id === 'lastName' ? css['new'] : undefined}>
          {isNew && box.id === 'lastName' && <span className={css['tag']}>{IMPORT_LABELS.isNew}</span>}
          <Box
            row={row}
            of={box}
            why={why}
            isBlank={refused.some(({ what, reason }) => what === box.id && reason === 'blank first name')}
            onSettled={() => heard(box.id, null)}
            save={typed => heard(box.id, saveStudentDetail(classId, row.id, box.id, typed))}
          />
        </span>
      ))}
      <DesignationChips row={row} onGive={give} />
      <EllTick row={row} onGive={give} />
      <More row={row} {...acts} />
      {words && (
        <p id={why} role="alert" className={css['unsaved']}>
          {words}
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
  /** Nothing in the box is left to save, or its words were read. */
  readonly onSettled: () => void;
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
  const type = (typed: string) => {
    onType?.(typed);
    if (typed === row[of.id]) props.onSettled();
  };
  return (
    <input
      type={of.id === 'born' ? 'date' : 'text'}
      className={css['box']}
      aria-invalid={isRefused || !!problem}
      aria-describedby={props.isBlank || problem ? props.why : undefined}
      onFocus={() => props.isBlank && props.onSettled()}
      list={of.id === 'pronouns' ? PRONOUN_LIST : undefined}
      placeholder={of.id === 'preferred' ? '—' : undefined}
      required={of.id === 'firstName'}
      aria-label={says(of.says, row)}
      value={text}
      onChange={event => type(event.target.value)}
      onBlur={event => onLeave(event.currentTarget)}
      onKeyDown={event => {
        if (event.key !== 'Escape') return;
        flushSync(() => type(row[of.id]));
        event.currentTarget.blur();
      }}
    />
  );
}
