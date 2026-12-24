import { useEffect, useEffectEvent } from 'react';
import { fileNameFrom } from '../../../data-api/fileName.ts';
import type { AssessmentId, ClassId } from '../../../data-api/ids.ts';
import { readStudents } from '../../../data-api/students.ts';
import { useDoor } from '../../../data-api/useDoor.ts';
import { Paper, print } from '../../../ui/PrintBox.tsx';
import { readBenchmarkCard, sheetAbout } from '../model/benchmark.ts';
import { BenchmarkSheet } from './BenchmarkSheet.tsx';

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
      <BenchmarkSheet card={card} title={title} about={about} />
    </Paper>
  );
}
