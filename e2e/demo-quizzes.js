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

/* Demo Mode without its first-load confirm and return of two sample quizzes (seedDemoQuizReturned, with the switch
   on) and of the quizTypes samples (seedDemoQuizTypesReturned): each step is marked done before the app reads it, as Reset Demo Data's next load would find it, so the sample
   class's grades are what they were before the switch, and every sample quiz waits to be graded. For a spec of
   grading in the card, which wants them waiting, and for a spec that pins the sample class's grades (a grading
   setting, Write Comments, Print Grades), whose subject is not the quizzes. With the switch off it changes nothing.
   Called before the page loads. */
export function sampleQuizzesUnreturned(page) {
  return page.addInitScript(() => {
    try {
      if (localStorage.getItem('gb-demo-mode') === '1' && localStorage.getItem('gb-demo-quiz-returned') == null)
        localStorage.setItem('gb-demo-quiz-returned', '1');
      // And the quizTypes samples' (seedDemoQuizTypesReturned).
      if (localStorage.getItem('gb-demo-mode') === '1' && localStorage.getItem('gb-demo-quiz-types-returned') == null)
        localStorage.setItem('gb-demo-quiz-types-returned', '1');
    } catch (e) {
      /* storage blocked */
    }
  });
}

/* The switch on and every sample quiz still to grade: quizCardOn and sampleQuizzesUnreturned. */
export async function quizzesWaiting(page) {
  await quizCardOn(page);
  await sampleQuizzesUnreturned(page);
}

/* With the switch on, the sample quizzes count in To Grade, the Inbox and To Return like any other work. A spec whose
   page must have nothing waiting grades them as a teacher would, through the app's own calls: every written answer
   given its points, the suggested levels or scores confirmed, then returned. With the switch off a quiz waits for
   nothing and this does nothing. Called once the sample class is loaded. */
export function gradeSampleQuizzes(page, cid = 'sci8') {
  return page.evaluate(async cid => {
    if (!window.GraderQuiz || !GraderQuiz.on()) return;
    const ids = getStudents(cid).map(s => s.id);
    for (const a of getAssessments(cid)) {
      const quiz = QuizData.get(cid, a.id);
      if (!quiz || !GraderQuiz.work(cid, a.id)) continue;
      // Every answer the key leaves waiting, as the card lists them: a written answer, a Short Answer the key does not
      // take (To Assess) and a Number With a Unit missing its unit (To Assess). One assessed by level (T8) is given a
      // level, any other its points.
      const byLevel = {};
      quiz.questions.forEach(q => (byLevel[q.id] = q.kind === 'text' && quizByLevel(q)));
      for (const s of QuizResults.model(cid, a.id).students)
        for (const t of s.sug.tries)
          for (const [qid, mark] of Object.entries(t.questions))
            if (mark.result !== 'waiting') continue;
            else if (byLevel[qid]) await QuizTries.level(cid, a.id, t.attempt_id, qid, 3);
            else await QuizTries.mark(cid, a.id, t.attempt_id, qid, 1, null);
      const model = QuizResults.model(cid, a.id);
      Grader.confirmQuiz(cid, a.id, GraderWork.quizConfirmPlan(cid, a.id, QuizResults.confirmRows(model)));
      // Every student's draft on it, as Demo Mode's own confirm-and-return does (seedDemoQuizReturned).
      Grader.returnGrades(cid, a.id, ids);
    }
  }, cid);
}

/* A spec of the work pieces as their board draws the sample class (the Inbox's stacks, Assignments' counts): the
   class without its sample quizzes once the switch counts them, as tests/helpers/quiz-to-grade.js does for the unit
   tests. The quizzes in the Inbox and on Assignments have specs of their own (e2e/dashboard-inbox-quiz.spec.js,
   e2e/quiz-card*.spec.js, e2e/quiz-demo-to-grade.spec.js). With the switch off this does nothing. Called once the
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

/* The Inbox as it was before the quizTypes switch (Dec 8 2026): Plant Words Check, the one type sample Demo Mode leaves
   waiting (seedDemoQuizTypesReturned), graded as gradeSampleQuizzes grades a quiz, so its stack goes. For a spec of the
   Dashboard's row whose room depends on how many stacks the Inbox has. Called once the sample class is loaded. */
export function settleTypeSamples(page, cid = 'sci8') {
  return page.evaluate(async cid => {
    const aid = 'sci8-quiz-plant-words';
    if (!window.GraderQuiz || !GraderQuiz.on() || !QuizData.get(cid, aid) || !GraderQuiz.work(cid, aid)) return;
    for (const s of QuizResults.model(cid, aid).students)
      for (const t of s.sug.tries)
        for (const [qid, mark] of Object.entries(t.questions))
          if (mark.result === 'waiting') await QuizTries.mark(cid, aid, t.attempt_id, qid, 1, null);
    const rows = QuizResults.confirmRows(QuizResults.model(cid, aid));
    Grader.confirmQuiz(cid, aid, GraderWork.quizConfirmPlan(cid, aid, rows));
    Grader.returnGrades(
      cid,
      aid,
      getStudents(cid).map(s => s.id),
    );
  }, cid);
}
