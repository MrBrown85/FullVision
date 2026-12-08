/* What the class's sample quizzes add to To Grade: Demo Mode makes them while the quizCard switch is on (default
   since G8), and every class-wide count includes them. */
export function quizToGrade(cid) {
  return GraderWork.classWorkCounts(cid)
    .pieces.filter(p => /^sci8-quiz-/.test(p.aid))
    .reduce((n, p) => n + p.tograde, 0);
}

/* A test of the Inbox's work pieces: the class without its sample quizzes, which have their own tests. */
export function dropSampleQuizzes(cid) {
  saveAssessments(
    cid,
    getAssessments(cid).filter(a => !/^sci8-quiz-/.test(a.id)),
  );
}
