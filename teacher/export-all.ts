// @ts-check
/* Download All My Data: one Excel workbook with every class's student data,
   so a teacher is never trapped in FullVision and the file makes sense when
   it is opened (docs/DECISIONS.md, "Download All My Data").

   Two halves. `rows(opts)` is pure: it reads the loaded classes through the
   data layer and returns plain sheets (arrays of strings, numbers and
   'YYYY-MM-DD' dates), which the unit tests check. `workbook(sheets,
   ExcelJS)` turns them into a styled workbook. `run()` is the button:
   it loads every class, builds the file and downloads it.

   Every grade is read through calc.js (assessmentCellValue,
   studentGradeSummary, classColumnAverageText, formatLevel); nothing here
   computes one. Grades read exactly as the class shows them. The export is
   read-only: there is no import. A class backup for restoring is Class
   Settings → Class Actions → Download Class Backup. */
export const ExportAll = (function () {
  'use strict';

  /* The export is the teacher's own record: all work, drafts included
     (student page build plan 1.3). That is said in one place, ReportScores'
     table (teacher/report-scores.js, 'exportData'), and rows() runs inside
     ReportScores.withReportScores so nothing else can decide it. Comments,
     notes and statuses are read through ReportScores' readers, which have
     the data layer's names. */
  var rows = ReportScores.scoped('exportData', rowsBare) as typeof rowsBare;

  var LIB_URL = '/vendor/exceljs.min.js';
  var TEXT_WIDTH = 60;

  // The gradebook's soft level colours (teacher/gradebook.css .gb-grid).
  var LEVEL_FILL: Record<string, string> = { 1: 'FEE2E2', 2: 'F3ECDA', 3: 'DDE9DE', 4: 'DAEAEE' };
  var LEVEL_TEXT: Record<string, string> = { 1: '991B1B', 2: '7A5A1E', 3: '365C3A', 4: '2A5868' };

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
  var BULLETIN_REACTION_NAMES: Record<string, string> = {
    heart: 'Heart',
    thumbs_up: 'Thumbs Up',
    thumbs_down: 'Thumbs Down',
    haha: 'Ha Ha',
    emphasize: 'Exclamation Marks',
    question: 'Question Mark',
  };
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

  /* The classes the export covers, in the order the app lists them. */
  function classIds(): string[] {
    var all = typeof COURSES !== 'undefined' ? COURSES : {};
    var list = Object.keys(all)
      .filter(function (cid) {
        return !isCourseArchived(cid);
      })
      .map(function (cid) {
        return Object.assign({}, all[cid], { id: cid });
      });
    return sortCoursesByBlock(list).map(function (c: { id: string }) {
      return c.id;
    });
  }

  function className(cid: string) {
    var c = COURSES[cid] || {};
    return coursePickerName(c) || c.name || 'Class';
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

  /* An Excel sheet name: 31 characters at most, none of []:*?/\, unique. */
  function sheetName(name: string, taken: Record<string, boolean>) {
    var base = String(name || 'Sheet')
      .replace(/[\[\]\*\?\/\\:]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 31);
    if (!base) base = 'Sheet';
    var out = base;
    var n = 2;
    while (taken[out.toLowerCase()]) {
      var tail = ' (' + n + ')';
      out = base.slice(0, 31 - tail.length) + tail;
      n++;
    }
    taken[out.toLowerCase()] = true;
    return out;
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
    var names: Record<string, string> = {};
    var list = window.CommentBank && CommentBank.HABITS;
    (Array.isArray(list) ? list : []).forEach(function (h) {
      if (h && h.key) names[h.key] = h.name || h.key;
    });
    return HABIT_KEYS.map(function (k) {
      var v = Number(habits[k]);
      if (!HABIT_WORDS[v]) return '';
      return (names[k] || k) + ': ' + HABIT_WORDS[v];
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

  var COL = {
    classCol: { header: 'Class', width: 22 },
    student: { header: 'Student', width: 24 },
    date: { header: 'Date', width: 12, date: true },
    assessment: { header: 'Assessment', width: 32 },
    long: function (header: string): ExColumn {
      return { header: header, width: TEXT_WIDTH, wrap: true };
    },
    short: function (header: string, width: number): ExColumn {
      return { header: header, width: width || 14 };
    },
  };

  /* opts.cids: the classes (default: every class that isn't deleted);
     opts.teacher: the teacher's name; opts.date: 'YYYY-MM-DD';
     opts.entries(cid, sid): a student's questionnaire answers
     (StudentVoice.entries), or left out; opts.bulletinSeen(cid, id): who has
     seen a bulletin and reacted (getBulletinSeen's answer), or left out;
     opts.quizzes(cid, aid): { quiz: list_quiz's answer, tries: list_quiz_tries'
     answer } for a piece, or left out. */
  /* Photos of student work never go in this file, and nor do the records of
     what was sent (Colin, Q22; S8-F2). Where a class could hold any, the
     Contents sheet says so: a class whose student page is on (the build
     switch) and that takes work (Send Work). With either off the file is as
     it was. */
  var PHOTOS_NOTE = 'Photos of student work are not in this file.';

  function studentWorkIn(cids: string[]) {
    return cids.some(function (cid) {
      var settings = typeof getReturnSettings === 'function' ? getReturnSettings(cid) : null;
      var send = typeof getCourseSendWork === 'function' ? getCourseSendWork(cid) : null;
      return !!(settings && settings.student_page && send && send.send_work);
    });
  }

  function rowsBare(opts: ExOpts): ExSheet[] {
    opts = opts || {};
    var cids = opts.cids || classIds();
    var entries = typeof opts.entries === 'function' ? opts.entries : null;
    var bulletinSeen = typeof opts.bulletinSeen === 'function' ? opts.bulletinSeen : null;
    var quizzesOf = typeof opts.quizzes === 'function' ? opts.quizzes : null;

    var summary: ExValue[][] = [];
    var grids: ExGrid[] = [];
    var rubric: ExValue[][] = [];
    var feedback: ExValue[][] = [];
    var observations: ExValue[][] = [];
    var reports: ExValue[][] = [];
    var questionnaires: ExValue[][] = [];
    var goals: ExValue[][] = [];
    var overrides: ExValue[][] = [];
    var resources: ExValue[][] = [];
    var bulletins: ExValue[][] = [];
    var bulletinMarks: ExValue[][] = [];
    var quizRows: ExValue[][] = [];
    var quizAnswerRows: ExValue[][] = [];
    var taken: Record<string, boolean> = { contents: true, summary: true };

    cids.forEach(function (cid) {
      var cname = className(cid);
      var students = sortStudents(getStudents(cid), 'lastName') as FvStudent[];
      var assessments = sortByDate(getAssessments(cid) as FvAssessment[], 'date');
      var statuses = ReportScores.getAssignmentStatuses(cid) || {};
      var byId: Record<string, FvAssessment> = {};
      assessments.forEach(function (a) {
        byId[a.id] = a;
      });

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

      // Bulletins (B1g): one row per bulletin posted, oldest first, and one
      // per student who has seen it or reacted to it, in class-list order.
      // A bulletin's files are named here; the files themselves are kept
      // out, like a handout's pages.
      if (typeof getBulletins === 'function' && typeof bulletinsOffered === 'function' && bulletinsOffered(cid)) {
        getBulletins(cid)
          .filter(function (b) {
            return b && b.visible && b.posted_at;
          })
          .sort(function (x, y) {
            return String(x.posted_at).localeCompare(String(y.posted_at));
          })
          .forEach(function (b) {
            var words = text(b.body);
            var link = b.link_url
              ? b.link_title
                ? text(b.link_title) + ' (' + text(b.link_url) + ')'
                : text(b.link_url)
              : '';
            bulletins.push([
              cname,
              day(b.posted_at),
              BULLETIN_KIND_WORDS[b.kind] || 'Announcement',
              words,
              link,
              (b.files || [])
                .map(function (f) {
                  return text(f && f.title);
                })
                .filter(Boolean)
                .join('; '),
              b.pinned ? 'Yes' : '',
              (Number(b.seen) || 0) + ' of ' + (Number(b.can_see) || 0),
            ]);
            var who = (bulletinSeen ? bulletinSeen(cid, b.id) : null) as ExBulletinSeen;
            if (!who || !who.ok) return;
            var seenIds = who.seen || [];
            var reaction: Record<string, string> = {};
            Object.keys(BULLETIN_REACTION_NAMES).forEach(function (w) {
              ((who.reactions && who.reactions[w]) || []).forEach(function (sid) {
                reaction[sid] = BULLETIN_REACTION_NAMES[w];
              });
            });
            students.forEach(function (st) {
              var saw = seenIds.indexOf(st.id) >= 0;
              if (!saw && !reaction[st.id]) return;
              bulletinMarks.push([
                cname,
                day(b.posted_at),
                words,
                studentName(st),
                saw ? 'Yes' : '',
                reaction[st.id] || '',
              ]);
            });
          });
      }

      // Quizzes (Q6): one row per question of each quiz, and one per answer a
      // student sent. This is the teacher's own download, so a question's right
      // answer and its reason are here, as they are on the teacher's own screen;
      // they are never in anything a student's device receives.
      if (quizzesOf && typeof quizzesOffered === 'function' && quizzesOffered(cid)) {
        assessments.forEach(function (a) {
          var got = (quizzesOf as NonNullable<ExOpts['quizzes']>)(cid, a.id) as ExQuizRead;
          var reply = got && got.quiz;
          if (!reply || !reply.quiz) return;
          var all = (reply.questions || []).concat(reply.archived || []);
          var names: Record<string, QuizQuestion> = {};
          var numbers: Record<string, string | number> = {};
          all.forEach(function (q) {
            names[q.id] = q;
            numbers[q.id] = q.archived_at || q.position == null ? 'Removed' : q.position;
          });
          all.forEach(function (q) {
            var key = q.key || {};
            quizRows.push([
              cname,
              text(a.title),
              numbers[q.id],
              QUIZ_KIND_WORDS[q.kind] || text(q.kind),
              text(q.prompt),
              (q.choices || [])
                .map(function (c) {
                  return text(c.text);
                })
                .join('; '),
              Number(q.points) || 0,
              q.tag_id ? tagLabel(cid, q.tag_id) : 'Counts Toward No Competency',
              quizAnswerWords(q, key.answer),
              key.tolerance == null ? '' : Number(key.tolerance),
              text(key.why),
            ]);
          });
          var byEnrol: Record<string, FvQuizTriesStudent> = {};
          ((got.tries && got.tries.students) || []).forEach(function (t) {
            byEnrol[t.enrollment_id] = t;
          });
          students.forEach(function (st) {
            var mine = byEnrol[st.id];
            if (!mine) return;
            (mine.tries || []).forEach(function (t) {
              var marked = t.marked || null;
              (t.answers || []).forEach(function (r) {
                var q = names[r.question_id];
                if (!q) return;
                var m = marked && marked.questions ? marked.questions[r.question_id] : null;
                var points = m ? Number(m.earned) : r.given_points == null ? '' : Number(r.given_points);
                quizAnswerRows.push([
                  cname,
                  text(a.title),
                  studentName(st),
                  Number(t.try) || 1,
                  day(t.started_at),
                  day(t.sent_at),
                  numbers[q.id],
                  text(q.prompt),
                  quizAnswerWords(q, r.answer),
                  points,
                  m ? QUIZ_RESULT_WORDS[m.result] || '' : '',
                  text(r.note),
                  marked ? text(marked.earned) + ' of ' + text(marked.possible) : '',
                ]);
              });
            });
          });
        });
      }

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

      // The class's gradebook
      var grid = {
        name: sheetName(cname, taken),
        className: cname,
        dates: ['Date', ''].concat(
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
      grids.push(grid);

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
                questionnaires.push([
                  cname,
                  studentName(st),
                  text(en.title),
                  day(en.at),
                  text(it.q && it.q.prompt),
                  ans,
                ]);
              });
            });
        }
      });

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
          goals.push([
            cname,
            studentName(st),
            day(r.date),
            'Reflection',
            sectionName(cid, secId),
            t,
            r.confidence || '',
          ]);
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
    });

    var sheets: (ExListSheet | ExGridSheet)[] = [];
    sheets.push({
      name: 'Summary',
      about:
        'Every student in every class, with the course grade as FullVision shows it and how many pieces are Missing or Late.',
      columns: [
        COL.classCol,
        COL.student,
        COL.short('Course Grade', 16),
        COL.short('Missing', 10),
        COL.short('Late', 10),
        COL.short('Withdrawn', 11),
      ],
      rows: summary,
    });
    grids.forEach(function (g) {
      sheets.push({
        name: g.name,
        grid: g,
        about: g.className + ': the gradebook, one row per student and one column per assessment, oldest first.',
      });
    });
    var list = [
      {
        name: 'Rubric Levels',
        about: 'Each criterion level on rubric work, with its Work On and Went Beyond notes.',
        columns: [
          COL.classCol,
          COL.assessment,
          COL.date,
          COL.student,
          COL.short('Criterion', 28),
          COL.short('Level', 16),
          COL.short('Figure', 8),
          COL.long('Work On'),
          COL.long('Went Beyond'),
        ],
        rows: rubric,
      },
      {
        name: 'Feedback',
        about:
          'Overall comments and Notes for the Report on each piece of work; a row with a Competency is feedback on that competency.',
        columns: [
          COL.classCol,
          COL.assessment,
          COL.date,
          COL.student,
          COL.short('Competency', 28),
          COL.long('Comment'),
          COL.long('Note for the Report'),
        ],
        rows: feedback,
      },
      {
        name: 'Observations',
        about: 'Every observation, oldest first, with its type, the work or competency it is linked to, and the text.',
        columns: [
          COL.date,
          COL.classCol,
          COL.student,
          COL.short('Type', 10),
          COL.short('Linked Work', 28),
          COL.short('Competency', 28),
          COL.long('Text'),
        ],
        rows: observations,
      },
      {
        name: 'Reports',
        about:
          'Report comments by reporting term, with work habits, attendance to date and whether the comment was approved.',
        columns: [
          COL.classCol,
          COL.short('Term', 16),
          COL.student,
          COL.long('Report Comment'),
          COL.long('Work Habits'),
          COL.short('Absences', 10),
          COL.short('Lates', 8),
          COL.short('Approved', 10),
        ],
        rows: reports,
      },
      {
        name: 'Reflections',
        about: 'Each answer a student gave on a reflection, one row per question.',
        columns: [
          COL.classCol,
          COL.student,
          COL.short('Questionnaire', 28),
          { header: 'Submitted', width: 12, date: true },
          COL.long('Question'),
          COL.long('Answer'),
        ],
        rows: questionnaires,
      },
      {
        name: 'Goals & Reflections',
        about: 'Student goals and reflections by competency area, with the confidence a reflection gave.',
        columns: [
          COL.classCol,
          COL.student,
          COL.date,
          COL.short('Kind', 11),
          COL.short('Competency Area', 28),
          COL.long('Text'),
          COL.short('Confidence', 11),
        ],
        rows: goals,
      },
      {
        name: 'Grade Overrides',
        about: 'Where a teacher set a competency area level by hand, the level set, the level calculated, and why.',
        columns: [
          COL.classCol,
          COL.student,
          COL.short('Competency Area', 28),
          COL.short('Level', 12),
          COL.short('Calculated', 12),
          COL.long('Reason'),
          COL.date,
        ],
        rows: overrides,
      },
      {
        name: 'Handouts and Links',
        about:
          'The handouts and links on each assessment. A handout’s pages and a handout file (a web page, a text file or an EPUB) are not in this file.',
        columns: [
          COL.classCol,
          COL.assessment,
          COL.short('Kind', 10),
          COL.short('Name', 32),
          COL.long('Address, Pages or Size'),
        ],
        rows: resources,
      },
      {
        name: 'Bulletins',
        about:
          'Each bulletin posted, oldest first, with its link, the names of its files and how many students have seen it. A bulletin’s files are not in this file.',
        columns: [
          COL.classCol,
          { header: 'Posted', width: 12, date: true },
          COL.short('Kind', 14),
          COL.long('Words'),
          COL.long('Link'),
          COL.short('Files', 28),
          COL.short('Pinned', 8),
          COL.short('Seen By', 10),
        ],
        rows: bulletins,
      },
      {
        name: 'Bulletins Seen',
        about: 'Each student who has seen a bulletin, and their reaction where reactions are on.',
        columns: [
          COL.classCol,
          { header: 'Posted', width: 12, date: true },
          COL.long('Bulletin'),
          COL.student,
          COL.short('Seen', 8),
          COL.short('Reaction', 18),
        ],
        rows: bulletinMarks,
      },
      {
        name: 'Quizzes',
        about:
          'Each question of each quiz, with its competency, its right answer and the reason given for it. This file is yours alone: the right answers never reach a student before their quiz is returned.',
        columns: [
          COL.classCol,
          COL.assessment,
          COL.short('Question', 10),
          COL.short('Kind', 14),
          COL.long('Question Words'),
          COL.long('Choices'),
          COL.short('Points', 8),
          COL.short('Competency', 30),
          COL.long('Right Answer'),
          COL.short('Tolerance', 10),
          COL.long('Why'),
        ],
        rows: quizRows,
      },
      {
        name: 'Quiz Answers',
        about:
          'Each answer a student sent, by try, with the points and result you confirmed and the note on a written answer. A try you have not confirmed has no result.',
        columns: [
          COL.classCol,
          COL.assessment,
          COL.student,
          COL.short('Try', 6),
          { header: 'Started', width: 12, date: true },
          { header: 'Sent', width: 12, date: true },
          COL.short('Question', 10),
          COL.long('Question Words'),
          COL.long('Answer'),
          COL.short('Points', 8),
          COL.short('Result', 16),
          COL.long('Note'),
          COL.short('Confirmed Total', 16),
        ],
        rows: quizAnswerRows,
      },
    ];
    list.forEach(function (s) {
      if (s.rows.length) sheets.push(s);
    });

    var contents = {
      name: 'Contents',
      teacher: text(opts.teacher) || 'Teacher',
      date: opts.date || day(new Date().toISOString()),
      lines: sheets.map(function (s) {
        return [s.name, s.about];
      }),
      notes: [
        'Grades read exactly as FullVision shows them, following each class’s grading style.',
        'Withdrawn students are listed on the Summary sheet. Their records are in Class Settings, under Withdrawn, with Download Records.',
        'Deleted classes are not included.',
      ].concat(studentWorkIn(cids) ? [PHOTOS_NOTE] : []),
    };
    return ([contents] as ExSheet[]).concat(sheets);
  }

  /* ── The workbook ──────────────────────────────────────────── */

  function colLetter(n: number) {
    var s = '';
    while (n > 0) {
      var m = (n - 1) % 26;
      s = String.fromCharCode(65 + m) + s;
      n = Math.floor((n - 1) / 26);
    }
    return s;
  }

  function excelDate(s: string) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || '');
    if (!m) return s || '';
    return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  }

  function fill(hex: string) {
    return { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF' + hex } };
  }

  function headerRow(ws: ExWorksheet, rowNumber: number) {
    var row = ws.getRow(rowNumber);
    row.font = { bold: true };
    row.fill = fill('F1F2F5');
    row.alignment = { vertical: 'middle' };
  }

  function contentsSheet(wb: ExWorkbook, c: ExContentsSheet) {
    var ws = wb.addWorksheet(c.name);
    ws.columns = [{ width: 24 }, { width: 90 }];
    ws.addRow(['FullVision: All My Data']).font = { bold: true, size: 14 };
    ws.addRow(['Teacher', c.teacher]);
    ws.addRow(['Exported', excelDate(c.date)]).getCell(2).numFmt = 'yyyy-mm-dd';
    ws.addRow([]);
    ws.addRow(['Sheet', 'What It Holds']);
    headerRow(ws, 5);
    c.lines.forEach(function (l) {
      ws.addRow(l).getCell(2).alignment = { wrapText: true, vertical: 'top' };
    });
    ws.addRow([]);
    c.notes.forEach(function (n) {
      ws.addRow(['', n]).getCell(2).alignment = { wrapText: true, vertical: 'top' };
    });
    ws.views = [{ state: 'frozen', ySplit: 5 }];
  }

  function listSheet(wb: ExWorkbook, s: ExListSheet) {
    var ws = wb.addWorksheet(s.name, { views: [{ state: 'frozen', ySplit: 1 }] });
    ws.columns = s.columns.map(function (c) {
      return { header: c.header, width: c.width };
    });
    headerRow(ws, 1);
    s.rows.forEach(function (r) {
      var row = ws.addRow(
        r.map(function (v, i) {
          return s.columns[i] && s.columns[i].date ? excelDate(v as string) : v;
        }),
      );
      s.columns.forEach(function (c, i) {
        var cell = row.getCell(i + 1);
        if (c.date) cell.numFmt = 'yyyy-mm-dd';
        cell.alignment = { wrapText: !!c.wrap, vertical: 'top' };
      });
    });
    ws.autoFilter = 'A1:' + colLetter(s.columns.length) + '1';
  }

  function gridSheet(wb: ExWorkbook, s: ExGridSheet) {
    var g = s.grid;
    var n = g.header.length;
    var ws = wb.addWorksheet(s.name, { views: [{ state: 'frozen', xSplit: 1, ySplit: 3 }] });
    ws.columns = g.header.map(function (h, i) {
      return { width: i === 0 ? 24 : i === 1 ? 16 : Math.max(12, Math.min(28, String(h).length + 2)) };
    });
    var dates = ws.addRow(
      g.dates.map(function (d, i) {
        return i < 2 ? d : excelDate(d);
      }),
    );
    dates.font = { color: { argb: 'FF5B616B' } };
    for (var i = 3; i <= n; i++) dates.getCell(i).numFmt = 'yyyy-mm-dd';
    ws.addRow(g.categories).font = { color: { argb: 'FF5B616B' } };
    var head = ws.addRow(g.header);
    headerRow(ws, 3);
    head.alignment = { wrapText: true, vertical: 'bottom' };
    g.rows.forEach(function (r) {
      var row = ws.addRow(r.cells);
      r.levels.forEach(function (lv, i) {
        if (!lv || !LEVEL_FILL[lv]) return;
        var cell = row.getCell(i + 1);
        cell.fill = fill(LEVEL_FILL[lv]);
        cell.font = { color: { argb: 'FF' + LEVEL_TEXT[lv] } };
      });
    });
    if (g.average.length) {
      var avg = ws.addRow(g.average);
      avg.font = { bold: true };
      avg.border = { top: { style: 'thin', color: { argb: 'FFC3C7CE' } } };
    }
    ws.autoFilter = 'A3:' + colLetter(n) + '3';
  }

  function workbook(sheets: ExSheet[], ExcelJS: { Workbook: new () => ExWorkbook }): ExWorkbook {
    var wb = new ExcelJS.Workbook();
    wb.creator = 'FullVision';
    wb.created = new Date();
    sheets.forEach(function (s) {
      if (s.lines) contentsSheet(wb, s);
      else if (s.grid) gridSheet(wb, s);
      else listSheet(wb, s);
    });
    return wb;
  }

  /* ── The button ────────────────────────────────────────────── */

  /* The teacher's name as the dock shows it: the signed-in user's display
     name (shared/supabase.js getCurrentUser), the dock's text, or "Teacher". */
  function teacherName() {
    var fromDock = function () {
      var el = document.getElementById('tb-user-name');
      return (el && el.textContent.trim()) || 'Teacher';
    };
    var user = typeof window.getCurrentUser === 'function' ? window.getCurrentUser() : null;
    return Promise.resolve(user)
      .then(function (u) {
        var meta = (u && u.user_metadata) || {};
        var email = u && u.email ? String(u.email).split('@')[0] : '';
        return meta.display_name || email || fromDock();
      })
      .catch(fromDock);
  }

  function fileName(name: string, date: string) {
    var safe = String(name)
      .replace(/[\/\\:*?"<>|]+/g, ' ')
      .trim();
    return 'FullVision – ' + safe + ' – ' + date + '.xlsx';
  }

  var _lib: Promise<typeof ExcelJS> | null = null;
  function library() {
    if (window.ExcelJS) return Promise.resolve(window.ExcelJS);
    if (_lib) return _lib;
    _lib = new Promise(function (resolve, reject) {
      var s = document.createElement('script');
      s.src = LIB_URL;
      s.onload = function () {
        if (window.ExcelJS) resolve(window.ExcelJS);
        else reject(new Error('The spreadsheet library did not load.'));
      };
      s.onerror = function () {
        _lib = null;
        reject(new Error('The spreadsheet library did not load.'));
      };
      document.head.appendChild(s);
    });
    return _lib;
  }

  var _status: HTMLElement | null = null;
  function status(message: string) {
    if (!message) {
      if (_status && _status.parentNode) _status.parentNode.removeChild(_status);
      _status = null;
      return;
    }
    if (!_status) {
      _status = document.createElement('div');
      _status.className = 'sync-toast export-all-toast';
      _status.id = 'export-all-status';
      _status.setAttribute('role', 'status');
      _status.setAttribute('aria-live', 'polite');
      document.body.appendChild(_status);
    }
    _status.textContent = message;
  }

  function download(blob: Blob, name: string) {
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () {
      URL.revokeObjectURL(url);
    }, 60000);
  }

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

  var _running = false;
  function run() {
    if (_running) return Promise.resolve();
    _running = true;
    var cids = classIds();
    var voice = window.StudentVoice || null;
    status('Loading classes…');
    var chain = library();
    cids.forEach(function (cid, i) {
      chain = chain
        .then(function (lib) {
          status('Loading class ' + (i + 1) + ' of ' + cids.length + '…');
          return loadClass(cid)
            .then(function () {
              return voice && voice.load ? voice.load(cid).catch(function () {}) : null;
            })
            .then(function () {
              return readBulletinSeen(cid);
            })
            .then(function () {
              return readQuizzes(cid);
            })
            .then(function () {
              return lib;
            });
        })
        .catch(function (e) {
          throw e;
        });
    });
    return chain
      .then(function (lib) {
        return teacherName().then(function (name) {
          return { lib: lib, name: name };
        });
      })
      .then(function (got) {
        var lib = got.lib;
        var name = got.name;
        status('Building the file…');
        var date = day(new Date().toISOString());
        var sheets = rows({
          cids: cids,
          teacher: name,
          date: date,
          entries: voice && voice.entries ? voice.entries : null,
          bulletinSeen: function (cid, id) {
            return (_seen[cid] || {})[id] || null;
          },
          quizzes: function (cid, aid) {
            return (_quizRead[cid] || {})[aid] || null;
          },
        });
        return workbook(sheets, lib)
          .xlsx.writeBuffer()
          .then(function (buf) {
            download(
              new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }),
              fileName(name, date),
            );
            status('');
          });
      })
      .catch(function (e) {
        console.warn('Download All My Data failed:', e);
        status('The file could not be made. Please try again.');
        setTimeout(function () {
          status('');
        }, 4000);
      })
      .then(function () {
        _running = false;
      });
  }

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

window.ExportAll = ExportAll; // bridge until the classic files that read it import it
