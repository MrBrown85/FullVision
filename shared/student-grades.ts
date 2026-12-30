// @ts-check
/* student-grades.ts: gives the student's page what works out its grades, layer/grades/ through layer/student-page/. It is a
   file of its own so the page can draw before it comes (s/app.ts, GRADE_FILES). */
import { gradesOnPage } from '../layer/student-page/student-grades.ts';
import { StudentView } from './student-view.ts';

type Reply = Parameters<typeof gradesOnPage>[0];
StudentView.gradeWith(reply => {
  const { result, learning } = gradesOnPage(reply as unknown as Reply);
  const steps = learning && [...learning.steps];
  return {
    result: (aid, instead) => ({ ...result(aid, (instead ?? undefined) as Reply | undefined), word: '' }),
    learning: learning && { ...learning, steps: steps as SvLearning['steps'] },
  };
});
