import { useState } from 'react';
import { readWithdrawn, reenrol } from '../../../data-api/enrolment.ts';
import type { ClassId, StudentId } from '../../../data-api/ids.ts';
import { useDoor } from '../../../data-api/useDoor.ts';
import { withdrawnRecords } from '../../../data-api/withdrawnRecords.ts';
import { LABELS } from '../model/labels.ts';
import { withdrawnOn } from '../model/withdrawn.ts';
import parts from './Parts.module.css';
import { saveFile } from './saveFile.ts';
import css from './WithdrawnList.module.css';

/** The students who left, under the table. TEMPORARY until 2027-06-30: Delete Permanently opens today's page, until Colin
    has looked at the delete here. */
export function WithdrawnList({ classId, today }: { readonly classId: ClassId; readonly today: string }) {
  const students = useDoor(() => readWithdrawn(classId));
  if (!students.length) return null;
  return (
    <section className={css['list']} aria-labelledby="class-settings-withdrawn">
      <h3 id="class-settings-withdrawn" className={parts['label']}>
        {LABELS.withdrawn} ({students.length})
      </h3>
      <p className={parts['hint']}>{LABELS.withdrawnHelp}</p>
      <ul>
        {students.map(student => (
          <li key={student.id} className={css['student']}>
            <strong>{student.name}</strong>
            {student.number && <span>{student.number}</span>}
            <span>{withdrawnOn(student)}</span>
            <span className={css['actions']}>
              <Records classId={classId} studentId={student.id} />
              <button type="button" className={parts['link']} onClick={() => reenrol(classId, student.id)}>
                {LABELS.reenrol}
              </button>
              <a className={parts['danger']} href={today}>
                {LABELS.deletePermanently}
              </a>
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Records({ classId, studentId }: { readonly classId: ClassId; readonly studentId: StudentId }) {
  const [words, setWords] = useState<string>(LABELS.downloadRecords);
  const [isAsking, setIsAsking] = useState(false);
  const download = async () => {
    setIsAsking(true);
    const file = await withdrawnRecords(classId, studentId).finally(() => setIsAsking(false));
    if (file) saveFile(file, 'text/csv');
    setWords(file ? LABELS.downloaded : LABELS.tryAgain);
  };
  return (
    <button
      type="button"
      className={parts['link']}
      disabled={isAsking}
      onClick={() => void download().catch(() => setWords(LABELS.tryAgain))}
    >
      {words}
    </button>
  );
}
