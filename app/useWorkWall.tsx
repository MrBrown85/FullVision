import { useRouter } from '@tanstack/react-router';
import { useEffect, useState } from 'react';
import type { AssessmentId, ClassId } from '../data-api/ids.ts';
import { hasWorkWall } from '../data-api/workWall.ts';
import { useDoor } from '../data-api/useDoor.ts';
import type { OpenGrader } from '../features/assignments/web/pageContext.ts';
import { RubricCard } from '../features/student/web/RubricCard.tsx';
import { Thumb, WritingThumb } from '../features/student/web/Thumb.tsx';
import type { WallShow } from '../features/work-wall/model/wall.ts';
import { WorkWall } from '../features/work-wall/web/WorkWall.tsx';

/** The wall that was open as its page was left, for Add Work. Back opens it again. */
let left: { readonly at: number; readonly classId: ClassId; readonly assessmentId: AssessmentId } | null = null;

/** The Work Wall over a page, with the Grader over that. `first` is open as the page opens, on `firstShow`. It goes when there is no work
    to show any more. */
export function useWorkWall(
  classId: ClassId,
  first: AssessmentId | null,
  firstShow: WallShow,
  leads: { readonly openGrader: OpenGrader; readonly addWorkPage: (id: AssessmentId) => string },
) {
  const { history } = useRouter();
  const at = history.location.state.__TSR_index;
  const [assessmentId, setAssessmentId] = useState(
    () => first ?? (left?.at === at && left.classId === classId ? left.assessmentId : null),
  );
  useEffect(() => {
    left = assessmentId && { at, classId, assessmentId };
    // oxlint-disable-next-line react-hooks/exhaustive-deps -- where it was opened, not where the page is going
  }, [assessmentId, classId]);
  const isOn = useDoor(() => assessmentId !== null && hasWorkWall(classId, assessmentId));
  const box = assessmentId && isOn && (
    <WorkWall
      classId={classId}
      assessmentId={assessmentId}
      firstShow={assessmentId === first ? firstShow : 'all'}
      addWorkPage={leads.addWorkPage(assessmentId)}
      onGrade={(students, student, opener) => leads.openGrader(assessmentId, students, student, opener)}
      picture={(studentId, page, alt) => <Thumb cell={{ classId, studentId, assessmentId }} page={page} alt={alt} />}
      writing={(lines, label) => <WritingThumb lines={lines} label={label} />}
      rubric={studentId => <RubricCard classId={classId} studentId={studentId} assessmentId={assessmentId} />}
      onClose={() => setAssessmentId(null)}
    />
  );
  return { box, openWall: setAssessmentId };
}
