// The Dashboard's Inbox: the work waiting, in a stack for each assessment, and who it is from.
import type { Inbox, OpenStack, Taking } from '../data-api/inbox.ts';
import { kept } from './changes.ts';
import { clockOf } from './classClock.ts';
import { gradedWith } from './groups.ts';
import type { AssessmentId, ClassId, StudentId } from './ids.ts';
import { takingNow } from './lateWork.ts';
import { layer } from './parts.ts';
import { readStudents } from './students.ts';
import { holdsGrades, takesWork } from './waiting.ts';
import { pagesIn } from './whatCame.ts';
import { classCounts, countsOn, ownSent } from './workCounts.ts';
import { millisOf, sheetOf, stacksIn } from './workStacks.ts';

export type * from '../data-api/inbox.ts';

function takingOf(classId: ClassId, { id, notIn }: ReturnType<typeof classCounts>[number]): readonly Taking[] {
  const work = layer().work.read(classId, id);
  if (!work || !takesWork(classId, id)) return [];
  const { isOpen, closes } = takingNow(classId, id);
  if (!isOpen || work.assigned > layer().today(classId)) return [];
  const { title, assigned, due } = work;
  return [{ assessmentId: id, title: title || 'Untitled', notIn: notIn.length, assigned, due: due ?? '', closes }];
}

export const readInbox = kept((classId: ClassId): Inbox => {
  const all = classCounts(classId);
  const isHeld = holdsGrades(classId);
  return {
    stacks: stacksIn(classId),
    piles: all.flatMap(({ id, title, toReturn }) =>
      isHeld && toReturn ? [{ assessmentId: id, title, toReturn }] : [],
    ),
    taking: all
      .flatMap(counts => takingOf(classId, counts))
      .reverse()
      .sort((a, b) => b.assigned.localeCompare(a.assigned)),
  };
});

const SIX_DAYS = 6 * 86_400_000;

/** By the class's own clock. */
function whenWords(classId: ClassId, at: number, now: number): string {
  if (!at) return '';
  const { timeZone } = clockOf(classId).day.resolvedOptions();
  const words = (options: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat('en-US', { ...options, timeZone }).format(at);
  const time = words({ hour: 'numeric', minute: '2-digit' }).toLowerCase();
  return now - at > SIX_DAYS
    ? `${words({ month: 'short', day: 'numeric' })}, ${time}`
    : `${words({ weekday: 'short' })} ${time}`;
}

type PieceIn = OpenStack['pieces'][number];

/** A student's, or with everyone still graded with them who waits too. */
function pieceIn(
  classId: ClassId,
  assessmentId: AssessmentId,
  studentId: StudentId,
  waiting: readonly StudentId[],
): PieceIn {
  const members = gradedWith({ classId, studentId, assessmentId }).filter(id => waiting.includes(id));
  const sent = members
    .flatMap(id => ownSent(classId, assessmentId, id) ?? [])
    .sort((one, other) => millisOf(one) - millisOf(other));
  const [first = null] = sent;
  const sender = first?.student ?? studentId;
  return {
    studentId,
    members: [sender, ...members.filter(id => id !== sender)],
    sheet: sheetOf(classId, assessmentId, sender, first),
    pages: first ? pagesIn(first).length : 0,
    sent: first ? whenWords(classId, millisOf(first), Date.now()) : '',
    isLate: sent.some(({ isLate }) => isLate),
  };
}

export const readOpenStack = kept((classId: ClassId, assessmentId: AssessmentId): OpenStack => {
  const { waiting, notIn } = countsOn(classId, assessmentId);
  const pieces: PieceIn[] = [];
  for (const id of waiting)
    if (!pieces.some(({ members }) => members.includes(id))) pieces.push(pieceIn(classId, assessmentId, id, waiting));
  return { pieces, notIn: readStudents(classId, 'lastName').flatMap(({ id }) => (notIn.includes(id) ? [id] : [])) };
});
