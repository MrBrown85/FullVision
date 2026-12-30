// @ts-check
/* student-view.js — what one student sees on their page (docs/plans/student-page-build-plan.md 1.9 and S4-T1).

   build(reply, …): the plain data the page draws, from the server's `page` reply: what is due, what came back with its
   result, feedback and rubric rows, and what changed since the student last looked. fromPage is that and My Learning,
   for the student's own page, for student-submit and for Preview as Student.

   Nothing here works out a grade: `gradeWith` is given what does (layer/student-page/student-grades.ts, through
   shared/student-grades.ts), and the names of rubric levels are constants.js's. The old data layer's half, which writes a
   reply from the teacher's cache, is shared/student-view-today.ts.

   A grade never returned is not here at all, nor its comment, nor a number worked out from it.
   Pure: no DOM, no network, no storage, no clock. */
export const StudentView = (function () {
  'use strict';

  /** What works out a student's grades from their page. Null: it is not here yet, so every result is blank. */
  let gradesFrom: ((reply: SvReplyPage) => SvGrades) | null = null;
  const NO_RESULT: SvResult = { kind: 'none', text: '', word: '' };

  function str(v: unknown) {
    return v == null ? '' : String(v);
  }
  function num(v: unknown) {
    if (v == null || v === '') return null;
    var n = Number(v);
    return isFinite(n) ? n : null;
  }
  // Text as sent, or '' for anything that is not text (a new key of the wrong type shows nothing).
  function text(v: unknown) {
    return typeof v === 'string' ? v : '';
  }
  // Text, or null when there is none (the server sends an empty name or Description as null).
  function textOrNull(v: unknown) {
    return v != null && String(v) !== '' ? String(v) : null;
  }
  // A time as the server writes it, in milliseconds, or null (as s/student-data.js reads it).
  function when(v: unknown) {
    var t = v ? Date.parse(String(v).replace(/(\.\d{3})\d+/, '$1')) : NaN;
    return isFinite(t) ? t : null;
  }
  // One value as text with its keys in order, so two copies compare equal whatever order their keys came in.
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

  /* ── What the page draws, from a reply ──────────────────── */

  var STATUSES = { NS: 'NS', EXC: 'EXC', LATE: 'LATE' } as Record<string, string>;

  // A level's name alone, "Developing": constants.js's scoreLevelText with no + or −.
  function levelName(level: unknown) {
    var l = Number(level);
    return [1, 2, 3, 4].indexOf(l) >= 0 && typeof scoreLevelText === 'function' ? scoreLevelText(l, 0) : '';
  }

  // A level as one row's name for it, "Proficient +": constants.js's scoreLevelText.
  function levelRow(id: unknown, name: unknown, part: SvGradePart | null | undefined): SvRow {
    var value = part ? num(part.value) : null;
    var mod = part ? num(part.modifier) || 0 : 0;
    return {
      id: str(id),
      name: str(name),
      level: value,
      text: value ? scoreLevelText(value, mod) : '',
      comment: str(part && part.comment),
    };
  }

  /* The rubric rows of a piece: every criterion on its rubric, in order,
     with the level given (or none), its comment and Went Beyond, and each
     checkbox with whether it was ticked. With no grade (work not back yet)
     the rows hold the rubric's own words and no level.
     For Your Feedback, each row also says, by the level's name: what the
     level given means here (its descriptor), and what the next level up
     asks (its descriptor, and on an Advanced Rubric its boxes not ticked);
     the Proficient wording (a Single-Point Rubric's goal); and each of the
     four levels for The Whole Rubric, the one given marked. */
  /* A Six-Point rubric's row (shared/rubric-scale.js): its levels are the six
     scores, read back from the stored level and ±; the row's level stays the
     stored one, for its colour. "4 Competent · Proficient": the score, then
     what it counts as. The goal is the column that counts as Proficient. */
  function sixRow(rubric: SvReplyRubric, row: SvRowBuilt, c: SvReplyCriterion, part: SvGradePart | null): SvRow {
    var given = row.level ? RubricScale.fromStored(rubric, row.level, part ? num(part.modifier) || 0 : 0) : 0;
    var at = function (k: number) {
      return row.checks.filter(function (x) {
        return x.level === k;
      });
    };
    var ks = RubricScale.columns(rubric).map(function (col: { k: number }) {
      return col.k;
    });
    var top = ks[ks.length - 1];
    row.descriptors = [1, 2, 3, 4, 5, 6].map(function (k) {
      return str(c['level_' + k + '_descriptor']);
    });
    if (given) row.text = RubricScale.label(rubric, given) + (row.text ? ' · ' + row.text : '');
    row.levelName = given ? RubricScale.label(rubric, given) : '';
    row.descriptor = given ? row.descriptors[given - 1] : '';
    row.shown = row.checks.filter(function (k) {
      return k.ticked;
    });
    row.next =
      given && given < top
        ? {
            level: RubricScale.tone(rubric, given + 1),
            name: RubricScale.label(rubric, given + 1),
            descriptor: row.descriptors[given],
            checks: at(given + 1).filter(function (k) {
              return !k.ticked;
            }),
          }
        : null;
    var goal = ks.filter(function (k: number) {
      return (RubricScale.toStored(rubric, k) as RsStored).level === 3;
    })[0];
    row.goal = goal ? row.descriptors[goal - 1] : '';
    row.whole = ks.map(function (k: number) {
      return {
        level: RubricScale.tone(rubric, k),
        name: RubricScale.label(rubric, k),
        descriptor: row.descriptors[k - 1],
        checks: at(k),
        you: k === given,
      };
    });
    return row;
  }

  function rubricView(rubric: SvReplyRubric, grade: SvGrade | null, tags: Record<string, SvReplyTag>): SvRubric {
    tags = tags || {};
    var six = !!window.RubricScale && RubricScale.has(rubric);
    var criteria = ((grade && grade.criteria) || {}) as Record<string, SvGradePart>;
    var ticked = {} as Record<string, boolean>;
    ((grade && grade.checks) || []).forEach(function (id) {
      ticked[id] = true;
    });
    return {
      id: rubric.id,
      name: str(rubric.name),
      style: str(rubric.style) || 'standard',
      rows: (rubric.criteria || []).map(function (c) {
        var part = criteria[c.id] || null;
        var row = levelRow(c.id, c.name, part) as SvRowBuilt;
        row.beyond = str(part && part.beyond);
        // The competencies this row counts toward, by name ("Counts toward Perspective").
        row.toward = list(c.tag_ids)
          .map(str)
          .filter(function (id, i, all) {
            return all.indexOf(id) === i && tags[id] && tags[id].label;
          })
          .map(function (id) {
            return str(tags[id].label);
          });
        row.descriptors = [1, 2, 3, 4].map(function (l) {
          return str(c['level_' + l + '_descriptor']);
        });
        row.checks = (c.checks || []).map(function (k) {
          return { id: k.id, level: num(k.level), label: str(k.label), ticked: !!ticked[k.id] };
        });
        if (six) return sixRow(rubric, row, c, part);
        var given = (row.level as number) >= 1 && (row.level as number) <= 4 ? row.level : 0;
        var at = function (l: number) {
          return row.checks.filter(function (k) {
            return k.level === l;
          });
        };
        row.levelName = levelName(given);
        row.descriptor = given ? row.descriptors[given - 1] : '';
        row.shown = row.checks.filter(function (k) {
          return k.ticked;
        });
        row.next =
          given && given < 4
            ? {
                level: given + 1,
                name: levelName(given + 1),
                descriptor: row.descriptors[given],
                checks: at(given + 1).filter(function (k) {
                  return !k.ticked;
                }),
              }
            : null;
        row.goal = row.descriptors[2];
        row.whole = [1, 2, 3, 4].map(function (l) {
          return { level: l, name: levelName(l), descriptor: row.descriptors[l - 1], checks: at(l), you: l === given };
        });
        return row;
      }),
    };
  }

  /* A returned grade changed since the student last looked (the
     artboard's "A Returned Grade Was Updated"): when, and on each row whose
     level moved, the level the student saw before ("Was Developing"),
     named by constants.js's scoreLevelText. The reply's `previous` is the
     grade before the newest return. */
  function markWas(
    piece: SvPiece,
    row: SvReplyAssessment,
    tags: Record<string, SvReplyTag>,
    rubric: SvReplyRubric | null | undefined,
    resultOf: SvResultOf | null | undefined,
  ) {
    var previous = row.previous;
    piece.updatedAt = str(row.updated_at);
    if (!previous || typeof previous !== 'object') return;
    var rows = piece.rubric ? piece.rubric.rows : piece.competencies;
    // Worded as today's rows are, so a rubric's own column is named on both sides ("4 Competent · Proficient").
    var before = gradeRows(row, previous, tags, rubric);
    rows.forEach(function (r) {
      var was = before.find(b => b.id === r.id);
      if (was && was.text && was.text !== r.text) Object.assign(r, { was: was.text, wasLevel: was.level });
    });
    // A result with no rows under it (points, Complete, one level for all of it) says what it was itself.
    const isAlone = !rows.length || piece.result.kind === 'points' || piece.result.kind === 'complete';
    const then = isAlone && resultOf ? resultOf(piece.id, previous) : null;
    if (then && then.kind === piece.result.kind && then.text !== piece.result.text) piece.result.was = then.text;
  }

  // A list from a reply, or none when what came is not a list.
  function list<T>(v: readonly T[] | null | undefined): T[];
  function list(v: unknown): unknown[];
  function list(v: unknown): unknown[] {
    return Array.isArray(v) ? v : [];
  }

  // A competency's I Can lines as the page shows them: text only, blanks left out.
  function iCanOf(tag: SvReplyTag | null | undefined) {
    return list(tag && tag.i_can)
      .map(function (s) {
        return text(s).trim();
      })
      .filter(Boolean);
  }

  /* What a piece is graded on: its competencies by name, in the reply's
     order, then those its rubric's rows count toward; each once, with its
     I Can lines (none until the server sends them). */
  function gradedOn(
    row: SvReplyAssessment,
    tags: Record<string, SvReplyTag>,
    rubric: SvReplyRubric | null | undefined,
  ): SvPiece['gradedOn'] {
    var ids = list(row.tag_ids).slice();
    if (rubric) {
      list(rubric.criteria).forEach(function (c) {
        Array.prototype.push.apply(ids, list(c && c.tag_ids));
      });
    }
    return ids
      .map(str)
      .filter(function (id, i, all) {
        return all.indexOf(id) === i && tags[id] && tags[id].label;
      })
      .map(function (id) {
        return { id: id, name: str(tags[id].label), iCan: iCanOf(tags[id]) };
      });
  }

  // A handout file's kinds (2026111706): a web page, a text file, an EPUB.
  var FILE_KINDS = { html: true, txt: true, epub: true } as Record<string, boolean>;
  // A link a student may open: http:// or https:// only, as text.
  var WEB = /^https?:\/\/[^\s"'<>]+$/i;
  function hostOf(url: string) {
    var m = /^https?:\/\/([^/?#:]+)/i.exec(url);
    return m ? m[1].toLowerCase().replace(/^www\./, '') : '';
  }

  /* The reply's handouts and links for one piece (Handouts and Links), each
     checked as the contract types it: a handout with 1 to 20 pages, a link
     with an http(s) address, a handout file (kind html, txt or epub); anything
     else is left out. [ { id, kind: 'handout' | 'link' | 'file', title,
     pages (a handout's), url and host (a link's), type (a file's: 'html' |
     'txt' | 'epub') } ]. */
  function resourcesOf(v: unknown): SvResource[] {
    var seen = {} as Record<string, boolean>;
    return list(v as SvReplyResource[])
      .filter(function (r) {
        if (!r || typeof r !== 'object' || !text(r.id) || seen[r.id as string]) return false;
        seen[r.id as string] = true;
        return true;
      })
      .map(function (r) {
        var title = text(r.title).trim();
        if (r.kind === 'pdf') {
          var n = typeof r.page_count === 'number' && isFinite(r.page_count) ? Math.floor(r.page_count) : 0;
          return n >= 1 && n <= 20 ? { id: r.id, kind: 'handout', title: title || 'Handout', pages: n } : null;
        }
        if (FILE_KINDS[r.kind as string] === true)
          return { id: r.id, kind: 'file', type: r.kind, title: title || 'Handout' };
        if (r.kind === 'link') {
          var url = text(r.url).trim();
          if (!WEB.test(url) || url.length > 2000) return null;
          var host = hostOf(url);
          return host ? { id: r.id, kind: 'link', title: title || host, url: url, host: host } : null;
        }
        return null;
      })
      .filter(Boolean)
      .slice(0, 50) as SvResource[];
  }

  /* What the reply says about a piece beyond its grade (S4-M1; each is
     left out while the server does not send it, and a value of the wrong
     type is read as none): its unit, its category and what that counts
     toward the grade, the teacher's Description, its Core Competencies. */
  function aboutOf(row: SvReplyAssessment) {
    var percent = row.category_percent;
    var name = text(row.category_name);
    return {
      unit: text(row.module_name),
      category: name
        ? { name: name, percent: typeof percent === 'number' && isFinite(percent) && percent >= 0 ? percent : null }
        : null,
      description: text(row.description),
      resources: resourcesOf(row.resources),
      coreCompetencies: list(row.core_competencies)
        .filter(function (c) {
          return c && typeof c === 'object' && text(c.id) && text(c.name);
        })
        .map(function (c) {
          return { id: c.id, name: c.name };
        }),
    };
  }

  /* The plain data the student page draws, from a `page` reply      server's, or student-view-today.ts's). `resultOf(piece)` gives what one returned piece came to; it is asked only for a
     piece that came back with a grade. Without it results are left blank (the page then says they did not load).

     { student: { id, firstName },
       course:  { name, block, gradingSystem },
       counts:  { toDo, sent, back, missing },
       work:    [ piece ], newest first,
       today:   the class's today, YYYY-MM-DD,
       changes: [ { id, title, why: 'updated' | 'back' | 'revise' } ],
       questionnaires: [ { id, title, line, minutes, state: 'open' |
                'sent' | 'soon', opensOn, until, sentOn } ],
       learning: null here; learningFrom() below fills it }
     piece: { id, title, date, dueDate, kind: 'due' | 'sent' | 'back' | 'missing' |
              'excused', late, returnedAt, updated, unseen,
              result: { kind: 'level' | 'points' | 'complete' | 'none',
                        text, word, and for a level or points: level (its
                        1-4 band); for points: points, outOf, percent,
                        bar },
              comment, competencies: [ row ], gradedOn: [ { id, name } ],
              updatedAt (when updated), and on a row that moved, was,
              marks: null | { pages, notes } (the teacher's Mark Up given
              on returned work, from the `feedback` reply),
              pages: how many handed-in pages See Your Work can show
              (pagesBy; 0 for none),
              resources: [ { id, kind: 'handout' | 'link', title, pages,
              url, host } ] (Handouts and Links, resourcesOf),
              rubric: null | { id, name, style, rows: [ row + beyond,
              descriptors, checks, levelName, descriptor, shown, next,
              goal, whole ] } }
     row: { id, name, level, text, comment }
     A piece not back yet has its rubric's words and no level in it.
     sent counts work sent and not back yet; it is 0 without a `work` reply
     (S5-F2). A piece's send: null, or { takes, kinds, open, closesOn,
     lateNow, sent: null | { at, pages, late, note, byTeacher, onPaper,
     grading, canChange, canSend, teacherPages, writing, thumbs } } (sendOf). */
  /* What the `work` reply says about sending one piece (S5-F2; the contract is
     migrations/local-test/batch-b-contract.md, `work`), or null when the class takes no work or the piece takes
     none and has none in. Read as the contract types it; anything else reads as none. kinds is `takes`
     (2026120205; null without it, s/send-ways.js); thumbs is the student's own pages to show, as addresses on
     this device (Demo Mode's, or fetched through `file-links` by s/send.js). */
  var TAKES = { photos: 'photos', photos_files: 'photos_files' } as Record<string, string>;
  function sendOf(entry: SvReplyWorkEntry | null | undefined): SvSend | null {
    if (!entry || typeof entry !== 'object') return null;
    var sent = entry.sent && typeof entry.sent === 'object' ? entry.sent : null;
    var takes = TAKES[entry.students_send as string] || '';
    if (!takes && !sent) return null;
    var whole = function (v: unknown) {
      return typeof v === 'number' && isFinite(v) && v >= 0 ? Math.floor(v) : 0;
    };
    return {
      takes: takes,
      kinds: entry.takes && typeof entry.takes === 'object' ? entry.takes : null,
      open: entry.open === true,
      closesOn: text(entry.closes_on).slice(0, 10),
      lateNow: entry.late_now === true,
      sent: sent
        ? {
            at: text(sent.sent_at),
            pages: whole(sent.pages),
            late: sent.is_late === true,
            note: text(sent.note),
            byTeacher: sent.sent_by === 'teacher',
            onPaper: sent.on_paper === true,
            grading: sent.grading === true,
            canChange: sent.can_change === true,
            // Work the teacher added that the student can send onto (ruling 107: their pages go first).
            canSend: sent.sent_by === 'teacher' && sent.can_send === true,
            // How many of the pages the teacher added: Demo Mode's own, not in the contract's `work` yet.
            teacherPages: whole(sent.teacher_pages),
            writing: whole(sent.writing), // characters
            thumbs: list(sent.thumbs).filter(function (u) {
              return typeof u === 'string' && /^(blob:|data:image\/jpeg)/.test(u);
            }),
          }
        : null,
    };
  }

  /* What the `feedback` reply says of the teacher's Mark Up on one piece
     (S9-F3; migrations/local-test/batch-c-contract.md, `feedback`): how
     many of the student's pages carry the marks they were given, and how
     many of those marks are notes ("2 pages · 3 notes on your work"). The
     server sends it only for work returned with marks, and none for a
     piece set not to show them or with Missing or Excused on it; build()
     also gives it only to a piece that came back with a grade. Anything of
     the wrong shape reads as none. */
  function marksOf(m: { pages?: unknown; notes?: unknown } | null | undefined) {
    if (!m || typeof m !== 'object') return null;
    var whole = function (v: unknown) {
      return typeof v === 'number' && isFinite(v) && v >= 0 ? Math.floor(v) : -1;
    };
    var pages = whole(m.pages);
    var notes = whole(m.notes);
    return pages >= 1 && notes >= 0 ? { pages: pages, notes: notes } : null;
  }

  /* How many handed-in pages the student can open on each piece (See Your
     Work, from My Learning; DECISIONS, "See Your Work from My Learning
     (2026-11-18)"): the newest work in, sent by the student or added by the
     teacher, as the `work` reply counts it (sent.pages; none for work
     handed in on paper), and the whole of the work the marks were given on
     (the `feedback` reply's marks.work_pages, a group's pages included).
     Read from `work` whether or not the class has Send Work on: the server
     sends a student their own pages either way (student_submit.file_links).
     Counts only; the pages themselves are fetched when they are opened. */
  function pagesBy(
    work: SvReplyWork | null | undefined,
    feedback: SvReplyFeedback | null | undefined,
  ): Record<string, number> {
    var out = {} as Record<string, number>;
    var whole = function (v: unknown) {
      return typeof v === 'number' && isFinite(v) && v >= 0 ? Math.min(Math.floor(v), 200) : 0;
    };
    var more = function (id: unknown, n: number) {
      if (typeof id === 'string' && n > (out[id] || 0)) out[id] = n;
    };
    if (work && typeof work === 'object' && work.ok !== false) {
      list(work.assessments).forEach(function (entry) {
        var sent = entry && entry.sent && typeof entry.sent === 'object' ? entry.sent : null;
        if (sent && sent.on_paper !== true) more(entry.id, whole(sent.pages) + ((sent.writing as number) > 0 ? 1 : 0));
      });
    }
    if (feedback && typeof feedback === 'object' && feedback.ok === true) {
      list(feedback.assessments).forEach(function (entry) {
        var m = entry && entry.marks && typeof entry.marks === 'object' ? entry.marks : null;
        if (m) more(entry.id, Math.max(whole(m.work_pages), whole(m.pages)));
      });
    }
    return out;
  }

  // The `feedback` reply's pieces by id (Mark Up only, for now), or none for a reply that is not one.
  function marksBy(feedback: SvReplyFeedback | null | undefined) {
    var out = {} as Record<string, { pages: number; notes: number }>;
    if (!feedback || typeof feedback !== 'object' || feedback.ok !== true) return out;
    list(feedback.assessments).forEach(function (entry) {
      if (!entry || typeof entry.id !== 'string') return;
      var m = marksOf(entry.marks);
      if (m) out[entry.id] = m;
    });
    return out;
  }

  /* The student's own reflection on one piece, from the `feedback` reply
     (S10-F1; the contract's `reflection`), or null. Only the student's own
     words and the teacher's answer once sent: the server sends nothing
     else, and anything of the wrong type reads as none. */
  var SENSE = { yes: 'yes', not_sure: 'not_sure' } as Record<string, string>;
  function reflectionOf(r: SvReplyReflection | null | undefined): SvReflection | null {
    if (!r || typeof r !== 'object' || !SENSE[r.makes_sense as string] || !text(r.sent_at)) return null;
    return {
      makesSense: SENSE[r.makes_sense as string],
      question: text(r.question),
      plan: text(r.plan),
      wentWell: text(r.went_well),
      sentAt: text(r.sent_at),
      answer: text(r.answer),
      answeredAt: text(r.answered_at),
      senseNow: SENSE[r.sense_now as string] || '',
      followUp: text(r.follow_up),
      followUpAnswer: text(r.follow_up_answer),
      followUpAnsweredAt: text(r.follow_up_answered_at),
    };
  }

  function reflectionsBy(feedback: SvReplyFeedback | null | undefined) {
    var out = {} as Record<string, SvReflection>;
    if (!feedback || typeof feedback !== 'object' || feedback.ok !== true) return out;
    list(feedback.assessments).forEach(function (entry) {
      if (!entry || typeof entry.id !== 'string') return;
      var r = reflectionOf(entry.reflection);
      if (r) out[entry.id] = r;
    });
    return out;
  }

  /* The student's own revision request on one piece (S11-F2), from the
     `feedback` reply (Batch C's contract: the student's shape of
     revision_request, shared/data.js's _studentRevisionOf), or null. The
     state is the student's: open (Needs Revision), sent (the revision is
     in; a draft regrade also reads as sent, since a draft is never theirs
     to see) or returned. A request taken back is not sent at all. Anything
     of the wrong shape reads as none. first_thumbs and thumbs are the
     pages to show (Demo Mode's own, as `work`'s thumbs are), checked to be
     a picture this page made or ships. */
  var REVISION_STATES = { open: 'open', sent: 'sent', returned: 'returned' } as Record<string, string>;
  var REVISION_PAGE = /^(blob:|data:image\/jpeg|\/assets\/sample-work\/|\.\.\/assets\/sample-work\/)[^"'<>\s]*$/;
  function revisionOf(r: SvReplyRevision | null | undefined): SvRevisionIn | null {
    if (!r || typeof r !== 'object' || !REVISION_STATES[r.state as string]) return null; // no words from the teacher is fine
    var pages = function (v: unknown) {
      return list(v).filter(function (u): u is string {
        return typeof u === 'string' && REVISION_PAGE.test(u);
      });
    };
    var by = text(r.revise_by).slice(0, 10);
    return {
      state: REVISION_STATES[r.state as string],
      whatToFix: text(r.what_to_fix),
      reviseBy: /^\d{4}-\d{2}-\d{2}$/.test(by) ? by : '',
      criterionIds: list(r.criterion_ids).filter(function (id): id is string {
        return typeof id === 'string';
      }),
      firstGrade: r.first_grade && typeof r.first_grade === 'object' ? r.first_grade : null,
      firstSentAt: text(r.first_sent_at),
      sentAt: r.state === 'open' ? '' : text(r.revision_sent_at),
      note: r.state === 'open' ? '' : text(r.revision_note),
      late: r.state !== 'open' && r.revision_late === true,
      askedAt: text(r.asked_at),
      firstThumbs: pages(r.first_thumbs),
      thumbs: r.state === 'open' ? [] : pages(r.thumbs),
    };
  }

  function revisionsBy(feedback: SvReplyFeedback | null | undefined) {
    var out = {} as Record<string, SvRevisionIn>;
    if (!feedback || typeof feedback !== 'object' || feedback.ok !== true) return out;
    list(feedback.assessments).forEach(function (entry) {
      if (!entry || typeof entry.id !== 'string') return;
      var r = revisionOf(entry.revision);
      if (r) out[entry.id] = r;
    });
    return out;
  }

  /* The rows of a grade as the page names them: a rubric's criteria, or the
     piece's competencies, each with its level's words (constants.js's
     scoreLevelText). */
  function gradeRows(
    row: SvReplyAssessment,
    grade: SvGrade,
    tags: Record<string, SvReplyTag>,
    rubric: SvReplyRubric | null | undefined,
  ): SvRow[] {
    if (rubric) return rubricView(rubric, grade, tags).rows;
    if (row.score_mode === 'points' || row.score_mode === 'complete') return [];
    var parts = grade.tags || {};
    return (row.tag_ids || [])
      .filter(function (id) {
        return parts[id];
      })
      .map(function (id) {
        return levelRow(id, (tags[id] || {}).label, parts[id]);
      });
  }

  /* What the piece's card and screens draw of its revision: the request,
     the criteria by name, and once the revision's grade is returned, Before
     and After: the first version's result (through resultOf) and
     each row's level then and now. Nothing is worked out here. */
  function revisionView(
    piece: SvPiece,
    rev: SvRevisionIn,
    row: SvReplyAssessment,
    tags: Record<string, SvReplyTag>,
    rubric: SvReplyRubric | null | undefined,
    resultOf: SvResultOf | null | undefined,
  ): SvRevision {
    var names = {} as Record<string, string>;
    (rubric ? rubricView(rubric, null, tags).rows : []).forEach(function (r) {
      names[r.id] = r.name;
    });
    var out = {
      state: rev.state,
      whatToFix: rev.whatToFix,
      reviseBy: rev.reviseBy,
      criteria: rev.criterionIds
        .filter(function (id) {
          return names[id];
        })
        .map(function (id) {
          return names[id];
        }),
      firstSentAt: rev.firstSentAt,
      sentAt: rev.sentAt,
      note: rev.note,
      late: rev.late,
      askedAt: rev.askedAt,
      firstThumbs: rev.firstThumbs,
      thumbs: rev.thumbs,
      before: null as SvRevision['before'],
    } as SvRevision;
    if (rev.state !== 'returned' || !rev.firstGrade || piece.result.kind === 'none') return out;
    var first = (resultOf && resultOf(piece.id, rev.firstGrade)) || NO_RESULT;
    var then = {} as Record<string, SvRow>;
    gradeRows(row, rev.firstGrade, tags, rubric).forEach(function (r) {
      if (r.text) then[r.id] = r;
    });
    var now = (piece.rubric ? piece.rubric.rows : piece.competencies || []).filter(function (r) {
      return r.text;
    });
    out.before = {
      result: first,
      rows: now.map(function (r) {
        var was = then[r.id] || null;
        return {
          name: r.name,
          before: was ? was.text : '',
          beforeLevel: was ? was.level : null,
          after: r.text,
          level: r.level,
          same: !!was && was.text === r.text,
        };
      }),
    };
    return out;
  }

  /* Your Plan From Last Time (S10-F2): the plan from the student's latest
     reflection in this class, and the piece it goes on: the next piece
     still to do, the one due soonest on or after the day the plan was
     made (never the piece it was made on). Worked out from the reply's
     dates, with no clock. null with no plan, or nothing to do after it. */
  function planFor(feedback: SvReplyFeedback | null | undefined, work: SvPiece[]) {
    var lp = feedback && typeof feedback === 'object' && feedback.ok === true ? feedback.last_plan : null;
    if (!lp || typeof lp !== 'object' || !text(lp.plan).trim() || !text(lp.sent_at)) return null;
    var from = text(lp.assessment_id);
    var made = text(lp.sent_at).slice(0, 10);
    var next: { dueDate: string; date: string; id: string } | null = null;
    work.forEach(function (p) {
      if (p.kind !== 'due' || p.id === from) return;
      var due = p.dueDate || p.date || '';
      if (!due || due < made) return;
      if (!next || due < (next.dueDate || next.date)) next = p;
    });
    if (!next) return null;
    var source = work.filter(function (p) {
      return p.id === from;
    })[0];
    return {
      pieceId: (next as { id: string }).id,
      text: text(lp.plan).trim(),
      fromTitle: source ? source.title : '',
    };
  }

  /* The `group_work` reply (S12-F1; Batch C's contract), by piece: how
     many are in the student's group, whether the group's work is in, how
     many pages, whether the student sent any of them, and when it was
     first sent. Counts only: no name of anyone in the group. Anything of
     the wrong shape reads as none. */
  function groupsBy(groups: SvReplyGroups | null | undefined) {
    var out = {} as Record<string, NonNullable<SvPiece['group']>>;
    if (!groups || typeof groups !== 'object' || groups.ok !== true) return out;
    var whole = function (v: unknown) {
      return typeof v === 'number' && isFinite(v) && v >= 0 ? Math.floor(v) : -1;
    };
    list(groups.assessments).forEach(function (g) {
      if (!g || typeof g.id !== 'string' || whole(g.members) < 2 || typeof g.sent !== 'boolean') return;
      out[g.id] = {
        members: whole(g.members),
        sent: g.sent,
        pages: g.sent ? Math.max(0, whole(g.pages)) : 0,
        youSent: g.you_sent === true,
        sentAt: g.sent ? text(g.first_sent_at) : '',
      };
    });
    return out;
  }

  /* work: the `work` reply for this class (sending, S5-F2), or nothing.
     With Send Work off, or no reply, no piece says anything of sending and
     the page is as it was. */
  // Does a returned grade give a mark: a value, a level on a competency or criterion, or a ticked box? A comment does not.
  function gradeGiven(g: SvGrade) {
    if (num(g.value) != null || (Array.isArray(g.checks) && g.checks.length > 0)) return true;
    return [g.tags, g.criteria].some(function (parts) {
      return Object.keys(parts || {}).some(function (k) {
        return (
          !!(parts as Record<string, SvGradePart>)[k] && num((parts as Record<string, SvGradePart>)[k].value) != null
        );
      });
    });
  }

  function build(
    page: Partial<SvReplyPage>,
    cid: string,
    resultOf: SvResultOf | null | undefined,
    work: SvReplyWork | null | undefined,
    feedback: SvReplyFeedback | null | undefined,
    groups: SvReplyGroups | null | undefined,
  ): SvView {
    page = page || {};
    var grouped = groupsBy(groups);
    var marked = marksBy(feedback);
    var paged = pagesBy(work, feedback);
    var reflections = reflectionsBy(feedback);
    var revisions = revisionsBy(feedback);
    var sending = {} as Record<string, SvSend>;
    if (work && typeof work === 'object' && work.send_work === true) {
      list(work.assessments).forEach(function (entry) {
        var send = entry && typeof entry.id === 'string' ? sendOf(entry) : null;
        if (send) sending[entry.id] = send;
      });
    }
    var course = (page.course || {}) as Partial<SvReplyCourse>;
    var student = (page.student || {}) as Partial<SvReplyPage['student']>;
    var tags = page.tags || {};
    var rubrics = {} as Record<string, SvReplyRubric>;
    (page.rubrics || []).forEach(function (r) {
      if (r && r.id) rubrics[r.id] = r;
    });
    var pieces = [] as SvPiece[];
    (page.assessments || []).forEach(function (row) {
      // A DIBELS benchmark is a reading record, not work a student gets back.
      if (!row || !row.id || row.score_mode === 'dibels') return;
      var status = STATUSES[row.status as string] || null;
      var hidden = status === 'NS' || status === 'EXC';
      var grade = status !== 'NS' && row.returned_at && row.grade && typeof row.grade === 'object' ? row.grade : null;
      var open = !!grade && !gradeGiven(grade); // a comment with no grade: work still to do (decisions/2026-12-03)
      // aboutOf and the lines below it fill in the rest: unit, category, description, resources, Core Competencies, send.
      var piece = {
        id: str(row.id),
        title: str(row.title),
        date: str(row.date).slice(0, 10),
        dueDate: str(row.due_date).slice(0, 10),
        kind: status === 'NS' ? 'missing' : status === 'EXC' ? 'excused' : row.returned_at && !open ? 'back' : 'due',
        feedbackOnly: open,
        late: status === 'LATE',
        returnedAt: status === 'NS' ? '' : str(row.returned_at),
        updated: false,
        unseen: false,
        result: { kind: 'none', text: '', word: '' },
        comment: '',
        competencies: [],
        rubric: null as SvRubric | null,
        gradedOn: gradedOn(row, tags, row.rubric_id ? rubrics[row.rubric_id] : null),
        created_at: str(row.created_at),
        // The teacher's Mark Up on the student's pages (S9-F3): only on work that came back with a grade.
        marks: null,
        // How many handed-in pages See Your Work can show (pagesBy): the student's own, or their group's.
        pages: 0,
        reflection: null,
        // Your Plan From Last Time, on the next piece to do (S10-F2): { text, fromTitle }.
        plan: null,
        // One per Group (S12-F1): { members, sent, pages, youSent, sentAt }, counts only.
        group: null as SvPiece['group'],
        // A revision asked for (S11-F2): revisionView's, or null.
        revision: null as SvRevision | null,
        reviseUnseen: false,
      } as unknown as SvPiece;
      Object.assign(piece, aboutOf(row));
      piece.send = sending[piece.id] || null; // what it takes and what is in: work sent and not back yet is Sent
      // A group's work is in once any member has sent it: the piece is Sent for every member.
      piece.group = hidden ? null : grouped[piece.id] || null;
      if (piece.group && piece.group.sent && (piece.kind === 'due' || piece.kind === 'missing')) piece.kind = 'sent';
      piece.pages = Math.max(paged[piece.id] || 0, piece.group && piece.group.sent ? piece.group.pages : 0);
      if (piece.send && piece.send.sent && (piece.kind === 'due' || piece.kind === 'missing')) {
        piece.kind = 'sent';
        piece.late = piece.late || piece.send.sent.late;
      }
      // Work not back yet shows its rubric's words (See the Rubric), with no level.
      if (!grade && !hidden && row.rubric_id && rubrics[row.rubric_id]) {
        piece.rubric = rubricView(rubrics[row.rubric_id], null, tags);
      }
      if (grade) {
        var returned = when(row.returned_at);
        var changed = when(row.updated_at);
        var seen = when(row.seen_at);
        piece.updated = changed != null && !(seen != null && seen >= changed) && canon(row.previous) !== canon(grade);
        piece.unseen = !(seen != null && seen >= Math.max(returned || 0, changed || 0));
        piece.result = { ...((resultOf && resultOf(piece.id)) || NO_RESULT) };
        piece.comment = str(grade.comment);
        piece.marks = marked[piece.id] || null;
        piece.reflection = reflections[piece.id] || null; // the student's reflection on it (S10-F1)
        if (row.rubric_id && rubrics[row.rubric_id]) {
          piece.rubric = rubricView(rubrics[row.rubric_id], grade, tags);
        } else if (row.score_mode !== 'points' && row.score_mode !== 'complete') {
          piece.competencies = gradeRows(row, grade, tags, null);
        }
        if (piece.updated) markWas(piece, row, tags, row.rubric_id ? rubrics[row.rubric_id] : null, resultOf);
      }
      /* A revision asked for (S11-F2): Needs Revision while nothing is in, Sent again once it is in, and Back with
         Before and After once its grade is returned. Missing and Excused show their status. */
      var rev = hidden ? null : revisions[piece.id] || null;
      if (rev && (rev.state !== 'returned' || grade)) {
        piece.revision = revisionView(piece, rev, row, tags, row.rubric_id ? rubrics[row.rubric_id] : null, resultOf);
        if (rev.state === 'open') piece.kind = 'revise';
        else if (rev.state === 'sent') piece.kind = 'sent';
        var asked = when(rev.askedAt);
        var seenAt = when(row.seen_at);
        piece.reviseUnseen = rev.state === 'open' && asked != null && !(seenAt != null && seenAt >= asked);
      }
      pieces.push(piece);
    });
    pieces = inOrder(pieces);
    var plan = planFor(feedback, pieces);
    pieces.forEach(function (p) {
      if (plan && p.id === plan.pieceId) p.plan = { text: plan.text, fromTitle: plan.fromTitle };
    });
    var count = function (kind: string) {
      return pieces.filter(function (p) {
        return p.kind === kind;
      }).length;
    };
    var changes = pieces
      .filter(function (p) {
        return (p.kind === 'back' && p.result.kind !== 'none' && (p.updated || p.unseen)) || p.reviseUnseen;
      })
      .map(function (p) {
        return { id: p.id, title: p.title, why: p.reviseUnseen ? 'revise' : p.updated ? 'updated' : 'back' };
      });
    return {
      student: { id: str(student.enrollment_id), firstName: str(student.first_name) },
      course: {
        name: str(course.name),
        block: str(course.block),
        gradingSystem:
          course.grading_system === 'letter' || course.grading_system === 'both'
            ? course.grading_system
            : 'proficiency',
        teacherName: str(course.teacher_name), // over bulletins (Colin, Dec 5 2026; was ruling 112)
      },
      // To Do holds work still to hand in, a revision asked for among it (S11-F2).
      counts: {
        toDo: count('due') + count('revise'),
        sent: count('sent'),
        back: count('back'),
        missing: count('missing'),
      },
      work: pieces,
      // The class's today, YYYY-MM-DD: To Do is work due by then, Coming Up after it.
      today: todayIn(cid),
      changes: changes,
      questionnaires: questionnairesOf(page),
      // learningFrom's, when their page shows it.
      learning: null,
      // Reflect on Feedback (S10): on only when the class's switch is (the `feedback` reply says so).
      reflectOn: !!(
        feedback &&
        typeof feedback === 'object' &&
        feedback.ok === true &&
        feedback.reflect_on_feedback === true
      ),
    };
  }

  /* Today where the class is: calc.js's courseToday when it is on the
     page, otherwise this device's date. */
  function todayIn(cid: string) {
    if (typeof courseToday === 'function' && cid) {
      try {
        var t = String(courseToday(cid) || '');
        if (/^\d{4}-\d{2}-\d{2}$/.test(t)) return t;
      } catch (e) {
        // Fall through to the date in Vancouver.
      }
    }
    // This device's date: a student's phone in BC is on the class's day, and Demo Mode dates its samples from it.
    var d = new Date();
    var pad = function (n: number) {
      return (n < 10 ? '0' : '') + n;
    };
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  }

  /* The Reflections tab (S4-F4; called Questionnaires until Colin's
     ruling of 2026-11-14), from the reply's `questionnaires` when it has
     them. The server decides each questionnaire's state, so nothing here
     reads a clock. Phone reports are not on the student page (Colin,
     2026-11-14), so the reply's `reports` is not read.
       questionnaire: { id, title, description, minutes, state: 'open' |
                        'sent' | 'not_open_yet', opens_on, closes_on, sent_at } */
  var Q_STATES = { open: 'open', sent: 'sent', not_open_yet: 'soon' } as Record<string, string>;
  function questionnairesOf(page: Partial<SvReplyPage>) {
    return (Array.isArray(page.questionnaires) ? page.questionnaires : [])
      .filter(function (q) {
        return q && q.id && Q_STATES[q.state as string];
      })
      .map(function (q) {
        return {
          id: str(q.id),
          title: str(q.title),
          line: str(q.description),
          minutes: num(q.minutes),
          state: Q_STATES[q.state as string],
          opensOn: str(q.opens_on).slice(0, 10),
          until: str(q.closes_on).slice(0, 10),
          sentOn: str(q.sent_at),
        };
      });
  }
  /* Newest first, by due date, or the date with none. Two pieces with the
     same date: the one made later first (Colin, Nov 10); two made at the
     same instant by id. As s/assignments.js orders its list. */
  function inOrder(list: SvPiece[]) {
    var madeAt = function (p: SvPiece) {
      return when(p.created_at);
    };
    return list.slice().sort(function (x: SvPiece, y: SvPiece) {
      var a = x.dueDate || x.date || '';
      var b = y.dueDate || y.date || '';
      if (a !== b) return a < b ? 1 : -1;
      var m = madeAt(x);
      var n = madeAt(y);
      if (m == null || n == null) return 0;
      if (m !== n) return m < n ? 1 : -1;
      return x.id < y.id ? 1 : x.id > y.id ? -1 : 0;
    });
  }

  /* ── My Learning (S13-T1) ──────────────────────────────────── */

  /* One skill (a competency of the learning map): its name, its I Can statements as the learning map holds them (the
     curriculum bank's), its level from returned work, and its mark on each returned piece, newest first. */
  function skillOf(sec: FvSection, given: SvCompetencyGiven | undefined, work: SvPiece[]): SvSkillBuilt {
    const tags = sec.tags || [];
    const on = new Map((given ? given.on : []).map(mark => [mark.work, mark] as const));
    const bankTag = tags.find((t: FvTag) => !!(t && t.bank_id));
    const bankId = bankTag ? str(bankTag.bank_id) : null;
    return {
      id: str(sec.id),
      name: str(sec.name || sec.shortName || sec.id),
      level: given ? given.level : 0,
      text: given ? given.text : '',
      code: given ? given.code : '',
      iCan: tags
        .flatMap((t: FvTag) => t.i_can_statements || t.iCanStatements || [])
        .map((line: unknown) => str(line).trim())
        .filter(Boolean),
      pieces: work.flatMap(p => {
        const mark = on.get(p.id);
        if (!mark) return [];
        const { value, level, text: words, code } = mark;
        return [{ id: p.id, title: p.title, date: p.dueDate || p.date || '', value, level, text: words, code }];
      }),
      next: given ? nextStepFrom(given.step, bankId) : null,
      value: given ? given.value : 0,
      bankId,
    };
  }

  /* A skill's Next Step (ruling 114), from the level it is at: the comment bank says it, word for word, as Generate reads
     a competency's bank entry (CommentBank.bankEntry, for the first of the skill's competencies from the BC bank).
     { top: true } at Extending ("You've Reached the Top Step"); { top: false, text } below it; null with nothing
     returned on it, or when the bank has no step for it. */
  function nextStepFrom(level: number, bankId: string | null) {
    if (!level) return null;
    if (level >= 4) return { top: true, text: '' };
    const bank = typeof CommentBank !== 'undefined' && CommentBank && CommentBank.bankEntry;
    const entry = bank && bankId ? CommentBank.bankEntry(bankId) : null;
    const step = entry && entry.steps ? sentence((entry.steps as Record<string, string>)[levelName(level)]) : '';
    return step ? { top: false, text: step } : null;
  }

  // A bank step as a sentence: a capital first, a full stop last (as CompetencyWording writes one).
  function sentence(t: unknown) {
    var s = str(t).trim();
    if (!s) return '';
    s = s.charAt(0).toUpperCase() + s.slice(1);
    return /[.!?]$/.test(s) ? s : s + '.';
  }

  /* My Learning's Next Step: the skill the comment bank's Generate names
     (CommentBank.nextStepOf: the lowest with 2 or more returned pieces, not
     among the strongest), with its step. { id, name, text } or null. */
  function overallNextStep(groups: SvSkillGroup[]) {
    if (typeof CommentBank === 'undefined' || !CommentBank || !CommentBank.nextStepOf) return null;
    var comps = [] as Array<{
      skill: SvSkillBuilt;
      id: string;
      level: number;
      scores: SvSkill['pieces'];
      bankId: string | null;
    }>;
    groups.forEach(function (g) {
      g.skills.forEach(function (s) {
        if (s.value > 0) comps.push({ skill: s, id: s.id, level: s.value, scores: s.pieces, bankId: s.bankId });
      });
    });
    var c = CommentBank.nextStepOf(comps);
    var s = c && c.skill;
    return s && s.next && !s.next.top && s.next.text ? { id: s.id, name: s.name, text: s.next.text } : null;
  }

  /* The class's skills in the learning map's order, in its folders, under
     each course's name when the class holds more than one. */
  function skillGroups(cid: string, competencies: readonly SvCompetencyGiven[], work: SvPiece[]): SvSkillGroup[] {
    const given = new Map(competencies.map(each => [each.id, each] as const));
    var grouped = getGroupedSections(cid) || { groups: [], ungrouped: [] };
    var subjects = {} as Record<string, string>;
    ((typeof getSubjects === 'function' && getSubjects(cid)) || []).forEach(function (s) {
      if (s && s.id) subjects[s.id] = str(s.name || s.label);
    });
    var out = [] as SvSkillGroup[];
    var add = function (folder: string, sections: FvSection[]) {
      var bySubject = [] as Array<{ subject: string; sections: FvSection[] }>;
      sections.forEach(function (sec) {
        var subject = subjects[sec.subject] || '';
        var last = bySubject[bySubject.length - 1];
        if (!last || last.subject !== subject) bySubject.push((last = { subject: subject, sections: [] }));
        last.sections.push(sec);
      });
      bySubject.forEach(function (g) {
        out.push({
          subject: g.subject,
          folder: folder,
          skills: g.sections.map(function (sec) {
            return skillOf(sec, given.get(sec.id), work);
          }),
        });
      });
    };
    (grouped.groups || []).forEach(function (g: { group: { name?: string; label?: string }; sections: FvSection[] }) {
      if (g && g.sections && g.sections.length) add(str(g.group.name || g.group.label), g.sections);
    });
    if ((grouped.ungrouped || []).length) add('', grouped.ungrouped);
    // One course's name says nothing; two or more head their skills.
    var names = {} as Record<string, boolean>;
    out.forEach(function (g) {
      if (g.subject) names[g.subject] = true;
    });
    if (Object.keys(names).length < 2) {
      out.forEach(function (g) {
        g.subject = '';
      });
    }
    return out;
  }

  /* The student's My Learning, from returned work only, for the year so far. `view` is the page built from the same reply
     (its returned pieces and its Missing work). { mode: 'proficiency' | 'letter' | 'both', empty, overall: { text,
     level, word, letter: null | { grade, pct } }, categories: [ { id, name, weight, text, level } ], strongest: skill |
     null, missing: [ piece ], work: [ piece ] (returned pieces with a result, newest first), groups: [ { subject,
     folder, skills: [ skill ] } ], steps: [ { level, name, code } ], Emerging to Extending } skill: { id, name, level,
     text, code, iCan: [ text ], pieces: [ { id, title, date, value, level, text, code } ] } Nothing in it is another
     student's or the class's: no average, no rank, no count of anyone else. trend: { dir: 1 | -1, from } | null, how
     the grade moved in a month; next: { id, name, text } | null, the Next Step My Learning names; skill.next: { top,
     text } | null, its own Next Step, or the Top Step. */
  function learningFrom(cid: string, view: SvView, given: SvLearningGiven): SvLearning {
    const work = view.work.filter(p => p.kind === 'back' && p.result.text);
    const groups = skillGroups(cid, given.competencies, work);
    // A tie goes to the one on more work, then the first in the class's order, as on the teacher's Overview.
    const strongest =
      groups
        .flatMap(g => g.skills)
        .filter(s => s.value > 0)
        .sort((one, other) => other.value - one.value || other.pieces.length - one.pieces.length)[0] ?? null;
    const next = overallNextStep(groups);
    groups.forEach(g =>
      g.skills.forEach(s => {
        delete (s as { value?: number }).value;
        delete (s as { bankId?: string | null }).bankId;
      }),
    );
    // What Makes Up Your Grade: each category with a grade, in the class's order.
    const categories = ((typeof getCategories === 'function' && getCategories(cid)) || [])
      .slice()
      .sort(
        (x: { displayOrder?: number }, y: { displayOrder?: number }) =>
          (Number(x.displayOrder) || 0) - (Number(y.displayOrder) || 0),
      )
      .flatMap((category: { id: string; name?: string; weight?: number | null }): SvLearning['categories'] => {
        const its = given.categories.find(each => each.id === category.id);
        if (!its) return [];
        return [
          { id: its.id, name: str(category.name), weight: num(category.weight), text: its.text, level: its.level },
        ];
      });
    return {
      mode: given.mode,
      empty: !given.overall.text && !work.length,
      overall: given.overall,
      trend: given.trend,
      next,
      categories,
      strongest,
      missing: view.work.filter(p => p.kind === 'missing').reverse(),
      work,
      groups,
      steps: given.steps,
    };
  }

  /* Preview never tells the teacher what the student has opened
     (DECISIONS, "Student page build rulings (2026-11-10)" 10; Colin's
     ruling 116, "Take it out"). The cache holds when the student opened
     each returned piece (seen_at), and under As Soon As I Save a grade is
     marked Updated only if the student had opened it (rulings 9), so the
     mark would tell too. So Preview's copy of the reply has no seen_at,
     updated_at or previous on any piece: every returned piece is drawn as
     a student who has not opened it yet sees it (New, in What Changed),
     with no Updated mark. reply() itself stays the server's, field for
     field; the student's own page is not touched. */
  function unopened(page: SvReplyPage | null) {
    if (!page) return page;
    var copy = Object.assign({}, page);
    copy.assessments = (page.assessments || []).map(function (a) {
      return Object.assign({}, a, { updated_at: null, seen_at: null, previous: null });
    });
    return copy;
  }

  /* The page of the server's reply, once s/student-data.js holds it (StudentData.use(StudentData.fromServer(reply))): it
     answers for the class's names, folders and I Can statements. */
  function fromPage(
    reply: SvReplyPage,
    studentPage: SvStudentPage | null | undefined,
    work: SvReplyWork | null | undefined,
    feedback: SvReplyFeedback | null | undefined,
    groups: SvReplyGroups | null | undefined,
  ): SvView {
    const cid = studentPage && studentPage.course ? studentPage.course.id : '';
    const grades = gradesFrom && studentPage ? gradesFrom(reply) : null;
    const view = build(reply, cid, grades && grades.result, work, feedback, groups);
    // My Learning: only when the class shows it and the page carries what it needs.
    if (grades && grades.learning && studentPage && studentPage.learning) {
      try {
        view.learning = learningFrom(cid, view, grades.learning);
      } catch (e) {
        view.learning = null;
      }
    }
    return view;
  }

  return {
    gradeWith: (from: (reply: SvReplyPage) => SvGrades) => void (gradesFrom = from),
    /** Whether results can be worked out yet. */
    canGrade: () => gradesFrom !== null,
    build,
    learningFrom,
    fromPage,
    unopened,
  };
})();

window.StudentView = StudentView; // bridge until the classic files that read it import it
