// Work the teacher puts in for a student, or takes back out: files, paper, and Unsubmit.
import { may } from './access.ts';
import { kept, noteChoice } from './changes.ts';
import { fieldsOf, handBack, listOf, oneOf, textOf } from './check.ts';
import type { AssessmentId, ClassId, StudentId } from './ids.ts';
import { toStudentId } from './ids.ts';
import './layer.ts';
import { levelOrderFor, PROF_LABELS } from '../shared/constants.ts';
import { getStudents } from '../shared/data-roster.ts';
import {
  addStudentWorkLink,
  getStudentSubmission,
  getStudentWorkGroup,
  studentWorkLinksOffered,
} from '../shared/data-student-work.ts';
import { displayNameFirst } from '../shared/data-utilities.ts';
import { getWritingComments } from '../shared/data-writing-comments.ts';
import { GraderWork } from '../shared/grader.ts';
import type { Cell, LevelNumber, Saved } from './marks.ts';
import { readMark, refusal, save } from './marks.ts';
import { readMarking } from './marking.ts';
import { pieceOf } from './piece.ts';
import { undoably } from './typed.ts';

const FAILED = "The photos couldn't be kept. Try again.";

/** Adds files as a student's work: photos, PDFs a page a sheet, and one Word file as typed writing. '' once they are in,
    or why none of them went in. */
export async function addFiles({ classId, studentId, assessmentId }: Cell, files: readonly File[]): Promise<string> {
  if (!may(classId, 'edit')) return FAILED;
  try {
    const { AddWorkFiles } = await import('../shared/add-work-files.ts');
    const made = await AddWorkFiles.prepare([...files], { word: true });
    if (made.said) return made.said;
    if (!made.pages.length && !made.writing) return AddWorkFiles.refusal(null);
    const answer: unknown = await AddWorkFiles.hand(classId, studentId, assessmentId, made);
    noteChoice();
    const result = textOf(fieldsOf(answer)['result']);
    return result === 'sent' ? '' : AddWorkFiles.answer({ result });
  } catch {
    return FAILED;
  }
}

/** Whether a link can be added as a student's work. Only Demo Mode can keep one: the server has no place for it yet. */
export const offersWorkLinks = (classId: ClassId): boolean => Boolean(studentWorkLinksOffered(classId));

const LINK_PROBLEMS: Readonly<Record<string, string>> = {
  empty: 'Paste a web address first.',
  not_web: 'That isn’t a web address. Copy it from the browser’s address bar.',
  too_long: 'That address is too long to add.',
  on_paper: 'This was handed in on paper.',
  not_found: 'This student is no longer in this class.',
};

/** Adds a web address as a student's work, under its name or, with none, the address. '' once it is in, or why it isn't. */
export async function addWorkLink(cell: Cell, address: string, name: string): Promise<string> {
  const { classId, studentId, assessmentId } = cell;
  if (!may(classId, 'edit')) return LINK_PROBLEMS['not_found'] ?? '';
  const answer = fieldsOf(await addStudentWorkLink(classId, studentId, assessmentId, address, name));
  noteChoice();
  const result = textOf(answer['result']);
  if (result === 'sent') return '';
  const problem = LINK_PROBLEMS[result === 'invalid' ? textOf(answer['reason']) : result];
  return problem ?? 'Links can be added in Demo Mode only for now.';
}

/** A level Set To offers. */
export interface PaperLevel {
  readonly level: LevelNumber;
  readonly name: string;
}

const LEVELS: readonly LevelNumber[] = [1, 2, 3, 4];

/** The levels a student's empty rows can be set to, for work graded from paper, in the class's order. None on work that
    isn't marked with levels, or is Missing or Excused. */
export const readPaperLevels = kept(
  (classId: ClassId, studentId: StudentId, assessmentId: AssessmentId): readonly PaperLevel[] => {
    if (!readMarking(classId, assessmentId)?.rows.length) return [];
    if (readMark({ classId, studentId, assessmentId }).locked) return [];
    const order = listOf(levelOrderFor(classId));
    return order.flatMap(each => {
      const level = LEVELS.find(one => one === Number(each));
      return level ? [{ level, name: textOf(fieldsOf(PROF_LABELS)[level]) }] : [];
    });
  },
);

/** Gives each row with no level this one, and marks the work handed in on paper. Its undo takes the levels off again, and
    the work stays handed in. */
