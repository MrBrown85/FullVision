// @ts-check
/* dash-inbox-queue.js — what the redrawn Inbox shows, with no HTML and no DOM
   (slice I1 of docs/plans/inbox-redesign-plan.md). From the class's work
   (getCourseSubmissions) and GraderWork alone: every count is GraderWork's
   (classWorkCounts, workCounts, workStateOf), so the stacks add up to the
   number the top bar's To Grade shows. This file writes no rule for a count;
   it sorts the lists GraderWork made and reads the work's own marks (who
   sent it, paper, late, pages, when).

   build(cid, { seen, classCounts }) gives:
     on        the class takes work (the student page and Send Work on)
     holds     the class holds grades until Return (GradeState.holds)
     toGrade   the class's To Grade, GraderWork's own
     toReturn  grades waiting to be returned, summed over the returns
     caughtUp  nothing to grade
     stacks    one per assessment with work to grade, newest work first
               (DashInboxQuiz.order: each by its oldest waiting work; a
               quiz's stack never ahead of a stack with late work):
               { aid, title, tograde, notin, late, isNew, at,
                 top: { sid, name, file, paper } | null }
     returns   one per assessment with grades not yet returned, empty when
               the class does not hold grades: { aid, title, toreturn }
     taking    assessments still taking work with someone not in:
               { aid, title, notin }, the one dated last first
   open(cid, aid) gives { aid, title, items, notIn }: items are the students
   to grade (a pair or group is one item), oldest send first; notIn is
   { sid, name } in class-list order.
   order(cid) gives [{ aid, studentIds }]: the stacks in the order shown,
   each with DashInboxModel.gradeOrder. A quiz's stack (G6: stack.quiz is
   { sent, toAssess, waiting }) opens the quiz's results and is not in it.

   One pass per draw: the class is counted once (classWorkCounts, shared
   with the top bar), the class's work is read once, and workStateOf is asked
   only of the students with work in a piece that has work to grade. "New" is
   a student's own send (sent_by 'student') after `seen` that is still to
   grade; with no time kept nothing is new. */
import { DashInboxModel } from './dash-inbox-model.ts';
import { DashInboxQuiz } from './dash-inbox-quiz.ts';
import { GraderQuiz } from '../shared/grader-quiz.ts';

/** One piece's counts in classWorkCounts (shared/grader.ts): only pieces with something to grade, return or wait for. */
export interface InboxPieceCount {
  aid: string;
  tograde: number;
  toreturn: number;
  notin: number;
}

/** classWorkCounts's answer, as the Inbox reads it (the pieces are only there from the real count). */
export type InboxClassCounts = DashWorkCounts & { notin?: number; pieces?: InboxPieceCount[] };

/** The newest page of a stack's waiting work, for the picture on top (null when there is no page and no paper). */
export interface InboxTop {
  sid: string;
  name: string;
  file: FvWorkFile | null;
  paper: boolean;
  rec?: Recording;
}

/** One pile in the Inbox: a piece with work to grade (a quiz's pile has `quiz`). */
export interface InboxStack {
  aid: string;
  title: string;
  tograde: number;
  notin: number;
  late: boolean;
  isNew: boolean;
  at: string;
  top: InboxTop | null;
  quiz?: { sent: number; toAssess: number; waiting: number };
}

/** A piece with grades not yet returned. */
export interface InboxReturn {
  aid: string;
  title: string;
  toreturn: number;
}

/** A piece still taking work with someone not in (`date` is only used to sort, then deleted). */
export interface InboxTaking {
  aid: string;
  title: string;
  notin: number;
  date?: string;
}

/** What build() gives: see the notes at the top of this file. */
export interface InboxQueue {
  on: boolean;
  holds: boolean;
  toGrade: number;
  toReturn: number;
  caughtUp: boolean;
  stacks: InboxStack[];
  returns: InboxReturn[];
  taking: InboxTaking[];
}

/** One student (or pair or group) to grade, as open() lists them. */
export interface InboxItem {
  sid: string;
  members: string[];
  name: string;
  file: FvWorkFile | null;
  pages: number;
  paper: boolean;
  at: string;
  late: boolean;
  isNew: boolean;
  rec: Recording | null;
}

/** What open() gives. */
export interface InboxOpen {
  aid: string;
  title: string;
  items: InboxItem[];
  notIn: { sid: string; name: string }[];
}

