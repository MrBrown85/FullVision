import { useState } from 'react';
import type { ClassDetails } from '../../../data-api/classDetails.ts';
import { deleteStudent, hasPhotos } from '../../../data-api/deletes.ts';
import type { Withdrawn } from '../../../data-api/enrolment.ts';
import { readWithdrawn, reenrol } from '../../../data-api/enrolment.ts';
import type { ClassId, StudentId } from '../../../data-api/ids.ts';
import { useDoor } from '../../../data-api/useDoor.ts';
import { withdrawnRecords } from '../../../data-api/withdrawnRecords.ts';
import { Answers, Box } from '../../../ui/Box.tsx';
import { askDeleteStudent } from '../model/deleting.ts';
import { LABELS } from '../model/labels.ts';
import { withdrawnOn } from '../model/withdrawn.ts';
import parts from './Parts.module.css';
import { saveFile } from './saveFile.ts';
import css from './WithdrawnList.module.css';

/** The students who left, under the table. */
export function WithdrawnList({ of }: { readonly of: ClassDetails }) {
  const classId = of.id;
  const students = useDoor(() => readWithdrawn(classId));
  const [going, setGoing] = useState<Going | null>(null);
  const askDelete = async (student: Withdrawn) => setGoing({ student, photos: await hasPhotos(classId, student.id) });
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
              <button
                type="button"
                className={parts['danger']}
                onClick={() => void askDelete(student).catch(reportError)}
              >
                {LABELS.deletePermanently}
              </button>
            </span>
          </li>
        ))}
      </ul>
      {going && <DeleteBox of={of} going={going} onClose={() => setGoing(null)} />}
    </section>
  );
}

interface Going {
  readonly student: Withdrawn;
  readonly photos: boolean;
}

/** The last word before a student is deleted for good, with a copy of their records to keep first. */
function DeleteBox(props: { readonly of: ClassDetails; readonly going: Going; readonly onClose: () => void }) {
  const { of, going, onClose } = props;
  const { student } = going;
  const { title, words, keep, yes } = askDeleteStudent(student.name, of.name, going.photos);
  const answer = (isYes: boolean) => {
    if (isYes) deleteStudent(of.id, student.id);
    onClose();
  };
  return (
    <Box title={title} wide={520} onClose={onClose}>
      <p>{words}</p>
      <div className={parts['notice']}>
        <strong>{LABELS.keepCopy}</strong>
        <p>{keep}</p>
        <Records classId={of.id} studentId={student.id} />
      </div>
      <Answers yes={yes} no={LABELS.cancel} isDanger first="no" onAnswer={answer} />
    </Box>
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
