// @ts-check
/* report-feedback.js — the data behind the Feedback Pages.

   After the report, One Report can print every assessment that has a
   rubric or written feedback as a card, in date order (the Full
   Record canvas, layout B). This file only gathers what each card shows;
   the cards and pages are drawn elsewhere. Pure: data in, plain objects
   out, nothing touches the DOM.

   forStudent(cid, student, opts): one item per assessment in the year to
   date as of the report's end (GradeReport.rows' rule) that has something
   to show, oldest first (opts.order 'newest'
   flips it), in GradeReport.rows' order:
     { id, title, date ("Oct 6"), dateIso, category, kind, grade, status,
       feedback, rubric }
   plus { score, outOf, percent } on points work and { mark } on
   Complete/Incomplete work.
   - kind: 'rubric' (the teacher's own: standard, advanced, single-point),
     'tags' (a Tag Rubric, a row per competency), 'general' (one Overall
     row), 'points' or 'complete'.
   - grade: { text, word, letter } for the pill, or null with no score (or
     Missing / Excused). A Proficiency class shows the proficiency word, a
     Letter class the letter and %, a Both class both. calc.js works out
     every part (assessmentCellValue, levelWord, assessmentGroupGrade).
   - status: 'Late', 'Missing', 'Excused' or ''.
   - feedback: the Overall Comment, a line per paragraph
     ([{ text, date, dateIso }]; RubricPrint.feedbackItems).
   - rubric: { name, style, levelOrder, rows } on rubric, tags and general
     work, read from RubricPrint.sheetData so the cards match Print Rubrics.

   Left out: points and Complete/Incomplete work with no written feedback,
   Missing or Excused work with nothing written, unscored work with nothing
   written, and DIBELS (ELA only, not in this build).

   observations(cid, student, termId): the student's observations in the
   term, oldest first, without the assignment comments (they print on their
   assessment's card). termComment(cid, student, termId): the Term
   Questionnaire's comment as plain text. */
import { RubricChecks } from '../shared/rubric-checks.js';
import { RubricPrint } from './rubric-print.js';
import { _assessmentDate, studentPointsReading } from '../shared/calc.js';
import {
  isCompletionScored,
  isDibelsScored,
  isPointsScored,
  isPrivateObservation,
  levelOrderFor,
} from '../shared/constants.js';

/**
 * @typedef {{ text: string, word: string, letter: string }} FeedbackGrade
 * @typedef {{ text: string, date: string, dateIso: string }} FeedbackLine
 * @typedef {{
 *   criterionId: string,
 *   name: string,
 *   codes: string[],
 *   levels: Record<string, string>,
 *   level: number,
 *   mod: number,
 *   mixed: boolean,
 *   comment: string,
 *   beyond: string,
 *   checks: Record<string, { id: string, label: string, ticked: boolean }[]> | null,
 * }} FeedbackRubricRow
 * @typedef {{
 *   name: string,
 *   style: string,
 *   levelOrder: (number | string)[],
 *   rows: FeedbackRubricRow[],
 *   scale?: import('../types/strict/L0-04').RubricColumn[],
 * }} FeedbackRubric
 * @typedef {{
 *   id: string,
 *   title: string,
 *   date: string,
 *   dateIso: string,
 *   category: string,
 *   kind: string,
 *   grade: FeedbackGrade | null,
 *   status: string,
 *   feedback: FeedbackLine[],
 *   rubric: FeedbackRubric | null,
 *   mark?: unknown,
 *   score?: string,
 *   outOf?: string,
 *   percent?: string,
 * }} FeedbackItem
 * @typedef {{ id: string, date: string, dateIso: string, text: string, tags: string[] }} FeedbackObservation
 */

