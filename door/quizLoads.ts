// Quizzes and their answers come with the class, so asking for them only says whether they are here.
import type { QuizAnswersCame } from '../data-api/quizLoads.ts';
import type { AssessmentId, ClassId } from './ids.ts';
import { isHere } from './open.ts';
import { layer } from './parts.ts';

export type { QuizAnswersCame } from '../data-api/quizLoads.ts';

export function loadQuizAnswers(classId: ClassId, assessmentId: AssessmentId): Promise<QuizAnswersCame> {
  const work = layer().work.read(classId, assessmentId);
  const came = (): QuizAnswersCame => {
    if (!isHere(classId)) return 'not loaded';
    if (!work) return 'not in class';
    if (work.isDraft) return 'draft';
    return work.quiz ? 'here' : 'no quiz';
  };
  return Promise.resolve(came());
}

/** Every one the class has is here once the class is. */
export const loadEveryQuiz = (classId: ClassId): Promise<'here' | 'not loaded'> =>
  Promise.resolve(isHere(classId) ? 'here' : 'not loaded');
