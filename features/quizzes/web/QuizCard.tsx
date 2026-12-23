import { readAssessment } from '../../../data-api/assessments.ts';
import type { AssessmentId, ClassId, StudentId } from '../../../data-api/ids.ts';
import { useDoor } from '../../../data-api/useDoor.ts';
import type { Notice } from '../model/card.ts';
import { besides, noticeOf, openAt } from '../model/card.ts';
import { LABELS } from '../model/labels.ts';
import css from './QuizCard.module.css';
import { StudentList } from './StudentList.tsx';
import { StudentPanel } from './StudentPanel.tsx';
import { useQuiz } from './useQuiz.ts';

/** One quiz, a student at a time: what they answered, how it is marked, and what that suggests. To read, not to change. */
export function QuizCard(props: {
  readonly classId: ClassId;
  readonly assessmentId: AssessmentId;
  /** Who and which question the address names. */
  readonly asked: { readonly student: StudentId | null; readonly question: string | null };
  readonly onOpen: (id: StudentId) => void;
  /** The quiz in today's FullVision, which can grade it. */
  readonly todayPage: (id: StudentId | undefined) => string;
}) {
  const { classId, assessmentId, asked } = props;
  const title = useDoor(() => readAssessment(classId, assessmentId)?.title);
  const { quiz, came, tryAgain } = useQuiz(classId, assessmentId);
  const students = quiz && !quiz.hasCorrections ? quiz.students : [];
  const student = openAt(students, asked.student);
  const notice = came && noticeOf(came, quiz);
  return (
    <div className={css['page']}>
      <header className={css['bar']}>
        <h1 className={css['title']}>{title ?? LABELS.quiz}</h1>
        <a className={css['today']} href={props.todayPage(student?.id)}>
          {LABELS.gradeInToday}
        </a>
      </header>
      {notice && <Why notice={notice} onTryAgain={tryAgain} />}
      {!came && !quiz && (
        <p className={css['why']} role="status">
          {LABELS.reading}
        </p>
      )}
      {quiz && student && (
        <div className={css['split']}>
          <StudentList students={students} scoring={quiz.scoring} open={student.id} onOpen={props.onOpen} />
          <StudentPanel
            quiz={quiz}
            student={student}
            question={asked.question}
            {...besides(students, student)}
            onOpen={props.onOpen}
          />
        </div>
      )}
    </div>
  );
}

function Why({ notice, onTryAgain }: { readonly notice: Notice; readonly onTryAgain: () => void }) {
  return (
    <div className={css['why']} role={notice.canTryAgain ? 'alert' : undefined}>
      <h2>{notice.title}</h2>
      <p>{notice.hint}</p>
      {notice.canTryAgain && (
        <button type="button" className={css['button']} onClick={onTryAgain}>
          {LABELS.tryAgain}
        </button>
      )}
    </div>
  );
}
