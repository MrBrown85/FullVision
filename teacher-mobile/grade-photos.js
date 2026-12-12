// @ts-check
/* grade-photos.js — the student's work on the phone's grading card.

   The speed grader (teacher-mobile/tab-grade.js) asks this file what to draw
   between a card's name and its levels: the photos of the work a student
   sent for that piece. It is the one place the phone reads student work,
   so the counts on the Grade tab (To Grade, not in), the card's photos, the
   strip pinned at the top while a card scrolls and the full-screen view all
   come from here.

   Student work shows only in a class whose student page is on (the build
   switch) and whose Send Work is on, and only on a piece whose Students
   Send is not Nothing (shared/data.js, "Student work: the client's read
   side"). Anywhere else on() is false, every count is empty, cardHtml is ''
   and the phone is exactly what it was. Nothing here writes or sends.

   Every count and list of sent work here is GraderWork's (shared/grader.js:
   workOn, workStateOf, workCounts, classWorkCounts), the one count the
   dashboard, the gradebook, the Assignments page, the desktop grader and
   the Work Wall use, so the phone gives the same numbers (S6/S7). Its
   words: a student is in exactly one state on a piece:
   - to grade: work is in (their own, or on a One per Group piece a
     group-mate's) and grading has not started;
   - to return: a draft grade; returned: a returned grade, so a student
     graded from paper with nothing sent is neither to grade nor not in;
   - not in: nothing in, no grade, and not Excused (Missing counts).
   A pair or group still graded together is one piece to grade. */

import { MGradeAudio } from './grade-audio.js';
import { MGradeWriting } from './grade-writing.js';
import { WritingWork } from '../shared/writing-work.js';

