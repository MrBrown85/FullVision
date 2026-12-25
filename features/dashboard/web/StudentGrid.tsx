import { useMemo } from 'react';
import { readStudents } from '../../../data-api/students.ts';
import { useDoor } from '../../../data-api/useDoor.ts';
import type { GridCell, GridRow, GridHeading, StudentsGrid } from '../model/grid.ts';
import { readStudentsGrid } from '../model/grid.ts';
import { LABELS } from '../model/labels.ts';
import { pressHeading } from '../model/order.ts';
import { NoMatches } from './NoMatches.tsx';
import css from './StudentGrid.module.css';
import type { StudentsProps } from './Students.tsx';
import { useCalmRest } from './useWhenFree.ts';

/** Read again a moment after the scores stop changing, and at once for a flag. */
function useGrid({ classId, picks }: StudentsProps) {
  'use no memo';
  const { search, show, sort } = picks;
  const rest = useCalmRest();
  const students = useDoor(() => readStudents(classId, 'lastName'));
  // oxlint-disable-next-line react-hooks/exhaustive-deps -- `rest` and `students` say when to read again
  return useMemo(() => readStudentsGrid(classId, search, show, sort), [rest, students, classId, search, show, sort]);
}

export function StudentGrid(props: StudentsProps) {
  const { picks, pick, studentPage } = props;
  const { headings, rows, averages, key } = useGrid(props);
  if (!rows.length) return <NoMatches />;
  return (
    <>
      <div className={css['box']}>
        <table className={css['table']}>
          <thead>
            <tr>
              {headings.map(heading => (
                <Title
                  key={heading.id}
                  heading={heading}
                  onSort={() => pick({ sort: pressHeading(picks.sort, heading.id) })}
                />
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map(row => (
              <Row key={row.id} row={row} headings={headings} page={studentPage(row.id)} />
            ))}
          </tbody>
          <tfoot>
            <tr>
              <th scope="row">{LABELS.classAverageShort}</th>
              {averages.map((average, i) => (
                <td key={headings[i + 1]?.id}>{average}</td>
              ))}
              <td aria-label={LABELS.lastObserved} />
            </tr>
          </tfoot>
        </table>
      </div>
      {key.length > 0 && <Key of={key} />}
    </>
  );
}

function Row(props: { readonly row: GridRow; readonly headings: readonly GridHeading[]; readonly page: string }) {
  const { row, headings, page } = props;
  return (
    <tr data-flagged={row.flagged || undefined}>
      <th scope="row">
        <a href={page}>{row.name}</a>
      </th>
      {row.cells.map((cell, i) => (
        <Cell key={headings[i + 1]?.id} cell={cell} />
      ))}
      <td className={css['observed']} data-old={row.isLongAgo || undefined}>
        {row.observed}
      </td>
    </tr>
  );
}

/** What the shapes say. */
const Key = ({ of }: { readonly of: StudentsGrid['key'] }) => (
  <div className={css['key']}>
    {of.map(({ shape, name }) => (
      <span key={name}>
        <span aria-hidden="true">{shape}</span> {name}
      </span>
    ))}
  </div>
);

function Title({ heading, onSort }: { readonly heading: GridHeading; readonly onSort: () => void }) {
  const { id, name, tip, sorted, bars, spokenBars } = heading;
  return (
    <th scope="col" title={tip || undefined} aria-sort={sorted === 'none' ? undefined : sorted} data-column={id}>
      {bars.length > 0 && (
        <span className={css['bars']} role="img" aria-label={spokenBars}>
          {bars.map(({ level, count, height }) => (
            <span key={level} className={css['bar']}>
              <span>{count}</span>
              <span className={css['fill']} data-level={level} style={{ height: `calc(2px + ${height * 0.28}px)` }} />
            </span>
          ))}
        </span>
      )}
      <button type="button" className={css['sort']} onClick={onSort}>
        {name}
        {sorted !== 'none' && <span aria-hidden="true">{sorted === 'ascending' ? '↑' : '↓'}</span>}
      </button>
    </th>
  );
}

const Cell = ({ cell }: { readonly cell: GridCell }) => (
  <td>
    <span className={css['value']} data-level={cell.level} title={cell.tip || undefined}>
      {cell.shape && <span aria-hidden="true">{cell.shape} </span>}
      {cell.text}
    </span>
  </td>
);
