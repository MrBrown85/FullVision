// The iPhone's Add Work for one student, whose pages it holds itself until they are saved, and the assessments its share
// sheet offers.
import { MOST_PAGES, readReceivers, readWorkIn } from '../../../data-api/addWork.ts';
import { readAssessment } from '../../../data-api/assessments.ts';
import type { AssessmentId, ClassId, PageId, StudentId } from '../../../data-api/ids.ts';
import type { MadeWorkPage } from '../../../data-api/madePages.ts';
import { letPagesGo, pageFrom } from '../../../data-api/madePages.ts';
import type { Cell } from '../../../data-api/marks.ts';
import { readTakers } from '../../../data-api/sameAssessment.ts';
import type { HowAdded, Sent } from '../../../data-api/sendWork.ts';
import { sendPages } from '../../../data-api/sendWork.ts';
import { readHandedIn } from '../../../data-api/studentHandIns.ts';
import { readStudents } from '../../../data-api/students.ts';
import { readStudentWork } from '../../../data-api/studentWork.ts';
import { LABELS } from '../model/labels.ts';
import { footWords, isFull, rowWords } from '../model/notAdded.ts';
import { TOO_MANY } from '../model/pile.ts';
import type { ReplaceQuestion } from '../model/replaceQuestion.ts';
import { replaceQuestion } from '../model/replaceQuestion.ts';
import { plural } from '../model/rows.ts';

interface PhoneOne {
  readonly studentId: StudentId;
  /** The assessment's. */
  readonly title: string;
  readonly name: string;
  readonly first: string;
  /** "Cece A." */
  readonly short: string;
  readonly mostPages: number;
  readonly tooMany: string;
}

/** Work that is in already, when pages are saved for a student with none on the screen. */
interface PhoneAlreadyIn {
  /** "Cece already sent 2 photos" */
  readonly line: string;
  /** "Oct 30, 8:41 pm" */
  readonly when: string;
  /** Paper has no pages to add to. */
  readonly mayAdd: boolean;
  /** The first of its pages, to show small. */
  readonly pageIds: readonly PageId[];
  /** Said with Replace Them. '' when no photo goes. */
  readonly warning: string;
  /** Asked first when the student's own photos go. */
  readonly question: ReplaceQuestion | null;
  /** The work the teacher is choosing about, to give back with the choice. */
  readonly seen: string;
}

interface PhoneOneSaved {
  readonly isSaved: boolean;
  readonly said: string;
  readonly alreadyIn: PhoneAlreadyIn | null;
}

const PICTURES = 6;

/** Null once the student or the assessment has gone. */
export function readPhoneOne(cell: Cell): PhoneOne | null {
  const { classId, assessmentId, studentId } = cell;
  const student = readStudents(classId, 'lastName').find(({ id }) => id === studentId);
  const piece = readAssessment(classId, assessmentId);
  if (!student || !piece) return null;
  const { name, shortName, lastName } = student;
  const last = lastName.trim().charAt(0);
  return {
    studentId,
    title: piece.title,
    name,
    first: shortName,
    short: last ? `${shortName} ${last}.` : shortName,
    mostPages: MOST_PAGES,
    tooMany: TOO_MANY,
  };
}

/** Those with nothing in, by last name. */
export const readPhoneNotIn = (classId: ClassId, assessmentId: AssessmentId): readonly StudentId[] =>
  (readReceivers(classId, assessmentId) ?? []).flatMap(({ studentId, work }) => (work ? [] : studentId));

function alreadyIn(cell: Cell, first: string, newPages: number): PhoneAlreadyIn | null {
  const { classId, studentId, assessmentId } = cell;
  const work = readWorkIn(classId, studentId, assessmentId);
  if (!work) return null;
  const { isOnPaper, photos, ownPhotos, links, day, seen } = work;
  const what = photos ? plural(photos, 'photo') : links ? plural(links, 'link') : 'work';
  const sent = readStudentWork(classId, studentId, assessmentId)?.sent;
  return {
    line: isOnPaper ? `${first} handed it in on paper` : `${first} already sent ${what}`,
    when: [sent?.day || day, sent?.time].filter(Boolean).join(', '),
    mayAdd: !isOnPaper && photos < MOST_PAGES,
    pageIds: (readHandedIn(classId, studentId, assessmentId)?.pages ?? []).slice(0, PICTURES).map(({ id }) => id),
    warning: photos ? LABELS.deleted : '',
    question: replaceQuestion([{ shortName: first, ownPhotos, addedBefore: photos - ownPhotos, newPages }]),
    seen,
  };
}

function whyNot({ why, room }: Sent, first: string): string {
  const refused = { why: why ?? 'not_saved', room };
  const words = isFull(refused) ? footWords(0, 0, [refused]) : rowWords(refused, first);
  return words.replace('This computer', 'This phone');
}

/** Saves a student's pages. `seen`: the work the teacher chose to add to or replace, '' for none. */
export async function phoneOneSaved(
  cell: Cell,
  how: HowAdded,
  seen: string,
  made: readonly MadeWorkPage[],
): Promise<PhoneOneSaved> {
  const pages = made.map(pageFrom);
  const first = readPhoneOne(cell)?.first ?? '';
  let sent = await sendPages(cell, pages, how, seen);
  // The work was taken away meanwhile: these go in as new.
  if (sent.why === 'nothing_sent') sent = await sendPages(cell, pages, 'new', '');
  if (sent.state !== 'refused') return { isSaved: true, said: '', alreadyIn: null };
  letPagesGo(pages);
  const isIn = sent.why === 'already_sent' || sent.why === 'on_paper';
  const work = isIn ? alreadyIn(cell, first, pages.length) : null;
  return { isSaved: false, said: work ? '' : whyNot(sent, first), alreadyIn: work };
}

interface PhoneOffer {
  readonly id: AssessmentId;
  readonly title: string;
  /** "27 Not In · Due Dec 18" */
  readonly line: string;
}

/** The class's assessments that take work, for the share sheet: the most Not In first, then the latest due, or assigned with
 * no due day. */
export const readPhoneOffers = (classId: ClassId): readonly PhoneOffer[] =>
  readTakers(classId)
    .map(({ id, title }) => {
      const { due = '', assigned = '', dueShort = '' } = readAssessment(classId, id) ?? {};
      return { id, title, day: due || assigned, dueShort, notIn: readPhoneNotIn(classId, id).length };
    })
    .sort((a, b) => b.notIn - a.notIn || b.day.localeCompare(a.day))
    .map(({ id, title, dueShort, notIn }) => ({
      id,
      title,
      line: [`${notIn} Not In`, dueShort && `Due ${dueShort}`].filter(Boolean).join(' · '),
    }));
