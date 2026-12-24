import { useState } from 'react';
import { compareFileNames, readWorkIn } from '../../../data-api/addWork.ts';
import type { AssessmentId, StudentId } from '../../../data-api/ids.ts';
import type { WorkPlace } from '../../../data-api/sameAssessment.ts';
import { useUnsaved } from '../../../data-api/useDoor.ts';
import type { WorkPage } from '../../../data-api/workPages.ts';
import type { Choice } from '../model/choices.ts';
import { picked } from '../model/choices.ts';
import { matchIn } from '../model/match.ts';
import type { Pile } from '../model/pile.ts';
import {
  fileFor,
  fileMoved,
  fileRead,
  fileReadFor,
  filesGiven,
  filesOff,
  NO_FILES,
  paperPressed,
  pieceMatched,
} from '../model/pile.ts';
import type { Adding } from '../model/run.ts';
import { NOT_RUN } from '../model/run.ts';
import type { Matched } from '../model/scanMoves.ts';
import { takeFiles } from '../model/taken.ts';
import { forKept } from '../model/twoClasses.ts';
import { noticed, studentsOn } from '../model/where.ts';
import type { Dropped } from './drops.ts';
import { useKept } from './useKept.ts';
import { useNews } from './useNews.ts';
import { usePage } from './usePage.ts';
import { usePages } from './usePages.ts';
import { useReading } from './useReading.ts';
import { useRun } from './useRun.ts';
import { useTwoClasses } from './useTwoClasses.ts';

type ChangePile = (next: (pile: Pile) => Pile) => void;

/** The files, what became of those sent, and all the page says of them. They are let go when it is left. */
export function useAdding(first: WorkPlace, onScan: (file: File) => void) {
  const [adding, setAdding] = useState<Adding>({ pile: NO_FILES, run: NOT_RUN });
  const { pages, keep } = usePages(adding.pile);
  const [isLooking, setIsLooking] = useState(false);
  const { places, ...two } = useTwoClasses(first, adding, setAdding);
  const run = useRun({ places, adding, pages }, setAdding);
  useNews(adding, setAdding);
  const change: ChangePile = next => setAdding(was => ({ ...was, pile: noticed(places, next(was.pile)) }));
  const { reading, add } = useReading(({ id, file, studentId }, { pages: made, refusal }) => {
    const read = { id, name: file.name, pages: made.length, refusal };
    // Matched only now, against the class as it is.
    const match = matchIn(places, file.name);
    change(was => (studentId ? fileReadFor(was, read, studentId) : fileRead(was, read, match)));
    if (made.length) keep(new Map([[id, made]]));
  });
  const page = usePage(places, adding, { ...reading, isLooking, className: two.reading });
  useUnsaved('add work', page.loses !== '' || run.isRunning);
  useKept(places, adding, { setAdding, keep, isReady: !page.nobody });
  const giving = useGiving(places, reading.all > 0, change, add, onScan);
  /** The scan's pieces, each with its pages. */
  const takePieces = (pieces: readonly (Matched & { readonly pages: readonly WorkPage[] })[]) => {
    const made = pieces.map(piece => ({ ...piece, id: crypto.randomUUID() }));
    keep(new Map(made.map(piece => [piece.id, piece.pages])));
    change(was =>
      made.reduce((pile, { id, name, pages: own, nos, studentId }) => {
        const file = { id, name, pages: own.length, refusal: '' };
        return pieceMatched(pile, file, studentId, nos[0] ?? 1);
      }, was),
    );
  };
  const placeOf = (studentId: StudentId): WorkPlace =>
    studentsOn(places).find(each => each.studentId === studentId) ?? first;
  return { page, places, placeOf, pages, two, run, setIsLooking, takePieces, ...giving, ...actsOn(places, change) };
}

/** Files dropped or chosen: a student's own, or for the page to match. */
function useGiving(
  places: readonly WorkPlace[],
  isBusy: boolean,
  change: ChangePile,
  read: (files: readonly File[], studentId: StudentId | null) => void,
  onScan: (file: File) => void,
) {
  const [said, setSaid] = useState('');
  const give = (files: readonly Dropped[], studentId: StudentId | null) => {
    if (!files.length) return;
    if (studentId) {
      change(was => filesGiven(was, studentId));
      const inOrder = files.map(({ file }) => file).sort((a, b) => compareFileNames(a.name, b.name));
      return read(inOrder, studentId);
    }
    const offered = files.map(({ path, file }) => ({ path, type: file.type }));
    const taken = takeFiles(places, offered, isBusy);
    const found = taken.places.flatMap(place => files[place]?.file ?? []);
    setSaid(taken.said);
    const [scan] = found;
    if (taken.isScan && scan) onScan(scan);
    else read(found, null);
  };
  return { said, give };
}

/** What the teacher does with a file on the page. */
function actsOn(places: readonly WorkPlace[], change: ChangePile) {
  return {
    choose: (studentId: StudentId, forId: AssessmentId | null, choice: Choice) => {
      const student = studentsOn(places).find(each => each.studentId === studentId);
      if (!student) return;
      const work = readWorkIn(student.classId, studentId, forId ?? student.assessmentId);
      change(was => picked(was, { studentId, forId }, work, choice));
    },
    move: (fileId: string, studentId: StudentId) =>
      change(was => forKept(places, fileMoved(was, fileId, studentId), fileId, studentId)),
    setFor: (fileId: string, forPlace: WorkPlace | null) => change(was => fileFor(was, fileId, forPlace)),
    takeOff: (fileId: string) => change(was => filesOff(was, [fileId])),
    pressPaper: (studentId: StudentId) => change(was => paperPressed(was, studentId)),
  };
}
