// @ts-check
/* What a quiz's answers come to: the quiz, its questions and competencies, and each student with their tries, the
   suggestions and what the gradebook holds. The results screen and the quiz's card draw it (teacher/quiz-results.ts,
   teacher/quiz-card-*.ts), To Grade counts from it (shared/grader-quiz.ts), and so do the phone and the new apps, which
   have neither screen. Suggestions come from calc.js (quizSuggestions). It reads, and writes nothing. */
import { _modAndOwnTotal, _quizSuggMoved, _quizWithOwn } from './score-own-total.ts';
import { QuizResultsSame } from './quiz-results-same.ts';

export const QuizModel = (function () {
  'use strict';

  const G = typeof window !== 'undefined' ? window : globalThis;

  function _name(st: FvStudent) {
    return typeof displayNameWithLast === 'function'
      ? displayNameWithLast(st)
      : ((st.preferred || st.firstName || '') + ' ' + (st.lastName || '')).trim();
  }

  /**
   * Everything a screen draws of a quiz, from the data layer and calc.js: the quiz,
   * its questions and competencies, and each student with their tries,
   * suggestions and what the gradebook holds. null when the quiz or its
   * tries are not read yet.
   *@param [swap] questions in their place
   */
  function model(
    cid: string,
    aid: string,
    changes?: Record<string, QuizWant> | null,
    swap?: QuizQuestion[],
  ): QzResultsModel | null {
    var a = _piece(cid, aid);
    var quiz = a && !!G.QuizData ? G.QuizData.get(cid, aid) : null;
    var tries = quiz && quiz.quiz && !!G.QuizTries ? G.QuizTries.get(cid, aid) : null; // none read for a non-quiz
    if (!a || !quiz || !quiz.quiz || !tries) return null;
    var points = isPointsScored(a);
    var questions = swap || quiz.questions || [];
    var tagIds = (points ? a.tagIds || [] : scoreTagIds(a, cid)).filter(function (id: string) {
      return !isUnlinkedTag(id);
    });
    var all = getAllTags(cid) || [];
    var tags = tagIds.map(function (id: string) {
      var t: Partial<FvTag> =
        all.find(function (x: FvTag) {
          return x.id === id;
        }) || {};
      return { id: id, code: t.code || '', name: t.label || t.name || t.text || 'Competency' };
    });
    var settings = {
      tries: quiz.quiz.tries,
      counts: quiz.quiz.counts,
      scoring: points ? (isCompletionScored(a) ? 'complete' : 'points') : 'competencies',
      tagIds: tagIds,
      maxPoints: pieceTotal(a),
      back: quiz.quiz.corrections || null, // Corrections' Points Back (calc.js _quizFixed)
    };
    var scale = typeof getGradingScale === 'function' ? getGradingScale(cid) : undefined;
    var rows: Record<string, QzTriesStudent> = {};
    (tries.students || []).forEach(function (s: QzTriesStudent) {
      rows[s.enrollment_id] = s;
    });
    var scores = getScores(cid);
    var ch = changes || {};
    var written = G.QuizTries && G.QuizTries.written ? G.QuizTries.written(cid, aid) : {};
    var students = sortStudents((getStudents(cid) || []).slice(), 'lastName', cid).map(function (st) {
      var row = rows[st.id] || { sent: 0, tries: [], in_progress: false, reopened: false };
      var sug = quizSuggestions(questions, null, row.tries || [], settings, scale);
      var confirmed =
        (row.tries || []).find(function (t) {
          return !!t.marked;
        }) || null;
      var entries = (scores[st.id] || []).filter(function (e: FvScoreEntry) {
        return e && e.assessmentId === aid;
      });
      var held: Record<string, { level: number; mod: number }> = {};
      entries.forEach(function (e: FvScoreEntry) {
        if (Number(e.score) > 0) held[e.tagId] = { level: Number(e.score), mod: e.mod || 0 };
      });
      // On Points scoring each competency reads the piece's points as calc.js reads them.
      var pointsHeld = points ? getPointsScore(cid, st.id, aid) : null;
      var pointsCell = pointsHeld != null ? assessmentCellValue(cid, st.id, a) : null;
      var cells = sug.competencies.map(function (c) {
        var mine = ch[st.id + '|' + c.tagId] as { level: number; mod: number } | undefined;
        var sugg = c.state === 'level' || c.state === 'total' ? { level: c.level, mod: 0 } : null;
        var hold = points
          ? pointsCell && pointsCell.level
            ? (_quizWithOwn({ level: pointsCell.level, mod: 0 }, pointsCell.outOf) as {
                level: number;
                mod: number;
                outOf?: number | null;
              })
            : null
          : held[c.tagId] || null;
        // A score an earlier Confirm wrote, which a new suggestion now differs from.
        var key = st.id + '|' + (points ? 'points' : c.tagId);
        var ours =
          !!hold &&
          !!written[key] &&
          Number(written[key].score) === Number(points ? pointsHeld : hold.level) &&
          _modAndOwnTotal(written[key]) === _modAndOwnTotal(hold);
        var now = points ? sug.score : sugg ? sugg.level : null;
        var newer = now != null && ours && _quizSuggMoved(written[key], now, points && sug.outOf);
        return Object.assign({}, c, {
          held: hold,
          suggested: sugg,
          shown: mine && !points ? mine : sugg,
          changed: !!mine && !points,
          newer: newer,
        });
      });
      return {
        sid: st.id,
        name: _name(st),
        first: typeof displayNameFirst === 'function' ? displayNameFirst(st) : st.firstName || _name(st),
        status: getAssignmentStatus(cid, st.id, aid) || null,
        locked: isScoreLocked(cid, st.id, aid),
        row: row,
        sug: sug,
        cells: cells,
        heldPoints: pointsCell && { value: pointsHeld, outOf: pointsCell.outOf },
        confirmed: confirmed,
        changedSince: !!confirmed && QuizResultsSame.changed(confirmed, sug),
      };
    });
    var toAssess = 0;
    students.forEach(function (s) {
      (s.status === 'EXC' ? [] : s.sug.tries).forEach(function (t) {
        toAssess += t.waiting;
      });
    });
    return {
      cid: cid,
      aid: aid,
      a: a,
      points: points,
      quiz: quiz.quiz,
      questions: questions,
      tags: tags,
      students: students,
      sent: students.filter(function (s) {
        return s.sug.tries.length > 0 && s.status !== 'EXC';
      }).length,
      toAssess: toAssess,
    };
  }

  /* What Confirm would confirm: one row a student who sent it, for
     GraderWork.quizConfirmPlan. A changed level goes in its place. A
     student with an answer still waiting is left out whole (waiting 1). */
  function confirmRows(m: QzResultsModel) {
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

  /** How a question marks one try's answers when it is not Dropped or given Full Points for everyone: its mark, { earned, result }.
   **/
  function _markPlain(q: QuizQuestion, tries: QuizTryRow[]): CalcQuizMark {
    return quizSuggestions([Object.assign({}, q, { for_everyone: null })], null, tries, { tries: 1, scoring: 'points' })
      .counted!.questions[q.id];
  }

  return { model: model, confirmRows: confirmRows, markPlain: _markPlain };
})();

window.QuizModel = QuizModel; // bridge until the classic files that read it import it