export function setFromPaper(cell: Cell, level: LevelNumber): Saved {
  const { classId, studentId, assessmentId } = cell;
  const why = refusal(cell, 'levels') ?? (readMark(cell).locked ? 'locked' : null);
  return undoably(cell, () =>
    save(cell, why, () => {
      const { paper } = fieldsOf(GraderWork.setToFromPaper(classId, assessmentId, studentId, level));
      Promise.resolve(paper).then(noteChoice, noteChoice);
      return true;
    }),
  );
}

/** The student's own hand-in, which Unsubmit is for: not a group's. */
const ownSent = (classId: ClassId, studentId: StudentId, assessmentId: AssessmentId): unknown =>
  getStudentWorkGroup(classId, studentId, assessmentId) ? null : getStudentSubmission(classId, studentId, assessmentId);

/** What Unsubmit asks first. */
export interface UnsubmitAsk {
  readonly title: string;
  readonly message: string;
  /** Photos, links or a file would be gone for good. */
  readonly isDanger: boolean;
}

/** Null where there is nothing of the student's own to put back. */
export const readUnsubmit = kept(
  (classId: ClassId, studentId: StudentId, assessmentId: AssessmentId): UnsubmitAsk | null => {
    const sent = ownSent(classId, studentId, assessmentId);
    const student = listOf(getStudents(classId)).find(each => fieldsOf(each)['id'] === studentId);
    if (!sent || !student || !may(classId, 'edit')) return null;
    const ask = fieldsOf(GraderWork.unsubmitAsk(handBack(pieceOf(classId, assessmentId)), handBack(student), sent));
    return { title: textOf(ask['title']), message: textOf(ask['message']), isDanger: Boolean(ask['danger']) };
  },
);

const PRONOUNS = { she: ['her', 'she', 'Her'], he: ['him', 'he', 'His'], they: ['them', 'they', 'Their'] } as const;
const STAY = 'grade and your comments stay.';

/** The question, with what becomes of typed writing: it goes back as the student's draft, but the comments pinned to it go
    for good. Those are read first, and when they can't be it speaks as if there were some. Null where there is no more to
    put back. */
export async function askUnsubmit({ classId, studentId, assessmentId }: Cell): Promise<UnsubmitAsk | null> {
  const asked = readUnsubmit(classId, studentId, assessmentId);
  const sent = fieldsOf(ownSent(classId, studentId, assessmentId));
  if (!asked || !sent['writing']) return asked;
  const pins = fieldsOf(await getWritingComments(classId, sent))['comments'];
  const hasPins = !Array.isArray(pins) || pins.length > 0;
  const student = fieldsOf(listOf(getStudents(classId)).find(each => fieldsOf(each)['id'] === studentId));
  const said = /^(she|he|they)\b/.exec(textOf(student['pronouns']).trim().toLowerCase())?.[1];
  const [to, who, whose] = PRONOUNS[oneOf(said, ['she', 'he', 'they']) ?? 'they'];
  const work = textOf(pieceOf(classId, assessmentId)?.title) || 'this work';
  // Photos, links or a file with it: they go too, as the question already says.
  const message = asked.isDanger
    ? asked.message
    : `${displayNameFirst(student)}’s writing on ${work} goes back to ${to} as a draft, and ${who} can send it again. ${whose} ${STAY}`;
  const ends = `grade and Overall Comment stay. Your comments on the writing are deleted and can’t come back.`;
  return { ...asked, message: hasPins ? message.replace(STAY, ends) : message, isDanger: asked.isDanger || hasPins };
}

/** Puts the work back to not handed in. The grade and its comments stay. */
export async function unsubmit(cell: Cell): Promise<void> {
  const { classId, studentId, assessmentId } = cell;
  if (!may(classId, 'edit')) return;
  await GraderWork.deleteWork(classId, studentId, assessmentId);
  noteChoice();
}

/** Those among `studentIds` with a page that is exactly one of this student's. Never one of a group that hands in once. */
export const readSamePhoto = kept(
  (
    classId: ClassId,
    studentId: StudentId,
    assessmentId: AssessmentId,
    studentIds: readonly StudentId[],
  ): readonly StudentId[] =>
    listOf(GraderWork.samePhotoAs(classId, assessmentId, studentId, [...studentIds])).map(toStudentId),
);
