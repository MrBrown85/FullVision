// Work the teacher puts in for a student, or takes back out: files, paper, and Unsubmit.
import type { PaperLevel, UnsubmitAsk } from '../data-api/handIn.ts';
import { fieldsOf, listOf, numberOf, textOf } from '../data-api/check.ts';
import type { Cell, LevelNumber, Saved } from '../data-api/marks.ts';
import { signOn } from '../layer/grades/scale.ts';
import { displayNameFirst } from '../shared/data-utilities.ts';
import { may } from './access.ts';
import { readAssessment } from './assessments.ts';
import { kept } from './changes.ts';
import type { AssessmentId, ClassId, StudentId } from './ids.ts';
import { readMarking } from './marking.ts';
import { giveTo, readMark, refusal, rowAt } from './marks.ts';
import { layer } from './parts.ts';
import { levelsInOrder } from './results.ts';
import type { Handin } from './sentWork.ts';
import { isTogether, sendersOf, sentOf } from './sentWork.ts';
import { undoably } from './typed.ts';
import { askFor } from './unsubmitWords.ts';
import { pagesIn } from './whatCame.ts';

export type { PaperLevel, UnsubmitAsk } from '../data-api/handIn.ts';

const FAILED = "The photos couldn't be kept. Try again.";
const WHY = {
  'already in': 'already_sent',
  'nothing in': 'nothing_sent',
  'on paper': 'on_paper',
  'too many pages': 'too_many_pages',
} as const;
const WORD = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

type Handins = ReturnType<typeof layer>['handins'];
type NewFile = Parameters<Handins['add']>[2][number];
type How = Parameters<Handins['add']>[3];

async function hashOf(file: Blob): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', await file.arrayBuffer());
  return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
}

function pageOf(made: unknown): readonly NewFile[] {
  const { blob, thumb, hash, width, height } = fieldsOf(made);
  if (!(blob instanceof Blob)) return [];
  return [
    {
      data: blob,
      ...(thumb instanceof Blob && { small: thumb }),
      type: blob.type || 'image/jpeg',
      sha256: textOf(hash),
      width: numberOf(width),
      height: numberOf(height),
    },
  ];
}

/** What the files were made into: their pages, and after them the Word file a writing came from. */
async function filesOf(made: unknown): Promise<readonly NewFile[]> {
  const { pages, original } = fieldsOf(made);
  const ready = listOf(pages).flatMap(pageOf);
  if (!(original instanceof Blob)) return ready;
  const word = { data: original, kind: 'original' as const, type: original.type || WORD };
  return [...ready, { ...word, sha256: await hashOf(original) }];
}

/** The writing, as the converter made it: a document this layer keeps whole. */
const howFor = (writing: unknown): How =>
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the converter's own document, and the server checks it
  writing ? { writing: writing as Extract<How, { writing: unknown }>['writing'] } : 'new';

/** Adds files as a student's work: photos, PDFs a page a sheet, and one Word file as typed writing. '' once they are in,
    or why none of them went in. */
export async function addFiles(cell: Cell, files: readonly File[]): Promise<string> {
  if (!may(cell.classId, 'edit')) return FAILED;
  try {
    const { AddWorkFiles } = await import('../shared/add-work-files.ts');
    const made = await AddWorkFiles.prepare([...files], { word: true });
    if (made.said) return made.said;
    if (!made.pages.length && !made.writing) return AddWorkFiles.refusal(null);
    if (refusal(cell)) return AddWorkFiles.answer({ result: 'not_found' });
    const { classId, studentId, assessmentId } = cell;
    const ready = await filesOf(made);
    const added = await layer()
      .handins.add(classId, { student: studentId, work: assessmentId }, ready, howFor(made.writing))
      .catch(() => null);
    if (!added) return AddWorkFiles.answer({ result: 'storage_full' });
    return added.why ? AddWorkFiles.answer({ result: WHY[added.why] }) : '';
  } catch {
    return FAILED;
  }
}

/** No class has a place for a teacher's links yet. */
export const offersWorkLinks = (_classId: ClassId): boolean => false;

export const addWorkLink = (_cell: Cell, _address: string, _name: string): Promise<string> =>
  Promise.resolve('Links can be added in Demo Mode only for now.');

