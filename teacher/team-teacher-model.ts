// @ts-check
/* team-model.js — the words and the arithmetic behind the teacher's group screens (Groups Asking, Change Groups,
   the Inbox card and the phone's list), with no screen in it (docs/plans/audio-submissions-plan.md, "The teams
   seam"; artboards 58, 71, 72, 73). Behind the build flag workTogether with the screens.

   TeamTeacherModel.askedText(iso, withDay)       "Asked Tue 9:42" ("Asked 9:42" without the day)
   TeamTeacherModel.addedText(added, n, phone)    "2 photos added so far", "Nothing added yet", "5 in the group"
   TeamTeacherModel.noteOf(ask, phone)            the line under a group: asked time, then what it has added
   TeamTeacherModel.listNames(names)              "Priya, Jordan and Liam"
   TeamTeacherModel.shortNames(members)           first names, three at most then "and 2 more"
   TeamTeacherModel.faceClass(i)                  a face's colour class, by its place in the group
   TeamTeacherModel.sentOf(cid, aid, sid)         { graded, label } what one student has sent: "Graded", "2 Parts", "3 Photos"
   TeamTeacherModel.move(cols, sid, to)           the draft's columns with one student moved: a column's index, 'new' or 'none'
   TeamTeacherModel.regroup(cols, locked, mode)   Individual or Pair from the draft; a column holding a locked student stays
   TeamTeacherModel.notes(ctx)                    [{ kind, html }]: what a save will do, for the blue box
   Students stay in the order the caller gives; nothing here sorts or compares groups. */
