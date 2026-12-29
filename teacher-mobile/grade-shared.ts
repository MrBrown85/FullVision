// @ts-check
/* grade-shared.ts — what the Grade tab's list, card and work share: whether the class holds grades, an
   assessment by its id, and the grading screen as it stands now (one copy, which its files read and write). */

/* The grading screen as it stands: one copy, read and written by the files that draw and work it. */
export const Grading = {
  _currentIdx: 0,
  _undoStack: [] as PhoneUndoEntry[],
  _scrollRAF: null as number | null,
  // The card a jump is sliding to: the cards it passes on the way never
  // become the one on screen. A second after the jump the cards rule again,
  // so a finger that stops the slide is followed.
  _jumpTo: null as number | null,
  _jumpTimer: null as number | null,
  // Rubric view per assessment (true unless Tags is chosen) and the
  // Advanced Rubric checklists open, keyed sid:aid:critId.
  _rubricView: {} as Record<string, boolean>,
  _openChecks: {} as Record<string, boolean>,
  /* Grading only the work waiting (S7-F2: the row menu's Grade the N
     Waiting, a To Grade row): the students are fixed when the screen
     opens, so a card graded on the way stays in the strip and Return and
     Next goes to the next student in it. */
  _onlyAid: null as string | null,
  _onlyIds: null as string[] | null,
  _onlyOrdered: false, // _onlyIds is an order to keep (the Work Wall's), not a filter
  /* The grader on one student's work (S7-F4: Grade on a To Grade row):
     { cid, sid, aids, kinds } with the student's pieces fixed when it
     opens, a tab for each, one card at a time. Null otherwise. */
  _student: null as GradeSwiperStudent | null,
  _swiperCid: null as string | null,
  _swiperAid: null as string | null,
  // Set while the next card slides in after Return and Next.
  _returnSliding: null as number | null,
  // The cards' units as renderSwiper drew them: a save does not sort the class again.
  _drawn: null as { cid: string; aid: string; units: PhoneGradeUnit[] } | null,
  _revisionBusy: false,
  _revisionMsg: null as string | null,
  // Not-in cards whose criteria were opened from Grade From Paper, by "sid:aid".
  _paperOpen: {} as Record<string, boolean>,
  _commentTimers: {} as Record<string, number>,
  _caughtUp: false,
};

export type GradeSwiperStudent = { cid: string; sid: string; aids: string[]; kinds: string[] };

/* The tab is two parts, which share only the two helpers below:
     - the list (List): the assessments under Recent, To Return and All,
       the filter sheet, and the To Return lists, the tab's and the
       student card's;
     - the grader (Speed): one assessment's cards, the strip of students,
       every write, and Return and Next. The place on a card where the
       student's work shows is teacher-mobile/grade-photos.js's.
     MGrade is the two together, as shell.js and the card widgets use it. */

/* ── Draft and Returned (S1-F3) ───────────────────────────────
     In a class whose student page is on (the build switch) and that returns
     grades When I Return Them, a grade is a draft until it is returned
     (shared/grade-state.js). The phone then has three more things:
     - the grading screen's bar above the tab bar: the Draft mark, "Saved.
       Not returned yet." and Return and Next, or "Returned Nov 3";
     - the Grade tab's To Return list: each assessment with drafts, who is
       waiting, and Return N, which asks first;
     - the student card's To Return list (teacher-mobile/card-widgets.js).
     In any other class none of it is drawn and nothing here runs past
     _holdsGrades: the phone's HTML is what it was
     (tests/phone-return.test.js).

     Every count is GradeState.draftsIn, which asks GradeState.stateOf, as
     the desktop's grader, gradebook and Class Settings do: a Missing or
     Excused piece is never a draft, a DIBELS benchmark has no state, and
     the To Return list's rows add up to GradeState.draftsWaiting. Every
     return goes through Grader.returnGrades.

     Who a Return returns (pair and group partners included), the line of
     names and the question's words are shared/grade-state.js's, as they
     are the gradebook's (S1-T5). */
export function _holdsGrades(cid: string) {
  if (!cid || typeof getReturnSettings !== 'function' || !window.GradeState) return false;
  var klass = getReturnSettings(cid);
  return !!klass.student_page && GradeState.holds(klass);
}
export function _assessmentById(cid: string, aid: string | null | undefined) {
  return (
    (getAssignedAssessments(cid) || []).find(function (a: FvAssessment) {
      return a.id === aid;
    }) || null
  );
}