const isLevel = (level: number): level is LevelNumber => level > 0;

/** The levels a student's empty rows can be set to, for work graded from paper, in the class's order. None on work that
    isn't marked with levels, or is Missing or Excused. */
export const readPaperLevels = kept(
  (classId: ClassId, studentId: StudentId, assessmentId: AssessmentId): readonly PaperLevel[] => {
    if (!readMarking(classId, assessmentId)?.rows.length) return [];
    if (readMark({ classId, studentId, assessmentId }).locked) return [];
    return levelsInOrder(classId).flatMap(({ level, name }) => (isLevel(level) ? [{ level, name }] : []));
  },
);

/** Gives each row with no level this one, and marks the work handed in on paper. Its undo takes the levels off again, and
    the work stays handed in. */
export function setFromPaper(cell: Cell, level: LevelNumber): Saved {
  const { classId, studentId, assessmentId } = cell;
  const { levels, locked } = readMark(cell);
  const why = refusal(cell, 'levels') ?? (locked ? 'locked' : null);
  const empty = readMarking(classId, assessmentId)?.rows.filter(({ id }) => !levels[id]) ?? [];
  const put = { level, sign: signOn(level, 0) };
  const saved = undoably(cell, () =>
    giveTo(
      cell,
      why,
      empty.map(({ id }) => ({ part: 'level' as const, ...rowAt(cell, id), put })),
    ),
  );
  if (saved.saved) layer().handins.onPaper(classId, assessmentId, [studentId]);
  return saved;
}

/** The student's own hand-in, which Unsubmit is for: not a group's. */
const ownSent = (cell: Cell): Handin | null => (isTogether(cell) ? null : (sentOf(cell)[0] ?? null));

function askOf(cell: Cell, isPinned: (sent: Handin) => boolean): UnsubmitAsk | null {
  const { classId, studentId, assessmentId } = cell;
  const sent = ownSent(cell);
  const student = layer()
    .students.list(classId)
    .find(({ id }) => id === studentId);
  if (!sent || !student || !may(classId, 'edit')) return null;
  const title = readAssessment(classId, assessmentId)?.title || 'this work';
  return askFor({
    first: displayNameFirst(student),
    pronouns: student.pronouns,
    title,
    sent,
    hasPins: isPinned(sent),
  });
}

/** Null where there is nothing of the student's own to put back. */
export const readUnsubmit = kept(
  (classId: ClassId, studentId: StudentId, assessmentId: AssessmentId): UnsubmitAsk | null =>
    askOf({ classId, studentId, assessmentId }, () => false),
);

/** The question, with what becomes of typed writing: it goes back as the student's draft, but the comments pinned to it go
    for good. Null where there is no more to put back. */
export const askUnsubmit = (cell: Cell): Promise<UnsubmitAsk | null> =>
  Promise.resolve(
    askOf(cell, ({ id, writing }) => Boolean(writing) && layer().markups.read(cell.classId, { handin: id }).length > 0),
  );

/** Puts the work back to not handed in. The grade and its comments stay. */
export function unsubmit(cell: Cell): Promise<void> {
  const sent = ownSent(cell);
  if (sent && may(cell.classId, 'edit')) layer().handins.remove(cell.classId, sent.id);
  return Promise.resolve();
}

/** Those among `studentIds` with a page that is exactly one of this student's. Never one of a group that hands in once. */
export const readSamePhoto = kept(
  (
    classId: ClassId,
    studentId: StudentId,
    assessmentId: AssessmentId,
    studentIds: readonly StudentId[],
  ): readonly StudentId[] => {
    const cell = { classId, studentId, assessmentId };
    const photosOf = (parts: readonly Handin[]): readonly string[] =>
      parts.flatMap(pagesIn).flatMap(({ sha256 }) => (sha256 ? [sha256] : []));
    const mine = new Set(photosOf(sentOf(cell)));
    const mates = [studentId, ...sendersOf(cell)];
    return studentIds.filter(
      other =>
        !mates.includes(other) &&
        photosOf(sentOf({ ...cell, studentId: other, isOwn: true })).some(photo => mine.has(photo)),
    );
  },
);
