// @ts-check
/* The student's own page data, for shared/calc.js and shared/constants.js
   (docs/plans/student-page-build-plan.md, 1.9).

   The teacher's apps feed calc.js from shared/data.js. The student page has
   no data layer, no cache and no key: it has one reply, the student's page
   for one class (the edge function's `page` route; Demo Mode builds the
   same reply on the device). This file turns that reply into the one shape
   the screens read (fromServer, the only adapter) and gives calc.js the few
   readers it calls, so a result on the student page is worked out and
   formatted by the same code as the teacher's gradebook cell.

   The page holds returned grades only. A draft never arrives: the server
   sends `grade: null` for a piece that was never returned, and the grade as
   last returned while a newer draft waits. fromServer checks again, keeping
   a grade only where `returned_at` is set, and copies named fields only.

   A grade arrives as a copy (migrations/2026110902_grade_return.sql, 3):
   { v, value, modifier, comment, tags: { id: level }, criteria: { id:
   level }, checks: [id] }. `previous` is the copy the student had before
   the newest return; it is compared with `grade` here, to mark a piece
   Updated, and is not kept.

   This file comes with the page and needs nothing else to read a reply.
   calc.js and constants.js are fetched later, when the Assignments list is
   about to open (app.js): the score entries calc.js reads are built from
   the page's grades the first time calc.js asks. */
export type StudentDataLearning = {
  overrides: Record<string, { level: number | null; date: string }>;
  nextSteps: Record<string, { Emerging: string; Developing: string; Proficient: string; sensitive: boolean }>;
  rubricTags: Record<string, string[]>;
  gradeLevel: string;
  config: SdConfig;
  calcMethod: string | undefined;
  decayWeight: number | null | undefined;
  timezone: string;
  groups: SdGroup[];
  subjects: SdSubject[];
  sections: SdSection[];
  categories: SdCategory[];
};
export type StudentDataPage = {
  v: number;
  student: { id: string; firstName: string };
  course: { id: string; name: string; block: string; gradingSystem: string; gradingScale: object | null };
  learning: StudentDataLearning | null;
  tags: Record<string, { label: string; code: string; iCan: string[] }>;
  assessments: SdPiece[];
  rubrics: SdRubric[];
  grades: Record<string, SdGrade>;
  classes: Array<{ enrollmentId: string; name: string; block: string; toDo: number | null }>;
};

