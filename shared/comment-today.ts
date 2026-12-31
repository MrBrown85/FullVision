// @ts-check
/* comment-today.ts: what today's data layer has for one student's report comment (CbRead, shared/comment-source.ts), for
   the comment engine (shared/comment-bank-engine.ts). The new data layer has its own (data-api/studentFacts.ts). It reads no page.

   Grades are read in the set of scores the Term Questionnaire uses (shared/report-scores.ts): each of the three functions
   given out always runs inside ReportScores.withReportScores, so the facts, Generate and every check made from them leave
   out what that set leaves out. Called from a printed block, they take the report's set. */
import type { CbRead } from './comment-source.ts';
import { giveTodaysClass } from './comment-source.ts';
import {
  _assessmentDate,
  assessmentCellValue,
  assessmentInTermWindow,
  assessmentInYearToDate,
  courseGradeMode,
  getActiveTerm,
  getAssessmentGroupPercentage,
  getAssessmentOverallScore,
  getCourseLetterData,
  getOverallProficiency,
  getSectionProficiency,
  getTagScores,
  levelText,
  percentageToLetter,
  previousReportTerm,
  readAsOfTerm,
  reportName,
  reportingBasis,
  startAndNow,
  tagMarksByAssessment,
} from './calc.ts';
import { isCompletionScored, isPointsScored } from './constants.ts';
import { getAssignedAssessments } from './data-assessments.ts';
import { getStudents } from './data-roster.ts';
import { getReflections } from './data-student-records.ts';
import { getStudentTermRating, getTermAttendance } from './data-term-ratings.ts';
import { parseLocalDate } from './data-utilities.ts';
import { ReportScores } from './report-scores.ts';
import { StudentVoice } from './student-voice.ts';
import { ReportBlocks } from './report-blocks.ts';