export const MGradePhotos = (function () {
  'use strict';

  var MC = window.MComponents;
  var CAMERA_SVG =
    '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/></svg>';
  var FULL_SVG =
    '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg>';
  var PENCIL_SVG =
    '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 20l1-4L16 5l3 3L8 19z"/><path d="M14 7l3 3"/></svg>';
  var UP_SVG =
    '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 15l6-6 6 6"/></svg>';

  /* ── What is in ─────────────────────────────────────────────── */

  // The build switch and Send Work, both on for the class.
  /**
   * @param {string} cid
   */
  function on(cid) {
    return !!window.GraderWork && GraderWork.workOnInClass(cid);
  }

  // The piece takes work: Students Send is Photos, or Photos and Files.
  /**
   * @param {string} cid
   * @param {FvAssessment | null | undefined} a
   */
  function takes(cid, a) {
    return !!a && !!window.GraderWork && GraderWork.workOn(cid, a);
  }

  /**
   * @param {string} cid
   * @param {string} sid
   * @param {string} aid
   */
  function submission(cid, sid, aid) {
    return typeof getStudentSubmission === 'function' ? getStudentSubmission(cid, sid, aid) : null;
  }

  /* The work shown for `sid` on `aid`, as the desktop grader shows it
     (S12-F2): on a One per Group piece the group's, whoever sent it, as one
     submission-like answer { group: true, id, sender, sent_by, sent_at,
     created_at, on_paper, note, files } with every page of the group's work
     (getGroupWorkFiles); otherwise the student's own submission, or null. */
  /**
   * @param {string} cid
   * @param {string} sid
   * @param {string} aid
   * @returns {PhoneWorkAnswer | null}
   */
  function work(cid, sid, aid) {
    var own = submission(cid, sid, aid);
    var group = typeof getStudentWorkGroup === 'function' ? getStudentWorkGroup(cid, sid, aid) : null;
    if (!group) return own;
    var subs = getGroupSubmissions(cid, sid, aid);
    if (!subs.length) return null;
    var first = subs.slice().sort(function (x, y) {
      return String(x.sent_at || x.created_at) < String(y.sent_at || y.created_at) ? -1 : 1;
    })[0];
    var noted = subs.find(function (x) {
      return x.note;
    });
    return {
      group: true,
      // Changes whenever a member's work does, so a picture asked for
      // before the change is let go (hydrate).
      id: subs
        .map(function (x) {
          return x.id;
        })
        .join('|'),
      sender: first.enrollment_id,
      sent_by: first.sent_by,
      sent_at: first.sent_at,
      created_at: first.created_at,
      on_paper: subs.every(function (x) {
        return x.on_paper;
      }),
      note: noted ? noted.note : null,
      files: getGroupWorkFiles(cid, sid, aid),
    };
  }

  // The card a group is graded on together shows the group's work, on a
  // One per Group piece only; anywhere else a group card shows none, as before.
  /**
   * @param {string} cid
   * @param {FvAssessment} a
   * @param {FvStudent | null | undefined} st
   * @param {PhoneGradeUnit | null | undefined} unit
   * @returns {{ skip?: boolean, sub?: PhoneWorkAnswer | null }}
   */
  function _cardWork(cid, a, st, unit) {
    if (!st || !takes(cid, a)) return { skip: true };
    var sub = work(cid, st.id, a.id);
    if (unit && unit.view && !(sub && sub.group)) return { skip: true };
    return { sub: sub };
  }

  // The card shows work: the camera on its circle in the strip.
  /**
   * @param {string} cid
   * @param {FvAssessment} a
   * @param {FvStudent | null | undefined} st
   * @param {PhoneGradeUnit | null | undefined} unit
   */
  function hasWork(cid, a, st, unit) {
    var w = _cardWork(cid, a, st, unit);
    return !w.skip && !!w.sub;
  }

  /**
   * @param {string} cid
   * @param {FvAssessment} a
   * @param {string} sid
   */
  function isToGrade(cid, a, sid) {
    return takes(cid, a) && GraderWork.workStateOf(cid, a.id, sid) === 'tograde';
  }

  // The class in the grader's order.
  /**
   * @param {string} cid
   */
  function _roster(cid) {
    return /** @type {FvStudent[]} */ (sortStudents(getStudents(cid).slice(), 'alpha')).map(function (st) {
      return st.id;
    });
  }

  // GraderWork's counts for the piece, its lists in the grader's order; null when it takes no work.
  /**
   * @param {string} cid
   * @param {FvAssessment} a
   */
  function counts(cid, a) {
    if (!takes(cid, a)) return null;
    return GraderWork.workCounts(cid, a.id, _roster(cid));
  }

  // The students whose work waits to be graded, in the grader's order (a group's members each).
  /**
   * @param {string} cid
   * @param {FvAssessment} a
   */
  function toGrade(cid, a) {
    var c = counts(cid, a);
    return c ? c.ids.tograde : [];
  }

  // How many pieces of work wait: a pair or group graded together counts once.
  /**
   * @param {string} cid
   * @param {FvAssessment} a
   */
  function toGradeCount(cid, a) {
    var c = counts(cid, a);
    return c ? c.tograde : 0;
  }

  // The students with nothing in, in the grader's order.
  /**
   * @param {string} cid
   * @param {FvAssessment} a
   */
  function notIn(cid, a) {
    var c = counts(cid, a);
    return c ? c.ids.notin : [];
  }

  // The work waiting across the class: the Grade tab's badge and its To Grade count.
  /**
   * @param {string} cid
   */
  function classToGrade(cid) {
    if (!MGradeQuiz.lists(cid)) return 0; // Send Work on, or a quiz waiting (grade-quiz.js)
    return GraderWork.classWorkCounts(cid, _roster(cid)).tograde;
  }

  // The pieces `sid` has to grade, then the ones not in, newest first.
  /**
   * @param {string} cid
   * @param {string} sid
   */
  function studentList(cid, sid) {
    if (!on(cid)) return [];
    /** @type {{ a: FvAssessment, kind: string, sub?: PhoneWorkAnswer | null }[]} */
    var rows = [];
    /** @type {FvAssessment[]} */ (getAssignedAssessments(cid) || []).forEach(function (a) {
      if (!takes(cid, a)) return;
      var state = GraderWork.workStateOf(cid, a.id, sid);
      if (state === 'tograde') rows.push({ a: a, kind: 'grade', sub: work(cid, sid, a.id) });
      else if (state === 'notin') rows.push({ a: a, kind: 'notin' });
    });
    return rows.sort(function (x, y) {
      if (x.kind !== y.kind) return x.kind === 'grade' ? -1 : 1;
      return String(y.a.date || '').localeCompare(String(x.a.date || ''));
    });
  }

  /* ── Words ──────────────────────────────────────────────────── */

  /** @param {string | null | undefined} ts */
  function _day(ts) {
    return ts ? formatShortDate(String(ts).slice(0, 10)) : '';
  }

  // "2 photos", "1 photo"; with writing sent too, "Writing · 2 photos" (shared/writing-work.js).
  /**
   * @param {number} n
   * @param {PhoneWorkAnswer | null | undefined} sub
   */
  function photosText(n, sub) {
    return MGradeAudio.words(sub, n, WritingWork.words(sub || null, n + (n === 1 ? ' photo' : ' photos'), 0));
  }

  // "Sent Oct 30 · 2 photos" (or Submitted, on the grading card); on paper, "Handed in on paper".
  // A group's work: the desktop grader's line, "Sent by Priya S. for the group, Nov 3 · 4 photos".
  /**
   * @param {PhoneWorkAnswer | null | undefined} sub
   * @param {string | null | undefined} verb
   * @param {string} [cid]
   */
  function sentLine(sub, verb, cid) {
    if (!sub) return '';
    if (sub.on_paper) return 'Handed in on paper';
    var day = _day(sub.sent_at || sub.created_at);
    if (sub.group) {
      var by =
        sub.sent_by === 'teacher' || !cid
          ? null
          : /** @type {FvStudent[]} */ (getStudents(cid) || []).find(function (s) {
              return s.id === sub.sender;
            });
      var last = by ? String(by.lastName || '').trim() : '';
      return (
        (by ? 'Sent by ' + displayNameFirst(by) + (last ? ' ' + last.charAt(0) + '.' : '') : 'Added by you') +
        ' for the group' +
        (day ? ', ' + day : '') +
        ' · ' +
        photosText((sub.files || []).length, sub)
      );
    }
    return (verb || 'Sent') + (day ? ' ' + day : '') + ' · ' + photosText((sub.files || []).length, sub);
  }

  // "Missing · Due Oct 26", or "Not In · Due Oct 26".
  /**
   * @param {string} cid
   * @param {FvAssessment} a
   * @param {string} sid
   */
  function notInLine(cid, a, sid) {
    var due = a.dueDate || a.due_date || a.date;
    var head = getAssignmentStatus(cid, sid, a.id) === 'NS' ? 'Missing' : 'Not In';
    return head + (due ? ' · Due ' + _day(due) : '');
  }

  /* ── The card ───────────────────────────────────────────────── */

  /* The paper card: the chips (IEP, a status), the pages edge to edge with
     Mark Up and Full Screen on them, a page count when there are several,
     and the student's note. On a card with nothing in, Add Work, its status
     track and Grade From Paper instead (the board "Add Work for a Student").
     opts.chips: the chips row, drawn first; opts.status: the status track
     for a card with nothing in. */
  /**
   * @param {string} cid
   * @param {FvAssessment} a
   * @param {FvStudent} st
   * @param {PhoneGradeUnit | null | undefined} unit
   * @param {{ chips?: string, status?: string }} [opts]
   */
  // html-safe: the note, names and dates go through MC.esc; ids and counts are ours or numbers; opts.chips and opts.status are the grader's checked markup
  function cardHtml(cid, a, st, unit, opts) {
    var w = _cardWork(cid, a, st, unit);
    if (w.skip) return '';
    var sub = w.sub;
    var chips = ((opts && opts.chips) || '') + MGradeWriting.html(cid, sub) + MGradeAudio.html(cid, a, st); // then any writing and any recording, before the photos
    if (!sub) return notInHtml(cid, a, st, (opts && opts.status) || '', chips);
    var files = sub.files || [];
    var first = displayNameFirst(st) || displayName(st);
    var html = '<div class="m-work" data-sid="' + st.id + '" data-aid="' + a.id + '">' + chips;
    if (files.length) {
      var ids = ' data-sid="' + st.id + '" data-aid="' + a.id + '"';
      html +=
        '<div class="m-work-pages" data-action="m-work-full">' +
        '<div class="m-work-scroller">' +
        files
          .map(function (f, i) {
            return (
              '<div class="m-work-page"><img alt="' +
              MC.esc('Page ' + (i + 1) + ' of ' + first + '’s work') +
              '"' +
              _picAttrs(f, i, true) +
              '></div>'
            );
          })
          .join('') +
        '</div>' +
        (files.length > 1 ? '<span class="m-work-count">1 of ' + files.length + '</span>' : '') +
        (window.MMarkUp && MMarkUp.can(cid, a.id, st.id, 0)
          ? '<button type="button" class="m-work-tool m-work-markup" data-action="m-markup-open"' +
            ids +
            ' data-page="0" aria-label="Mark Up">' +
            PENCIL_SVG +
            '</button>'
          : '') +
        '<button type="button" class="m-work-tool m-work-full" data-action="m-work-full" aria-label="Full Screen">' +
        FULL_SVG +
        '</button></div>';
    }
    if (sub.on_paper && !files.length) html += '<div class="m-work-onpaper">Handed in on paper</div>';
    if (sub.note) html += '<div class="m-work-note">' + MC.esc(sub.note) + '</div>';
    return html + '</div>';
  }

  /* Unsubmit on the card (Nov 17 2026): the desktop grader's confirm, in
     GraderWork.unsubmitAsk's words, then the work goes (GraderWork.deleteWork)
     and the card is drawn again with Add Work. The grade and comments stay.
     A sync failure shows only on the sync dot. */
  /**
   * @param {string} cid
   * @param {string} aid
   * @param {string} sid
   * @param {Element | null | undefined} from
   */
  function askUnsubmit(cid, aid, sid, from) {
    var a = /** @type {FvAssessment[]} */ (getAssessments(cid) || []).find(function (x) {
      return x.id === aid;
    });
    var st = /** @type {FvStudent[]} */ (getStudents(cid) || []).find(function (s) {
      return s.id === sid;
    });
    var sub = submission(cid, sid, aid);
    if (!a || !st || !sub) return;
    var ask = GraderWork.unsubmitAsk(a, st, sub);
    MC.confirmSheet(
      ask.title,
      ask.message,
      'Unsubmit',
      function () {
        GraderWork.deleteWork(cid, sid, aid).then(function () {
          if (window.MGrade && MGrade.refreshSwiper) MGrade.refreshSwiper(cid, aid);
          syncTabBadge(cid);
        });
      },
      /** @type {any} */ (from),
      'Keep It',
    );
  }

  // Days past the due date, by the class's own day; 0 when not late.
  /**
   * @param {string} cid
   * @param {FvAssessment | null | undefined} a
   */
  function daysLate(cid, a) {
    var due = a && (a.dueDate || a.due_date);
    if (!due || typeof courseToday !== 'function') return 0;
    var d0 = Date.parse(String(due).slice(0, 10) + 'T00:00:00Z');
    var d1 = Date.parse(String(courseToday(cid)).slice(0, 10) + 'T00:00:00Z');
    if (!isFinite(d0) || !isFinite(d1) || d1 <= d0) return 0;
    return Math.round((d1 - d0) / 86400000);
  }

  // "7 Days Late", "1 Day Late", or '' when it is not late.
  /**
   * @param {string} cid
   * @param {FvAssessment | null | undefined} a
   */
  function lateChip(cid, a) {
    var n = daysLate(cid, a);
    return n ? n + (n === 1 ? ' Day Late' : ' Days Late') : '';
  }

  // Unsubmit is on one student's own work (photos, or handed in on paper), not a group's.
  /**
   * @param {string} cid
   * @param {FvAssessment} a
   * @param {FvStudent | null | undefined} st
   * @param {PhoneGradeUnit | null | undefined} unit
   */
  function canUnsubmit(cid, a, st, unit) {
    var w = _cardWork(cid, a, st, unit);
    return !w.skip && !!w.sub && !w.sub.group;
  }

  /* A card with nothing in: where it stands, and Add Work for the student
     (S7-F3). Not on an Excused piece, which is not owed. */
  // A card with nothing in, not Excused: Add Work, the status, Grade From Paper.
  /**
   * @param {string} cid
   * @param {FvAssessment} a
   * @param {FvStudent} st
   * @param {PhoneGradeUnit | null | undefined} unit
   */
  function notInCard(cid, a, st, unit) {
    var w = _cardWork(cid, a, st, unit);
    return !w.skip && !w.sub && getAssignmentStatus(cid, st.id, a.id) !== 'EXC';
  }

  /**
   * @param {string} cid
   * @param {FvAssessment} a
   * @param {FvStudent} st
   * @param {string} status
   * @param {string} chips
   */
  // html-safe: the name goes through MC.esc; ids are ours; status and chips are the grader's checked markup; CAMERA_SVG is fixed markup
  function notInHtml(cid, a, st, status, chips) {
    if (getAssignmentStatus(cid, st.id, a.id) === 'EXC') return '';
    var first = displayNameFirst(st) || displayName(st);
    var late = lateChip(cid, a);
    return (
      '<div class="m-work m-work-notin" data-sid="' +
      st.id +
      '" data-aid="' +
      a.id +
      '">' +
      (chips || '') +
      '<div class="m-work-notin-head"><h2 class="m-work-notin-title">Nothing Handed In</h2>' +
      (late ? '<span class="m-grade-chip m-grade-chip-late">' + MC.esc(late) + '</span>' : '') +
      '</div>' +
      '<button type="button" class="m-work-add" data-action="m-add-work" data-sid="' +
      st.id +
      '" data-aid="' +
      a.id +
      '">' +
      CAMERA_SVG +
      MC.esc('Add Work for ' + first) +
      '</button>' +
      (status ? '<div class="m-work-notin-status">' + status + '</div>' : '') +
      paperHtml(cid, a, st) +
      '</div>'
    );
  }

  /* Grade From Paper (S7-F3 follow-up): Set Logan To, on a piece scored by
     level. The rule is the desktop's, GraderWork.setToFromPaper in
     shared/grader.js; this only says whether there is anything it could set
     (a criterion or competency on the piece). Off under Missing, as the
     levels are. */
  /**
   * @param {string} cid
   * @param {FvAssessment | null | undefined} a
   */
  function paperLevels(cid, a) {
    if (!a || isPointsScored(a) || isCompletionScored(a) || isDibelsScored(a)) return 0;
    if (a.rubricId) {
      var rubric = getRubricById(cid, a.rubricId);
      return rubric ? (rubric.criteria || []).length : 0;
    }
    return scoreTagIds(a, cid).length;
  }

  /**
   * @param {string} cid
   * @param {FvAssessment} a
   * @param {FvStudent} st
   */
  // html-safe: the name goes through MC.esc; ids are ours
  function paperHtml(cid, a, st) {
    if (!paperLevels(cid, a)) return '';
    var first = displayNameFirst(st) || displayName(st);
    return (
      '<div class="m-work-paper"><div class="m-work-paper-head">Grade From Paper</div>' +
      '<button type="button" class="m-work-setto" data-action="m-work-setto-menu" aria-haspopup="dialog" data-sid="' +
      st.id +
      '" data-aid="' +
      a.id +
      '"' +
      (isScoreLocked(cid, st.id, a.id) ? ' disabled' : '') +
      '>' +
      MC.esc('Set ' + first + ' To') +
      '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>' +
      '</button></div>'
    );
  }

  /* One student's To Grade list (S7-F4): the work waiting, with Grade, then
     the pieces not in, with Add Work. On the student card and View Profile.
     '' when there is nothing, or the class takes no work. */
  /**
   * @param {string} cid
   * @param {FvStudent | null | undefined} st
   */
  // html-safe: titles and lines go through MC.esc; ids are ours; CAMERA_SVG is fixed markup
  function studentListHtml(cid, st) {
    if (!st) return '';
    // Empty unless the class takes work (studentList asks on()).
    var rows = studentList(cid, st.id);
    if (!rows.length) return '';
    return (
      '<div class="m-scard-tograde"><div class="m-scard-return-head">To Grade</div>' +
      rows
        .map(function (r) {
          var grade = r.kind === 'grade';
          return (
            '<button type="button" class="m-scard-tograde-row" data-action="' +
            (grade ? 'm-assess-grade' : 'm-add-work') +
            '" data-sid="' +
            st.id +
            '" data-aid="' +
            r.a.id +
            '"' +
            (grade ? ' data-only="student"' : ' data-then="grade"') +
            '><span class="m-scard-return-body"><span class="m-scard-return-title">' +
            MC.esc(r.a.title) +
            '</span>' +
            // Sent in blue with the camera; Missing in amber (the board "Student Card With To Grade").
            (grade
              ? '<span class="m-scard-return-sub m-scard-sent">' +
                CAMERA_SVG +
                MC.esc(sentLine(r.sub, null, cid)) +
                '</span>'
              : '<span class="m-scard-return-sub' +
                (getAssignmentStatus(cid, st.id, r.a.id) === 'NS' ? ' m-scard-missing' : '') +
                '">' +
                MC.esc(notInLine(cid, r.a, st.id)) +
                '</span>') +
            '</span><span class="m-scard-tograde-act' +
            (grade ? '' : ' m-scard-add') +
            '">' +
            (grade ? 'Grade' : CAMERA_SVG + 'Add Work') +
            '</span></button>'
          );
        })
        .join('') +
      '</div>'
    );
  }

  /* The red count on the Grade tab's button: every piece of work waiting in
     the class. Hidden at 0, and in a class that takes no work. */
  /**
   * @param {string} cid
   */
  function syncTabBadge(cid) {
    if (window.AppBadgeTeacher) AppBadgeTeacher.soon(); // and the home-screen icon's, over every class
    var tab = document.querySelector('.m-tab-item[data-tab="grade"]');
    if (!tab) return;
    MGradeQuiz.load(cid); // signed in, the class's quizzes are read for the count (grade-quiz.js)
    var n = classToGrade(cid);
    var badge = tab.querySelector('.m-tab-badge');
    if (!n) {
      if (badge) badge.remove();
      tab.removeAttribute('aria-description');
      return;
    }
    if (!badge) {
      badge = document.createElement('span');
      badge.className = 'm-tab-badge';
      badge.setAttribute('aria-hidden', 'true');
      tab.appendChild(badge);
    }
    badge.textContent = n > 99 ? '99+' : String(n);
    tab.setAttribute('aria-description', n + ' to grade');
  }

  /* The strip pinned at the top of a card once its pages have scrolled
     past: drawn first in the card, so it can stick to the card's top. */
  /**
   * @param {string} cid
   * @param {FvAssessment} a
   * @param {FvStudent} st
   * @param {PhoneGradeUnit | null | undefined} unit
   */
  // html-safe: the name goes through MC.esc; ids are ours
  function pinHtml(cid, a, st, unit) {
    var w = _cardWork(cid, a, st, unit);
    if (w.skip) return '';
    var sub = w.sub;
    var files = (sub && sub.files) || [];
    if (!files.length) return '';
    var first = displayNameFirst(st) || displayName(st);
    return (
      '<div class="m-work-pin" aria-hidden="true" data-sid="' +
      st.id +
      '" data-aid="' +
      a.id +
      '">' +
      '<button type="button" class="m-work-pin-btn" data-action="m-work-top" tabindex="-1" aria-label="' +
      MC.esc('Show ' + first + '’s photos') +
      '">' +
      files
        .slice(0, 3)
        .map(function (f, i) {
          return '<span class="m-work-pin-thumb"><img alt=""' + _picAttrs(f, i) + '></span>';
        })
        .join('') +
      '<span class="m-work-pin-name">' +
      MC.esc(unit && unit.view && unit.label ? unit.label : displayName(st)) +
      '</span>' +
      UP_SVG +
      '</button></div>'
    );
  }

  /* The pages' pictures (shared/work-thumbs.js). The strip on a card shows
     the whole page, as sharp as the page itself; the pinned strip shows the
     thumbnail, and the strip shows that same thumbnail while its page is on
     its way, so the page takes its place with no new request and no jump
     (the strip's box is a fixed height). The full-screen view (openFull)
     shows the strip's own pages again. An answer is drawn only if the same
     student's work for the same piece still has that file on that element
     (the screen may have changed meanwhile). An address already held is
     shown again with no new request, so a card drawn again keeps its
     pictures. */
  var _pics = window.WorkThumbs ? WorkThumbs.holder() : null;

  /**
   * @param {FvWorkFile | null | undefined} f
   * @param {number} i
   * @param {boolean} [page]
   */
  // html-safe: a page number and fixed attributes
  // page: the whole page (the strip), the thumbnail first if there is one; else the thumbnail (the pinned strip).
  function _picAttrs(f, i, page) {
    var thumb = !!(f && f.thumb_path);
    return (
      ' data-work-pic data-fv-page="' +
      i +
      '"' +
      (page || !thumb ? ' data-work-which="page"' : '') +
      (page && thumb ? ' data-work-first="thumb"' : '')
    );
  }

  /**
   * @param {string} cid
   * @param {Element} img
   */
  function _fileOf(cid, img) {
    var box = img.closest('.m-work, .m-work-pin, [data-work-box]');
    var sub =
      box &&
      work(
        cid,
        /** @type {string} */ (box.getAttribute('data-sid')),
        /** @type {string} */ (box.getAttribute('data-aid')),
      );
    return (sub && (sub.files || [])[Number(img.getAttribute('data-fv-page'))]) || null;
  }

  /* Pictures in `root`. On the grading screen's cards, only the card on
     screen and the one each side, so a swipe lands on a sharp card: the
     rest when the cards stop on them (wire). */
  /**
   * @param {Element | null | undefined} root
   * @param {string} cid
   */
  function hydrate(root, cid) {
    if (!root || !_pics || !on(cid)) return;
    const lookup = /** @param {Element} img */ img => _fileOf(cid, img);
    if (root.classList && root.classList.contains('m-swiper')) {
      var w = root.clientWidth;
      var idx = w ? Math.round(root.scrollLeft / w) : 0;
      var cards = root.children;
      for (var i = Math.max(0, idx - 1); i <= idx + 1 && i < cards.length; i++) _pics.fill(cards[i], cid, lookup);
    } else _pics.fill(root, cid, lookup);
    _pics.sweep();
    if (window.MarkupPaint) MarkupPaint.all(root, cid, lookup); // and the marks over each page (shared/markup-paint.js)
  }

  // Let go of every address no picture on the page shows.
  function _letGo() {
    if (_pics) _pics.sweep();
  }

  /* While a card scrolls, the work's strip stays pinned at its top once the
     pages have gone past, and the page dots follow the pages. */
  /**
   * @param {HTMLElement | null | undefined} swiper
   * @param {string} cid
   */
  function wire(swiper, cid) {
    if (!swiper || !on(cid)) return;
    hydrate(swiper, cid);
    /** @type {number | null} */ var settle = null;
    swiper.addEventListener(
      'scroll',
      function (/** @type {Event} */ e) {
        var t = /** @type {HTMLElement} */ (e.target);
        // The cards stopped moving: fill the one on screen and its neighbours.
        if (t === swiper) {
          clearTimeout(/** @type {number} */ (settle));
          settle = setTimeout(function () {
            hydrate(swiper, cid);
          }, 100);
          return;
        }
        if (t && t.classList && t.classList.contains('m-work-scroller')) return _syncDots(t);
        if (!t || !t.classList || !t.classList.contains('m-swiper-card')) return;
        var pages = t.querySelector('.m-work-pages');
        var pin = t.querySelector('.m-work-pin');
        if (!pages || !pin) return;
        var past = pages.getBoundingClientRect().bottom < t.getBoundingClientRect().top + 8;
        if (pin.classList.contains('is-on') === past) return;
        pin.classList.toggle('is-on', past);
        pin.setAttribute('aria-hidden', past ? 'false' : 'true');
        var btn = pin.querySelector('button');
        if (btn) btn.tabIndex = past ? 0 : -1;
      },
      { capture: true, passive: true },
    );
  }

  // The page count and Mark Up follow the page in view.
  /**
   * @param {HTMLElement} scroller
   */
  function _syncDots(scroller) {
    var box = scroller.closest('.m-work');
    var count = box && box.querySelector('.m-work-count');
    if (!box || !scroller.clientWidth) return;
    var i = Math.round(scroller.scrollLeft / scroller.clientWidth);
    if (count) count.textContent = i + 1 + ' of ' + scroller.children.length;
    var mark = box.querySelector('.m-work-markup');
    if (mark) mark.setAttribute('data-page', String(i));
  }

  // The pinned strip's tap: back to the top of the card, to the pages.
  /**
   * @param {Element | null | undefined} btn
   */
  function toTop(btn) {
    var card = btn && btn.closest('.m-swiper-card');
    if (card) card.scrollTo({ top: 0, behavior: 'smooth' });
  }

  // Full Screen: the pages large, with the marks to score as you read (grade-reader.js).
  /**
   * @param {string} cid
   * @param {Element | null | undefined} el
   */
  function openFull(cid, el) {
    var box = el && el.closest('.m-work');
    if (!box || !window.MGradeReader) return;
    MGradeReader.open(
      cid,
      /** @type {string} */ (box.getAttribute('data-sid')),
      /** @type {string} */ (box.getAttribute('data-aid')),
    );
  }

  return {
    on: on,
    takes: takes,
    submission: submission,
    work: work,
    hasWork: hasWork,
    isToGrade: isToGrade,
    toGrade: toGrade,
    toGradeCount: toGradeCount,
    notIn: notIn,
    classToGrade: classToGrade,
    studentList: studentList,
    photosText: photosText,
    sentLine: sentLine,
    notInLine: notInLine,
    lateChip: lateChip,
    canUnsubmit: canUnsubmit,
    daysLate: daysLate,
    paperLevels: paperLevels,
    studentListHtml: studentListHtml,
    syncTabBadge: syncTabBadge,
    releaseUnused: _letGo,
    cardHtml: cardHtml,
    notInCard: notInCard,
    pinHtml: pinHtml,
    hydrate: hydrate,
    wire: wire,
    toTop: toTop,
    openFull: openFull,
    askUnsubmit: askUnsubmit,
  };
})();

window.MGradePhotos = MGradePhotos; // bridge until the classic files that read it import it
