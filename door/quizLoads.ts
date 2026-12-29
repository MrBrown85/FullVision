// Quizzes and their answers come with the class, so asking for them only says whether they are here.
import type { QuizAnswersCame } from '../data-api/quizLoads.ts';
import type { AssessmentId, ClassId } from './ids.ts';
import { isHere } from './open.ts';
import { layer } from './parts.ts';
import { sendNow } from './sending.ts';

export type { QuizAnswersCame } from '../data-api/quizLoads.ts';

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
