import { readAssessment } from '../../../data-api/assessments.ts';
import type { AssessmentId, ClassId } from '../../../data-api/ids.ts';
import type { Quiz } from '../../../data-api/quizzes.ts';
import { useDoor } from '../../../data-api/useDoor.ts';
import { Nothing } from '../../../ui/Nothing.tsx';
import { useQuestion } from '../../../ui/useQuestion.tsx';
import type { QuizShow, QuizView } from '../model/card.ts';
import { changedOnly, noticeOf, sentWords, shownOnly, viewAt } from '../model/card.ts';
import { LABELS } from '../model/labels.ts';
import { Bar } from './Bar.tsx';
import { ByCompetency } from './ByCompetency.tsx';
import { ByQuestion } from './ByQuestion.tsx';
import { ByStudent } from './ByStudent.tsx';
import css from './QuizCard.module.css';
import type { Place } from './useGrading.ts';
import { useGrading } from './useGrading.ts';
import { useQuiz } from './useQuiz.ts';
import { useShown } from './useShown.ts';

interface Props {
  readonly classId: ClassId;
  readonly assessmentId: AssessmentId;
  readonly place: Place;
  /** Lists only the students whose grade has changed, or who sent fixes. */
  readonly onlyChanged: boolean;
  /** Lists only the students the Assignments page's Show means. */
  readonly show: QuizShow | null;
  readonly onGo: (place: Place) => void;
  readonly onShowAll: () => void;
}

/** One quiz, graded a student, a question or a competency at a time. */
export function QuizCard(props: Props) {
  const { classId, assessmentId } = props;
  const title = useDoor(() => readAssessment(classId, assessmentId)?.title) ?? LABELS.quiz;
  const { quiz, came, tryAgain } = useQuiz(classId, assessmentId);
  const notice = came && noticeOf(came);
  return (
    <div className={css['page']}>
      <header className={css['top']}>
        <h1 className={css['title']}>{title}</h1>
        {quiz && <p>{sentWords(quiz)}</p>}
      </header>
      {notice && <Nothing hint={notice.hint} title={notice.title} onTryAgain={notice.canTryAgain ? tryAgain : null} />}
      {!came && !quiz && (
        <p className={css['why']} role="status">
          {LABELS.reading}
        </p>
      )}
      {quiz && <Graded {...props} title={title} quiz={quiz} />}
    </div>
  );
}

function Graded(props: Props & { readonly title: string; readonly quiz: Quiz }) {
  const { classId, assessmentId, title, quiz, place } = props;
  const { ask, box } = useQuestion();
  const grading = useGrading({ classId, assessmentId, title, quiz, ask, go: props.onGo });
  const shown = useShown(classId, assessmentId, props.show);
  if (!grading) return null;
  const { students } = quiz;
  const only = props.onlyChanged ? changedOnly(students, grading.plan) : shownOnly(students, props.show, shown);
  const view: QuizView = viewAt(place.view, quiz.scoring);
  return (
    <>
      <Bar grading={grading} view={view} />
      {view === 'student' && <ByStudent grading={grading} place={place} only={only} onShowAll={props.onShowAll} />}
      {view === 'question' && <ByQuestion grading={grading} asked={place.question} />}
      {view === 'competency' && <ByCompetency grading={grading} only={only} onShowAll={props.onShowAll} />}
      {box}
    </>
  );
}
