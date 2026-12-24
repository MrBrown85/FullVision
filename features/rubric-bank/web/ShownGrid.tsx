import { LevelBar } from '../../../ui/LevelBar.tsx';
import { LABELS } from '../model/labels.ts';
import type { ShownRow, ShownRubric, Spread } from '../model/shown.ts';
import css from './ShownGrid.module.css';

/** The whole rubric: each row with its competencies and weight, and what every level says. */
export const ShownGrid = ({ shown }: { readonly shown: ShownRubric }) => (
  <table className={css['grid']}>
    <thead>
      <tr>
        <th scope="col" className={css['corner']}>
          {LABELS.criterion}
        </th>
        {shown.heads.map(({ key, name, tone, value }) => (
          <th key={key} scope="col" className={css['level']} data-tone={tone}>
            {name}
            {value && <span>{value}</span>}
          </th>
        ))}
      </tr>
    </thead>
    <tbody>
      {shown.rows.map(row => (
        <RowOf key={row.id} row={row} />
      ))}
    </tbody>
  </table>
);

const RowOf = ({ row }: { readonly row: ShownRow }) => (
  <tr>
    <th scope="row">
      {row.spread && <Pie spread={row.spread} />}
      <b>{row.name}</b>
      {row.tags.map(({ id, name, isMissing }) => (
        <span key={id} className={css['tag']} data-missing={isMissing || undefined} title={name}>
          {name}
        </span>
      ))}
      <small>Weight {row.weight}</small>
    </th>
    {row.cells.map(({ key, words, boxes, value }) => (
      <td key={key}>
        {words}
        {boxes.length > 0 && (
          <ul>
            {boxes.map((label, at) => (
              <li key={at}>{label}</li>
            ))}
          </ul>
        )}
        {value && <small>{value}</small>}
      </td>
    ))}
  </tr>
);

/** How many of the class's scores are at each level. The counts are its name, and show on hover. */
function Pie({ spread: { counts, words } }: { readonly spread: Spread }) {
  const total = counts.reduce((sum, { count }) => sum + count, 0);
  const slices = counts
    .filter(({ count }) => count)
    .reduce<{ readonly at: number; readonly stops: readonly string[] }>(
      ({ at, stops }, { level, count }) => {
        const to = at + (count / total) * 100;
        return { at: to, stops: [...stops, `var(--score-${level}) ${at}% ${to}%`] };
      },
      { at: 0, stops: [] },
    );
  return (
    <span
      className={css['pie']}
      role="img"
      aria-label={words}
      title={words}
      style={{ background: `conic-gradient(${slices.stops.join(', ')})` }}
    />
  );
}

export const OverallBar = ({ spread, isSeveral }: { readonly spread: Spread; readonly isSeveral: boolean }) => (
  <div className={css['overall']}>
    <p>
      <b>{LABELS.overall}</b> {isSeveral && <small>{LABELS.onePerStudent}</small>}
    </p>
    <LevelBar levels={spread.counts} />
  </div>
);
