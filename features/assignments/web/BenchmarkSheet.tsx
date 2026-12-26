import type { BenchmarkCard, ReadingRow } from '../model/benchmark.ts';
import { LABELS } from '../model/labels.ts';
import css from './ClassSheet.module.css';

/** The page a reading benchmark's class sheet prints: a row for each student. The Mac draws it once to HTML (macSheet.ts). */
export const BenchmarkSheet = (props: {
  readonly card: BenchmarkCard;
  readonly title: string;
  readonly about: string;
}) => (
  <div className={css['page']}>
    <h1>{props.title}</h1>
    <p>{props.about}</p>
    <table>
      <Heads />
      <tbody>
        {props.card.rows.map(row => (
          <RowOf key={row.studentId} row={row} />
        ))}
      </tbody>
    </table>
    <p className={css['cuts']}>
      {props.card.cuts} {LABELS.benchmarkNote}
    </p>
  </div>
);

const Heads = () => (
  <thead>
    <tr>
      <th rowSpan={2}>Student</th>
      <th colSpan={4}>Oral Reading Fluency</th>
      <th colSpan={4}>Maze</th>
      <th rowSpan={2}>Status</th>
    </tr>
    <tr>
      {['Words Correct', 'Errors', 'Accuracy', 'Level', 'Correct', 'Incorrect', 'Adjusted', 'Level'].map((head, at) => (
        <th key={at}>{head}</th>
      ))}
    </tr>
  </thead>
);

function RowOf({ row: { name, status, readings } }: { readonly row: ReadingRow }) {
  const { numbers, accuracy, adjusted, fluency, maze } = readings;
  const figures = [
    numbers.orfWrc,
    numbers.orfErrors,
    accuracy,
    fluency?.name,
    numbers.mazeCorrect,
    numbers.mazeIncorrect,
    adjusted,
    maze?.name,
    status === 'missing' ? 'Missing' : status === 'excused' ? 'Excused' : '',
  ];
  return (
    <tr>
      <th scope="row">{name}</th>
      {figures.map((figure, at) => (
        <td key={at}>{figure}</td>
      ))}
    </tr>
  );
}
