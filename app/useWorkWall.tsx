import { useState } from 'react';
import type { AssessmentId, ClassId } from '../data-api/ids.ts';
import { hasWorkWall } from '../data-api/workWall.ts';
import { useDoor } from '../data-api/useDoor.ts';
import type { OpenGrader } from '../features/assignments/web/pageContext.ts';
import { RubricCard } from '../features/student/web/RubricCard.tsx';
import { Thumb, WritingThumb } from '../features/student/web/Thumb.tsx';
import { WorkWall } from '../features/work-wall/web/WorkWall.tsx';

/** The Work Wall over a page, with the Grader over that. `first` is open as the page opens. It goes when there is no work
    to show any more. */
export function useWorkWall(
  classId: ClassId,
  first: AssessmentId | null,
  leads: { readonly openGrader: OpenGrader; readonly addWorkPage: (id: AssessmentId) => string },
) {
  const [assessmentId, setAssessmentId] = useState(first);
  const isOn = useDoor(() => assessmentId !== null && hasWorkWall(classId, assessmentId));
  const box = assessmentId && isOn && (
    <WorkWall
      classId={classId}
      assessmentId={assessmentId}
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
