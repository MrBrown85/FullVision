// The work waiting, in a stack for each assessment, as the Dashboard's Inbox and Start Grading take them.
import type { WorkSheet, WorkStack } from '../data-api/inbox.ts';
import { kept } from './changes.ts';
import type { AssessmentId, ClassId, StudentId } from './ids.ts';
import { toPageId, toStudentId } from './ids.ts';
import { layer } from './parts.ts';
import { quizWaiting } from './quizWaiting.ts';
import { partsIn, recordingIn } from './recorded.ts';
import { readListening } from './recordings.ts';
import type { Handin } from './sentWork.ts';
import { pagesIn } from './whatCame.ts';
import { classCounts, ownSent } from './workCounts.ts';

type Counts = ReturnType<typeof classCounts>[number];

export const millisOf = ({ at }: Pick<Handin, 'at'>): number => (at ? Date.parse(at) : 0);

/** A recording of theirs, or of the group they are in. */
function isRecorded(classId: ClassId, assessmentId: AssessmentId, studentId: StudentId): boolean {
  if (!layer().work.read(classId, assessmentId)?.takes.includes('recording')) return false;
  const sent = recordingIn({ classId, assessmentId, studentId });
  return sent !== null && partsIn(sent).length > 0;
}

export function sheetOf(
  classId: ClassId,
  assessmentId: AssessmentId,
  studentId: StudentId,
  sent: Handin | null,
): WorkSheet {
  const [page] = sent ? pagesIn(sent) : [];
  const pageId = page ? toPageId(page.id) : null;
  if (isRecorded(classId, assessmentId, studentId)) return { kind: 'recording', studentId, pageId: null };
  return { kind: pageId ? 'page' : sent?.onPaper ? 'paper' : 'none', studentId, pageId };
}

function quizStack(classId: ClassId, { id, title, toGrade, waiting }: Counts): WorkStack {
  const own = waiting.flatMap(studentId => quizWaiting(classId, id, studentId) ?? []);
  const times = own.map(({ sentAt }) => Date.parse(sentAt)).filter(at => at > 0);
  return {
    assessmentId: id,
    title,
    toGrade,
    studentIds: waiting,
    isLate: false,
    minutes: 0,
    newest: Math.max(0, ...times),
    since: times.length ? Math.min(...times) : null,
    top: { kind: 'none', studentId: waiting[0] ?? toStudentId('none'), pageId: null },
    quiz: { toAssess: own.reduce((sum, { toAssess }) => sum + toAssess, 0) },
  };
}

function toStack(classId: ClassId, counts: Counts): WorkStack {
  const { id, title, toGrade, waiting, isQuiz } = counts;
  if (isQuiz) return quizStack(classId, counts);
  const sent = waiting
    .flatMap(studentId => {
      const own = ownSent(classId, id, studentId);
      return own ? [{ studentId, own, at: millisOf(own) }] : [];
    })
    .sort((one, other) => other.at - one.at);
  const times = sent.map(({ at }) => at).filter(at => at > 0);
  const sheets = sent.map(({ studentId, own }) => sheetOf(classId, id, studentId, own));
  const top = sheets[0]?.kind === 'recording' ? sheets[0] : sheets.find(({ kind }) => kind !== 'none');
  return {
    assessmentId: id,
    title,
    toGrade,
    studentIds: waiting,
    isLate: sent.some(({ own }) => own.isLate),
    newest: Math.max(0, ...sent.filter(({ own }) => own.isByStudent).map(({ at }) => at)),
    since: times.length ? Math.min(...times) : null,
    top: top ?? { kind: 'none', studentId: waiting[0] ?? toStudentId('none'), pageId: null },
    minutes: top?.kind === 'recording' ? (readListening(classId)[id] ?? 0) : 0,
    quiz: null,
  };
}

/** The newest first, each by its oldest work, then by title. A quiz never goes ahead of late work: many send one at once,
 * and it would push the late work out of sight. */
export const stacksIn = kept((classId: ClassId): readonly WorkStack[] => {
  const stacks = classCounts(classId)
    .filter(({ toGrade }) => toGrade)
    .map(counts => toStack(classId, counts));
  const late = Math.min(...stacks.filter(({ isLate }) => isLate).map(({ since }) => since ?? Infinity));
  const placeOf = ({ quiz, since }: WorkStack) => (quiz ? Math.min(since ?? 0, late) : (since ?? 0));
  return stacks.sort(
    (a, b) =>
      placeOf(b) - placeOf(a) || Number(a.quiz !== null) - Number(b.quiz !== null) || (a.title < b.title ? -1 : 1),
  );
});
