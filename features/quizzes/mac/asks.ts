// What a quiz's page asks before it does it, for the Mac: Confirm, Update, Show Answers to Everyone, Reopen, and what is
// done to a question for the whole class. Each ends with '' when it was answered No, "done", or what to say.
import type { AssessmentId, ClassId, StudentId } from '../../../data-api/ids.ts';
import type { QuizStep } from '../../../data-api/quizConfirm.ts';
import { confirmQuiz, readQuizPlan, stepKeys, updateQuiz } from '../../../data-api/quizConfirm.ts';
import { readGivenTo } from '../../../data-api/blocks.ts';
import { returnGrades } from '../../../data-api/returns.ts';
import { reopenFor, showAnswers } from '../../../data-api/quizGrading.ts';
import type { ForEveryone, QuestionAt, RowAt } from '../../../data-api/quizQuestions.ts';
import { countAsRight, readQuizQuestions, setForEveryone } from '../../../data-api/quizQuestions.ts';
import { readQuiz } from '../../../data-api/quizzes.ts';
import { startTalk, yesOrCancel } from '../../../data-api/talk.ts';
import { countAsk, dropAsk, fullPointsAsk, reopenAsk, showAnswersAsk, updateAsk, updatedWords } from '../model/asks.ts';
import { act } from './acts.ts';
import { readQuizTitle, toGiveBack } from './page.ts';

interface Ask {
  readonly title: string;
  readonly message: string;
  readonly yes: string;
}

/** Asks, then does it. With nothing to ask there is nothing to do. */
const asking = (ask: Ask | null | undefined, doing: () => Promise<string>): string =>
  startTalk(async talk => {
    if (!ask) return '';
    const { button } = await talk.ask(yesOrCancel(ask.title, ask.message, ask.yes));
    return button === 'yes' ? (await doing()) || 'done' : '';
  });

export function quizConfirming(classId: ClassId, assessmentId: AssessmentId, steps: readonly QuizStep[]): string {
  const keys = stepKeys(steps);
  return asking(readQuizPlan(classId, assessmentId, keys)?.confirm, () =>
    act({ classId, assessmentId }, () => confirmQuiz(classId, assessmentId, keys)),
  );
}

export function quizUpdating(classId: ClassId, assessmentId: AssessmentId): string {
  const [plan, quiz] = [readQuizPlan(classId, assessmentId, []), readQuiz(classId, assessmentId)];
  const title = readQuizTitle(classId, assessmentId);
  return asking(plan && quiz && updateAsk(plan, quiz.scoring, title), async () => {
    let says = '';
    const refused = await act({ classId, assessmentId }, () => {
      const did = updateQuiz(classId, assessmentId);
      if (quiz && did?.hasMoved) says = updatedWords(did, quiz.scoring);
    });
    return refused || says;
  });
}

export const quizReturning = (classId: ClassId, assessmentId: AssessmentId): string =>
  asking(toGiveBack(classId, assessmentId, readQuizPlan(classId, assessmentId, [])?.holds === true), () =>
    act({ classId, assessmentId }, () => {
      returnGrades(classId, assessmentId, readGivenTo(classId, assessmentId));
    }),
  );

export const quizShowing = (classId: ClassId, assessmentId: AssessmentId): string =>
  asking(showAnswersAsk, () => act({ classId, assessmentId }, () => showAnswers(classId, assessmentId)));

export function quizReopening(classId: ClassId, assessmentId: AssessmentId, studentId: StudentId): string {
  const student = readQuiz(classId, assessmentId)?.students.find(({ id }) => id === studentId);
  return asking(student && reopenAsk(student), () =>
    act({ classId, assessmentId }, () => reopenFor(classId, assessmentId, studentId)),
  );
}

const questionAt = ({ classId, assessmentId, questionId }: QuestionAt) =>
  readQuizQuestions(classId, assessmentId).find(({ id }) => id === questionId);

export function quizForEveryone(at: QuestionAt, to: ForEveryone): string {
  const question = questionAt(at);
  return asking(question && (to === 'dropped' ? dropAsk(question) : fullPointsAsk(question)), () =>
    act(at, () => setForEveryone(at, to)),
  );
}

export function quizCounting(at: RowAt): string {
  const question = questionAt(at);
  const rows = question ? [...question.rows, ...question.once] : [];
  const row = [...rows, ...rows.flatMap(({ others }) => others)].find(({ id }) => id === at.rowId);
  return asking(question && row && countAsk(question, row), () => act(at, () => countAsRight(at, true)));
}