export const DashInboxQueue = (function () {
  'use strict';

  function _at(s: FvWorkSubmission | undefined | null) {
    return String((s && (s.sent_at || s.created_at)) || '');
  }

  function _later(a: string, b: string) {
    return Date.parse(a) > Date.parse(b);
  }

  /** The pages of a submission, in page order.
   **/
  function _files(s: FvWorkSubmission | undefined | null): FvWorkFile[] {
    return (Array.isArray(s && s.files) ? s!.files! : [])
      .filter(function (f: FvWorkFile) {
        return !!f;
      })
      .slice()
      .sort(function (x: FvWorkFile, y: FvWorkFile) {
        return (x.page || 0) - (y.page || 0);
      });
  }

  /** Whether the class holds grades until the teacher returns them: the
   * Assignments page's reading (_holdsGrades), from the same data.
   **/
  function _holds(cid: string) {
    if (!cid || typeof getReturnSettings !== 'function') return false;
    var klass = getReturnSettings(cid);
    var GS = window.GradeState;
    return !!klass.student_page && !!GS && !!GS.holds(klass);
  }

  /** When the piece stops taking work.
   **/
  function _takingOpen(cid: string, a: FvAssessment) {
    var win = window._studentWorkWindow;
    if (typeof win !== 'function' || typeof getAssessmentStudentWork !== 'function') return true;
    return !!win(cid, a, getAssessmentStudentWork(cid, a.id)).open;
  }

  function _buildQueue(
    cid: string,
    opts: { seen?: string | null; classCounts?: (cid: string, ids: string[]) => InboxClassCounts },
  ): InboxQueue {
    var GW = _gw();
    var out: InboxQueue = {
      on: false,
      holds: false,
      toGrade: 0,
      toReturn: 0,
      caughtUp: true,
      stacks: [],
      returns: [],
      taking: [],
    };
    // A quiz with an answer waiting shows even where Send Work is off (G6, behind the quizCard switch).
    if (!cid || !GW || (!GW.workOnInClass(cid) && !GraderQuiz.waitingInClass(cid))) return out;
    out.on = true;
    out.holds = _holds(cid);
    var seen = (opts && opts.seen) || null;
    var students = getStudents(cid) || [];
    var ids = students.map(function (s: { id: string }) {
      return s.id;
    });
    var byId: Record<string, FvStudent> = {};
    students.forEach(function (s: FvStudent) {
      byId[s.id] = s;
    });
    var cc = opts && opts.classCounts ? opts.classCounts(cid, ids) : GW.classWorkCounts(cid, ids);
    out.toGrade = cc.tograde;
    out.caughtUp = !(cc.tograde > 0);

    var titles: Record<string, FvAssessment> = {};
    (getAssessments(cid) || []).forEach(function (a: FvAssessment) {
      if (a && a.id) titles[a.id] = a;
    });
    function titleOf(aid: string) {
      return String((titles[aid] && titles[aid].title) || 'Untitled');
    }

    // The newest version of each student's work on each piece, as the
    // readers choose it, read once, and only if a piece has work to grade.
    var subsOf: Record<string, FvWorkSubmission[]> | null = null;
    function subsByPiece() {
      if (subsOf) return subsOf;
      var newest: Record<string, FvWorkSubmission> = {};
      getCourseSubmissions(cid).submissions.forEach(function (s: FvWorkSubmission) {
        if (!s || !byId[s.enrollment_id!]) return;
        var key = s.assessment_id + '|' + s.enrollment_id;
        if (!newest[key] || (s.version || 1) > (newest[key].version || 1)) newest[key] = s;
      });
      var by: Record<string, FvWorkSubmission[]> = {};
      Object.keys(newest).forEach(function (k) {
        var s = newest[k];
        (by[s.assessment_id!] = by[s.assessment_id!] || []).push(s);
      });
      subsOf = by;
      return by;
    }

    (cc.pieces || []).forEach(function (c: InboxPieceCount) {
      const quiz = DashInboxQuiz.stack(cid, c, titleOf(c.aid), seen);
      if (quiz) out.stacks.push(quiz);
      else if (c.tograde > 0) {
        var subs = (subsByPiece()[c.aid] || []).filter(function (s: FvWorkSubmission) {
          return GW.workStateOf(cid, c.aid, s.enrollment_id!) === 'tograde';
        });
        subs.sort(function (x: FvWorkSubmission, y: FvWorkSubmission) {
          return _later(_at(x), _at(y)) ? -1 : _later(_at(y), _at(x)) ? 1 : 0;
        });
        var late = subs.some(function (s: FvWorkSubmission) {
          return !!s.is_late;
        });
        var isNew = subs.some(function (s: FvWorkSubmission) {
          return s.sent_by === 'student' && !!seen && _later(String(s.sent_at || ''), seen);
        });
        var top: InboxTop | null = null;
        for (var i = 0; i < subs.length && !top; i++) {
          var f = _files(subs[i])[0];
          if (f || subs[i].on_paper)
            top = {
              sid: subs[i].enrollment_id!,
              name: displayName(byId[subs[i].enrollment_id!]),
              file: f || null,
              paper: !f,
            };
        }
        out.stacks.push({
          aid: c.aid,
          title: titleOf(c.aid),
          tograde: c.tograde,
          notin: c.notin,
          late: late,
          isNew: isNew,
          at: subs.length ? _at(subs[subs.length - 1]) : '',
          top: window.AssignAudioInbox ? AssignAudioInbox.top(cid, c.aid, subs, top) : top,
        });
      }
      if (c.toreturn > 0 && out.holds) {
        out.returns.push({ aid: c.aid, title: titleOf(c.aid), toreturn: c.toreturn });
        out.toReturn += c.toreturn;
      }
    });
    DashInboxQuiz.order(out.stacks); // newest work first, and a quiz never ahead of late work

    // Pieces still taking work with someone not in: the one dated last first.
    (cc.pieces || []).forEach(function (c: InboxPieceCount) {
      if (!(c.notin > 0)) return;
      var a = titles[c.aid];
      if (!a || !GW.workOn(cid, a) || !_takingOpen(cid, a)) return;
      out.taking.push({
        aid: c.aid,
        title: titleOf(c.aid),
        notin: c.notin,
        date: String(a.dateAssigned || a.date || ''),
      });
    });
    out.taking.sort(function (x: InboxTaking, y: InboxTaking) {
      return x.date! < y.date! ? 1 : x.date! > y.date! ? -1 : 0;
    });
    out.taking.forEach(function (t: InboxTaking) {
      delete t.date;
    });
    return out;
  }

  /** One piece, opened: its work to grade and who is not in.
   **/
  function open(cid: string, aid: string): InboxOpen {
    var GW = _gw();
    var out: InboxOpen = { aid: aid, title: '', items: [], notIn: [] };
    if (!cid || !aid || !GW) return out;
    var piece = (getAssessments(cid) || []).filter(function (a: FvAssessment) {
      return a && a.id === aid;
    })[0];
    if (!piece) return out;
    out.title = String(piece.title || 'Untitled');
    var students = getStudents(cid) || [];
    var ids = students.map(function (s: { id: string }) {
      return s.id;
    });
    var byId: Record<string, FvStudent> = {};
    students.forEach(function (s: { id: string }) {
      byId[s.id] = s;
    });
    var counts = GW.workCounts(cid, aid, ids);
    // Oldest send first (DashInboxModel's order), a pair or group once.
    var order = DashInboxModel.gradeOrder(cid, aid);
    var waiting: Record<string, boolean> = {};
    order.forEach(function (sid: string) {
      waiting[sid] = true;
    });
    var done: Record<string, boolean> = {};
    order.forEach(function (sid: string) {
      if (done[sid]) return;
      var g = getStudentWorkGroup(cid, sid, aid);
      var members =
        g && !g.separate
          ? g.members.filter(function (m: string) {
              return waiting[m];
            })
          : [sid];
      if (!members.length) members = [sid];
      members.forEach(function (m: string) {
        done[m] = true;
      });
      var subs = (getGroupSubmissions(cid, members[0], aid) || []).filter(function (s: FvWorkSubmission) {
        return members.indexOf(s.enrollment_id!) >= 0;
      });
      subs.sort(function (x: FvWorkSubmission, y: FvWorkSubmission) {
        return (Date.parse(_at(x)) || 0) - (Date.parse(_at(y)) || 0);
      });
      var own = subs[0];
      var sender = own ? own.enrollment_id : members[0];
      var names = [sender]
        .concat(
          members.filter(function (m: string) {
            return m !== sender;
          }),
        )
        .map(function (m: string) {
          return displayName(byId[m]);
        });
      var files = _files(own);
      out.items.push({
        sid: sid,
        members: members,
        name:
          names.length === 1
            ? names[0]
            : names.length === 2
              ? names[0] + ' and ' + names[1]
              : names[0] + ' and ' + (names.length - 1) + ' more',
        file: files[0] || null,
        pages: files.length,
        paper: !files.length && !!(own && own.on_paper),
        at: _at(own),
        late: subs.some(function (s: FvWorkSubmission) {
          return !!s.is_late;
        }),
        isNew: subs.some(function (s: FvWorkSubmission) {
          return s.sent_by === 'student';
        }),
        rec: window.AssignAudioInbox ? AssignAudioInbox.itemRec(cid, aid, members) : null,
      });
    });
    // Class-list order, as the Students list and Roll Call have it.
    var DI = window.DashInsights;
    var sorted =
      DI && DI.sortStudents
        ? DI.sortStudents(cid, students.slice(), 'last-asc', {})
        : sortStudents(students.slice(), 'lastName');
    out.notIn = sorted
      .filter(function (s: import('../types/strict/L0-02').L002NamedStudent & { id: string }) {
        return counts.ids.notin.indexOf(s.id) >= 0;
      })
      .map(function (s: import('../types/strict/L0-02').L002NamedStudent & { id: string }) {
        return { sid: s.id, name: displayName(s) };
      });
    return out;
  }

  /** The stacks in the order shown, each with who to grade, in the order
   * their work came in: what the grader steps through.
   **/
  function order(cid: string): { aid: string; studentIds: string[] }[] {
    // A quiz stack opens the quiz's results, not the grader: it is not in the grader's queue.
    return _buildQueue(cid, {})
      .stacks.filter(function (s: InboxStack) {
        return !s.quiz;
      })
      .map(function (s: InboxStack) {
        return { aid: s.aid, studentIds: DashInboxModel.gradeOrder(cid, s.aid) };
      });
  }

  return { build: _buildQueue, open: open, order: order };
})();

window.DashInboxQueue = DashInboxQueue; // bridge until the classic files that read it import it
