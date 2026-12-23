import type { KeyboardEvent, RefObject } from 'react';
import { useState } from 'react';
import { flushSync } from 'react-dom';
import type { StudentOrder, StudentRow } from '../../../data-api/classStudents.ts';
import { PRONOUNS, saveStudentDetail, setDesignation } from '../../../data-api/classStudents.ts';
import type { ClassId } from '../../../data-api/ids.ts';
import { BOXES, says } from '../model/students.ts';
import { DesignationChips } from './DesignationChips.tsx';
import css from './StudentsTable.module.css';
import { useSavedOnLeaving } from './useSavedOnLeaving.ts';

const PRONOUN_LIST = 'class-settings-pronouns';
/** How long a refused box keeps its red edge, in milliseconds. */
const REFUSED_FOR = 1600;

interface Props {
  readonly classId: ClassId;
  readonly rows: readonly StudentRow[];
  readonly order: StudentOrder;
  readonly onSort: (order: StudentOrder) => void;
  readonly scroller: RefObject<HTMLDivElement | null>;
  /** There are columns past the right edge. */
  readonly hasMore: boolean;
  readonly canChange: boolean;
}

/** The class list. Every box saves as it is left. The two names stay put as it scrolls sideways. */
export function StudentsTable({ classId, rows, order, onSort, scroller, hasMore, canChange }: Props) {
  return (
    <div className={css['table']} data-more={hasMore || undefined}>
      <div ref={scroller} className={css['scroll']}>
        <div className={css['head']}>
          {BOXES.map(({ id, head }) =>
            id === 'lastName' || id === 'firstName' ? (
              <span key={id} className={css['stuck']}>
                <button type="button" className={css['sort']} aria-pressed={order === id} onClick={() => onSort(id)}>
                  {head}
                  {order === id && <span aria-hidden="true"> ↑</span>}
                </button>
              </span>
            ) : (
              <span key={id}>{head}</span>
            ),
          )}
          <span>Designations</span>
          <span>ELL</span>
        </div>
        <fieldset className={css['rows']} disabled={!canChange}>
          {rows.map(row => (
            <Row key={row.id} classId={classId} row={row} />
          ))}
        </fieldset>
        <datalist id={PRONOUN_LIST}>
          {PRONOUNS.map(pronouns => (
            <option key={pronouns}>{pronouns}</option>
          ))}
        </datalist>
      </div>
    </div>
  );
}

/** Enter or ↓ goes to the same box of the next student shown, ↑ to the one before. A date box keeps its arrows. */
function moveAlong(event: KeyboardEvent<HTMLInputElement>): void {
  const { key, currentTarget: box } = event;
  const by = key === 'Enter' || key === 'ArrowDown' ? 1 : Number(key === 'ArrowUp') * -1;
  const isHeld = event.shiftKey || event.altKey || event.metaKey || event.ctrlKey || event.nativeEvent.isComposing;
  if (!by || isHeld || (box.type === 'date' && key !== 'Enter')) return;
  const row = box.closest(`.${css['row']}`);
  const beside = by > 0 ? row?.nextElementSibling : row?.previousElementSibling;
  const next = beside?.querySelector<HTMLInputElement>(`[data-box="${box.dataset['box']}"]`);
  if (!next) return;
  event.preventDefault();
  next.focus();
  next.select();
}

function Row({ classId, row }: { readonly classId: ClassId; readonly row: StudentRow }) {
  return (
    <div className={css['row']}>
      {BOXES.map(({ id, says: what }) => {
        const box = <Box key={id} classId={classId} row={row} detail={id} label={says(what, row)} />;
        return id === 'lastName' || id === 'firstName' ? (
          <span key={id} className={css['stuck']}>
            {box}
          </span>
        ) : (
          box
        );
      })}
      <DesignationChips classId={classId} row={row} />
      <input
        type="checkbox"
        className={css['tick']}
        data-box="ell"
        aria-label={says('English language learner', row)}
        checked={row.ell}
        onChange={event => setDesignation(classId, row.id, 'ELL', event.target.checked)}
        onKeyDown={event => {
          if (event.key !== 'Enter') return moveAlong(event);
          event.preventDefault();
          setDesignation(classId, row.id, 'ELL', !row.ell);
        }}
      />
    </div>
  );
}

/** One thing typed about a student. Escape puts back what was saved. A blank first name is refused: the saved one
    returns, with a red edge for a moment. */
function Box(props: {
  readonly classId: ClassId;
  readonly row: StudentRow;
  readonly detail: (typeof BOXES)[number]['id'];
  readonly label: string;
}) {
  const { classId, row, detail } = props;
  const [isRefused, setIsRefused] = useState(false);
  const save = (typed: string) => {
    if (!saveStudentDetail(classId, row.id, detail, typed)) return undefined;
    setIsRefused(true);
    setTimeout(() => setIsRefused(false), REFUSED_FOR);
    return undefined;
  };
  const { text, onType, onLeave } = useSavedOnLeaving(`class-settings|${row.id}|${detail}`, row[detail], save);
  return (
    <input
      type={detail === 'born' ? 'date' : 'text'}
      className={css['box']}
      data-box={detail}
      data-refused={isRefused || undefined}
      list={detail === 'pronouns' ? PRONOUN_LIST : undefined}
      placeholder={detail === 'preferred' ? '—' : undefined}
      required={detail === 'firstName'}
      aria-label={props.label}
      value={text}
      onChange={event => onType?.(event.target.value)}
      onBlur={event => onLeave(event.currentTarget)}
      onKeyDown={event => {
        if (event.key !== 'Escape') return moveAlong(event);
        flushSync(() => onType?.(row[detail]));
        event.currentTarget.blur();
      }}
    />
  );
}
