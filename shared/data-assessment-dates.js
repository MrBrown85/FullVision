// @ts-check
/* shared/data-assessment-dates.js — an assessment's dates and its Late Work, moved together.

   moveAssessmentDates(cid, aid, { dateAssigned, dueDate, afterDue, acceptUntil })
   sets any of an assessment's date assigned, due date and Late Work
   (after_due, with accept_until for 'until'; any other value, 'term'
   included, is written as given). Fields left out keep what the piece has.
   It returns one promise, settled once both writes are queued.

   Why it exists. The two halves go to the server as two writes:
   update_assessment (the dates, shared/data-assessments.js) and
   set_assessment_student_work (Late Work, shared/data-student-work.js).
   The server refuses an Until day before the piece's due date, and when a
   due date moves past the Until day it turns the piece to Yes, Marked Late
   (migrations/2026120201_until_not_before_due.sql). So the writes must reach
   it in an order it accepts:
     - moving the due date later: Late Work first, then the dates;
     - moving it earlier (or clearing it): the dates first, then Late Work.
   Both carry the outbox key 'id:<aid>' (offline-queue.js sends one key's
   writes one at a time, in the order they were queued), so a retry or a
   replay after a reload keeps that order. Here the Late Work write is
   queued after the dates' (saveAssessments queues them a step later)
   when it must follow them.

   An Until day that would fall before the new due date is written as Yes,
   Marked Late, as the server would make it (shared/data-work-until.js), so
   this device and the server agree and an Undo has something to change.

   Bulk Edit's Dates… and Undo use it (teacher/assign-list-bulk.js); the
   calendar's drags and the form's Save are meant to. Demo Mode keeps both
   halves at once. */

/** @typedef {{ dateAssigned?: string, dueDate?: string | null, afterDue?: string, acceptUntil?: string | null }} AssessmentDates */

/** @param {any} v */
export function _assessmentDay(v) {
  return v ? String(v).slice(0, 10) : '';
}

/* What the piece's Late Work will be after the move: an Until day before
   the new due date becomes Yes, Marked Late, as the server makes it. */
/** @param {any} w @param {AssessmentDates} to @param {string} due */
export function _lateWorkAfterMove(w, to, due) {
  var after = 'afterDue' in to ? String(to.afterDue) : w.after_due;
  var until = after === 'until' ? _assessmentDay('acceptUntil' in to ? to.acceptUntil : w.accept_until) || null : null;
  if (after === 'until' && due && until && until < due) return { after_due: 'keep', accept_until: null };
  return { after_due: after, accept_until: until };
}

/**
 * @param {string} cid @param {string} aid @param {AssessmentDates} to
 * @returns {Promise<boolean>} false when the class has no such piece
 */
export function moveAssessmentDates(cid, aid, to) {
  var list = getAssessments(cid) || [];
  var a = list.find(function (/** @type {any} */ x) {
    return x && x.id === aid;
  });
  if (!a) return Promise.resolve(false);
  var day = _assessmentDay;
  var oldDue = day(a.dueDate || a.due_date);
  var newDue = 'dueDate' in to ? day(to.dueDate) : oldDue;
  var w = getAssessmentStudentWork(cid, aid, true);
  var late = _lateWorkAfterMove(w, to, newDue);
  var work = late.after_due !== w.after_due || late.accept_until !== (w.accept_until || null);
  var dates = ('dateAssigned' in to && day(to.dateAssigned) !== day(a.date || a.dateAssigned)) || newDue !== oldDue;

  function saveWork() {
    if (work) saveAssessmentStudentWork(cid, aid, Object.assign({}, w, late));
  }
  function saveDates() {
    if (!dates) return;
    if ('dateAssigned' in to) {
      a.date = day(to.dateAssigned);
      a.dateAssigned = a.date;
    }
    a.dueDate = newDue || undefined;
    saveAssessments(cid, list);
  }

  var later = !!newDue && (!oldDue || newDue > oldDue);
  if (later || !dates || !work) {
    saveWork();
    saveDates();
    return Promise.resolve(true);
  }
  // On a server the dates are queued a step later (a new dispatch for the
  // class): Late Work waits until they are. With no server, both at once.
  var dispatch = function () {
    return typeof _assessmentDispatchQueue !== 'undefined' ? _assessmentDispatchQueue[cid] : null;
  };
  var was = dispatch();
  saveDates();
  var queued = dispatch();
  if (!queued || queued === was) {
    saveWork();
    return Promise.resolve(true);
  }
  return Promise.resolve(queued).then(function () {
    saveWork();
    return true;
  });
}

// The bridge: the classic files read these as globals until each imports them.
Object.assign(window, { _assessmentDay, _lateWorkAfterMove, moveAssessmentDates });