/** What the blue box reads: the groups as they were and as drawn, who is graded or has started, and how to name them. */
interface NotesCtx {
  before: string[][];
  draft: string[][];
  locked: Record<string, boolean>;
  started: (sid: string) => boolean;
  parts: (sid: string) => number;
  first: (sid: string) => string;
  pronoun: (sid: string) => string;
  esc: (s: unknown) => string;
}
export const TeamTeacherModel = (function () {
  'use strict';

  var FACE_COUNT = 5;

  /** "A", "A and B", "A, B and C".
   **/
  function listNames(names: string[]) {
    if (names.length < 2) return names.join('');
    return names.slice(0, -1).join(', ') + ' and ' + names[names.length - 1];
  }

  function clock(d: Date) {
    var m = d.getMinutes();
    return (d.getHours() % 12 || 12) + ':' + (m < 10 ? '0' : '') + m;
  }

  function askedText(iso: string, withDay: boolean) {
    var d = new Date(iso);
    if (isNaN(d.getTime())) return 'Asked';
    var day = withDay ? d.toLocaleDateString('en-CA', { weekday: 'short' }) + ' ' : '';
    return 'Asked ' + day + clock(d);
  }

  function addedText(added: { photos: number; writing: boolean; parts: number }, count: number, phone: boolean) {
    var bits: string[] = [];
    if (added.photos) bits.push(_plural(added.photos, 'photo', 'photos'));
    if (added.writing) bits.push('writing');
    if (added.parts) bits.push(_plural(added.parts, 'recorded part', 'recorded parts'));
    if (bits.length) return bits.join(', ') + (phone ? ' so far' : ' added so far');
    if (count >= 5) return count + ' in the group';
    return phone ? 'No work added yet' : 'Nothing added yet';
  }

  /**
   * @param ask a TeamAsk
   **/
  function noteOf(ask: TeamAsk, phone: boolean) {
    return askedText(ask.askedAt, !phone) + ' · ' + addedText(ask.added, ask.members.length, phone);
  }

  function shortNames(members: { name: string }[]) {
    var first = members.map(function (m) {
      return String(m.name || '').split(' ')[0];
    });
    if (first.length <= 3) return listNames(first);
    return first.slice(0, 3).join(', ') + ' and ' + (first.length - 3) + ' more';
  }

  function faceClass(i: number) {
    return 'team-face-' + (i % FACE_COUNT);
  }

  /** Whether a piece is a quiz, which Work Together is never offered on (Colin's ruling): the quiz saved with it.
   **/
  function isQuiz(cid: string, aid: string) {
    var reply = typeof getQuiz === 'function' ? getQuiz(cid, aid) : null;
    return !!(reply && reply.quiz);
  }

  /* ── What a student has sent ───────────────────────────────── */

  /** Pages sent, writing and recorded parts a student has put on the piece.
   **/
  function addedBy(cid: string, aid: string, sid: string) {
    var out = { photos: 0, writing: false, parts: 0 };
    var sub = typeof getStudentSubmission === 'function' ? getStudentSubmission(cid, sid, aid) : null;
    if (sub && sub.enrollment_id === sid) {
      out.photos = Array.isArray(sub.files) ? sub.files.length : 0;
      out.writing = !!sub.writing;
    }
    var RD = window.RecordingData;
    var rec = RD && typeof RD.of === 'function' ? RD.of(cid, aid, sid) : null;
    if (rec && Array.isArray(rec.parts))
      out.parts = rec.parts.filter(function (p: RecPart) {
        return p && p.by === sid;
      }).length;
    return out;
  }

  function sentOf(cid: string, aid: string, sid: string) {
    var graded = typeof studentWorkGradingStarted === 'function' && studentWorkGradingStarted(cid, sid, aid);
    var add = addedBy(cid, aid, sid);
    var label = '';
    if (graded) label = 'Graded';
    else if (add.parts) label = _plural(add.parts, 'Part', 'Parts');
    else if (add.photos) label = _plural(add.photos, 'Photo', 'Photos');
    else if (add.writing) label = 'Writing';
    return { graded: graded, started: add.photos > 0 || add.writing || add.parts > 0, parts: add.parts, label: label };
  }

  /* ── The draft's columns ───────────────────────────────────── */

  function move(cols: string[][], sid: string, to: number | 'new' | 'none') {
    var next = cols.map(function (g) {
      return g.filter(function (x) {
        return x !== sid;
      });
    });
    if (to === 'new') next.push([sid]);
    else if (typeof to === 'number' && next[to]) next[to].push(sid);
    return next;
  }

  function holdsLocked(g: string[], locked: Record<string, boolean>) {
    return g.some(function (sid) {
      return locked[sid];
    });
  }

  /** Individual takes every column apart; Pair cuts each into twos. A column that holds a graded student stays as it is.
   **/
  function regroup(cols: string[][], locked: Record<string, boolean>, mode: 'individual' | 'pair') {
    var out: string[][] = [];
    cols.forEach(function (g) {
      if (holdsLocked(g, locked)) out.push(g.slice());
      else if (mode === 'pair')
        for (var i = 0; i < g.length; i += 2) {
          if (g.length - i >= 2 || !out.length) out.push(g.slice(i, i + 2));
          else out[out.length - 1].push(g[i]);
        }
    });
    return out;
  }

  /* ── The blue box ──────────────────────────────────────────── */

  function firsts(ctx: Pick<NotesCtx, 'first'>, ids: string[]) {
    return ids.map(function (sid) {
      return ctx.first(sid);
    });
  }

  function stays(ctx: Pick<NotesCtx, 'first' | 'pronoun'>, sid: string) {
    var who = ctx.first(sid);
    var p = ctx.pronoun(sid);
    var subj = p === 'she/her' ? 'she' : p === 'he/him' ? 'he' : '';
    var own = p === 'she/her' ? 'her' : p === 'he/him' ? 'his' : 'their';
    var be = subj ? 'stays' : 'stay';
    return { who: who, subj: subj || 'they', be: be, own: own };
  }

  /** What putting students who each started together does to their work.
   **/
  function joinNote(ctx: Pick<NotesCtx, 'first' | 'parts' | 'esc'>, order: string[]) {
    var names = firsts(ctx, order);
    var rec = order.every(function (sid) {
      return ctx.parts(sid) > 0;
    });
    var what = rec ? 'a recording' : 'their own work';
    var join = rec ? 'joins their parts' : 'shares what they sent';
    var after = rec ? 'move them' : 'change it';
    return {
      kind: 'join',
      html:
        '<b>' +
        ctx.esc(listNames(names)) +
        '</b> each started ' +
        what +
        '. Putting them together ' +
        join +
        ', ' +
        ctx.esc(names[0]) +
        "'s first. They can " +
        after +
        ' after.',
    };
  }

  /** @param ctx { before, draft, locked, started, parts, first, pronoun, esc } */
  function notes(ctx: NotesCtx) {
    var E = ctx.esc;
    var out: { kind: string; html: string }[] = [];
    var plan = window.TeamGroups.plan(ctx.before, ctx.draft, function (sid: string) {
      return !!ctx.locked[sid];
    });
    window.TeamGroups.joinedParts(ctx.before, plan.groups, ctx.started).forEach(function (j) {
      out.push(joinNote(ctx, j.order));
    });
    var locked = Object.keys(ctx.locked).filter(function (sid) {
      return ctx.locked[sid];
    });
    if (locked.length && locked.length <= 3) out.push(stayNote(ctx, locked));
    else if (locked.length) {
      out.push({
        kind: 'stay',
        html: '<b>' + locked.length + ' students</b> are graded, so they stay where they are.',
      });
    }
    var singles = ctx.draft.filter(function (g: string[]) {
      return g.length === 1;
    }).length;
    if (singles)
      out.push({
        kind: 'info',
        html:
          singles === 1 ? 'A group of one is saved as Not in a Group.' : 'Groups of one are saved as Not in a Group.',
      });
    return out;
  }

  function stayNote(ctx: NotesCtx, locked: string[]) {
    var E = ctx.esc;
    if (locked.length === 1) {
      var s = stays(ctx, locked[0]);
      var alone = ctx.before.every(function (g: string[]) {
        return g.indexOf(locked[0]) < 0 || g.length < 2;
      });
      return {
        kind: 'stay',
        html:
          '<b>' +
          E(s.who) +
          '</b> is graded, so ' +
          s.subj +
          ' ' +
          s.be +
          (alone ? ' on ' + s.own + ' own.' : ' with ' + s.own + ' group.'),
      };
    }
    return {
      kind: 'stay',
      html: '<b>' + E(listNames(firsts(ctx, locked))) + '</b> are graded, so they stay where they are.',
    };
  }

  return {
    askedText: askedText,
    addedText: addedText,
    noteOf: noteOf,
    listNames: listNames,
    shortNames: shortNames,
    faceClass: faceClass,
    isQuiz: isQuiz,
    sentOf: sentOf,
    move: move,
    regroup: regroup,
    notes: notes,
  };
})();

window.TeamTeacherModel = TeamTeacherModel; // bridge until the classic files that read it import it
