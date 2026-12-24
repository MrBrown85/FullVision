import { useEffect, useEffectEvent } from 'react';
import type { AssessmentId, ClassId } from '../../../data-api/ids.ts';
import { readStudents } from '../../../data-api/students.ts';
import { useDoor } from '../../../data-api/useDoor.ts';
import { fileNameFrom, Paper, print } from '../../../ui/PrintBox.tsx';
import type { ReadingRow } from '../model/benchmark.ts';
import { readBenchmarkCard, sheetAbout } from '../model/benchmark.ts';
import { LABELS } from '../model/labels.ts';
import css from './ClassSheet.module.css';

/** A reading benchmark's class sheet: the window showing, a row for each student. It goes straight to the printer. */
export function ClassSheet(props: {
  readonly classId: ClassId;
  readonly assessmentId: AssessmentId;
  readonly onClose: () => void;
}) {
  const { classId, assessmentId } = props;
  const students = useDoor(() => readStudents(classId, 'lastName')).map(({ id }) => id);
  const card = useDoor(() => readBenchmarkCard(classId, assessmentId, students));
  const window = card?.windows.find(({ isPicked }) => isPicked)?.name ?? '';
  const { title, about, file } = sheetAbout(classId, assessmentId, window);
  const start = useEffectEvent(() => print(fileNameFrom(file), props.onClose));
  useEffect(() => start(), []);
  if (!card) return null;
  return (
    <Paper>
      <div className={css['page']}>
        <h1>{title}</h1>
        <p>{about}</p>
        <table>
          <Heads />
          <tbody>
            {card.rows.map(row => (
              <RowOf key={row.studentId} row={row} />
            ))}
          </tbody>
        </table>
        <p className={css['cuts']}>
          {card.cuts} {LABELS.benchmarkNote}
        </p>
      </div>
    </Paper>
  );
}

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
