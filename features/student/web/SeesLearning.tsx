import { useDoor } from '../../../data-api/useDoor.ts';
import { counted } from '../model/counted.ts';
import { LABELS } from '../model/labels.ts';
import type { SeesRow } from '../model/seesLearning.ts';
import { readSeesLearning } from '../model/seesLearning.ts';
import css from './SeesLearning.module.css';
import { useWays } from './ways.ts';

const CELLS = [1, 2, 3, 4];

/** The student's own confidence beside the teacher's level, competency by competency. */
export function SeesLearning() {
  const { classId, studentId, shortName } = useWays();
  const { rated, unrated, isFolded } = useDoor(() => readSeesLearning(classId, studentId, shortName));
  if (!rated.length && !unrated.length) return null;
  const rows = (those: readonly SeesRow[]) => those.map(row => <Row key={row.id} row={row} />);
  return (
    <section className={css['sees']}>
      <h3>How {shortName} Sees Their Learning</h3>
      <p>{shortName}’s own rating beside your level. A gap is something to talk about.</p>
      {(rated.length > 0 || !isFolded) && (
        <table className={css['table']}>
          <thead>
            <tr>
              <th scope="col">{LABELS.competency}</th>
              <th scope="col">{shortName} Says</th>
              <th scope="col">{LABELS.yourLevel}</th>
              <th scope="col" aria-label={LABELS.note} />
            </tr>
          </thead>
          <tbody>{rows(isFolded ? rated : [...rated, ...unrated])}</tbody>
        </table>
      )}
      {isFolded && (
        <details className={css['more']}>
          <summary>{counted(unrated.length, 'competency', 'competencies')} not rated yet</summary>
          <table className={css['table']} aria-label={LABELS.notRatedYet}>
            <tbody>{rows(unrated)}</tbody>
          </table>
        </details>
      )}
    </section>
  );
}

const Row = ({ row }: { readonly row: SeesRow }) => (
  <tr>
    <th scope="row">{row.name}</th>
    <td>
      <Cells filled={row.step} isOwn />
      {row.stepName}
    </td>
    <td>
      {row.level > 0 && <Cells filled={row.level} />}
      {row.levelText}
    </td>
    <td className={css['note']} data-apart={row.isApart || undefined}>
      {row.note}
    </td>
  </tr>
);

/** Four cells. The student's own are outlines, so they are never read as a level. */
const Cells = ({ filled, isOwn = false }: { readonly filled: number; readonly isOwn?: boolean }) => (
  <span className={css['cells']} data-level={filled} data-own={isOwn || undefined} aria-hidden>
    {CELLS.map(cell => (
      <i key={cell} data-on={cell <= filled || undefined} />
    ))}
  </span>
);
