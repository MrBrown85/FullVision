import type { AssessmentId, ClassId, StudentId } from '../../../data-api/ids.ts';
import { readToReturn, returnGrades } from '../../../data-api/returns.ts';
import { useDoor } from '../../../data-api/useDoor.ts';
import { useQuestion } from '../../../ui/useQuestion.tsx';
import { returnName, returnTitle } from '../model/titleMenu.ts';
import css from './ReturnButton.module.css';

/** Return 3 Graded, under a title, while there are grades to return. Its words name no one, so it asks first and says who. */
export function ReturnButton(props: {
  readonly classId: ClassId;
  readonly assessmentId: AssessmentId;
  readonly students: readonly StudentId[];
  /** The button goes with the last draft. */
  readonly onReturned: () => void;
}) {
  const { classId, assessmentId, students } = props;
  const waiting = useDoor(() => readToReturn(classId, assessmentId, students));
  const { box, ask } = useQuestion();
  if (!waiting) return null;
  const count = waiting.students.length;
  const press = async (): Promise<void> => {
    const message = [waiting.who, waiting.leftOut].filter(Boolean).join(' ');
    const isYes = await ask({ title: returnTitle(count), message, yes: returnName(count) });
    if (isYes && returnGrades(classId, assessmentId, students)) props.onReturned();
  };
  return (
    <>
      <button
        type="button"
        className={css['return']}
        title={waiting.who}
        onClick={() => {
          press().catch(reportError);
        }}
      >
        {returnName(count)}
      </button>
      {box}
    </>
  );
}
