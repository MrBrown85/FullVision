// @ts-check
/* student-grades.ts: gives the student's page what works out its grades, layer/grades/ through layer/student-page/. It is a
   file of its own so the page can draw before it comes (s/app.ts, GRADE_FILES). */
import { gradesOnPage } from '../layer/student-page/student-grades.ts';
import { StudentView } from './student-view.ts';

type Reply = Parameters<typeof gradesOnPage>[0];
StudentView.gradeWith(reply => {
  const page = gradesOnPage(reply as unknown as Reply);
  return {
    result: (aid, instead) => {
      const { kind, text, ...rest } = page.result(aid, (instead ?? undefined) as Parameters<typeof page.result>[1]);
      return { kind, text, word: '', ...rest };
    },
    get learning() {
      const { learning } = page;
      return learning && { ...learning, steps: [...learning.steps] as SvLearning['steps'] };
    },
  };
});
