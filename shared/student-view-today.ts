// @ts-check
/* student-view-today.ts: Preview as Student from the old data layer's cache (data-api/preview.ts, and the Mac app's). It
   writes the reply the server's `page` route would send, and works its results out by calc.js; shared/student-view.ts
   draws from it as it does from the server's. The live app doesn't load it: door/previewReplies.ts writes the replies.

   Grades are read only through the data layer's returned set (getReturnedScores and getReturnedRubricCheckIds) and the
   rule in shared/grade-state.js. While a signed-in class that holds grades has not loaded its Draft and Returned rows,
   the answer is "not ready" ({ ready: false }), never a throw into a draw and never every score. */
import { StudentView } from './student-view.ts';

export const StudentViewToday = (function () {
  'use strict';

  var NOT_READY = 'RETURNED_NOT_LOADED';
  // Who a piece is not for (data-api/leftOut.ts). Today's app gives none.
  let leftOut: (cid: string, sid: string, a: FvAssessment) => boolean = () => false;

  function str(v: unknown) {
    return v == null ? '' : String(v);
  }
  function num(v: unknown) {
    if (v == null || v === '') return null;
    var n = Number(v);
    return isFinite(n) ? n : null;
  }
  // Text, or null when there is none (the server sends an empty name or Description as null).
  function textOrNull(v: unknown) {
    return v != null && String(v) !== '' ? String(v) : null;
  }
  const list = <T>(v: readonly T[] | null | undefined): T[] => (Array.isArray(v) ? v : []);

  /* Can this class's returned grades be read now? The seam's own question
     (teacher/report-scores.js, ReportScores.ready) where it is loaded; the
     same test where it is not. Only the data layer's not-loaded refusal is
     waited out; any other error is a fault and is thrown. */
  function ready(cid: string) {
    if (typeof ReportScores !== 'undefined' && ReportScores && typeof ReportScores.ready === 'function') {
      return ReportScores.ready(cid);
    }
    if (typeof getReturnedScores !== 'function') return false;
    try {
      getReturnedScores(cid);
      return true;
    } catch (e) {
      if (e && (e as { code?: string }).code === NOT_READY) return false;
      throw e;
    }
  }

  function pieceOf(cid: string, aid: string) {
    return (getAssessments(cid) || []).find(function (a: FvAssessment) {
      return a && a.id === aid;
    });
  }

  /* How a piece is scored now, as GradeState.partInUse takes it: the part
     of a grade the student is given (migrations/2026110902_grade_return.sql
     3b, _grade_copy_in_use). */
  function scoringOf(cid: string, a: FvAssessment): SvScoring {
    if (isPointsScored(a)) return { kind: 'points' };
    var rubricId = a.rubricId || a.rubric_id;
    if (rubricId) {
      var rubric = getRubricById(cid, rubricId) || { criteria: [] };
      var criteria = (rubric.criteria || []).filter(Boolean);
      var checks = [] as string[];
      criteria.forEach(function (c: FvCriterion) {
        (c.checks || []).forEach(function (k: FvRubricCheck) {
          if (k && k.id) checks.push(String(k.id));
        });
      });
      return {
        kind: 'rubric',
        criteria: criteria.map(function (c: FvCriterion) {
          return String(c.id);
        }),
        checks: checks,
      };
    }
    var tags = scoreTagIds(a, cid).filter(function (id: string) {
      return !isUnlinkedTag(id);
    });
    return tags.length ? { kind: 'competencies', tags: tags } : { kind: 'overall' };
  }

  /* The grade the student has been given on one piece, as a copy, or null.
     Read from the returned set only: its entries for the piece and its
     ticks, put into a copy by the data layer's own reader of a cell
     (_gradeOf, the copy the rule keeps), then only the part the piece is
     scored by now. Missing and Excused win at once: nothing. */
  function givenCopy(
    cid: string,
    sid: string,
    a: FvAssessment,
    status: string | null,
    scoring: SvScoring,
    returned: SvReturnedScores,
  ) {
    if (status === 'NS') return null; // Excused keeps its grade (docs/decisions/2026-12-16-student-sees-excused-score.md)
    var entries = (returned[sid] || []).filter(function (e) {
      return e && e.assessmentId === a.id;
    });
    var checks = getReturnedRubricCheckIds(cid, sid, a.id) || [];
    if (!entries.length && !checks.length) return null;
    return GradeState.partInUse(GradeState.copyOf(_gradeOf(a, entries, checks)), scoring);
  }

  /* What a category counts toward the course grade, as the server states it
     (migrations/local-test/s4-m1-contract.md, "category_percent"): the
     category's weight where "counts N% of your grade" is true as the class
     is set up, 0 where its work counts toward nothing, null where no percent
     would be true. The class's setup, never this student's arithmetic. */
  function categoryPercent(cid: string, a: FvAssessment, category: { weight?: number | null } | null) {
    if (!category || isDibelsScored(a)) return null;
    if (Number(category.weight) === 0) return 0;
    var total = ((typeof getCategories === 'function' && getCategories(cid)) || []).reduce(function (
      sum: number,
      c: { weight?: number | null } | null,
    ) {
      return sum + Number((c && c.weight) || 0);
    }, 0);
    return courseGradeMode(cid) !== 'proficiency' && Math.abs(total - 100) < 1e-9 ? Number(category.weight) : null;
  }

  // A piece's Core Competencies, each once, in the Ministry's order, by their names.
  function coreCompetenciesOf(a: FvAssessment) {
    var ids = typeof _coreCompetencyIdsOf === 'function' ? _coreCompetencyIdsOf(a.coreCompetencyIds) : [];
    return ids
      .map(function (id) {
        var cc = typeof getCoreCompetency === 'function' ? getCoreCompetency(id) : null;
        return cc ? { id: str(id), name: str(cc.label) } : null;
      })
      .filter(Boolean);
  }

  function rubricReply(rubric: FvRubric, tags: Record<string, SvReplyTag>): SvReplyRubric {
    var out = {
      id: str(rubric.id),
      name: str(rubric.name || rubric.title),
      style: typeof rubricStyle === 'function' ? rubricStyle(rubric) : str(rubric.style) || 'standard',
      criteria: (rubric.criteria || []).filter(Boolean).map(function (c) {
        var levels = c.levels || {};
        var values = c.levelValues || {};
        var row = {
          id: str(c.id),
          name: str(c.name || c.label),
          weight: num(c.weight),
        } as SvReplyCriterion;
        [1, 2, 3, 4].forEach(function (l) {
          row['level_' + l + '_value'] = num(values[l]) != null ? num(values[l]) : l;
        });
        [1, 2, 3, 4].forEach(function (l) {
          row['level_' + l + '_descriptor'] = str(levels[l]);
        });
        // A Six-Point rubric's two more scores (shared/rubric-scale.js).
        if (window.RubricScale && RubricScale.has(rubric)) {
          row.level_5_descriptor = str(levels[5]);
          row.level_6_descriptor = str(levels[6]);
        }
        // The competencies this row counts toward, only those still on the class, by id.
        row.tag_ids = (Array.isArray(c.tagIds) ? c.tagIds : [])
          .map(str)
          .filter(function (id, i, all) {
            return !!tags[id] && all.indexOf(id) === i;
          })
          .sort();
        row.checks = (c.checks || [])
          .filter(function (k) {
            return k && k.id;
          })
          .slice()
          .sort(function (x, y) {
            return (
              Number(x.level) - Number(y.level) ||
              (Number(x.displayOrder) || 0) - (Number(y.displayOrder) || 0) ||
              (String(x.id) < String(y.id) ? -1 : String(x.id) > String(y.id) ? 1 : 0)
            );
          })
          .map(function (k) {
            return { id: str(k.id), level: num(k.level), label: str(k.label) };
          });
        return row;
      }),
    } as SvReplyRubric;
    // Its own level columns (shared/rubric-scale.js), as the server sends them.
    if (Array.isArray(rubric.scale) && rubric.scale.length) out.scale = rubric.scale;
    return out;
  }

  /* A piece's handouts and links as the server's page sends them
     (Handouts and Links): those ready for students, in the order added,
     [ { id, kind: 'pdf' | 'link', title, url, page_count } ]. A handout
     still uploading is not sent. From the data layer's store
     (getAssessmentResources), [] without it. */
  function resourcesReply(cid: string, aid: string) {
    if (typeof getAssessmentResources !== 'function') return [];
    return getAssessmentResources(cid, aid, { ready: true }).map(function (r: SvCacheResource) {
      return {
        id: str(r.id),
        kind: r.kind,
        title: str(r.title),
        url: r.kind === 'link' ? str(r.url) : null,
        page_count: r.kind === 'pdf' ? r.pageCount : null,
      };
    });
  }

  /* One student's page for one class, as the server's `page` route returns
     it, from the cache. null when the class's returned grades cannot be
     read yet, or the class or student is not here. What the server sends
     and this does not: expires_at and classes (the device's session). */
  function reply(cid: string, sid: string): SvReplyPage | null {
    if (!cid || !sid || !ready(cid)) return null;
    var course = (typeof COURSES !== 'undefined' && COURSES[cid]) || null;
    var student = (getStudents(cid) || []).find(function (s: FvStudent) {
      return s && s.id === sid;
    });
    if (!course || !student) return null;
    var returned = getReturnedScores(cid);
    var today = courseToday(cid);

    var tags = {} as Record<string, SvReplyTag>;
    (getAllTags(cid) || []).forEach(function (t: FvTag) {
      if (!t || !t.id) return;
      // Its I Can statements as the class has them: in order, not trimmed, blanks kept (as the server sends them).
      var iCan = t.i_can_statements || t.iCanStatements;
      tags[t.id] = {
        label: str(t.label),
        code: str(t.code),
        i_can: (Array.isArray(iCan) ? iCan : []).filter(function (s) {
          return typeof s === 'string';
        }),
      };
    });

    // An assessment is listed once its date has come; one with no date as soon as it exists. Never a Draft.
    var listed = (getAssessments(cid) || []).filter(function (a: FvAssessment) {
      return a && a.id && !a.isDraft && !leftOut(cid, sid, a) && (!a.date || String(a.date).slice(0, 10) <= today);
    });
    // Undated first, then oldest first; the class's own order within a day.
    listed = listed
      .map(function (a: FvAssessment, i: number) {
        return { a: a, i: i };
      })
      .sort(function (x: { a: FvAssessment; i: number }, y: { a: FvAssessment; i: number }) {
        var p = x.a.date ? String(x.a.date).slice(0, 10) : '';
        var q = y.a.date ? String(y.a.date).slice(0, 10) : '';
        if (p !== q) return p < q ? -1 : 1;
        return x.i - y.i;
      })
      .map(function (x: { a: FvAssessment; i: number }) {
        return x.a;
      });

    var rubricIds = {} as Record<string, boolean>;
    listed.forEach(function (a: FvAssessment) {
      if (a.rubricId || a.rubric_id) rubricIds[(a.rubricId || a.rubric_id) as string] = true;
    });
    var rubrics = (getRubrics(cid) || [])
      .filter(function (r: FvRubric) {
        return r && rubricIds[r.id];
      })
      .map(function (r: FvRubric) {
        return rubricReply(r, tags);
      })
      .sort(function (x: SvReplyRubric, y: SvReplyRubric) {
        return x.id < y.id ? -1 : x.id > y.id ? 1 : 0;
      });

    var assessments = listed.map(function (a: FvAssessment) {
      var dibels = isDibelsScored(a);
      var status = getAssignmentStatus(cid, sid, a.id) || null;
      var row = dibels ? null : getGradeReturn(cid, sid, a.id);
      var scoring = scoringOf(cid, a);
      var grade = dibels ? null : givenCopy(cid, sid, a, status, scoring, returned as SvReturnedScores);
      // When it came back. A grade given with no return date was there before the rule was kept (no row; or a
      // row this device made when a draft was saved over it, which keeps the old grade as returned_copy and no
      // date). The server's first batch dated those the day it was applied, which this device does not know, so
      // the piece's own date stands in.
      var returnedAt = row && row.returned_at ? row.returned_at : null;
      if (!returnedAt && grade) returnedAt = a.date || a.dueDate || today;
      var tagIds = (a.tagIds || a.tag_ids || []).filter(function (id: string) {
        return !!tags[id];
      });
      var moduleId = a.moduleId || a.module_id;
      var unit = moduleId && typeof getModuleById === 'function' ? getModuleById(cid, moduleId) : null;
      var categoryId = a.categoryId || a.category_id;
      var category = categoryId && typeof getCategoryById === 'function' ? getCategoryById(cid, categoryId) : null;
      return {
        id: str(a.id),
        title: str(a.title),
        date: a.date ? String(a.date).slice(0, 10) : null,
        due_date: a.dueDate || a.due_date ? String(a.dueDate || a.due_date).slice(0, 10) : null,
        created_at: a.created_at || a.createdAt || null,
        score_mode: dibels ? 'dibels' : str(a.scoreMode || a.score_mode) || 'proficiency',
        max_points: num(a.maxPoints != null ? a.maxPoints : a.max_points),
        quiz_dropped_points: num(a.quizDroppedPoints),
        weight: num(a.weight),
        students_see_factored: !!(a.studentsSeeFactored || a.students_see_factored),
        rubric_id: a.rubricId || a.rubric_id || null,
        tag_ids: tagIds.slice().sort(),
        description: textOrNull(a.description),
        module_name: unit && unit.name != null ? str(unit.name) : null,
        category_name: category && category.name != null ? str(category.name) : null,
        category_percent: categoryPercent(cid, a, category),
        core_competencies: coreCompetenciesOf(a),
        resources: resourcesReply(cid, a.id),
        status: status,
        returned_at: returnedAt,
        updated_at: (row && row.updated_at) || null,
        seen_at: (row && row.seen_at) || null,
        grade: grade,
        previous: status === 'NS' || !returnedAt || !row ? null : GradeState.studentPrevious(row, status, scoring),
      };
    });

    return {
      ok: true,
      v: 1,
      student: { enrollment_id: str(sid), first_name: str(displayNameFirst(student)) },
      course: {
        id: str(cid),
        name: str(course.name),
        block: str(course.block),
        grading_system: courseGradeMode(cid),
        // The class's own Counts As percents and points bands, or the defaults (calc.js reads them).
        grading_scale: getGradingScale(cid) || null,
        // No teacher_name: the student page never names the teacher (Colin's ruling 112).
      },
      tags: tags,
      rubrics: rubrics,
      assessments: assessments,
    };
  }

  /* The `feedback` reply for one student from the teacher's cache, in the
     contract's shape, for Preview as Student: the marks the student was
     given on each piece, as the data layer's getStudentMarkCounts counts
     them (the given copy only, none while the piece hides its Mark Up or
     Missing or Excused is on it). Before that reader exists, none. */
  function feedbackReply(cid: string, sid: string, page: SvReplyPage | null | undefined): SvReplyFeedback {
    var counts = typeof getStudentMarkCounts === 'function' ? getStudentMarkCounts : null;
    // The student's own revision on each piece (S11-F2): getStudentRevision, the student's shape.
    var revisionFor = typeof getStudentRevision === 'function' ? getStudentRevision : null;
    var assessments = [] as SvReplyFeedbackEntry[];
    list(page && page.assessments).forEach(function (row) {
      var m = counts && row && row.id ? counts(cid, sid, row.id) : null;
      var rev = revisionFor && row && row.id ? revisionFor(cid, sid, row.id) : null;
      if (!m && !rev) return;
      var entry = {
        id: str(row.id),
        marks: m ? { pages: m.pages, notes: m.notes } : null,
      } as SvReplyFeedbackEntry;
      if (rev) entry.revision = rev as SvReplyRevision;
      assessments.push(entry);
    });
    // Reflect on Feedback, the class's switch (Batch C's course column, as the data layer reads it
    // for Demo Mode and for a signed-in class): the preview shows its button.
    var on = typeof getReflectOnFeedback === 'function' && getReflectOnFeedback(cid) === true;
    return { ok: true, v: 1, reflect_on_feedback: on, assessments: assessments };
  }

  /* The `work` reply for Preview as Student, read from the teacher's copy (getStudentWork, no network): each
     piece's Student Work setting and what is in, so a card shows Hand In My Work, Handed In, Replace as the student's
     page does. Without that reader (no data layer) Send Work is off and only page counts come (pagesBy). */
  function workReplyFromCache(cid: string, sid: string, page: SvReplyPage | null | undefined): SvReplyWork {
    if (typeof getStudentWork === 'function') {
      var got = getStudentWork(cid, sid);
      if (got && got.ok === true) return got;
    }
    var newest = typeof getStudentSubmission === 'function' ? getStudentSubmission : null;
    var assessments = [] as SvReplyWorkEntry[];
    list(page && page.assessments).forEach(function (row) {
      var sub = newest && row && row.id ? newest(cid, sid, row.id) : null;
      if (!sub || sub.state === 'sending') return;
      assessments.push({
        id: str(row.id),
        students_send: 'nothing',
        sent: {
          sent_by: sub.sent_by === 'teacher' ? 'teacher' : 'student',
          on_paper: sub.on_paper === true,
          pages: list(sub.files).filter(Boolean).length,
        },
      });
    });
    return { ok: true, v: 1, send_work: false, assessments: assessments };
  }

  /* Show My Learning, the class's switch (Class Settings › Student Page,
     S13-F1), or with `sid` that student's own Show or Hide first
     (effectiveShowOverallGrade, shared/data-reflect.js). Missing is off. In the teacher's apps a
     signed-in class's switch is the server's (getCourseFeedbackOptions), so Preview as Student
     follows it too; the student's page reads its own settings (s/student-data.js). */
  function learningOn(cid: string, sid?: string) {
    if (sid && typeof effectiveShowOverallGrade === 'function') return effectiveShowOverallGrade(cid, sid);
    var cfg = (typeof getCourseConfig === 'function' && getCourseConfig(cid)) || {};
    if (cfg.show_my_learning === true) return true;
    return typeof getCourseFeedbackOptions === 'function' && getCourseFeedbackOptions(cid).show_my_learning === true;
  }

  // A piece's total for everyone, as calc.js reads it: a quiz question dropped for everyone off (2026120507).
  function rowTotal(r: SvReplyAssessment) {
    return pieceTotal({ scoreMode: r.score_mode, maxPoints: r.max_points, quizDroppedPoints: r.quiz_dropped_points });
  }

  /* The result line, worded by calc.js and constants.js as the student page's list words it. A level or points
     result also carries the 1-4 band its colour comes from (calc.js's), and points their parts for Your Feedback:
     the score, the most, the percent (formatPointsPercent) and how full its bar is. */
  function resultOf(cid: string, a: SvReplyAssessment, cell: CalcCell | null): SvResult {
    var out = { kind: 'none', text: '', word: '' } as SvResult;
    if (!cell) return out;
    if (cell.kind === 'level') {
      // A level reads as its proficiency with its + or − (calc.js studentMarkText), never a figure out of 4
      // (DECISIONS, "Student-facing levels are proficiencies", 2026-11-12): "Proficient +" in a Proficiency class,
      // "Proficient + · 83%" in a Both class (the piece's %), the gradebook cell's % in a Letter class. The word is
      // in the text, so it is not said again beside it.
      out.kind = 'level';
      if (courseGradeMode(cid) === 'letter') {
        out.text = str(cell.text);
        out.word = levelWord(cid, cell.value) || '';
      } else {
        out.text = studentMarkText(cid, cell.value, cell.percentText);
        out.word = '';
      }
      out.level = num(cell.level) || 0;
    } else if (cell.kind === 'points') {
      // Out of the student's own total when a question didn't count for them (calc.js's cell: pointsOwnTotal), else the
      // piece's: 8 / 9, never 8 / 10.
      const max = num(cell.outOf) || rowTotal(a) || 100;
      var fp = ((a.students_see_factored && factoredPoints(a, cell.value, max)) || {
        points: cell.value,
        outOf: max,
      }) as { points: number | undefined; outOf: number; factor?: number };
      out.kind = 'points';
      out.text = formatPoints(fp.points) + ' / ' + formatPoints(fp.outOf);
      out.level = num(cell.level) || 0;
      out.points = formatPoints(fp.points);
      out.outOf = formatPoints(fp.outOf);
      if (fp.factor) out.factor = fp.factor;
      out.percent = formatPointsPercent(cell.value, max);
      // A bar, not a grade: how much of it is filled, 0 to 100.
      out.bar = Math.max(0, Math.min(100, (Number(cell.value) / max) * 100));
    } else if (cell.kind === 'complete') {
      out.kind = 'complete';
      out.text = cell.mark === 'complete' ? 'Complete' : 'Incomplete';
    }
    return out;
  }

  /* A student's grades from the cache, by calc.js: called inside withReturnedOnly, so on returned work only. */
  function markToday(cid: string, e: FvScoreEntry) {
    const value = scoreModValue(e);
    const whole = e.level != null ? Number(e.level) : Number(e.score);
    const letter = courseGradeMode(cid) === 'letter';
    return {
      work: e.assessmentId,
      // Placed by the step it is named by, so the dot's height says no more than its name (calc.js studentLevelStep).
      value: letter ? value : studentLevelStep(value),
      level: nearestScoreLevel(value).level,
      text: letter ? formatLevel(cid, value) : scoreLevelText(whole, e.mod) || levelText(cid, value),
      code: letter ? '' : levelCode(value),
    };
  }

  function competencyToday(cid: string, sid: string, sec: FvSection): SvCompetencyGiven {
    const value = getSectionProficiency(cid, sid, sec.id);
    const has = value > 0;
    const letter = courseGradeMode(cid) === 'letter';
    const next = has ? nextStepLevel(cid, sid, sec.id) : null;
    return {
      id: String(sec.id),
      value: has ? value : 0,
      level: nearestScoreLevel(Number(value)).level,
      text: has ? (letter ? formatLevel(cid, value) : levelWord(cid, value)) : '',
      code: has && !letter ? levelCode(value) : '',
      step: next ? (next.top ? 4 : ['', 'Emerging', 'Developing', 'Proficient'].indexOf(next.key || '')) : 0,
      on: (sec.tags || [])
        .flatMap((t: FvTag) => tagMarksByAssessment(cid, sid, t.id))
        .filter((e: FvScoreEntry) => Number(e.score) > 0)
        .map((e: FvScoreEntry) => markToday(cid, e)),
    };
  }

  function categoryToday(cid: string, sid: string, category: { id: string }) {
    const work = (getAssessments(cid) || []).filter(
      (a: FvAssessment) => (a.categoryId || a.category_id || null) === category.id,
    );
    const how = typeof categoryCalcMode === 'function' ? categoryCalcMode(category) : 'points';
    const grade = assessmentGroupGrade(cid, sid, work, how);
    return grade && grade.letter ? [{ id: String(category.id), text: grade.letter, level: grade.level }] : [];
  }

  function monthToday(cid: string, sid: string) {
    if (typeof gradeMonthChange !== 'function' || typeof courseToday !== 'function') return null;
    const month = gradeMonthChange(cid, sid, courseToday(cid));
    return month && month.dir ? { dir: month.dir, from: str(month.from) } : null;
  }

  function learningToday(cid: string, sid: string): SvLearningGiven {
    return readAsOfTerm(cid, null, function () {
      const mode = courseGradeMode(cid);
      const badges = studentGradeBadges(cid, sid);
      const { groups = [], ungrouped = [] } = getGroupedSections(cid) || {};
      const sections = [...groups.flatMap((g: { sections: FvSection[] }) => (g && g.sections) || []), ...ungrouped];
      const categories = mode === 'proficiency' || typeof getCategories !== 'function' ? [] : getCategories(cid) || [];
      return {
        mode,
        overall: {
          text: studentGradeText(cid, sid).text,
          level: studentGradeSummary(cid, sid).level,
          word: badges.prof ? levelWord(cid, getOverallProficiency(cid, sid)) : '',
          letter: badges.letter ? { grade: str(badges.letter.grade), pct: str(badges.letter.pct) } : null,
        },
        trend: monthToday(cid, sid),
        categories: categories.flatMap((category: { id: string }) => categoryToday(cid, sid, category)),
        competencies: sections.map((sec: FvSection) => competencyToday(cid, sid, sec)),
        steps: [1, 2, 3, 4].map(level => ({ level, name: scoreLevelText(level, 0), code: levelCode(level) })),
      };
    });
  }

  function gradesToday(cid: string, sid: string, page: SvReplyPage, showLearning: boolean): SvGrades {
    return {
      result(aid, instead) {
        const row = page.assessments.find(each => each.id === aid) as SvReplyAssessment;
        // Before and After's first version (S11-F2): the data layer's own reading of it, for the student.
        if (instead)
          return resultOf(
            cid,
            row,
            typeof getRevisionFirstCell === 'function' ? getRevisionFirstCell(cid, sid, aid, true) : null,
          );
        const a = pieceOf(cid, aid);
        return resultOf(cid, row, a ? assessmentCellValue(cid, sid, a, true) : null);
      },
      learning: showLearning ? learningToday(cid, sid) : null,
    };
  }

  function fromCache(cid: string, sid: string, opts: { learning?: boolean } | undefined): SvFromCache {
    // opts.learning: work My Learning out as if the class showed it (Preview's See What They'd See,
    // S13-F1). Nothing is saved; the class's switch is not read or changed.
    var showLearning = !!(opts && opts.learning) || learningOn(cid, sid);
    var page = StudentView.unopened(reply(cid, sid));
    if (!page) return { ready: false } as SvFromCache;
    var feedback = feedbackReply(cid, sid, page);
    var work = workReplyFromCache(cid, sid, page);
    // As the student's page: work dated after the class's today is not counted (shared/data.js).
    var asStudent =
      typeof withStudentsToday === 'function'
        ? withStudentsToday
        : function (c: string, fn: () => unknown) {
            return fn();
          };
    var view = asStudent(cid, function () {
      return withReturnedOnly(function () {
        const grades = gradesToday(cid, sid, page as SvReplyPage, showLearning);
        const v = StudentView.build(
          page as SvReplyPage,
          cid,
          grades.result,
          // What is in, for See Your Work's page counts only (workReplyFromCache).
          work,
          feedback,
          // Group work from the cache (S12-T1's reader), counts only, as the student's page gets it.
          typeof getStudentGroupWork === 'function' ? getStudentGroupWork(cid, sid) : null,
        );
        v.learning = grades.learning && StudentView.learningFrom(cid, v, grades.learning);
        return v;
      });
    }) as SvView;
    return { ready: true, reply: page, feedback: feedback, work: work, view: view };
  }

  return Object.assign(StudentView, {
    ready,
    leaveOut: (rule: typeof leftOut) => void (leftOut = rule),
    reply,
    fromCache,
    feedbackReply,
    learningOn,
  });
})();
