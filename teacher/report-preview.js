// @ts-check
/* report-preview.js — lays the class's report into #rb-preview (ReportSheets.renderPreview). */
export const ReportPreview = (function () {
  'use strict';

  /* Lays the students into #rb-preview. opts.students is the list to
     show; without it, selectedStudentIds filters the class (null means
     everyone). opts.layout: One Report's layout (ReportOne.layoutWith). */
  /** @param {{ cid: string, students?: FvStudent[], selectedStudentIds?: string[] | null, paper?: string, layout: RsLayoutFn, onSheets?: (summary: RsSummary) => void }} opts */
  function renderReportPreview(opts) {
    var preview = document.getElementById('rb-preview');
    if (!preview) return;
    var cid = opts.cid;
    var allStudents = sortStudents(getStudents(cid), 'lastName');
    var students = Array.isArray(opts.students)
      ? opts.students
      : opts.selectedStudentIds === null || opts.selectedStudentIds === undefined
        ? allStudents
        : allStudents.filter(function (/** @type {{ id: string }} */ s) {
            return /** @type {string[]} */ (opts.selectedStudentIds).includes(s.id);
          });
    // The set the report is drawn from: a class whose every grade is still a draft has no report data yet.
    var allScoresObj = ReportScores.getScores(cid);
    var hasAnyScores = Object.values(allScoresObj).some(function (arr) {
      return (
        Array.isArray(arr) &&
        arr.some(function (s) {
          return s.score > 0;
        })
      );
    });
    if (!hasAnyScores) {
      preview.innerHTML =
        '<div class="empty-state"><div class="empty-state-title">No report data yet</div><div class="empty-state-text">Score some assignments to generate progress reports.</div></div>';
    } else if (students.length === 0) {
      preview.innerHTML = '<div class="empty-state"><div class="empty-state-title">No students selected</div></div>';
    } else {
      var summary = ReportSheets.renderPreview({
        cid: cid,
        students: students,
        ctx: ReportBlocks.reportContext(),
        preview: preview,
        paper: opts.paper || 'letter',
        layout: opts.layout,
      });
      if (typeof opts.onSheets === 'function') opts.onSheets(summary);
      return;
    }
    preview.classList.remove('report-sheets-on');
    if (typeof ReportSheets !== 'undefined') ReportSheets.clearPageStyle();
  }

  return {
    renderReportPreview: renderReportPreview,
  };
})();

window.ReportPreview = ReportPreview; // bridge until the classic files that read it import it
