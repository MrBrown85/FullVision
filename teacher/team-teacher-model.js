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
window.TeamTeacherModel = (function () {
  'use strict';

  var FACE_COUNT = 5;

  /** @param {number} n @param {string} one @param {string} many */
  function plural(n, one, many) {
    return n + ' ' + (n === 1 ? one : many);
  }

  /** "A", "A and B", "A, B and C".
   * @param {string[]} names */
  function listNames(names) {
    if (names.length < 2) return names.join('');
    return names.slice(0, -1).join(', ') + ' and ' + names[names.length - 1];
  }

  /** @param {Date} d */
  function clock(d) {
    var m = d.getMinutes();
    return (d.getHours() % 12 || 12) + ':' + (m < 10 ? '0' : '') + m;
  }

  /** @param {string} iso @param {boolean} withDay */
  function askedText(iso, withDay) {
    var d = new Date(iso);
    if (isNaN(d.getTime())) return 'Asked';
    var day = withDay ? d.toLocaleDateString('en-CA', { weekday: 'short' }) + ' ' : '';
    return 'Asked ' + day + clock(d);
  }

  /** @param {{ photos: number, writing: boolean, parts: number }} added @param {number} count @param {boolean} phone */
  function addedText(added, count, phone) {
    /** @type {string[]} */
    var bits = [];
    if (added.photos) bits.push(plural(added.photos, 'photo', 'photos'));
    if (added.writing) bits.push('writing');
    if (added.parts) bits.push(plural(added.parts, 'recorded part', 'recorded parts'));
    if (bits.length) return bits.join(', ') + (phone ? ' so far' : ' added so far');
    if (count >= 5) return count + ' in the group';
    return phone ? 'Nothing yet' : 'Nothing added yet';
  }

  /** @param {any} ask a TeamAsk @param {boolean} phone */
  function noteOf(ask, phone) {
    return askedText(ask.askedAt, !phone) + ' · ' + addedText(ask.added, ask.members.length, phone);
  }

  /** @param {{ name: string }[]} members */
  function shortNames(members) {
    var first = members.map(function (m) {
      return String(m.name || '').split(' ')[0];
    });
    if (first.length <= 3) return listNames(first);
    return first.slice(0, 3).join(', ') + ' and ' + (first.length - 3) + ' more';
  }

  /** @param {number} i */
  function faceClass(i) {
    return 'team-face-' + (i % FACE_COUNT);
  }

  /** Whether a piece is a quiz, which Work Together is never offered on (Colin's ruling): the quiz saved with it.
   * @param {string} cid @param {string} aid */
  function isQuiz(cid, aid) {
    var reply = typeof getQuiz === 'function' ? getQuiz(cid, aid) : null;
    return !!(reply && reply.quiz);
  }

  /* ── What a student has sent ───────────────────────────────── */

  /** Pages sent, writing and recorded parts a student has put on the piece.
   * @param {string} cid @param {string} aid @param {string} sid */
  function addedBy(cid, aid, sid) {
    var out = { photos: 0, writing: false, parts: 0 };
    var sub = typeof getStudentSubmission === 'function' ? getStudentSubmission(cid, sid, aid) : null;
    if (sub && sub.enrollment_id === sid) {
      out.photos = Array.isArray(sub.files) ? sub.files.length : 0;
      out.writing = !!sub.writing;
    }
    var RD = /** @type {any} */ (window).RecordingData;
    var rec = RD && typeof RD.of === 'function' ? RD.of(cid, aid, sid) : null;
    if (rec && Array.isArray(rec.parts))
      out.parts = rec.parts.filter(function (/** @type {any} */ p) {
        return p && p.by === sid;
      }).length;
    return out;
  }

  /** @param {string} cid @param {string} aid @param {string} sid */
  function sentOf(cid, aid, sid) {
    var graded = typeof studentWorkGradingStarted === 'function' && studentWorkGradingStarted(cid, sid, aid);
    var add = addedBy(cid, aid, sid);
    var label = '';
    if (graded) label = 'Graded';
    else if (add.parts) label = plural(add.parts, 'Part', 'Parts');
    else if (add.photos) label = plural(add.photos, 'Photo', 'Photos');
    else if (add.writing) label = 'Writing';
    return { graded: graded, started: add.photos > 0 || add.writing || add.parts > 0, parts: add.parts, label: label };
  }

  /* ── The draft's columns ───────────────────────────────────── */

  /** @param {string[][]} cols @param {string} sid @param {number | 'new' | 'none'} to */
  function move(cols, sid, to) {
    var next = cols.map(function (g) {
      return g.filter(function (x) {
        return x !== sid;
      });
    });
    if (to === 'new') next.push([sid]);
    else if (typeof to === 'number' && next[to]) next[to].push(sid);
    return next;
  }

  /** @param {string[]} g @param {Record<string, boolean>} locked */
  function holdsLocked(g, locked) {
    return g.some(function (sid) {
      return locked[sid];
    });
  }

  /** Individual takes every column apart; Pair cuts each into twos. A column that holds a graded student stays as it is.
   * @param {string[][]} cols @param {Record<string, boolean>} locked @param {'individual' | 'pair'} mode */
  function regroup(cols, locked, mode) {
    /** @type {string[][]} */
    var out = [];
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

  /** @param {any} ctx @param {string[]} ids */
  function firsts(ctx, ids) {
    return ids.map(function (sid) {
      return ctx.first(sid);
    });
  }

  /** @param {any} ctx @param {string} sid */
  function stays(ctx, sid) {
    var who = ctx.first(sid);
    var p = ctx.pronoun(sid);
    var subj = p === 'she/her' ? 'she' : p === 'he/him' ? 'he' : '';
    var own = p === 'she/her' ? 'her' : p === 'he/him' ? 'his' : 'their';
    var be = subj ? 'stays' : 'stay';
    return { who: who, subj: subj || 'they', be: be, own: own };
  }

  /** What putting students who each started together does to their work.
   * @param {any} ctx @param {string[]} order */
  function joinNote(ctx, order) {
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

  /** @param {any} ctx { before, draft, locked, started, parts, first, pronoun, esc } */
  function notes(ctx) {
    var E = ctx.esc;
    /** @type {{ kind: string, html: string }[]} */
    var out = [];
    var plan = window.TeamGroups.plan(ctx.before, ctx.draft, function (/** @type {string} */ sid) {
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
    var singles = ctx.draft.filter(function (/** @type {string[]} */ g) {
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

  /** @param {any} ctx @param {string[]} locked */
  function stayNote(ctx, locked) {
    var E = ctx.esc;
    if (locked.length === 1) {
      var s = stays(ctx, locked[0]);
      var alone = ctx.before.every(function (/** @type {string[]} */ g) {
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
