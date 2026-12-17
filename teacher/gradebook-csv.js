// @ts-check
/* gradebook-csv.js — the Gradebook's Export CSV (Scores tab toolbar).
   Moved from teacher/page-gradebook.js on 2026-11-12. */
export const GradebookCsv = (function () {
  'use strict';

  /* Handed over by PageGradebook (configure) just before each export. */
  /**
   * @typedef {{
   *   _getStudentLetterData: (cid: string, sid: string) => { S: string | null, R: number | null },
   *   _getDisplayedFinalPercent: (cid: string, sid: string) => number | null,
   *   _csvAverageText: (cid: string, a: FvAssessment, stats: FvColumnStats | null) => string
   * }} CsvFns
   */
  /** @type {string} */
  var activeCourse;
  /** @type {CsvFns['_getStudentLetterData']} */
  var _getStudentLetterData;
  /** @type {CsvFns['_getDisplayedFinalPercent']} */
  var _getDisplayedFinalPercent;
  /** @type {CsvFns['_csvAverageText']} */
  var _csvAverageText;

  /** @param {string} cid @param {CsvFns} fns */
  function configure(cid, fns) {
    activeCourse = cid;
    _getStudentLetterData = fns._getStudentLetterData;
    _getDisplayedFinalPercent = fns._getDisplayedFinalPercent;
    _csvAverageText = fns._csvAverageText;
  }

  /* ── Scores tab: CSV export ─────────────────────────────── */
  /* A score as the CSV prints it: what the Scores view shows, as plain text. */
  /** @param {CalcCell} cell */
  function _csvCellText(cell) {
    if (cell.kind === 'status') return /** @type {string} */ (cell.status);
    if (cell.kind === 'complete') return cell.mark === 'complete' ? 'Complete' : 'Incomplete';
    if (cell.kind === 'points') return formatPoints(cell.value);
    if (cell.kind === 'level') return formatLevelAs(null, cell.value, 'proficiency');
    if (cell.kind === 'dibels') return cell.dibels ? cell.text : '';
    return '';
  }

  function exportScoresCSV() {
    var cid = activeCourse;
    var students = sortStudents(getStudents(cid), 'lastName');
    // The export matches the page: the year so far.
    var assessments = getAssignedAssessments(cid)
      .slice()
      .sort(function (/** @type {FvAssessment} */ a, /** @type {FvAssessment} */ b) {
        return (b.date || '').localeCompare(a.date || '');
      });
    var sections = getSections(cid);
    var grouped = getGroupedSections(cid);
    var hasGroups = grouped.groups.some(function (/** @type {{ sections: unknown[] }} */ g) {
      return g.sections.length > 0;
    });
    var isLetter = courseShowsLetterGrades(COURSES[cid]);

    // Build header
    var headers = ['Student'];
    if (hasGroups) {
      grouped.groups.forEach(function (/** @type {{ group: { id: string, name: string }, sections: unknown[] }} */ gi) {
        if (gi.sections.length > 0) headers.push(gi.group.name + ' (Group Avg)');
      });
    }
    sections.forEach(function (/** @type {{ shortName?: string, name: string }} */ sec) {
      headers.push(sec.shortName || sec.name);
    });
    headers.push('Overall', 'Final %');
    if (isLetter) headers.push('Grade');
    assessments.forEach(function (/** @type {FvAssessment} */ a) {
      headers.push(a.title + ' (' + (a.date || '') + ')');
    });

    var rows = [headers];
    students.forEach(function (/** @type {FvStudent} */ s) {
      var row = [fullName(s)];
      // Group averages
      if (hasGroups) {
        grouped.groups.forEach(
          function (/** @type {{ group: { id: string, name: string }, sections: unknown[] }} */ gi) {
            if (gi.sections.length === 0) return;
            row.push(formatLevel(cid, getGroupProficiency(cid, s.id, gi.group.id), ''));
          },
        );
      }
      // Individual sections
      sections.forEach(function (/** @type {{ id: string }} */ sec) {
        row.push(formatLevel(cid, getSectionProficiency(cid, s.id, sec.id), ''));
      });
      // Overall as the gradebook's Overall column shows it, then the final %
      var letterData = _getStudentLetterData(cid, s.id);
      row.push(studentGradeSummary(cid, s.id, viewedReportTerm(cid)).text);
      // The % as the class shows it (whole or one decimal), as the Grade column has it.
      var finalPct = _getDisplayedFinalPercent(cid, s.id);
      row.push(finalPct != null ? formatCoursePercent(cid, finalPct) : '');
      if (isLetter) row.push(letterData.S ? letterData.S + ' (' + letterData.R + '%)' : '');
      // Assessment scores, as the Scores view shows them (calc.js)
      assessments.forEach(function (/** @type {FvAssessment} */ a) {
        row.push(_csvCellText(assessmentCellValue(cid, s.id, a)));
      });
      rows.push(row);
    });
    // Class Average under each assessment, by calc.js's one column rule
    var avgRow = ['Class Average'];
    for (var pad = 1; pad < headers.length - assessments.length; pad++) avgRow.push('');
    assessments.forEach(function (/** @type {FvAssessment} */ a) {
      avgRow.push(_csvAverageText(cid, a, classColumnAverage(cid, students, { assessment: a })));
    });
    rows.push(avgRow);

    var csv = rows
      .map(function (r) {
        return r
          .map(function (c) {
            return '"' + String(c).replace(/"/g, '""') + '"';
          })
          .join(',');
      })
      .join('\n');
    var blob = new Blob([csv], { type: 'text/csv' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = (COURSES[cid] ? COURSES[cid].name : 'gradebook') + '_scores.csv';
    a.click();
    URL.revokeObjectURL(url);
  }

  return {
    configure: configure,
    exportScoresCSV: exportScoresCSV,
  };
})();

window.GradebookCsv = GradebookCsv; // bridge until the classic files that read it import it
