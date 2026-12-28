// @ts-check
/* Download All My Data: one Excel workbook with every class's student data,
   so a teacher is never trapped in FullVision and the file makes sense when
   it is opened (docs/DECISIONS.md, "Download All My Data").

   Three parts. `rows(opts)` is pure: it reads the loaded classes through the
   data layer and returns plain sheets (arrays of strings, numbers and
   'YYYY-MM-DD' dates), which the unit tests check. `workbook(sheets,
   ExcelJS)` turns them into a styled workbook. `run(page)` loads every class
   and builds the file. It touches no page: the app that runs it does that part
   (teacher/export-all.ts for today's app, data-api/allMyData.ts for the new).

   Every grade is read through calc.js (assessmentCellValue,
   studentGradeSummary, classColumnAverageText, formatLevel); nothing here
   computes one. Grades read exactly as the class shows them. The export is
   read-only: there is no import. A class backup for restoring is Class
   Settings → Class Actions → Download Class Backup. */
import type { ClassRows, ExportPage, ExSource } from './all-my-data-sheets.ts';
import { makeExport, sheetName, sheetsOf, workbook } from './all-my-data-sheets.ts';
import { BULLETIN_REACTIONS } from './bulletin-reactions.ts';
import { ReportScores } from './report-scores.ts';
import './questionnaire-templates.ts';
import { StudentVoice } from './student-voice.ts';
import { wholeClass } from './whole-class.ts';
import { WORK_HABIT_NAMES } from './work-habits.ts';

/** A class, as its rows are read. */
interface ClassIn {
  cid: string;
  cname: string;
  students: FvStudent[];
  assessments: FvAssessment[];
  byId: Record<string, FvAssessment>;
  statuses: Record<string, string>;
  entries: ExOpts['entries'];
  bulletinSeen: ExOpts['bulletinSeen'];
  quizzesOf: ExOpts['quizzes'];
}
type Lists = Omit<ClassRows, 'grid'>;