export const ReportFeedback = (function () {
  'use strict';

  /* The Feedback Pages are drawn in the set of scores Progress Reports use
     (teacher/report-scores.js): forStudent runs inside
     ReportScores.withReportScores every time it is called, and every
     score, mark and status below is read through ReportScores. */
  var forStudent = ReportScores.scoped('progress', forStudentBare);

  var LEVELS = [4, 3, 2, 1];

  function _when(/** @type {string | null | undefined} */ iso) {
    if (!iso) return '';
    var d = parseLocalDate(iso);
    if (isNaN(d.getTime())) return '';
    return d.toLocaleDateString('en-CA', { month: 'short', day: 'numeric' });
  }

  function _statusLabel(/** @type {string | null | undefined} */ status) {
    return status === 'NS' ? 'Missing' : status === 'EXC' ? 'Excused' : status === 'LATE' ? 'Late' : '';
  }

  /* The pill: the proficiency word unless the class is Letter, the letter
     and % unless it is Proficiency. Null when the cell has no score. */
  function _grade(/** @type {string} */ cid, /** @type {string} */ sid, /** @type {FvAssessment} */ assessment) {
    var cv = assessmentCellValue(cid, sid, assessment);
    if (cv.kind === 'complete') {
      return { text: cv.mark === 'complete' ? 'Complete' : 'Incomplete', word: '', letter: '' };
    }
    if (cv.kind !== 'points' && cv.kind !== 'level') return null;
    var mode = courseGradeMode(cid);
    // cv.level is the 1-4 band the gradebook cell takes its colour from
    // (points work on the class's grading scale).
    var word = mode === 'letter' ? '' : levelWord(cid, cv.level);
    var g = mode === 'proficiency' ? null : assessmentGroupGrade(cid, sid, [assessment]);
    var letter = (g && g.letter) || '';
    var text = mode === 'letter' ? letter : mode === 'both' ? [word, letter].filter(Boolean).join(' · ') : word;
    return text ? { text: text, word: word, letter: letter } : null;
  }

  function _feedback(/** @type {string} */ cid, /** @type {string} */ sid, /** @type {string} */ aid) {
    return RubricPrint.feedbackItems(cid, sid, aid).map(function (f) {
      return { text: f.text, date: _when(f.date), dateIso: f.date };
    });
  }

  /* An Advanced Rubric's checkboxes at every level, ticked or not. */
  /**
   * @param {FvCriterion} criterion
   * @param {string[]} ticked
   * @param {(number | string)[]} [levels]
   */
  function _checks(criterion, ticked, levels) {
    var /** @type {Record<string, { id: string, label: string, ticked: boolean }[]>} */ out = {};
    (levels || LEVELS).forEach(function (lv) {
      out[lv] = RubricChecks.checksAt(criterion, lv).map(function (check) {
        return { id: check.id, label: check.label || '', ticked: ticked.indexOf(check.id) >= 0 };
      });
    });
    return out;
  }

  function _rubric(/** @type {string} */ cid, /** @type {RubricGradedSheet} */ sheet) {
    var r = sheet.rubric;
    var style = r.kind ? 'standard' : rubricStyle(r);
    // A Six-Point rubric's levels are its six scores, read back from the
    // stored level and ± (shared/rubric-scale.js); they carry no ±.
    var six = !!window.RubricScale && RubricScale.has(r);
    var order = six ? RubricScale.keys(r, levelOrderFor(cid)) : levelOrderFor(cid);
    var /** @type {FeedbackRubric} */ out = {
        name: r.name || '',
        style: style,
        levelOrder: order,
        rows: sheet.rows.map(function (row) {
          var c = row.criterion;
          var /** @type {Record<string, string>} */ levels = {};
          (six ? order : LEVELS).forEach(function (lv) {
            levels[lv] = (c.levels && (c.levels[lv] || c.levels[String(lv)])) || '';
          });
          if (six)
            return {
              criterionId: c.id,
              name: c.name || '',
              codes: row.codes.slice(),
              levels: levels,
              level: row.level ? RubricScale.fromStored(r, row.level, row.mod) : 0,
              mod: 0,
              mixed: row.mixed,
              comment: row.comment || '',
              beyond: '',
              checks: style === 'advanced' ? _checks(c, sheet.ticked || [], order) : null,
            };
          return {
            criterionId: c.id,
            name: c.name || '',
            codes: row.codes.slice(),
            levels: levels,
            level: row.level,
            mod: row.mod,
            mixed: row.mixed,
            comment: row.comment || '',
            beyond: style === 'single_point' ? row.beyond || '' : '',
            checks: style === 'advanced' ? _checks(c, sheet.ticked || []) : null,
          };
        }),
      };
    // Its own level columns; the cards name each by RubricScale.label.
    if (six) out.scale = RubricScale.columns(r);
    return out;
  }

  /* The item for one assessment, or null when it has nothing to show. */
  function _item(
    /** @type {string} */ cid,
    /** @type {FvStudent} */ student,
    /** @type {FvAssessment} */ a,
    /** @type {string} */ dateIso,
    /** @type {Record<string, string | undefined>} */ cats,
  ) {
    var sid = student.id;
    var status = ReportScores.getAssignmentStatus(cid, sid, a.id);
    var feedback = _feedback(cid, sid, a.id);
    var catId = a.categoryId || a.category_id;
    var /** @type {FeedbackItem} */ item = {
        id: a.id,
        title: a.title || '',
        date: _when(dateIso),
        dateIso: dateIso,
        category: (catId && cats[catId]) || '',
        kind: '',
        grade: /** @type {ReturnType<typeof _grade>} */ (null),
        status: _statusLabel(status),
        feedback: feedback,
        rubric: /** @type {ReturnType<typeof _rubric> | null} */ (null),
      };
    var off = status === 'NS' || status === 'EXC';
    if (isPointsScored(a)) {
      if (!feedback.length) return null;
      if (isCompletionScored(a)) {
        item.kind = 'complete';
        item.mark = off ? null : ReportScores.getCompletionMark(cid, sid, a.id);
      } else {
        item.kind = 'points';
        var points = off ? null : ReportScores.getPointsScore(cid, sid, a.id);
        const reading = studentPointsReading(cid, sid, a, points == null ? 0 : points);
        item.score = points == null ? '' : reading.score;
        item.outOf = reading.outOf;
        item.percent = points == null ? '' : reading.percent;
      }
      item.grade = off ? null : _grade(cid, sid, a);
      return item;
    }
    var sheet = RubricPrint.sheetData(cid, a.id, sid);
    var rows = sheet ? sheet.rows : [];
    var written =
      feedback.length > 0 ||
      rows.some(function (r) {
        return r.comment || r.beyond;
      });
    var scored = rows.some(function (r) {
      return r.level > 0;
    });
    if (!written && (off || !scored)) return null;
    // A Tag or General Rubric is only the class's general wording around a
    // score; with nothing written it adds nothing to the grade sheet, so it
    // stays there. A rubric of the teacher's own prints whenever scored.
    if (!written && (!sheet || /** @type {any} */ (sheet.rubric).kind)) return null;
    item.kind = sheet ? /** @type {any} */ (sheet.rubric).kind || 'rubric' : 'general';
    item.rubric = sheet ? _rubric(cid, /** @type {RubricGradedSheet} */ (sheet)) : null;
    item.grade = off ? null : _grade(cid, sid, a);
    return item;
  }

  /* The recording a card prints (teacher/report-feedback-recording.js), or null; behind the recordings flag. The call
     goes by name, so the scores-memory guard does not follow it into the recordings code. */
  function _recording(/** @type {string} */ cid, /** @type {FvStudent} */ student, /** @type {string} */ aid) {
    var mod = window['ReportFeedbackRecording'];
    return mod ? mod['forItem'](cid, student, aid) : null;
  }

  /* One student's feedback items, the year to date as of the report's end
     (Colin, 2026-11-03). opts.order: 'oldest' (default) or 'newest'. */
  function forStudentBare(
    /** @type {string} */ cid,
    /** @type {FvStudent | null | undefined} */ student,
    /** @type {{ order?: string } | undefined} */ opts,
  ) {
    if (!student) return [];
    var /** @type {Record<string, string | undefined>} */ cats = {};
    (getCategories(cid) || []).forEach(function (/** @type {FvCategory} */ c) {
      cats[c.id] = c.name;
    });
    var list = getAssignedAssessments(cid)
      .filter(function (/** @type {FvAssessment} */ a) {
        return a && !isDibelsScored(a) && assessmentInYearToDate(cid, a);
      })
      .map(function (/** @type {FvAssessment} */ a) {
        return { a: a, d: _assessmentDate(a) || '' };
      })
      .sort(
        function (/** @type {{ a: FvAssessment, d: string }} */ x, /** @type {{ a: FvAssessment, d: string }} */ y) {
          return x.d.localeCompare(y.d) || String(x.a.title || '').localeCompare(String(y.a.title || ''));
        },
      );
    if (opts && opts.order === 'newest') list.reverse();
    return list
      .map(function (/** @type {{ a: FvAssessment, d: string }} */ x) {
        var item = _item(cid, student, x.a, x.d, cats);
        // A recording prints one line, the comments at their times and the students' transcript (call 9).
        var rec = item ? _recording(cid, student, String(x.a.id)) : null;
        return rec ? Object.assign({}, item, { recording: rec }) : item;
      })
      .filter(Boolean);
  }

  /* The dates a report term covers: the class's reporting term for
     'term-N', else the term in view, else all time (null). */
  function _termRange(/** @type {string} */ cid, /** @type {string | null | undefined} */ termId) {
    var m = String(termId || '').match(/^term-(\d+)$/);
    if (m) {
      var n = Number(m[1]);
      var term = getReportingTerms(cid).find(function (/** @type {{ ordinal: number }} */ t) {
        return t.ordinal === n;
      });
      if (term && term.starts_on && term.ends_on) return { from: term.starts_on, to: term.ends_on };
    }
    var active = getActiveTerm(cid);
    return active ? { from: active.startsOn, to: active.endsOn } : null;
  }

  /* The labels an observation is tagged with: its linked competency, then
     its tags (dispositions, Core Competencies, the teacher's own). */
  function _obsTags(/** @type {string} */ cid, /** @type {FvObservation} */ ob) {
    var /** @type {string[]} */ out = [];
    if (ob.competencyId) {
      var tag = getTagById(cid, ob.competencyId);
      if (tag && (tag.label || tag.name)) out.push(tag.label || tag.name);
    }
    (ob.dims || []).forEach(function (d) {
      var label = resolveTag(d).label;
      if (label && out.indexOf(label) < 0) out.push(label);
    });
    return out;
  }

  /* The student's observations in the term, oldest first:
     [{ id, date ("Oct 6"), dateIso, text, tags }]. Comments on an
     assessment are left out: they are that card's feedback. */
  function observations(
    /** @type {string} */ cid,
    /** @type {FvStudent | null | undefined} */ student,
    /** @type {string | null | undefined} */ termId,
  ) {
    if (!student) return [];
    var range = _termRange(cid, termId);
    return getStudentQuickObs(cid, student.id)
      .map(function (ob) {
        return { ob: ob, day: ob ? String(ob.date || ob.created || '').slice(0, 10) : '' };
      })
      .filter(function (x) {
        if (!x.ob || x.ob.assignmentContext || !String(x.ob.text || '').trim()) return false;
        // Private observations never go home (isPrivateObservation).
        if (isPrivateObservation(x.ob)) return false;
        return !range || (!!x.day && x.day >= range.from && x.day <= range.to);
      })
      .sort(function (x, y) {
        return x.day.localeCompare(y.day) || String(x.ob.created || '').localeCompare(String(y.ob.created || ''));
      })
      .map(function (x) {
        return {
          id: x.ob.id,
          date: _when(x.day),
          dateIso: x.day,
          text: String(x.ob.text).trim(),
          tags: _obsTags(cid, x.ob),
        };
      });
  }

  var /** @type {Record<string, string>} */ ENTITIES = {
      '&amp;': '&',
      '&lt;': '<',
      '&gt;': '>',
      '&quot;': '"',
      '&#39;': "'",
      '&nbsp;': ' ',
    };

  /* The Term Questionnaire's comment for the student as plain text, a
     paragraph per line, or ''. The questionnaire saves plain text; a
     comment from the old editor is HTML until it is next edited
     (renderBlockTeacherNarrative's rule). */
  function termComment(
    /** @type {string} */ cid,
    /** @type {FvStudent | null | undefined} */ student,
    /** @type {string | null | undefined} */ termId,
  ) {
    if (!student) return '';
    var rating = getStudentTermRating(cid, student.id, termId);
    var narrative = rating && rating.narrative ? String(rating.narrative) : '';
    if (!narrative.trim()) return '';
    // [date] and a passed deadline never print (the report card's rule).
    narrative = ReportBlocks.printableComment(cid, rating, narrative);
    if (/<\/?(p|div|br|ul|ol|li|b|i|u|strong|em|span)\b[^>]*>/i.test(narrative)) {
      narrative = narrative
        .replace(/<br\s*\/?>/gi, '\n')
        .replace(/<\/(p|div|li)>/gi, '\n')
        .replace(/<[^>]*>/g, '')
        .replace(/&(amp|lt|gt|quot|#39|nbsp);/g, function (e) {
          return ENTITIES[e];
        });
    }
    return narrative
      .split(/\n+/)
      .map(function (p) {
        return p.trim();
      })
      .filter(Boolean)
      .join('\n');
  }

  return {
    forStudent: forStudent,
    observations: observations,
    termComment: termComment,
  };
})();

window.ReportFeedback = ReportFeedback; // bridge until the classic files that read it import it
