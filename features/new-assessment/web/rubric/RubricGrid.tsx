import type { ReactNode } from 'react';
import type { ClassId } from '../../../../data-api/ids.ts';
import { readChoosable } from '../../../../data-api/choosable.ts';
import { levelsOf } from '../../../../data-api/rubricLevels.ts';
import { useDoor } from '../../../../data-api/useDoor.ts';
import type { RubricRow, WholeRubric } from '../../../../data-api/wholeRubric.ts';
import { LABELS } from '../../model/labels.ts';
import css from './Grid.module.css';

/** A rubric to read, with every level's words. */
export function RubricGrid(props: {
  /** Whose competencies it names. */
  readonly classId: ClassId;
  readonly rubric: WholeRubric;
  /** Under a row's name. */
  readonly extra?: (row: RubricRow) => ReactNode;
}) {
  const { classId, rubric, extra } = props;
  const choosable = useDoor(() => readChoosable(classId));
  const levels = levelsOf(classId, rubric);
  return (
    <div className={css['scroll']}>
      <table className={css['grid']}>
        <Head levels={levels} isSingle={rubric.style === 'single_point'} />
        <tbody>
          {rubric.rows.map(row => (
            <tr key={row.id}>
              <th scope="row">
                <b className={css['name']}>{row.name}</b>
                <span className={css['chips']}>
                  {choosable
                    .filter(({ storedAs }) => row.tagIds.includes(storedAs))
                    .map(({ id, name }) => (
                      <span key={id}>{name}</span>
                    ))}
                </span>
                {extra?.(row)}
              </th>
              {levels.map(({ k }) => (
                <td key={k}>
                  {row.words[k]}
                  {rubric.style === 'advanced' && <Boxes row={row} level={k} />}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Head({ levels, isSingle }: { readonly levels: ReturnType<typeof levelsOf>; readonly isSingle: boolean }) {
  return (
    <thead>
      <tr>
        <th scope="col" className={css['corner']}>
          {LABELS.criterion}
        </th>
        {levels.map(({ k, name, tone }) => (
          <th key={k} scope="col" className={css['level']} data-tone={tone}>
            <span>{isSingle ? LABELS.proficientStandard : name}</span>
            {!isSingle && <span>{k}</span>}
          </th>
        ))}
      </tr>
    </thead>
  );
}

function Boxes({ row, level }: { readonly row: RubricRow; readonly level: number }) {
  const boxes = row.boxes.filter(box => box.level === level);
  if (!boxes.length) return null;
  return (
    <ul className={css['boxes']}>
      {boxes.map(({ id, label }) => (
        <li key={id}>{label}</li>
      ))}
    </ul>
  );
}
