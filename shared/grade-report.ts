// @ts-check
/* grade-report.js — the grade parts One Report (report-one.js) prints:
   the Assessments list (listPart), one row per assessment in the year to
   date as of the report's end; the summary by category (summaryHtml);
   the course grade line, Overall Proficiency in a Proficiency class
   (termHtml); and the Feedback Pages after the report (feedbackPages,
   drawn on sides by sideHtml). It also reads a class's saved Quick Report
   choices (options), which ReportOne.fromGrade opens as a model.

   A row's columns follow the class's grading style (DECISIONS, "The
   Quick Report's columns", 2026-11-12): in a Proficiency class Date,
   Assignment, Category and Result, the Result what the piece was assessed
   in ("Developing +", "8 / 10", Complete, Missing, Excused); a Both class
   adds Percent; a Letter class prints Score, Out Of, % and the note, as it
   always has. Work not yet assessed leaves its Result (or Score) blank.

   Feedback Pages: a card for every assessment with a rubric or written
   feedback (ReportFeedback.forStudent and .cardHtml), down two columns,
   on as many sides as they need. Each card is measured at the column's
   width and the columns are filled by those heights (packColumns); a
   card never splits, except a rubric taller than a whole column, which
   splits between its criterion rows (splitRows). */
import './calc.ts';

export const GradeReport = (function () {
  'use strict';

  // ungraded: list the year's work with no mark yet, up to today (Colin,
  // Oct 29: leaving it off can mislead), its score blank (Colin,
  // 2026-11-12: no dash, no words).
  // numbers: a "#" column numbering the rows in the order they print, off
  // until the teacher ticks Assignment Numbers.
  // feedback: the Feedback Pages after the grade sheet, off until the
  // teacher turns them on. rubrics and comments say what the assessment
  // cards show; observations and termComment add a card each after them.
  var DEFAULTS: GradeReportChoices = {
    summary: true,
    ungraded: true,
    numbers: false,
    order: 'oldest',
    name: 'preferred',
    feedback: false,
    rubrics: true,
    comments: true,
    observations: false,
    termComment: false,
    // One Report's Assessments part: the rows' range (the year to date,
    // this term, or the last 10 printed), and only the Missing rows.
    range: 'all',
    missingOnly: false,
  };
  var FLAGS: GradeReportFlag[] = [
    'summary',
    'ungraded',
    'numbers',
    'feedback',
    'rubrics',
    'comments',
    'observations',
    'termComment',
    'missingOnly',
  ];

  /* The class's choices, with the defaults filled in. */
  function options(saved: GradeReportListOpts | null | undefined): GradeReportChoices {
    var o = Object.assign({}, DEFAULTS);
    if (saved && typeof saved === 'object') {
      FLAGS.forEach(function (k) {
        if (typeof saved[k] === 'boolean') o[k] = saved[k];
      });
      if (saved.order === 'newest' || saved.order === 'oldest') o.order = saved.order;
      if (saved.name === 'first' || saved.name === 'preferred') o.name = saved.name;
      if (saved.range === 'term' || saved.range === 'last10') o.range = saved.range;
    }
    return o;
  }

  return {
    options: options,
  };
})();

window.GradeReport = GradeReport; // bridge until the classic files that read it import it
