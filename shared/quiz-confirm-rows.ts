// @ts-check
/* What Confirm would confirm: one row a student who sent it, for
   GraderWork.quizConfirmPlan. A changed level goes in its place. A
   student with an answer still waiting is left out whole (waiting 1). */
export function confirmRows(m: QzResultsModel) {
  return m.students
    .filter(function (s: QzResultsStudent) {
      return s.sug.tries.length > 0;
    })
    .map(function (s: QzResultsStudent) {
      var waiting = s.sug.waiting > 0 ? 1 : 0;
      var levels = s.cells
        .filter(function (c) {
          return c.state === 'level' && !waiting;
        })
        .map(function (c) {
          return { tagId: c.tagId, level: c.shown!.level, mod: c.shown!.mod || 0, suggested: c.level };
        });
      return {
        sid: s.sid,
        attemptId: s.sug.counted ? s.sug.counted.attempt_id : null,
        marked: s.sug.marked,
        prior: s.confirmed ? { attempt_id: s.confirmed.attempt_id, marked: s.confirmed.marked } : null,
        levels: levels,
        points: m.points ? s.sug.score : null,
        outOf: m.points ? s.sug.outOf : null,
        waiting: waiting,
      };
    });
}
