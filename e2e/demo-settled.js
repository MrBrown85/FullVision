/* Demo Mode since recordings and Work Together went on by default (Dec 1 2026) holds three groups asking on Light
   Refraction Lab and two more pieces with recordings waiting (shared/data-teams-demo.js, shared/seed-recordings.js).
   A spec about something else, which wants the sample as it was (only Light Refraction Lab waiting, each student
   alone), has the teacher say No to the groups (each student keeps what they added) and return the two pieces,
   in the page: `await page.evaluate(settleNewDemo)` once the sample has loaded. */
export const settleNewDemo = async () => {
  const cid = getActiveCourse();
  for (const piece of await TeamRequests.asking(cid))
    for (const g of piece.groups) await TeamRequests.answer(cid, piece.assessmentId, g.id, 'no', g.askedAt);
  const ids = getStudents(cid).map(s => s.id);
  for (const aid of ['sci8a22', 'sci8a23']) {
    GraderWork.workCounts(cid, aid, ids).ids.tograde.forEach(sid => Grader.setOverallComment(cid, sid, aid, 'Seen.'));
    const back = GraderWork.workCounts(cid, aid, ids).ids.toreturn;
    if (back.length) Grader.returnGrades(cid, aid, back);
  }
  // The Inbox's group cards are drawn from what TeamHooks last read: read again, and wait until none is left.
  if (typeof TeamHooks === 'undefined') return;
  TeamHooks.changed(cid);
  for (let i = 0; i < 40 && TeamHooks.inboxCards(cid); i++) await new Promise(r => setTimeout(r, 50));
};