export const CommentToday = (function () {
  'use strict';

  const _inReportScores = function <F extends (...a: never[]) => unknown>(fn: F): F {
    return ReportScores.scoped('questionnaire', fn);
  };
  const compsOf = _inReportScores(compsOfBare);
  const markedCounts = _inReportScores(markedCountsBare);
  const read = _inReportScores(readBare);

  /* Whether an assessment counts toward the report: the year to date as of
     the report's end (calc.js assessmentInYearToDate; Colin, 2026-11-03).
     The work, the record and each competency's scores read this rule. */
  function _inYtd(cid: string, a: FvAssessment | null | undefined) {
    return !!a && assessmentInYearToDate(cid, a);
  }
  /* Whether an assessment is dated inside the report's own term: the trend
     (start and now, rises, climbs and slides) describes this term's
     movement only. */
  function _inTerm(cid: string, a: FvAssessment | null | undefined) {
    return !!a && assessmentInTermWindow(cid, a);
  }
  function _dateOf(a: FvAssessment) {
    return _assessmentDate(a) || '';
  }

  /* One student's competencies: every score per competency in the year to
     date (undated work first, then oldest to newest), the dated scores in
     this term (termScores), its trend from the start of the term to now
     (calc.js startAndNow, inside the term) and its level (calc.js
     getSectionProficiency, the year to date). The comment's gates
     (strongestOf, nextStepOf) count the year to date's scores; its rises
     read the term's. The printed This Term at a Glance reads the same
     list, so they name the same competencies. Reads no DOM. */
  function compsOfBare(cid: string, student: FvStudent) {
    const sid = student.id;
    const byId: Record<string, FvAssessment> = {};
    (getAssignedAssessments(cid) || []).forEach(function (a: FvAssessment) {
      byId[a.id] = a;
    });
    const inYtd = function (a: FvAssessment | undefined) {
      return _inYtd(cid, a);
    };
    const inTerm = function (a: FvAssessment | undefined) {
      return _inTerm(cid, a);
    };
    const dateOf = _dateOf;
    const sections = ReportBlocks.reportSections(cid) as FvSection[];
    // After the first report, growth is measured from the last report: each
    // competency's year-to-date level at its end (calc.js readAsOfTerm), as
    // Growth Since Last Report and Progress in One Area print it.
    const prev = getActiveTerm(cid) ? previousReportTerm(cid) : null;
    const thenLevels = prev
      ? readAsOfTerm(cid, prev.ordinal, function () {
          return sections.map(function (sec) {
            return getSectionProficiency(cid, sid, sec.id);
          });
        })
      : null;
    return sections
      .map(function (sec, i) {
        const scores: CbScore[] = [];
        (sec.tags || []).forEach(function (tag) {
          // One point per piece of work, the competency's mark on it as the
          // gradebook shows it: rubric criteria that disagree give the
          // lowest (calc.js tagMarksByAssessment; Colin, 2026-11-03).
          tagMarksByAssessment(cid, sid, tag.id).forEach(function (sc) {
            const a = byId[sc.assessmentId];
            if (!(sc.score! > 0) || !inYtd(a)) return;
            scores.push({ id: a.id, v: Number(sc.score), d: dateOf(a), title: a.title || '' });
          });
        });
        scores.sort(function (x, y) {
          return x.d.localeCompare(y.d);
        });
        const termScores = scores.filter(function (x) {
          return !!x.d && inTerm(byId[x.id]);
        });
        // Start and now are on the level's footing, each rubric criterion
        // its own score (calc.js getTagScores), as the report's Start of
        // Term is, so they compare like with like with level and a student
        // whose criteria disagree is not written up as growing (Nov 3
        // review).
        const points: { t: number; v: number }[] = [];
        (sec.tags || []).forEach(function (tag) {
          getTagScores(cid, sid, tag.id).forEach(function (sc: { assessmentId: string; score?: number | null }) {
            const a = byId[sc.assessmentId];
            if (!(sc.score! > 0) || !inTerm(a) || !dateOf(a)) return;
            points.push({ t: Math.round(parseLocalDate(dateOf(a)).getTime() / 86400000), v: Number(sc.score) });
          });
        });
        const sn = startAndNow(points);
        const iCans: string[] = [];
        (sec.tags || []).forEach(function (t) {
          (t.i_can_statements || []).forEach(function (s) {
            if (String(s || '').trim()) iCans.push(String(s).trim());
          });
        });
        const level = getSectionProficiency(cid, sid, sec.id);
        const then = thenLevels && thenLevels[i] > 0 ? thenLevels[i] : 0;
        return {
          id: sec.id,
          // The competency's own label, as the printed report names it; the
          // section name is the curriculum category, shared by several.
          name: ReportBlocks.competencyLabel(sec),
          // The bank id of its first competency from the BC bank, for the
          // phrase and next steps a comment names it by (skillFor).
          bankId:
            (
              (sec.tags || []).find(function (t) {
                return !!t.bank_id;
              }) || {}
            ).bank_id || null,
          scores: scores,
          termScores: termScores,
          // Start and now, for rises and falls only: with a last report that
          // had a level for the competency, its year-to-date level then and
          // the level now (since: "Report 1"); on the first report, or a
          // competency first assessed this term, the trend inside the term.
          start: then ? then : sn ? sn.start : 0,
          now: then ? level : sn ? sn.now : 0,
          since: then ? reportName(prev) : '',
          // The level now as the report prints it: calc.js
          // getSectionProficiency, the teacher's override included.
          level: level,
          iCans: iCans,
        };
      })
      .filter(function (c) {
        return c.level > 0;
      });
  }

  /* The work the class has marks on this term (any student has a mark),
     and how much of it this student has a mark on: { mine, all }. Work the
     student is excused from is not counted for them. */
  function markedCountsBare(cid: string, sid: string, list: FvAssessment[]) {
    const students = (getStudents(cid) || []) as FvStudent[];
    const isMark = function (cell: { kind: string }) {
      return ['level', 'points', 'complete'].indexOf(cell.kind) >= 0;
    };
    const out = { mine: 0, all: 0 };
    list.forEach(function (a) {
      const any = students.some(function (s: FvStudent) {
        return isMark(assessmentCellValue(cid, s.id, a));
      });
      if (!any) return;
      const cell = assessmentCellValue(cid, sid, a);
      if (cell.status === 'EXC') return;
      out.all++;
      if (isMark(cell)) out.mine++;
    });
    return out;
  }

  /* The assessed work in the year to date, one level per assessment. */
  function _workOf(cid: string, sid: string, assessments: FvAssessment[]): CbWork[] {
    return assessments
      .filter(function (a) {
        return _inYtd(cid, a) && !isCompletionScored(a);
      })
      .map(function (a) {
        const v = getAssessmentOverallScore(cid, sid, a.id);
        // The teacher's Note for the Report on the piece, for the best-piece sentence.
        const note = ReportScores.getScoreReportNote(cid, sid, a.id);
        // Points work's own % (points earned out of possible, calc.js), the
        // mark a Letter class prints for it (workMark): its level is only a
        // band of that %. Rubric work's own % is its criteria's percents, as
        // its gradebook cell and report row print it (assessmentCellValue;
        // Colin, 2026-11-03).
        const pc = isPointsScored(a) ? getAssessmentGroupPercentage(cid, sid, [a]) : null;
        let pct = pc && pc.pct != null ? pc.pct : null;
        if (!isPointsScored(a) && (a.rubricId || a.rubric_id)) {
          const cell = assessmentCellValue(cid, sid, a);
          if (cell.kind === 'level' && cell.percent != null) pct = cell.percent;
        }
        return v! > 0 ? { id: a.id, title: a.title || '', d: _dateOf(a), v: v!, pct: pct, note: note } : null;
      })
      .filter(Boolean) as CbWork[];
  }

  const _oldestFirst = (x: CbPiece, y: CbPiece) => String(x.d).localeCompare(String(y.d));

  /* Handed In, Late, Missing: the Missing Work block's rule. Work is missing only when it is labelled Missing, whatever its
     due date. */
  function _recordOf(cid: string, sid: string, assessments: FvAssessment[]) {
    const rec = { total: 0, handed: 0, late: 0, missing: 0 };
    const notIn: FvAssessment[] = [];
    // The scored pieces in the year to date with their % (calc.js), oldest
    // first, for the grade sentence's "close to" (gradeOf); termPieces, the
    // ones dated in this term, for the climb and slide stories (the term's
    // movement). Work labelled Missing is not a scored piece.
    const pieces: CbPiece[] = [];
    const termPieces: CbPiece[] = [];
    assessments
      .filter(a => _inYtd(cid, a))
      .forEach(function (a) {
        const cell = assessmentCellValue(cid, sid, a);
        const missing = cell.status === 'NS';
        if (missing) notIn.push(a);
        const scored = ['level', 'points', 'complete'].indexOf(cell.kind) >= 0;
        if (!missing && !scored) return;
        rec.total++;
        if (missing) rec.missing++;
        else rec.handed++;
        if (cell.late) rec.late++;
        if (missing || !_dateOf(a)) return;
        const pc = getAssessmentGroupPercentage(cid, sid, [a]);
        if (pc && pc.pct != null) {
          pieces.push({ id: a.id, d: _dateOf(a), pct: pc.pct });
          if (_inTerm(cid, a)) termPieces.push({ id: a.id, d: _dateOf(a), pct: pc.pct });
        }
      });
    pieces.sort(_oldestFirst);
    termPieces.sort(_oldestFirst);
    return { rec: rec, notIn: notIn, pieces: pieces, termPieces: termPieces };
  }

  /* The student's confidence per competency (Reflections), strongest and least. */
  function _confidenceOf(cid: string, sid: string) {
    const sections = ReportBlocks.reportSections(cid) as FvSection[];
    const refl = (getReflections(cid) || {})[sid] || {};
    return (
      Object.keys(refl)
        .map(function (secId) {
          const sec = sections.find(function (s) {
            return s.id === secId;
          });
          const c = refl[secId] && Number(refl[secId].confidence);
          return sec && c > 0 ? { id: secId, name: sec.name, c: c } : null;
        })
        .filter(Boolean) as CbFacts['confidence']
    ).sort(function (a, b) {
      return b.c - a.c;
    });
  }

  /* The report before this one (calc.js previousReportTerm), its label and last day: At a Glance's marker ("change since the
     Term 1 report"), never a filter. Each competency's level then is c.start when c.since is set (compsOf). Null on the
     first report. */
  function _lastReportOf(cid: string) {
    const lastRep = getActiveTerm(cid) ? previousReportTerm(cid) : null;
    return lastRep
      ? { label: lastRep.label || reportName(lastRep), endsOn: lastRep.ends_on || lastRep.endsOn || '' }
      : null;
  }

  /* What the teacher saved for this report. Their picks (Term Questionnaire, Pick the Piece and Pick the Skill): the first
     assessment the report mentions is the best piece, the first strength tag is the competency named as the strength. Both
     are saved with the term rating as they are today (mention_assessments, strength_tags). */
  function _savedFor(cid: string, student: FvStudent, termId: string) {
    const rating = getStudentTermRating(cid, student.id, termId) || {};
    // The report's own Focus Area before any pick (the biggest change), so the choices keep their order when the teacher
    // picks one.
    const focus = ReportBlocks.focusArea(cid, student, { termId: termId }, 'change');
    const focusId = (focus && focus.sec && focus.sec.id) || null;
    return {
      basis: reportingBasis(cid, student.id, termId),
      ieDeadline: String(rating.ieDeadline || '').slice(0, 10),
      defaultFocusId: focusId,
      focusId: rating.focusSectionId || focusId,
      bestPickId: (rating.mentionAssessments || [])[0] || null,
      strengthPickId: (rating.strengths || [])[0] || null,
      attendance: (getTermAttendance(cid, student.id, termId) || {}) as CbAttendance,
      habits: rating.habits || {},
    };
  }

  /* The course grade as it is shown. */
  function _letterOf(cid: string, sid: string) {
    const letter = courseGradeMode(cid) !== 'proficiency' ? getCourseLetterData(cid, sid) : null;
    if (!letter || !letter.S || letter.R == null) return null;
    return { letter: percentageToLetter(letter.R, cid) || letter.S, percent: letter.R };
  }

  /* The class's first enrolment, for the new-to-the-class story. */
  function _classStart(cid: string) {
    const days = (getStudents(cid) || []).map((s: FvStudent) =>
      s.enrolledDate ? String(s.enrolledDate).slice(0, 10) : '',
    );
    return days.filter(Boolean).sort()[0] || '';
  }

  /* One student's report: the year to date as of the report's end (Colin, 2026-11-03), with the term's own movement for the
     trend. */
  function readBare(cid: string, student: FvStudent, termId: string): CbRead {
    const sid = student.id;
    const assessments = (getAssignedAssessments(cid) || []) as FvAssessment[];
    const { rec, notIn, pieces, termPieces } = _recordOf(cid, sid, assessments);
    const term = getActiveTerm(cid);
    return {
      comps: compsOf(cid, student),
      work: _workOf(cid, sid, assessments),
      record: rec,
      notIn: notIn.map(a => ({ title: a.title, d: _dateOf(a) })),
      // Missing work outside the report's own term (an earlier term, or undated): the comment then says no "this term" about
      // it (fits()). The pieces are in notIn already, counted year to date as of the report's end.
      missingOutsideTerm: notIn.filter(a => !_inTerm(cid, a)).length,
      pieces: pieces,
      termPieces: termPieces,
      lastReport: _lastReportOf(cid),
      entries: StudentVoice.entries(cid, sid) || [],
      confidence: _confidenceOf(cid, sid),
      overall: getOverallProficiency(cid, sid),
      letter: _letterOf(cid, sid),
      marked: markedCounts(
        cid,
        sid,
        assessments.filter(a => _inYtd(cid, a)),
      ),
      classStart: _classStart(cid),
      termStart: (term && term.startsOn) || '',
      ..._savedFor(cid, student, termId),
    };
  }

  return { read: read, compsOf: compsOf, markedCounts: markedCounts };
})();

// The comment engine asks this where no other source is given.
giveTodaysClass({
  read: CommentToday.read,
  compsOf: CommentToday.compsOf,
  mode: courseGradeMode,
  mark: levelText,
  termId: () => ReportBlocks.getTermId(),
});
