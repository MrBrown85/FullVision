import { LABELS } from '../model/labels.ts';
import type { RubricTable as Table } from '../model/rubricTables.ts';
import css from './RubricTable.module.css';

const SAID = { up: 'up to', down: 'down to', steady: 'still' } as const;

/** One rubric over the year: a row for each criterion, a column for each assessment. */
export function RubricTable({ table }: { readonly table: Table }) {
  return (
    <section className={css['rubric']}>
      <h3>{table.name}</h3>
      <div className={css['scroll']}>
        <table aria-label={table.name}>
          <thead>
            <tr>
              <th scope="col">{LABELS.criterion}</th>
              {table.columns.map(({ id, title, day }) => (
                <th key={id} scope="col" title={title}>
                  <span className={css['title']}>{title}</span>
                  <small>{day}</small>
                </th>
              ))}
              <th scope="col">{LABELS.startToNow}</th>
              <th scope="col">{LABELS.average}</th>
            </tr>
          </thead>
          <tbody>
            {table.rows.map(({ name, cells, moved, average }, at) => (
              <tr key={at}>
                <th scope="row">{name}</th>
                {cells.map(({ id, text, level, tip }) => (
                  <td key={id} title={tip}>
                    <span className={css['score']} data-level={level}>
                      {text}
                    </span>
                  </td>
                ))}
                <td className={css['moved']} data-way={moved?.way}>
                  {moved ? <Moved {...moved} /> : '—'}
                </td>
                <td>
                  <b>{average}</b>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

const Moved = ({ from, to, way }: NonNullable<Table['rows'][number]['moved']>) => (
  <>
    {from}{' '}
    <span role="img" aria-label={SAID[way]}>
      →
    </span>{' '}
    {to}
  </>
);
