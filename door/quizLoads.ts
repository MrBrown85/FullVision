// Quizzes and their answers come with the class, so asking for them only says whether they are here.
import type { AssessmentId, ClassId } from './ids.ts';
import { isHere } from './open.ts';
import { layer } from './parts.ts';
import { sendNow } from './sending.ts';

/** here: `readQuiz` has them.
    failed: they could not be read. What was read before still stands. The only one that means "try again".
    paused: cloud sync is paused, so nothing was asked. What was read before still stands.
    off: this class has no quizzes, with its Student Page off or on a server that keeps none.
    not loaded: the class isn't open yet, so nothing is known of its assessments.
    not in class: no such assessment there.
    draft: not assigned yet, so nobody has answered.
    unsent: the assessment is on this device only so far, and so is any quiz it has.
    no quiz: it has none. */
export type QuizAnswersCame =
  'here' | 'failed' | 'paused' | 'off' | 'not loaded' | 'not in class' | 'draft' | 'unsent' | 'no quiz';

function came(classId: ClassId, assessmentId: AssessmentId): QuizAnswersCame {
  if (!isHere(classId)) return 'not loaded';
  const work = layer().work.read(classId, assessmentId);
  if (!work) return 'not in class';
  if (work.isDraft) return 'draft';
  return work.quiz ? 'here' : 'no quiz';
}

/** One this device doesn't know may have been made on another a moment ago, so the server is asked before saying so. */
export async function loadQuizAnswers(classId: ClassId, assessmentId: AssessmentId): Promise<QuizAnswersCame> {
  const now = came(classId, assessmentId);
  if (now === 'here' || now === 'not loaded') return now;
  await sendNow(classId).catch(() => undefined);
  return came(classId, assessmentId);
}

/** Every one the class has is here once the class is. */
export const loadEveryQuiz = (classId: ClassId): Promise<'here' | 'not loaded'> =>
  Promise.resolve(isHere(classId) ? 'here' : 'not loaded');