import { BULLETIN_REACTIONS, reactionIds } from '../shared/bulletin-reactions.ts';
export var StudentData = (function () {
  'use strict';

  var G = (typeof window !== 'undefined' ? window : globalThis) as Window & typeof globalThis;
  var page: StudentDataPage | null = null;
  var byStudent: Record<string, SdScoreEntry[]> | null = null; // { student id: [score entries] }, as getScores gives the teacher's apps
  var statuses: Record<string, string> = {}; // { 'student id:assessment id': status }, as getAssignmentStatuses does

  function str(v: unknown) {
    return v == null ? '' : String(v);
  }

  /* The keys S4-M1 added (migrations/local-test/s4-m1-contract.md), each
     read as the contract types it. A key the reply lacks, or holds as
     another type, reads as its empty value: never a throw. */
  function text(v: unknown) {
    return typeof v === 'string' ? v : '';
  }
  function textList(v: unknown): string[] {
    return Array.isArray(v)
      ? v.filter(function (s) {
          return typeof s === 'string';
        })
      : [];
  }
  function idList(v: unknown) {
    return textList(v).filter(Boolean);
  }
  // A whole number, 0 or more, or null.
  function count(v: unknown) {
    return typeof v === 'number' && isFinite(v) && v >= 0 && Math.floor(v) === v ? v : null;
  }

  function num(v: unknown) {
    if (v == null || v === '') return null;
    var n = Number(v);
    return isFinite(n) ? n : null;
  }

  /* A time as the server writes it, in milliseconds, or null. The server
     writes to the microsecond; a browser is only sure to read three decimal
     places, so the rest are dropped first. */
  function when(v: unknown) {
    var t = v ? Date.parse(String(v).replace(/(\.\d{3})\d+/, '$1')) : NaN;
    return isFinite(t) ? t : null;
  }

  /* One value as text with its keys in order, so two copies of a grade
     compare equal whatever order their keys came in (7 and 7.0 are one
     number already). */
  function canon(v: unknown): string {
    if (Array.isArray(v)) return '[' + v.map(canon).join(',') + ']';
    if (v && typeof v === 'object') {
      return (
        '{' +
        Object.keys(v)
          .sort()
          .map(function (k) {
            return JSON.stringify(k) + ':' + canon((v as Record<string, unknown>)[k]);
          })
          .join(',') +
        '}'
      );
    }
    return JSON.stringify(v === undefined ? null : v);
  }

  var STATUSES = { NS: 'NS', EXC: 'EXC', LATE: 'LATE' };
  var MODES = { points: 'points', complete: 'complete' };
  var SYSTEMS = { letter: 'letter', both: 'both' };

  /* A criterion's own point values per level, where they differ from the
     level itself (rubric_criterion.level_N_value). */
  function levelValues(row: SdSrvCriterion) {
    var out: Record<number, number> = {};
    [1, 2, 3, 4].forEach(function (l) {
      var v = num(row['level_' + l + '_value']);
      if (v != null && v !== l) out[l] = v;
    });
    return out;
  }

  function rubricFrom(row: SdSrvRubric): SdRubric {
    return {
      id: str(row.id),
      criteria: (row.criteria || [])
        .filter(function (c) {
          return c && c.id;
        })
        .map(function (c) {
          return {
            id: str(c.id),
            name: str(c.name),
            weight: num(c.weight),
            levelValues: levelValues(c),
            tagIds: idList(c.tag_ids),
          };
        }),
    };
  }

  function tagsFrom(byId: Record<string, SdSrvTag> | null | undefined) {
    var out: Record<string, { label: string; code: string; iCan: string[] }> = {};
    if (!byId || typeof byId !== 'object' || Array.isArray(byId)) return out;
    Object.keys(byId).forEach(function (id) {
      var t = byId[id];
      if (!t || typeof t !== 'object') return;
      out[id] = { label: str(t.label), code: str(t.code), iCan: textList(t.i_can) };
    });
    return out;
  }

  function assessmentFrom(row: SdSrvRow): SdPiece {
    return {
      id: str(row.id),
      title: str(row.title),
      date: str(row.date).slice(0, 10),
      dueDate: str(row.due_date).slice(0, 10),
      scoreMode: (MODES as Record<string, string>)[row.score_mode as string] || 'proficiency',
      maxPoints: num(row.max_points),
      quizDroppedPoints: num(row.quiz_dropped_points) || 0, // a question dropped for everyone: calc.js's pieceTotal
      weight: num(row.weight),
      tagIds: (row.tag_ids || []).map(str),
      rubricId: row.rubric_id ? str(row.rubric_id) : '',
      status: (STATUSES as Record<string, string>)[row.status as string] || null,
      returnedAt: row.returned_at ? str(row.returned_at) : '',
      // When the teacher made the piece, under the name calc.js reads. Two pieces with one date: the one made
      // later counts later (Colin, Nov 10). '' until the server sends it.
      created_at: row.created_at ? str(row.created_at) : '',
      description: text(row.description),
      moduleName: text(row.module_name),
      categoryName: text(row.category_name),
      categoryPercent:
        typeof row.category_percent === 'number' && isFinite(row.category_percent) && row.category_percent >= 0
          ? row.category_percent
          : null,
      coreCompetencies: (Array.isArray(row.core_competencies) ? row.core_competencies : [])
        .filter(function (c) {
          return c && typeof c === 'object' && text(c.id) && text(c.name);
        })
        .map(function (c) {
          return { id: c.id, name: c.name };
        }),
      updated: false, // set by fromServer, with `unseen`
      unseen: false,
      // My Learning's What Makes Up Your Grade groups pieces by it (S13-W1); null when not sent.
      categoryId: row.category_id ? str(row.category_id) : null,
    };
  }

  /* ── My Learning (S13-W1) ──────────────────────────────────────
     With Show My Learning on, `page` sends `show_my_learning: true` and
     `learning`: the class's calculation settings, categories, folders and
     learning map, in get_class_bundle's own shapes (my-learning-contract.md,
     Batch E E9). They are turned here into the shapes shared/data.js gives
     the teacher's apps, so calc.js and shared/student-view.js work My
     Learning out on the device exactly as Preview as Student does. The
     student's returned scores are the ones the page already holds. With the
     switch off nothing of this is kept, and the readers below are not on
     the page at all. */
  function obj<T extends object = Record<string, unknown>>(v: unknown): T | null {
    return v && typeof v === 'object' && !Array.isArray(v) ? (v as T) : null;
  }
  function order(v: unknown, i: number) {
    var n = num(v);
    return n == null ? i : n;
  }
  function byOrder(x: { sortOrder: number }, y: { sortOrder: number }) {
    return x.sortOrder - y.sortOrder;
  }
  function learningFrom(l: SdSrvLearning): StudentDataLearning {
    var c = obj<SdSrvLCourse>(l.course) || {};
    var config: SdConfig = { show_my_learning: true };
    config.calcMethod = text(c.calc_method) || 'mostRecent';
    if (num(c.decay_weight) != null) config.decayWeight = num(c.decay_weight);
    if ((num(c.recent_score_limit) as number) >= 1) config.recentScoreLimit = num(c.recent_score_limit);
    if (typeof c.round_percent === 'boolean') config.roundPercent = c.round_percent;
    config.levelOrder = c.level_order === 'asc' ? 'asc' : 'desc';
    if (obj(c.grading_scale)) config.gradingScale = c.grading_scale as Record<string, unknown>;
    if (obj(c.category_weights)) config.categoryWeights = c.category_weights as Record<string, unknown>;
    if (Array.isArray(c.reporting_terms)) config.reportingTerms = c.reporting_terms;
    if (c.folders_count_as_one === false) config.foldersCountAsOne = false;
    if (c.courses_count_equally === true) config.coursesCountEqually = true;
    var groups = (Array.isArray(l.competency_groups) ? l.competency_groups : [])
      .filter(function (g) {
        return g && g.id;
      })
      .map(function (g, i) {
        return {
          id: str(g.id),
          name: str(g.name),
          color: str(g.color) || '#6366f1',
          sortOrder: order(g.display_order, i),
          displayOrder: order(g.display_order, i),
          countsAsOne: g.counts_as_one !== false,
        };
      })
      .sort(byOrder);
    var subjects: SdSubject[] = [];
    var sections: SdSection[] = [];
    (Array.isArray(l.subjects) ? l.subjects : []).forEach(function (subject, si) {
      if (!subject || !subject.id) return;
      subjects.push({ id: str(subject.id), name: str(subject.name), sortOrder: order(subject.display_order, si) });
      (Array.isArray(subject.sections) ? subject.sections : []).forEach(function (sec: SdSrvSection, i: number) {
        if (!sec || !sec.id) return;
        var name = str(sec.name) || 'Standard';
        var tags = (Array.isArray(sec.tags) ? sec.tags : [])
          .filter(function (t) {
            return t && t.id;
          })
          .map(function (t, ti) {
            return {
              id: str(t.id),
              code: str(t.code),
              label: str(t.label) || str(t.code) || name,
              text: text(t.i_can_text),
              i_can_statements: textList(t.i_can_statements),
              bank_id: t.bank_id ? str(t.bank_id) : null,
              subject: str(subject.id),
              name: name,
              sortOrder: order(t.display_order, ti),
            };
          })
          .sort(byOrder);
        var folder = sec.competency_group_id ? str(sec.competency_group_id) : null;
        sections.push({
          id: str(sec.id),
          subject: str(subject.id),
          name: name,
          shortName: name,
          groupId: folder,
          competencyGroupId: folder,
          tags: tags,
          sortOrder: order(sec.display_order, i),
          outcome: tags[0] || null,
        });
      });
    });
    subjects.sort(byOrder);
    var categories = (Array.isArray(l.categories) ? l.categories : [])
      .filter(function (k) {
        return k && k.id;
      })
      .map(function (k, i) {
        return {
          id: str(k.id),
          name: str(k.name),
          weight: num(k.weight),
          displayOrder: order(k.display_order, i),
          calcMode: k.calc_mode === 'percent' ? 'percent' : 'points',
        };
      });
    // This student's own hand-set levels, by section (no reason is sent), and the class's Next Step sentences.
    var overrides: Record<string, { level: number | null; date: string }> = {};
    var so = obj(l.section_overrides) || {};
    Object.keys(so).forEach(function (id) {
      var o = obj(so[id]);
      if (o && (num(o.level) as number) > 0) overrides[id] = { level: num(o.level), date: text(o.date) };
    });
    var steps: Record<string, { Emerging: string; Developing: string; Proficient: string; sensitive: boolean }> = {};
    var ns = obj(l.next_steps) || {};
    Object.keys(ns).forEach(function (id) {
      var x = obj(ns[id]);
      if (!x) return;
      steps[id] = {
        Emerging: text(x.Emerging),
        Developing: text(x.Developing),
        Proficient: text(x.Proficient),
        sensitive: x.sensitive === true,
      };
    });
    // The competencies each rubric scores as a whole (rubric id → tag ids), and the class's grade level (2026111201).
    var rubricTags: Record<string, string[]> = {};
    var rt = obj(l.rubric_tags) || {};
    Object.keys(rt).forEach(function (id) {
      if (Array.isArray(rt[id])) rubricTags[id] = rt[id].map(str).filter(Boolean);
    });
    return {
      overrides: overrides,
      nextSteps: steps,
      rubricTags: rubricTags,
      gradeLevel: text(c.grade_level),
      config: config,
      calcMethod: config.calcMethod,
      decayWeight: config.decayWeight,
      timezone: text(c.timezone) || 'America/Vancouver',
      groups: groups,
      subjects: subjects,
      sections: sections,
      categories: categories,
    };
  }

  /* One returned grade, named fields only: the one score of points and
     Complete/Incomplete work (or the Overall level of work linked to no
     competency, with its + or −), the Overall Comment, a level per
     competency and a level per rubric criterion. */
  function gradeFrom(copy: SvGrade): SdGrade {
    function levels(byId: Record<string, SvGradePart> | null | undefined): SdLevel[] {
      byId = byId && typeof byId === 'object' && !Array.isArray(byId) ? byId : {};
      return Object.keys(byId)
        .filter(function (id) {
          return byId[id] && num(byId[id].value) != null;
        })
        .map(function (id) {
          return { id: str(id), value: num(byId[id].value), modifier: num(byId[id].modifier) || 0 };
        });
    }
    var grade: SdGrade = {
      value: num(copy.value),
      // A points score's own total (score.out_of): 8 / 9, never 8 / 10.
      outOf: (num(copy.out_of) || 0) > 0 ? num(copy.out_of) : null,
      comment: str(copy.comment),
      tagScores: levels(copy.tags),
      rubricScores: levels(copy.criteria),
    };
    if (num(copy.modifier)) grade.modifier = num(copy.modifier);
    return grade;
  }

  /* One returned grade as the score entries calc.js reads. Called only by
     calc.js's readers, so constants.js is in by then. */
  function entriesFrom(a: SdPiece, grade: SdGrade, p: StudentDataPage): SdScoreEntry[] {
    function entry(tagId: string, value: number | null, modifier?: number | null): SdScoreEntry {
      // Dated as shared/data.js dates a loaded score (_scoreEntryFromCanonical): the piece's
      // date, or today in the class's time zone for a piece with none. calc.js weighs a
      // student's evidence by this date (Most Recent, Decaying Average); pieces that share a
      // date then go by when they were made (the piece's created_at, _sameDatePieceOrder).
      var e: SdScoreEntry = {
        assessmentId: a.id,
        tagId: tagId,
        score: value,
        date: a.date || LEARNING_READERS.courseToday(p.course.id),
        note: grade.comment,
      };
      var mod = normalizeScoreMod(value, modifier);
      if (mod) e.mod = mod;
      return e;
    }
    if (isPointsScored(a)) {
      if (grade.value == null) return [];
      // One score, for every competency the work is about, as on the teacher's screens (layer/grades/evidence.ts).
      return scoreTagIds(a).map(id => {
        const scored = entry(id, grade.value);
        if ((grade.outOf || 0) > 0 && !isCompletionScored(a)) scored.outOf = grade.outOf;
        return scored;
      });
    }
    var rubric = a.rubricId
      ? p.rubrics.filter(function (r) {
          return r.id === a.rubricId;
        })[0]
      : null;
    var out = (rubric ? grade.rubricScores : grade.tagScores).map(function (s) {
      return entry(s.id, s.value, s.modifier);
    });
    // Work linked to no competency keeps its one level on the score itself. Work linked to some since is marked by them: a
    // level left from before says nothing of any of them, as on the teacher's report.
    if (!rubric && !a.tagIds.length && grade.value != null)
      out.push(entry(scoreTagIds(a)[0], grade.value, grade.modifier));
    return out;
  }

  function entries() {
    if (byStudent) return byStudent;
    var p = page;
    if (!p) return {};
    var list: SdScoreEntry[] = [];
    p.assessments.forEach(function (a) {
      var grade = (p as StudentDataPage).grades[a.id];
      if (grade) Array.prototype.push.apply(list, entriesFrom(a, grade, p as StudentDataPage));
    });
    byStudent = {};
    byStudent[p.student.id] = list;
    return byStudent;
  }

  /* The server's `page` reply as the screens read it. The only adapter:
     nothing else on the student page reads the reply. */
  function fromServer(res: SdSrvReply | null | undefined): StudentDataPage {
    res = res || {};
    var course = res.course || {};
    var student = res.student || {};
    var rubrics = (res.rubrics || [])
      .filter(function (r) {
        return r && r.id;
      })
      .map(rubricFrom);
    var learning =
      res.show_my_learning === true && obj(res.learning) ? learningFrom(res.learning as SdSrvLearning) : null;
    // A rubric that scores competencies as a whole names them, as the teacher's rubrics do (tagIds).
    if (learning) {
      rubrics.forEach(function (r) {
        if ((learning as StudentDataLearning).rubricTags[r.id])
          r.tagIds = (learning as StudentDataLearning).rubricTags[r.id].slice();
      });
    }
    var assessments: SdPiece[] = [];
    var grades: Record<string, SdGrade> = {};
    (res.assessments || []).forEach(function (row) {
      // A DIBELS benchmark is a reading record, not work a student gets back.
      if (!row || !row.id || row.score_mode === 'dibels') return;
      var a = assessmentFrom(row);
      assessments.push(a);
      // Returned grades only. A grade with no return date is not kept.
      // Missing wins at once: one sent under it by mistake is not kept. Excused
      // keeps the grade it came back with, and calc.js counts it in nothing
      // (docs/decisions/2026-12-16-student-sees-excused-score.md).
      if (!a.returnedAt || a.status === 'NS' || !row.grade || typeof row.grade !== 'object') return;
      grades[a.id] = gradeFrom(row.grade);
      var returned = when(row.returned_at);
      var changed = when(row.updated_at);
      var seen = when(row.seen_at);
      // Updated: the grade was changed and returned again since the student
      // last opened the piece, and it is not the grade they had before.
      a.updated = changed != null && !(seen != null && seen >= changed) && canon(row.previous) !== canon(row.grade);
      // Not opened since it last came back.
      a.unseen = !(seen != null && seen >= Math.max(returned || 0, changed || 0));
    });
    return {
      v: 1,
      student: { id: str(student.enrollment_id), firstName: str(student.first_name) },
      course: {
        // The class's key on this page. The server sends no class id (the
        // page needs none); Demo Mode's sample class has one.
        id: str(course.id) || 'class',
        name: str(course.name),
        block: str(course.block),
        gradingSystem: (SYSTEMS as Record<string, string>)[course.grading_system as string] || 'proficiency',
        gradingScale: course.grading_scale && typeof course.grading_scale === 'object' ? course.grading_scale : null,
        // course.teacher_name is never read: the page never names the
        // teacher (Colin's ruling 112, "Leave the name off.").
      },
      // My Learning (S13-W1): only when the class shows it and the server sent what it needs.
      learning: learning,
      // The class's competencies: name, code and I Can statements (blanks kept, as sent).
      tags: tagsFrom(res.tags),
      assessments: assessments,
      rubrics: rubrics,
      grades: grades,
      // The classes this device's session has opened, for Switching Classes.
      classes: (Array.isArray(res.classes) ? res.classes : [])
        .filter(function (c) {
          return c && str(c.enrollment_id);
        })
        .map(function (c) {
          var k = c.course || {};
          // toDo: how many pieces wait in that class, null when the server does not say.
          return { enrollmentId: str(c.enrollment_id), name: str(k.name), block: str(k.block), toDo: count(c.to_do) };
        }),
    };
  }

  /* Hands a page to the readers below. One class at a time. */
  function use(p: StudentDataPage | SvStudentPage | null | undefined) {
    page = (p || null) as StudentDataPage | null;
    byStudent = null;
    statuses = {};
    // calc.js keeps its results by class id, and every class on this page has
    // the same one ('class'): the last class's results go, as they go when
    // the teacher's app changes class (shared/data.js calls clearProfCache).
    if (typeof G.clearProfCache === 'function') G.clearProfCache();
    Object.keys(G.COURSES).forEach(function (id) {
      delete G.COURSES[id];
    });
    // My Learning's readers are on the page only while its class shows My Learning.
    Object.keys(LEARNING_READERS).forEach(function (name) {
      if (page && page.learning) {
        (G as unknown as Record<string, unknown>)[name] = (LEARNING_READERS as Record<string, unknown>)[name];
        return;
      }
      // Taken off only if it is this file's own (looked at without reading it).
      var own = Object.getOwnPropertyDescriptor(G, name);
      if (own && own.value === (LEARNING_READERS as Record<string, unknown>)[name])
        delete (G as unknown as Record<string, unknown>)[name];
    });
    var cur = page;
    if (!cur) return;
    cur.assessments.forEach(function (a) {
      if (a.status) statuses[(cur as StudentDataPage).student.id + ':' + a.id] = a.status;
    });
    G.COURSES[cur.course.id] = {
      id: cur.course.id,
      name: cur.course.name,
      block: cur.course.block,
      gradingSystem: cur.course.gradingSystem,
    };
    if (cur.learning) {
      G.COURSES[cur.course.id].calcMethod = cur.learning.calcMethod;
      if (cur.learning.decayWeight != null) G.COURSES[cur.course.id].decayWeight = cur.learning.decayWeight;
      G.COURSES[cur.course.id].timezone = cur.learning.timezone;
      // The grade level: unset, calc.js shows a whole % in grades 10 to 12 (getRoundWholePercent).
      if (cur.learning.gradeLevel) G.COURSES[cur.course.id].gradeLevel = cur.learning.gradeLevel;
    }
  }

  function isThis(cid: string) {
    return !!page && page.course.id === cid;
  }

  /* ── What calc.js and constants.js read ─────────────────────────
     The names shared/data.js gives the teacher's apps, answered from the
     page. Read-only: the student page writes no grade.

     calc.js reads every score and status through one reader of its own
     (_scoreRead): getScores for the scores, and from them the points,
     Complete or Incomplete and the comment; getAssignmentStatuses for
     Missing, Excused and Late. The rest are the class's settings. These are
     all the list needs and nothing calls any other:
     tests/student-card.test.js fails when calc.js or constants.js reaches
     for a name this page lacks, and when a reader here goes unused.

     Every score on this page is a returned one. When calc.js gains its
     returned-only set (S0-F1, getReturnedScores) it is this same
     getScores. */
  G.COURSES = {};

  var READERS = {
    // Every score entry in the class: { student id: [entry] }.
    getScores: function (cid: string) {
      return isThis(cid) ? entries() : {};
    },
    // Every status in the class: { 'student id:assessment id': 'NS' | 'EXC' | 'LATE' }.
    getAssignmentStatuses: function (cid: string) {
      return isThis(cid) ? statuses : {};
    },
    getRubricById: function (cid: string, rubricId: string) {
      var p = page && page.course.id === cid ? page : null;
      if (!p) return undefined;
      return p.rubrics.filter(function (r) {
        return r.id === rubricId;
      })[0];
    },
    // The class's own Counts As percents and points bands, or the defaults.
    getGradingScale: function (cid: string) {
      var p = page && page.course.id === cid ? page : null;
      return (p && p.course.gradingScale) || DEFAULT_GRADING_SCALE;
    },
  };
  Object.keys(READERS).forEach(function (name) {
    (G as unknown as Record<string, unknown>)[name] = (READERS as Record<string, unknown>)[name];
  });

  /* What calc.js and shared/student-view.js read for My Learning (S13-W1),
     answered from `learning` as shared/data.js answers them from the
     teacher's cache. Set by use() only for a class that shows My Learning. */
  function L() {
    return page && page.learning;
  }

  // The folders (competency groups) come only through getGroupedSections: calc.js reads no other way to them.
  /* Next Step on the card (Batch E, E9): the comment bank's two readers My
     Learning uses (shared/student-view.js), over the class's own sentences
     `page` sends (learning.next_steps), as shared/comment-bank-engine.ts answers
     them in Preview: bankEntry's steps, and nextStepOf's rule word for word
     (the lowest skill with 2 or more returned pieces, not among the
     strongest, never a sensitive set's), copied from shared/comment-bank-engine.ts
     (strongestOf, nextStepOf, with its constants): change both together. */
  var STRONGEST_PIECES = 3;
  var NEXT_STEP_PIECES = 2;
  var STRONGEST_GAP = 0.5;
  function atLeast(change: number | null, step: number) {
    return change != null && Math.round(change * 1000) >= Math.round(step * 1000);
  }
  function strongestOf(comps: SdComp[] | null | undefined) {
    var xs = (comps || [])
      .filter(function (c) {
        return c.level > 0;
      })
      .sort(function (a, b) {
        return b.level - a.level;
      });
    for (var k = 1; k <= 2 && xs.length > k; k++) {
      var top = xs.slice(0, k);
      var enough = top.every(function (c) {
        return (c.scores || []).length >= STRONGEST_PIECES;
      });
      if (enough && atLeast(top[k - 1].level - xs[k].level, STRONGEST_GAP)) return top;
    }
    return [];
  }
  var CARD_BANK = {
    bankEntry: function (bankId: string) {
      var l = L();
      var e = l && l.nextSteps ? l.nextSteps[bankId] : null;
      return e
        ? {
            key: 'bank.' + bankId,
            phrase: '',
            steps: { Emerging: e.Emerging, Developing: e.Developing, Proficient: e.Proficient },
          }
        : null;
    },
    nextStepOf: function (comps: SdComp[] | null | undefined) {
      var strong = strongestOf(comps);
      var low: { level: number } | null = null;
      (comps || []).forEach(function (c) {
        if (!(c.level > 0) || (c.scores || []).length < NEXT_STEP_PIECES || strong.indexOf(c) >= 0) return;
        var l = L();
        var e = c.bankId && l && l.nextSteps ? l.nextSteps[c.bankId] : null;
        if (e && e.sensitive) return;
        if (!low || c.level < low.level) low = c;
      });
      return low;
    },
  };

  var LEARNING_READERS = {
    CommentBank: CARD_BANK,
    getCourseConfig: function (cid: string) {
      var l = page && page.course.id === cid ? page.learning : null;
      return l ? l.config : {};
    },
    getAssessments: function (cid: string) {
      var p = page && page.course.id === cid ? page : null;
      return p ? p.assessments : [];
    },
    getSections: function (cid: string) {
      var l = page && page.course.id === cid ? page.learning : null;
      return l ? l.sections : [];
    },
    getSubjects: function (cid: string) {
      var l = page && page.course.id === cid ? page.learning : null;
      return l ? l.subjects : [];
    },
    getGroupedSections: function (cid: string) {
      var byId: Record<string, { group: SdGroup; sections: SdSection[] }> = {};
      var l = page && page.course.id === cid ? page.learning : null;
      var groups = (l ? l.groups : []).map(function (g) {
        return (byId[g.id] = { group: g, sections: [] });
      });
      var ungrouped: SdSection[] = [];
      LEARNING_READERS.getSections(cid).forEach(function (sec) {
        if (sec.groupId && byId[sec.groupId]) byId[sec.groupId].sections.push(sec);
        else ungrouped.push(sec);
      });
      return { groups: groups, ungrouped: ungrouped };
    },
    getAllTags: function (cid: string) {
      var out: SdTag[] = [];
      LEARNING_READERS.getSections(cid).forEach(function (sec) {
        Array.prototype.push.apply(out, sec.tags);
      });
      return out;
    },
    getSectionForTag: function (cid: string, tagId: string) {
      return LEARNING_READERS.getSections(cid).filter(function (sec) {
        return sec.tags.some(function (t) {
          return t.id === tagId;
        });
      })[0];
    },
    getCategories: function (cid: string) {
      var l = page && page.course.id === cid ? page.learning : null;
      return l ? l.categories : [];
    },
    /* The class's rubrics, for calc.js to count each criterion's level toward
       its competencies (_criterionIndex), as shared/data.js's getRubrics
       does: the ones `page` sends, which are those of the work listed. */
    getRubrics: function (cid: string) {
      var p = page && page.course.id === cid ? page : null;
      return p ? p.rubrics : [];
    },
    /* The class's reporting terms, as shared/data.js reads them from the
       class's settings: by ordinal, each { ordinal, label, starts_on,
       ends_on }. calc.js asks whether the last has ended (courseHasEnded:
       F under 50% then, IE before). */
    getReportingTerms: function (cid: string) {
      var l = page && page.course.id === cid ? page.learning : null;
      var terms = (l && Array.isArray(l.config.reportingTerms) ? l.config.reportingTerms : []) as SdSettingsTerm[];
      return terms
        .filter(function (t) {
          return t && typeof t === 'object';
        })
        .map(function (t) {
          return {
            ordinal: Number(t.ordinal),
            label: str(t.label),
            starts_on: str(t.starts_on || t.startsOn),
            ends_on: str(t.ends_on || t.endsOn),
          };
        })
        .sort(function (a, b) {
          return a.ordinal - b.ordinal;
        });
    },
    getCategoryById: function (cid: string, id: string | null | undefined) {
      if (!id) return null;
      return (
        LEARNING_READERS.getCategories(cid).filter(function (k) {
          return k.id === id;
        })[0] || null
      );
    },
    // Every score on this page is a returned one: calc.js's returned-only set is the page's own.
    getReturnedScores: function (cid: string) {
      return READERS.getScores(cid);
    },
    // A category's Calculation: 'percent', or 'points' (the default), as shared/data.js reads it.
    categoryCalcMode: function (category: { calcMode?: string; calc_mode?: string } | null | undefined) {
      var mode = category && (category.calcMode || category.calc_mode);
      return mode === 'percent' ? 'percent' : 'points';
    },
    // Today in the class's time zone (America/Vancouver unless the class says otherwise), YYYY-MM-DD.
    courseToday: function (cid: string) {
      var l = page && page.course.id === cid ? page.learning : null;
      var tz = (l && l.timezone) || 'America/Vancouver';
      var at = new Date();
      try {
        var parts = new Intl.DateTimeFormat('en-CA', {
          timeZone: tz,
          year: 'numeric',
          month: '2-digit',
          day: '2-digit',
        })
          .formatToParts(at)
          .reduce(
            function (o, x) {
              o[x.type] = x.value;
              return o;
            },
            {} as Record<string, string>,
          );
        if (parts.year && parts.month && parts.day) return parts.year + '-' + parts.month + '-' + parts.day;
      } catch (e) {
        /* an unknown time zone: the device's own day below */
      }
      return (
        at.getFullYear() +
        '-' +
        String(at.getMonth() + 1).padStart(2, '0') +
        '-' +
        String(at.getDate()).padStart(2, '0')
      );
    },
    // A teacher's level set by hand on a competency: this student's own, as `page` sends them with My Learning.
    getOverrides: function (cid: string) {
      var out: Record<string, Record<string, unknown>> = {};
      var p = page && page.course.id === cid ? page : null;
      var l = page && page.course.id === cid ? page.learning : null;
      if (p && l) out[p.student.id] = l.overrides || {};
      return out;
    },
  };

  /* Demo Mode only: the teacher's per-student options for the sample card's
     student, kept on this device by the teacher's Demo Mode
     (shared/data-reflect.js, gb-student-page-options-<class>). The sample
     card is Cece's, st1 in the teacher's sample class sci8
     (shared/seed-data.js). s/app.js hands over the device's store (this
     file touches no storage itself) and honours them as student_submit
     does: Hide, no overall grade; Paused, the card and the page are refused
     as closed. { grade: 'class'|'show'|'hide', paused }. */
  function demoOwnOptions(store: SdStore | null | undefined) {
    try {
      var all = JSON.parse((store && store.getItem('gb-student-page-options-sci8')) || 'null');
      var own = all && typeof all === 'object' ? all.st1 : null;
      if (!own || typeof own !== 'object') return { grade: 'class', paused: false };
      var g = own.show_overall_grade;
      return { grade: g === 'show' || g === 'hide' ? g : 'class', paused: !!own.paused_at };
    } catch (e) {
      return { grade: 'class', paused: false };
    }
  }

  // Demo Mode: whether the sample page shows the overall grade (`classOn`, the class's switch), Cece's own first.
  function demoShowsGrade(classOn: unknown, otherClass: unknown, store: SdStore | null | undefined) {
    var g = otherClass ? 'class' : demoOwnOptions(store).grade;
    return g === 'show' ? true : g === 'hide' ? false : !!classOn;
  }

  /* Demo Mode only: the sample class's bulletins as the teacher's Demo Mode
     keeps them on this device (shared/data-bulletins.js, gb-bulletins-sci8),
     read here and never written, in the shape student_submit.bulletins
     sends a student (docs/plans/bulletins-plan.md B1d): Cece's (st1) own
     Seen and reaction, nothing about anyone else. Oldest first by the time
     each was posted, parsed. null when the device holds none (s/bulletins.js
     then shows the board's samples). */
  function demoBulletins(store: SdStore | null | undefined) {
    var kept: SdKept | null;
    try {
      kept = JSON.parse((store && store.getItem('gb-bulletins-sci8')) || 'null');
    } catch (e) {
      return null;
    }
    if (!kept || typeof kept !== 'object' || !Array.isArray(kept.bulletins)) return null;
    var seen = kept.seen && typeof kept.seen === 'object' ? kept.seen : {};
    var reactions = kept.reactions && typeof kept.reactions === 'object' ? kept.reactions : {};
    var now = new Date();
    var today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    var dayOf = function (ymd: unknown) {
      var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(ymd || ''));
      return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])).getTime() : null;
    };
    var has = function (list: unknown) {
      return Array.isArray(list) && list.indexOf('st1') >= 0;
    };
    return kept.bulletins
      .filter(function (b) {
        return b && b.id && b.posted_at && !isNaN(Date.parse(b.posted_at));
      })
      .map(function (b) {
        var until = dayOf(b.pinned_until);
        const given = reactionIds(reactions[b.id]);
        return {
          id: String(b.id),
          kind: b.kind === 'reminder' ? 'reminder' : 'announcement',
          body: String(b.body || ''),
          link_url: b.link_url ? String(b.link_url) : null,
          link_title: b.link_title ? String(b.link_title) : null,
          pinned: b.pinned === true && (until == null || until >= today),
          pinned_until: until == null ? null : String(b.pinned_until).slice(0, 10),
          assessment_id: b.assessment_id ? String(b.assessment_id) : null,
          reactions_on: b.reactions_on === true,
          posted_at: String(b.posted_at),
          edited_at: b.edited_at ? String(b.edited_at) : null,
          files: (Array.isArray(b.files) ? b.files : [])
            .filter(function (f) {
              return f && f.id && f.status !== 'uploading';
            })
            .map(function (f, i) {
              return {
                id: String(f.id),
                kind: f.kind === 'pdf' ? 'pdf' : 'photo',
                title: String(f.title || ''),
                page_count: Math.max(1, Number(f.page_count) || 1),
                position: Number(f.position) || i + 1,
                // The pictures, on this device: the sample pictures or the teacher's small copies.
                paths: Array.isArray(f.paths) ? f.paths.map(String) : [],
              };
            }),
          seen_at: has(seen[b.id]) ? String(b.posted_at) : null,
          reaction: BULLETIN_REACTIONS.find(x => given[x.id].includes('st1'))?.id || null,
        };
      })
      .sort(function (x, y) {
        return Date.parse(x.posted_at) - Date.parse(y.posted_at) || (x.id < y.id ? -1 : 1);
      });
  }

  return {
    demoBulletins: demoBulletins,
    demoOwnOptions: demoOwnOptions,
    demoShowsGrade: demoShowsGrade,
    demoPaused: function (store: SdStore | null | undefined) {
      return demoOwnOptions(store).paused;
    },
    fromServer: fromServer,
    use: use,
    readers: Object.keys(READERS),
    learningReaders: Object.keys(LEARNING_READERS),
    page: function () {
      return page;
    },
  };
})();

// The bridge: the classic files read these as globals until each imports them.
Object.assign(window, { StudentData });
