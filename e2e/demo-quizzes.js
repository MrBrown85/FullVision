/* Demo Mode's sample quizzes and the quizCard switch (Quiz Answers Board, G8). */

/* The switch on as a device turns it on, before the page loads, so Demo Mode starts as it does once G8 turns the
   switch on by default: two sample quizzes confirmed and returned, Plant Growth and the Growth Journal waiting. */
export function quizCardOn(page) {
  return page.addInitScript(() => {
    try {
      localStorage.setItem('fv-build-quizCard', '1');
    } catch (e) {
      /* storage blocked */
    }
  });
}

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