export const AllMyData = (function () {
  'use strict';

  /* The export is the teacher's own record: all work, drafts included
     (student page build plan 1.3). That is said in one place, ReportScores'
     table (shared/report-scores.ts, 'exportData'), and rows() runs inside
     ReportScores.withReportScores so nothing else can decide it. Comments,
     notes and statuses are read through ReportScores' readers, which have
     the data layer's names. */
  var rows = ReportScores.scoped('exportData', rowsBare) as typeof rowsBare;
  var classRows = ReportScores.scoped('exportData', classRowsBare) as typeof classRowsBare;

  var HABIT_WORDS: Record<number, string> = {
    1: 'Rarely',
    2: 'Sometimes',
    3: 'Usually',
    4: 'Consistently',
    5: 'Not Seen',
  };
  // A handout file's kind as the form names it (2026111706).
  var RESOURCE_KIND_WORDS: Record<string, string> = { html: 'Web Page', txt: 'Text File', epub: 'EPUB' };
  // Bulletins (B1g): a bulletin's kind and a student's reaction as the screens name them.
  var BULLETIN_KIND_WORDS: Record<string, string> = { announcement: 'Announcement', reminder: 'Reminder' };
  // Quizzes (Q6): a marked question's result as the returned view words it (docs/DECISIONS.md, "Quizzes" 21).
  var QUIZ_RESULT_WORDS: Record<string, string> = {
    right: 'Right',
    partly: 'Partly Right',
    wrong: 'Not Right',
    waiting: 'Not Assessed Yet',
  };
  var QUIZ_KIND_WORDS: Record<string, string> = {
    choice: 'Choice',
    true_false: 'True or False',
    number: 'Number',
    text: 'Text',
  };
  function sizeWords(bytes: unknown) {
    var n = Number(bytes) || 0;
    if (n < 1024 * 1024) return Math.max(1, Math.round(n / 1024)) + ' KB';
    return Math.round((n / (1024 * 1024)) * 10) / 10 + ' MB';
  }

  /* ── Small helpers ─────────────────────────────────────────── */

  function day(v: unknown) {
    if (!v) return '';
    var s = String(v);
    return /^\d{4}-\d{2}-\d{2}/.test(s) ? s.slice(0, 10) : '';
  }

  function text(v: unknown) {
    return v == null ? '' : String(v);
  }

  /* A comment saved as HTML by the old editor, as plain text. */
  function plain(stored: unknown) {
    var s = text(stored);
    if (!/<[a-z][^>]*>/i.test(s)) return s;
    s = s
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<\/(p|div|li|h[1-6])\s*>/gi, '\n')
      .replace(/<li[^>]*>/gi, '')
      .replace(/<[^>]*>/g, '');
    return s
      .replace(/&nbsp;/g, ' ')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'")
      .replace(/&amp;/g, '&')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
  }

  function sortByDate<T extends { date?: string }>(list: T[], key: 'date'): T[] {
    return list.slice().sort(function (a, b) {
      return (a[key] || '').localeCompare(b[key] || '');
    });
  }

  /* The classes the export covers, in the order the app lists them: the archived ones last (Class Settings). */
  function classIds(): string[] {
    const ids = Object.keys(typeof COURSES !== 'undefined' ? COURSES : {});
    const active = ids.filter(cid => !isCourseArchived(cid)).map(cid => Object.assign({}, COURSES[cid], { id: cid }));
    return sortCoursesByBlock(active)
      .map(c => c.id)
      .concat(ids.filter(cid => isCourseArchived(cid)));
  }

  const ARCHIVED = ' (Archived)';
  function className(cid: string) {
    var c = COURSES[cid] || {};
    return (coursePickerName(c) || c.name || 'Class') + (isCourseArchived(cid) ? ARCHIVED : '');
  }

  /* The class's name for its sheet's tab, which holds 31 characters: the name comes before the word. */
  function tabName(cid: string) {
    const name = className(cid);
    return isCourseArchived(cid) && name.length > 31 ? name.slice(0, -ARCHIVED.length) : name;
  }

  /* A quiz answer in words: a choice by its text, True or False, a number, or
     the written answer. */
  function quizAnswerWords(q: QuizQuestion, answer: unknown): string {
    if (answer == null) return '';
    if (q.kind === 'choice') {
      var ids = Array.isArray(answer) ? answer : [answer];
      return ids
        .map(function (id) {
          var hit = (q.choices || []).filter(function (c) {
            return c.id === id;
          })[0];
          return hit ? text(hit.text) : '';
        })
        .filter(Boolean)
        .join('; ');
    }
    if (q.kind === 'true_false') return answer === true ? 'True' : answer === false ? 'False' : '';
    return text(answer);
  }

  function studentName(st: FvStudent) {
    return displayName(st);
  }

  /* A level from 0 to 4 as the grader names it ("Proficient +") and as a
     figure ("3+"); '' when there is none. */
  function criterionLevelText(v: number) {
    if (!(v > 0)) return { word: '', figure: '' };
    // calc.js's nearest step, so the word and figure agree with the app's.
    return { word: nearestScoreLevelName(v), figure: nearestScoreLevel(v).text };
  }

  /* A score as the Scores view shows it, in words a spreadsheet reader
     follows: Missing and Excused in full, Complete / Incomplete, points out
     of the maximum ("8/10"), levels as the class shows them, DIBELS as the
     reading level. */
  function cellText(cell: CalcCell, assessment: FvAssessment): string {
    var t = '';
    if (cell.kind === 'status') t = cell.status === 'NS' ? 'Missing' : 'Excused';
    else if (cell.kind === 'complete') t = cell.mark === 'complete' ? 'Complete' : 'Incomplete';
    else if (cell.kind === 'points')
      t = formatPoints(cell.value) + '/' + formatPoints(cell.outOf || pieceTotal(assessment) || 100);
    else if (cell.kind === 'level') t = cell.text;
    else if (cell.kind === 'dibels') t = cell.dibels ? cell.text : '';
    if (cell.late) t = (t ? t + ' ' : '') + '(Late)';
    return t;
  }

  /* The level a cell's colour comes from, 0 for none. Missing is red, as
     the gradebook's M chip is. */
  function cellLevel(cell: CalcCell) {
    if (cell.kind === 'status') return cell.status === 'NS' ? 1 : 0;
    if (cell.kind === 'level' || cell.kind === 'points') return cell.level || 0;
    if (cell.kind === 'dibels' && cell.dibels) return cell.dibels.level || 0;
    return 0;
  }

  function tagLabel(cid: string, tagId: string) {
    var tag = (typeof getTagById === 'function' ? getTagById(cid, tagId) : null) as FvTag | null;
    if (!tag) return text(tagId);
    return [tag.code, tag.label || tag.name].filter(Boolean).join(' ');
  }

  function sectionName(cid: string, secId: string) {
    var sec = ((getSections(cid) || []) as FvSection[]).find(function (s) {
      return s.id === secId;
    });
    return sec ? sec.shortName || sec.name || secId : text(secId);
  }

  function termLabel(cid: string, termKey: string) {
    var n = _termNumber(termKey);
    var term = (getReportingTerms(cid) as { ordinal: number; label?: string }[]).find(function (t) {
      return t.ordinal === n;
    });
    if (term && term.label) return term.label;
    return n > 0 ? 'Term ' + n : text(termKey);
  }

  function habitsText(habits: Record<string, unknown> | null | undefined) {
    if (!habits || typeof habits !== 'object') return '';
    return HABIT_KEYS.map(function (k) {
      var v = Number(habits[k]);
      if (!HABIT_WORDS[v]) return '';
      return (WORK_HABIT_NAMES[k] || k) + ': ' + HABIT_WORDS[v];
    })
      .filter(Boolean)
      .join('; ');
  }

  function coreName(id: string) {
    var list = (typeof CORE_COMPETENCIES !== 'undefined' ? CORE_COMPETENCIES : []) as {
      id: string;
      code?: string;
      name?: string;
      label?: string;
    }[];
    var c = (list || []).find(function (x) {
      return x && (x.id === id || x.code === id);
    });
    return c ? c.name || c.label || id : id;
  }

  /* A questionnaire answer as text: the words, a number, a picked list,
     or a self-assessment's step for each Core Competency. */
  function answerText(v: ExAnswer | null | undefined) {
    if (!v) return '';
    if (v.text != null && String(v.text).trim() !== '') return String(v.text).trim();
    if (v.num != null) return String(v.num);
    var j = v.json;
    if (Array.isArray(j)) return j.filter(Boolean).join(', ');
    if (j && typeof j === 'object') {
      if (j.levels && typeof j.levels === 'object') {
        var why = j.why && typeof j.why === 'object' ? j.why : {};
        return Object.keys(j.levels)
          .map(function (k) {
            var line = coreName(k) + ': ' + ((j as ExAnswerJson).levels as Record<string, unknown>)[k];
            if (why[k]) line += ' (' + why[k] + ')';
            return line;
          })
          .join('; ');
      }
      return Object.keys(j)
        .map(function (k) {
          return k + ': ' + text((j as ExAnswerJson)[k]);
        })
        .join('; ');
    }
    return '';
  }

  /* ── The sheets ────────────────────────────────────────────── */

  /* opts.cids: the classes (default: every class that isn't deleted);
     opts.teacher: the teacher's name; opts.date: 'YYYY-MM-DD';
     opts.entries(cid, sid): a student's questionnaire answers
     (StudentVoice.entries), or left out; opts.bulletinSeen(cid, id): who has
     seen a bulletin and reacted (getBulletinSeen's answer), or left out;
     opts.quizzes(cid, aid): { quiz: list_quiz's answer, tries: list_quiz_tries'
     answer } for a piece, or left out; opts.partly: the classes that may not be whole, or left out. */
  /* A class whose student page is on (the build switch) and that takes work (Send Work). */
  function takesWork(cid: string) {
    var settings = typeof getReturnSettings === 'function' ? getReturnSettings(cid) : null;
    var send = typeof getCourseSendWork === 'function' ? getCourseSendWork(cid) : null;
    return !!(settings && settings.student_page && send && send.send_work);
  }

  function rowsBare(opts: ExOpts): ExSheet[] {
    const cids = opts.cids || classIds();
    return sheetsOf(
      cids.map(cid => classRowsBare(cid, opts)),
      {
        teacher: text(opts.teacher),
        date: opts.date || courseToday(cids[0]),
        takesWork: cids.some(takesWork),
        partly: (opts.partly || []).map(className),
      },
    );
  }

  function _addResources(on: ClassIn, out: Lists) {
    const { cid, cname, assessments } = on;
    const { resources } = out;
    // Handouts and Links: the links, each handout's name and pages, and
    // each handout file's name and size (a handout's pages and a handout
    // file are kept out, like photos of student work).
    if (typeof getAssessmentResources === 'function')
      assessments.forEach(function (a) {
        (getAssessmentResources(cid, a.id, { ready: true }) as ExResource[]).forEach(function (r) {
          var file = RESOURCE_KIND_WORDS[r.kind];
          resources.push([
            cname,
            text(a.title),
            r.kind === 'pdf' ? 'Handout' : file || 'Link',
            text(r.title),
            r.kind === 'pdf'
              ? r.pageCount + (r.pageCount === 1 ? ' page' : ' pages')
              : file
                ? sizeWords(r.bytes)
                : text(r.url),
          ]);
        });
      });
  }

  /* One row per student who has seen a bulletin or reacted to it, in class-list order. */
  function _addSeen(on: ClassIn, out: Lists, b: { id: string; body?: string; posted_at?: string | null }) {
    const who = (on.bulletinSeen ? on.bulletinSeen(on.cid, b.id) : null) as ExBulletinSeen;
    if (!who || !who.ok) return;
    const seenIds = who.seen || [];
    const reaction: Record<string, string> = {};
    BULLETIN_REACTIONS.forEach(function (r) {
      ((who.reactions && who.reactions[r.id]) || []).forEach(function (sid) {
        reaction[sid] = r.name;
      });
    });
    on.students.forEach(function (st) {
      const saw = seenIds.indexOf(st.id) >= 0;
      if (!saw && !reaction[st.id]) return;
      const seen = [studentName(st), saw ? 'Yes' : '', reaction[st.id] || ''];
      out.bulletinMarks.push([on.cname, day(b.posted_at), text(b.body), ...seen]);
    });
  }

  /* Bulletins (B1g): one row per bulletin posted, oldest first. A bulletin's files are named here; the files themselves are
     kept out, like a handout's pages. */
  function _addBulletins(on: ClassIn, out: Lists) {
    const { cid } = on;
    if (typeof getBulletins !== 'function' || typeof bulletinsOffered !== 'function' || !bulletinsOffered(cid)) return;
    getBulletins(cid)
      .filter(b => b && b.visible && b.posted_at)
      .sort((x, y) => String(x.posted_at).localeCompare(String(y.posted_at)))
      .forEach(function (b) {
        const link = b.link_url
          ? b.link_title
            ? text(b.link_title) + ' (' + text(b.link_url) + ')'
            : text(b.link_url)
          : '';
        const files = (b.files || []).map(f => text(f && f.title));
        out.bulletins.push([
          on.cname,
          day(b.posted_at),
          BULLETIN_KIND_WORDS[b.kind] || 'Announcement',
          text(b.body),
          link,
          files.filter(Boolean).join('; '),
          b.pinned ? 'Yes' : '',
          (Number(b.seen) || 0) + ' of ' + (Number(b.can_see) || 0),
        ]);
        _addSeen(on, out, b);
      });
  }

  const _numberOf = (q: QuizQuestion) => (q.archived_at || q.position == null ? 'Removed' : q.position);

  /* Quizzes (Q6): one row per question of each quiz, and one per answer a student sent. This is the teacher's own download,
     so a question's right answer and its reason are here, as they are on the teacher's own screen; they are never in
     anything a student's device receives. */
  function _addQuizzes(on: ClassIn, out: Lists) {
    const { cid, cname, quizzesOf } = on;
    if (!quizzesOf || typeof quizzesOffered !== 'function' || !quizzesOffered(cid)) return;
    on.assessments.forEach(function (a) {
      const got = quizzesOf(cid, a.id) as ExQuizRead;
      const reply = got && got.quiz;
      if (!reply || !reply.quiz) return;
      const all = (reply.questions || []).concat(reply.archived || []);
      all.forEach(function (q) {
        const key = q.key || {};
        out.quizRows.push([
          cname,
          text(a.title),
          _numberOf(q),
          QUIZ_KIND_WORDS[q.kind] || text(q.kind),
          text(q.prompt),
          (q.choices || []).map(c => text(c.text)).join('; '),
          Number(q.points) || 0,
          q.tag_id ? tagLabel(cid, q.tag_id) : 'Counts Toward No Competency',
          quizAnswerWords(q, key.answer),
          key.tolerance == null ? '' : Number(key.tolerance),
          text(key.why),
        ]);
      });
      on.students.forEach(function (st) {
        const mine = ((got.tries && got.tries.students) || []).find(t => t.enrollment_id === st.id);
        ((mine && mine.tries) || []).forEach(t => _addTry([cname, text(a.title), studentName(st)], t, all, out));
      });
    });
  }

  function _addTry(whose: string[], t: FvQuizTriesTry, all: QuizQuestion[], out: Lists) {
    const marked = t.marked || null;
    (t.answers || []).forEach(function (r) {
      const q = all.find(each => each.id === r.question_id);
      if (!q) return;
      const m = marked && marked.questions ? marked.questions[r.question_id] : null;
      out.quizAnswerRows.push([
        ...whose,
        Number(t.try) || 1,
        day(t.started_at),
        day(t.sent_at),
        _numberOf(q),
        text(q.prompt),
        quizAnswerWords(q, r.answer),
        m ? Number(m.earned) : r.given_points == null ? '' : Number(r.given_points),
        m ? QUIZ_RESULT_WORDS[m.result] || '' : '',
        text(r.note),
        marked ? text(marked.earned) + ' of ' + text(marked.possible) : '',
      ]);
    });
  }

  function _addSummary(on: ClassIn, out: Lists) {
    const { cid, cname, students, assessments, statuses } = on;
    const { summary } = out;
    // Summary
    students.forEach(function (st) {
      var missing = 0;
      var late = 0;
      assessments.forEach(function (a) {
        var s = statuses[st.id + ':' + a.id];
        if (s === 'NS') missing++;
        if (s === 'LATE') late++;
      });
      summary.push([cname, studentName(st), studentGradeSummary(cid, st.id).text, missing, late, '']);
    });
    (getWithdrawnStudents(cid) as { student?: FvStudent }[]).forEach(function (w) {
      if (!w || !w.student) return;
      summary.push([cname, studentName(w.student), '', '', '', 'Yes']);
    });
  }

  function _gridOf(on: ClassIn): ClassRows['grid'] {
    const { cid, cname, students, assessments } = on;
    // The class's gradebook
    var grid = {
      tab: tabName(cid),
      className: cname,
      dates: ['Date', isCourseArchived(cid) ? 'Archived' : ''].concat(
        assessments.map(function (a) {
          return day(a.date);
        }),
      ),
      categories: ['Category', ''].concat(
        assessments.map(function (a) {
          return text(getAssessmentCategoryName(cid, a));
        }),
      ),
      header: ['Student', 'Course Grade'].concat(
        assessments.map(function (a) {
          return text(a.title);
        }),
      ),
      rows: [] as { cells: string[]; levels: (string | number)[] }[],
      average: [] as string[],
    };
    students.forEach(function (st) {
      var cells = [studentName(st), studentGradeSummary(cid, st.id).text];
      var levels: (string | number)[] = [0, 0];
      assessments.forEach(function (a) {
        var cell = assessmentCellValue(cid, st.id, a);
        cells.push(cellText(cell, a));
        levels.push(cellLevel(cell));
      });
      grid.rows.push({ cells: cells, levels: levels });
    });
    if (students.length && assessments.length) {
      grid.average = ['Class Average', ''].concat(
        assessments.map(function (a) {
          var res = classColumnAverage(cid, students, { assessment: a });
          return res ? classColumnAverageText(cid, a, res) : '';
        }),
      );
    }
    return grid;
  }

  function _addMarks(on: ClassIn, out: Lists) {
    const { cid, cname, students, assessments } = on;
    const { rubric, feedback } = out;
    // Rubric levels, feedback
    assessments.forEach(function (a) {
      var date = day(a.date);
      var rub = _assessmentRubric(cid, a);
      var crits = (((rub && rub.criteria) || []) as FvCriterion[]).slice().sort(function (x, y) {
        return (x.displayOrder || 0) - (y.displayOrder || 0);
      });
      var tagIds = scoreTagIds(a, cid) as string[];
      students.forEach(function (st) {
        crits.forEach(function (crit) {
          if (!crit) return;
          var lv = rubricCriterionLevel(cid, st.id, a, crit);
          // On group work, the line for this student alone follows the group's comment.
          var workOn = [
            text(ReportScores.getRubricCriterionComment(cid, st.id, a.id, crit)),
            text(ReportScores.getRubricCriterionOwn(cid, st.id, a.id, crit)),
          ]
            .filter(Boolean)
            .join(' ');
          var beyond = text(ReportScores.getRubricCriterionBeyond(cid, st.id, a.id, crit));
          if (!(lv && lv > 0) && !workOn && !beyond) return;
          var lt = criterionLevelText(lv as number);
          rubric.push([
            cname,
            text(a.title),
            date,
            studentName(st),
            text(crit.name),
            lt.word,
            lt.figure,
            workOn,
            beyond,
          ]);
        });
        var overall = text(ReportScores.getScoreComment(cid, st.id, a.id));
        var note = text(ReportScores.getScoreReportNote(cid, st.id, a.id));
        if (overall || note) feedback.push([cname, text(a.title), date, studentName(st), '', overall, note]);
        tagIds.forEach(function (tid) {
          var c = text(ReportScores.getTagComment(cid, st.id, a.id, tid));
          if (c) feedback.push([cname, text(a.title), date, studentName(st), tagLabel(cid, tid), c, '']);
        });
      });
    });
  }

  function _addObservations(on: ClassIn, out: Lists) {
    const { cid, cname, students, byId } = on;
    const { observations } = out;
    // Observations
    var byStudent: Record<string, FvStudent> = {};
    students.forEach(function (st) {
      byStudent[st.id] = st;
    });
    getAllQuickObs(cid)
      .slice()
      .reverse()
      .forEach(function (ob) {
        var st = byStudent[ob.studentId];
        if (!st) return;
        var kind =
          (typeof OBS_SENTIMENTS !== 'undefined' &&
            (OBS_SENTIMENTS as Record<string, { label: string }>)[ob.sentiment as string]) ||
          null;
        var ctx = ob.assignmentContext || null;
        var linked = ctx ? ctx.assessmentTitle || (byId[ctx.assessmentId] || {}).title || '' : '';
        var comp = ob.competencyId ? tagLabel(cid, ob.competencyId) + (ob.level ? ' · ' + ob.level : '') : '';
        observations.push([
          day(ob.date || ob.created),
          cname,
          studentName(st),
          // One saved from a student's reflection says so here, as it
          // does in the app's lists (ruling 110).
          [
            kind ? kind.label : text(ob.sentiment),
            isReflectionObservation(ob) ? 'From a reflection. Not used in reports.' : '',
          ]
            .filter(Boolean)
            .join(' · '),
          text(linked),
          comp,
          text(ob.text),
        ]);
      });
  }

  function _addReports(on: ClassIn, out: Lists) {
    const { cid, cname, students, entries } = on;
    const { reports, questionnaires } = out;
    // Reports and questionnaires
    var ratings = getTermRatings(cid) || {};
    students.forEach(function (st) {
      var mine = ratings[st.id] || {};
      Object.keys(mine)
        .sort(function (x, y) {
          return _termNumber(x) - _termNumber(y);
        })
        .forEach(function (termKey) {
          var r = mine[termKey] || {};
          var comment = plain(r.narrative);
          var habits = habitsText(r.habits);
          var att = getTermAttendance(cid, st.id, termKey);
          var absences = att.absences == null ? '' : att.absences;
          var lates = att.lates == null ? '' : att.lates;
          if (!comment && !habits && absences === '' && lates === '') return;
          reports.push([
            cname,
            termLabel(cid, termKey),
            studentName(st),
            comment,
            habits,
            absences,
            lates,
            r.approvedAt ? 'Yes' : '',
          ]);
        });
      if (entries) {
        var list: ExEntry[] = [];
        try {
          list = entries(cid, st.id) || [];
        } catch (e) {
          list = [];
        }
        list
          .slice()
          .reverse()
          .forEach(function (en) {
            (en.items || []).forEach(function (it) {
              var ans = answerText(it.v);
              if (!ans) return;
              questionnaires.push([cname, studentName(st), text(en.title), day(en.at), text(it.q && it.q.prompt), ans]);
            });
          });
      }
    });
  }

  function _addGoals(on: ClassIn, out: Lists) {
    const { cid, cname, students } = on;
    const { goals, overrides } = out;
    // Goals, reflections, overrides
    var goalMap = getGoals(cid) || {};
    var goalDates = getGoalDates(cid) || {};
    var reflMap = getReflections(cid) || {};
    var ovMap = getOverrides(cid) || {};
    students.forEach(function (st) {
      var g = goalMap[st.id] || {};
      Object.keys(g).forEach(function (secId) {
        var t = text(g[secId]).trim();
        if (!t) return;
        goals.push([
          cname,
          studentName(st),
          day((goalDates[st.id] || {})[secId]),
          'Goal',
          sectionName(cid, secId),
          t,
          '',
        ]);
      });
      var rf = reflMap[st.id] || {};
      Object.keys(rf).forEach(function (secId) {
        var r = rf[secId] || {};
        var t = text(r.text).trim();
        if (!t && !r.confidence) return;
        goals.push([cname, studentName(st), day(r.date), 'Reflection', sectionName(cid, secId), t, r.confidence || '']);
      });
      var ov = ovMap[st.id] || {};
      Object.keys(ov).forEach(function (secId) {
        var o = ov[secId];
        if (!o || !(o.level > 0)) return;
        overrides.push([
          cname,
          studentName(st),
          sectionName(cid, secId),
          formatLevel(cid, o.level, ''),
          o.calculated > 0 ? formatLevel(cid, o.calculated, '') : '',
          text(o.reason),
          day(o.date),
        ]);
      });
    });
  }

  /* One class's. */
  function classRowsBare(cid: string, opts: ExOpts): ClassRows {
    const assessments = sortByDate(getAssessments(cid) as FvAssessment[], 'date');
    const on: ClassIn = {
      cid: cid,
      cname: className(cid),
      students: sortStudents(getStudents(cid), 'lastName') as FvStudent[],
      assessments: assessments,
      byId: Object.fromEntries(assessments.map(a => [a.id, a])),
      statuses: ReportScores.getAssignmentStatuses(cid) || {},
      entries: opts.entries || null,
      bulletinSeen: opts.bulletinSeen || null,
      quizzesOf: opts.quizzes || null,
    };
    const out: Lists = {
      summary: [],
      rubric: [],
      feedback: [],
      observations: [],
      reports: [],
      questionnaires: [],
      goals: [],
      overrides: [],
      resources: [],
      bulletins: [],
      bulletinMarks: [],
      quizRows: [],
      quizAnswerRows: [],
    };
    _addResources(on, out);
    _addBulletins(on, out);
    _addQuizzes(on, out);
    _addSummary(on, out);
    _addMarks(on, out);
    _addObservations(on, out);
    _addReports(on, out);
    _addGoals(on, out);
    return Object.assign(out, { grid: _gridOf(on) });
  }

  /* ── The button ────────────────────────────────────────────── */

  /* Who has seen each posted bulletin of a class, read once for the file
     (getBulletinSeen). A class that offers no Bulletins, or a read that
     fails, leaves its students' rows out; the bulletins are still listed. */
  var _seen: Record<string, Record<string, ExBulletinSeen>> = {};
  function readBulletinSeen(cid: string) {
    _seen[cid] = {};
    if (typeof refreshBulletins !== 'function' || typeof getBulletinSeen !== 'function') return Promise.resolve();
    return refreshBulletins(cid, { force: true })
      .then(function () {
        if (!bulletinsOffered(cid)) return null;
        return Promise.all(
          getBulletins(cid)
            .filter(function (b) {
              return b && b.visible && b.posted_at;
            })
            .map(function (b) {
              return getBulletinSeen(cid, b.id).then(function (who) {
                _seen[cid][b.id] = who;
              });
            }),
        );
      })
      .catch(function () {});
  }

  /* Each class's quizzes and their sent tries, read once for the file
     (loadQuiz, loadQuizTries), four at a time. A class that offers no quizzes,
     or a read that fails, leaves its sheets out. */
  var _quizRead: Record<string, Record<string, ExQuizRead>> = {};
  function readQuizzes(cid: string) {
    _quizRead[cid] = {};
    if (typeof quizzesOffered !== 'function' || typeof loadQuiz !== 'function') return Promise.resolve();
    return Promise.resolve(typeof probeQuizzes === 'function' ? probeQuizzes(cid) : null)
      .then(function () {
        if (!quizzesOffered(cid)) return null;
        var queue = getAssessments(cid).slice();
        function worker(): Promise<unknown> | null {
          var a = queue.shift();
          if (!a) return null;
          return loadQuiz(cid, a.id)
            .then(function (quiz) {
              if (!quiz || !quiz.quiz) return null;
              return (typeof loadQuizTries === 'function' ? loadQuizTries(cid, a.id) : Promise.resolve(null)).then(
                function (tries) {
                  _quizRead[cid][a.id] = { quiz: quiz, tries: tries };
                },
              );
            })
            .catch(function () {})
            .then(worker);
        }
        return Promise.all([worker(), worker(), worker(), worker()]);
      })
      .catch(function () {});
  }

  /* Answers whether all of the class is in hand. */
  async function readClass(cid: string) {
    const isWhole = await wholeClass(cid);
    const hasVoice = await StudentVoice.load(cid).then(
      () => true,
      () => false,
    );
    await loadTermAttendance(cid); // absences and lates don't come with the class
    await readBulletinSeen(cid);
    await readQuizzes(cid);
    return isWhole && hasVoice;
  }

  /** Today's data layer, for the file. */
  const source: ExSource = {
    classIds: classIds,
    className: className,
    read: readClass,
    rows: cid =>
      classRows(cid, {
        entries: StudentVoice.entries,
        bulletinSeen: (id, bulletin) => (_seen[id] || {})[bulletin] || null,
        quizzes: (id, aid) => (_quizRead[id] || {})[aid] || null,
      }),
    takesWork: takesWork,
    today: cid => courseToday(cid),
  };
  const run = (page: ExportPage) => makeExport(page, source);

  return {
    rows: rows,
    workbook: workbook,
    run: run,
    cellText: cellText,
    cellLevel: cellLevel,
    answerText: answerText,
    plain: plain,
    sheetName: sheetName,
    classIds: classIds,
  };
})();
