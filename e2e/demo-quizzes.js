/* A spec of the work pieces as their board draws the sample class (the Inbox's stacks, Assignments' counts): the
   class without its sample quizzes once the switch counts them, as tests/helpers/quiz-to-grade.js does for the unit
   tests. With the switch off this does nothing. Called once the
   sample class is loaded; the page is drawn again by the spec. */
export function dropSampleQuizzes(page, cid = 'sci8') {
  return page.evaluate(cid => {
    if (!window.GraderQuiz || !GraderQuiz.on()) return;
    saveAssessments(
      cid,
      getAssessments(cid).filter(a => !/^sci8-quiz-/.test(a.id)),
    );
  }, cid);
}
