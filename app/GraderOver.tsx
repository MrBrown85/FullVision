import { Grader } from '../features/grader/web/Grader.tsx';
import type { GraderProps } from '../features/grader/web/useGrader.ts';
import { QuizLine } from '../features/quizzes/web/QuizLine.tsx';
import { quizAt } from './pages.ts';
import { useEditRubric } from './useEditRubric.tsx';
import { forWork, usePrintRubrics } from './usePrintRubrics.tsx';

const MARKED_LASTS = 10_000;

/** The Grader, and over it the print box or the rubric's editor. Closing either comes back to the Grader, which says who
    was marked as printed. */
export function GraderOver(props: Omit<GraderProps, 'onPrint' | 'onEditRubric' | 'quizLine'>) {
  const { place, tell } = props;
  const { classId } = place;
  const { print, box } = usePrintRubrics(classId, null, () => undefined);
  const editing = useEditRubric(classId, ({ words, change }) => tell({ words, lasts: MARKED_LASTS, change }));
  return (
    <>
      <Grader
        {...props}
        onPrint={({ assessmentId, studentId }) =>
          print(forWork(assessmentId, studentId), (words, change) => tell({ words, lasts: MARKED_LASTS, change }))
        }
        quizLine={({ assessmentId, studentId }) => (
          <QuizLine
            classId={classId}
            assessmentId={assessmentId}
            pageOf={onlyChanged => quizAt(classId, assessmentId, { onlyChanged, student: studentId })}
          />
        )}
        onEditRubric={({ assessmentId }) => editing.open(assessmentId)}
      />
      {box}
      {editing.box}
    </>
  );
}
