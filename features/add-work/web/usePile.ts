import { useEffect, useState } from 'react';
import { compareFileNames, lookForWorkIn } from '../../../data-api/addWork.ts';
import { dataVersion, onChange } from '../../../data-api/changes.ts';
import type { AssessmentId, ClassId, StudentId } from '../../../data-api/ids.ts';
import { isLocked } from '../../../data-api/open.ts';
import { isOffline } from '../../../data-api/saving.ts';
import { useDoor, useUnsaved } from '../../../data-api/useDoor.ts';
import { LABELS } from '../model/labels.ts';
import { matchIn } from '../model/match.ts';
import type { BeingRead } from '../model/page.ts';
import { readAddWork } from '../model/page.ts';
import type { Pile } from '../model/pile.ts';
import { fileMoved, fileOff, fileRead, fileReadFor, filesGiven, NO_FILES, studentNamed } from '../model/pile.ts';
import { takeFiles } from '../model/taken.ts';
import type { Dropped } from './drops.ts';
import { useReading } from './useReading.ts';

/** The page's files, and all it says of them. They are let go when it is left. */
export function usePile(classId: ClassId, assessmentId: AssessmentId) {
  const [pile, setPile] = useState<Pile>(NO_FILES);
  const [pictures, setPictures] = useState<ReadonlyMap<string, Blob>>(new Map());
  const [said, setSaid] = useState('');
  const { reading, add } = useReading(({ id, file, studentId }, { pages, picture, refusal }) => {
    const read = { id, name: file.name, pages, refusal };
    // Matched only now, against the class as it is.
    const match = matchIn(classId, assessmentId, file.name);
    setPile(was => (studentId ? fileReadFor(was, read, studentId) : fileRead(was, read, match)));
    if (picture) setPictures(was => new Map(was).set(id, picture));
  });
  const page = usePage(classId, assessmentId, pile, reading);
  useUnsaved('add work', pile.files.length + reading.all + reading.studentIds.length > 0);

  const give = (files: readonly Dropped[], studentId: StudentId | null) => {
    // With no students on the page there is nobody to match a file to.
    if (!files.length || page.nobody) return;
    if (studentId) {
      setPile(was => filesGiven(was, studentId));
      add(
        [...files].sort((a, b) => compareFileNames(a.file.name, b.file.name)).map(({ file }) => file),
        studentId,
      );
      return;
    }
    const offered = files.map(({ path, file }) => ({ path, type: file.type }));
    const taken = takeFiles(classId, assessmentId, offered, reading.all > 0);
    setSaid([taken.isScan && LABELS.isScan, taken.said].filter(Boolean).join(' '));
    add(
      taken.places.flatMap(place => files[place]?.file ?? []),
      null,
    );
  };
  const takeOff = (fileId: string) => {
    setPile(was => fileOff(was, fileId));
    setPictures(was => new Map([...was].filter(([id]) => id !== fileId)));
  };
  const move = (fileId: string, studentId: StudentId) => setPile(was => fileMoved(was, fileId, studentId));

  useEffect(
    () => onChange(({ moved }) => moved.forEach(({ from, to }) => setPile(was => studentNamed(was, from, to)))),
    [],
  );
  return { page, pictures, said, give, move, takeOff };
}

/** Read again at each change to the class. */
function usePage(classId: ClassId, assessmentId: AssessmentId, pile: Pile, reading: BeingRead) {
  // React's compiler would leave the version out, because nothing below reads it.
  'use no memo';
  useDoor(dataVersion);
  const isWaiting = useDoor(isLocked);
  const hasNoInternet = useDoor(isOffline);
  // Again when the internet is back.
  useEffect(() => {
    if (!isWaiting) lookForWorkIn(classId).catch(reportError);
  }, [classId, isWaiting, hasNoInternet]);
  return readAddWork(classId, assessmentId, pile, reading);
}
