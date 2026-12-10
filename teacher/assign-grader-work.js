// @ts-check
/* assign-grader-work.js — The student's work in the grader. Moved from teacher/page-assignments.js
   on 2026-11-26 with scripts/split/cut.mjs, as text, unchanged. PageAssignments hands
   over what this file uses through configure(). It loads before page-assignments.js. */
/** @type {any} */ (window).AssignGraderWork = (function () {
  'use strict';

  /* Handed over by PageAssignments (configure). */
  var /** @type {GraderWorkHandover['_formWorkDemo']} */ _formWorkDemo,
    /** @type {GraderWorkHandover['_graderGroupView']} */ _graderGroupView,
    /** @type {GraderWorkHandover['_graderPanelHtml']} */ _graderPanelHtml,
    /** @type {GraderWorkHandover['_graderToTop']} */ _graderToTop,
    /** @type {GraderWorkHandover['_graderUnits']} */ _graderUnits,
    /** @type {GraderWorkHandover['_rowFillOptionsHtml']} */ _rowFillOptionsHtml,
    /** @type {GraderWorkHandover['_setEveryonePlan']} */ _setEveryonePlan,
    /** @type {GraderWorkHandover['_showFillUndo']} */ _showFillUndo,
    /** @type {GraderWorkHandover['_unitIds']} */ _unitIds,
    /** @type {GraderWorkHandover['pageState']} */ pageState,
    /** @type {GraderWorkHandover['render']} */ render,
    /** @type {GraderWorkHandover['_graderRevisionOf']} */ _graderRevisionOf,
    /** @type {GraderWorkHandover['_revisionFirstDay']} */ _revisionFirstDay,
    /** @type {GraderWorkHandover['_revisionFirstSub']} */ _revisionFirstSub,
    /** @type {GraderWorkHandover['_revisionIn']} */ _revisionIn,
    /** @type {GraderWorkHandover['_revisionWhen']} */ _revisionWhen;
  /** @param {GraderWorkHandover} h */
  function configure(h) {
    if ('_formWorkDemo' in h) _formWorkDemo = h._formWorkDemo;
    if ('_graderGroupView' in h) _graderGroupView = h._graderGroupView;
    if ('_graderPanelHtml' in h) _graderPanelHtml = h._graderPanelHtml;
    if ('_graderToTop' in h) _graderToTop = h._graderToTop;
    if ('_graderUnits' in h) _graderUnits = h._graderUnits;
    if ('_rowFillOptionsHtml' in h) _rowFillOptionsHtml = h._rowFillOptionsHtml;
    if ('_setEveryonePlan' in h) _setEveryonePlan = h._setEveryonePlan;
    if ('_showFillUndo' in h) _showFillUndo = h._showFillUndo;
    if ('_unitIds' in h) _unitIds = h._unitIds;
    if ('pageState' in h) pageState = h.pageState;
    if ('render' in h) render = h.render;
    if ('_graderRevisionOf' in h) _graderRevisionOf = h._graderRevisionOf;
    if ('_revisionFirstDay' in h) _revisionFirstDay = h._revisionFirstDay;
    if ('_revisionFirstSub' in h) _revisionFirstSub = h._revisionFirstSub;
    if ('_revisionIn' in h) _revisionIn = h._revisionIn;
    if ('_revisionWhen' in h) _revisionWhen = h._revisionWhen;
  }

  /* ── The student's work in the dialog (S6-F1 to F3) ────────
     In a class whose student page (the build switch) and Send Work are on,
     on a piece whose Students Send is not Nothing (Grader.workOn), the
     dialog grows a work pane beside the rubric column
     (teacher/grader-top.js lays it out):
     - on the top bar, chips for what came in ("Handed In Oct 30", Late when
       it was late), and "Same photo as Mia K." when a page is byte for byte
       another student's;
     - every page the student sent, under a floating tool bar (the fits, the
       zoom, Rotate and Mark Up, teacher/grader-view.js); the student's note
       and links under the pages; Unsubmit in ⋯;
     - with nothing in: Add Work (Choose Files, shrunk as a student's are,
       shared/photo-shrink.js) and Grade From Paper's Set Logan To.
     The handle on the divider narrows the rubric to a column with short
     level names (EMG, DEV, PRF, EXT), as Focus on Work did.
     Every answer from the photo store, a file shrink or a confirm checks
     that the dialog still shows the same piece and student before it draws. */

  // html-safe: the parts' fixed markup
  function _graderWorkShellHtml() {
    return GraderTop.shellHtml(true, _graderPanelHtml());
  }

  // The shell changed under a drawn dialog: what it remembers drawing is gone.
  function _graderForgetDrawn() {
    [
      'statusHtml',
      'markHtml',
      'membersHtml',
      'lineHtml',
      'returnHtml',
      'showHtml',
      'moreHtml',
      'workHtml',
      'workLineHtml',
      'workToolsHtml',
      'reflectHtml',
      'revisionHtml',
    ].forEach(function (k) {
      pageState._grader[k] = null;
    });
    _graderReleasePage(pageState._grader);
  }

  // A photo's address holds its bytes until it is let go (openStudentWorkPage).
  /** @param {GraderState | null} g */
  function _graderReleasePage(g) {
    if (!g || !g.work) return;
    var pics = g.work.pics || {};
    g.work.pics = {};
    Object.keys(pics).forEach(function (key) {
      if (pics[key].release) pics[key].release();
    });
  }

  /** @param {string} cid @param {string | null | undefined} sid @returns {FvStudent | null} */
  function _workStudent(cid, sid) {
    return (
      /** @type {FvStudent[]} */ (getStudents(cid)).find(function (x) {
        return x.id === sid;
      }) || null
    );
  }

  // "Oct 30, 8:41 pm"
  /** @param {string | null | undefined} ts @returns {string} */
  function _workWhen(ts) {
    if (!ts) return '';
    var d = new Date(ts);
    if (isNaN(d.getTime())) return '';
    var day = formatShortDate(String(ts).slice(0, 10));
    var time = d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }).toLowerCase();
    return day + ', ' + time;
  }

  /** @param {number} n */
  function _workPhotos(n) {
    return n + (n === 1 ? ' photo' : ' photos');
  }
  // "2 photos", "1 link", "2 photos · 1 link": a submission's pages and the links added to it (Demo Mode).
  /** @param {GraderWorkSub | null | undefined} sub */
  function _workPhotosAndLinks(sub) {
    // "Writing · 2 photos", "3 photos · 1 link" (shared/writing-work.js).
    return WritingWork.words(sub, _workPhotos(((sub && sub.files) || []).length), ((sub && sub.links) || []).length);
  }

  /* The work the grader shows for `sid` (S12-F2): on a One per Group
     piece the group's, whoever sent it (getGroupWorkFiles), as one
     submission-like answer { group: true, sender, sent_at, note, noteBy,
     files, own }; otherwise the student's own submission, as before. */
  /** @param {string} cid @param {string} sid @param {string} aid @returns {GraderWorkSub | null} */
  function _workSubOf(cid, sid, aid) {
    var own = getStudentSubmission(cid, sid, aid);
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
      sender: first.enrollment_id,
      sent_by: first.sent_by,
      sent_at: first.sent_at,
      created_at: first.created_at,
      on_paper: subs.every(function (x) {
        return x.on_paper;
      }),
      note: noted ? noted.note : null,
      noteBy: noted ? noted.enrollment_id : null,
      files: getGroupWorkFiles(cid, sid, aid),
      own: own,
    };
  }

  /* The line under the name: what came in, or that nothing has. */
  /** @param {string} cid @param {FvAssessment} a @param {string} sid @param {GraderWorkSub | null} sub @returns {string} */
  function _workLineText(cid, a, sid, sub) {
    if (!sub && window.GraderAudio && GraderAudio.has(cid, a, sid)) return GraderAudio.line(cid, a, sid);
    if (sub && sub.group && !sub.on_paper) {
      // "Sent by Priya S. for the group, Nov 3 · 4 photos"
      var by = sub.sent_by === 'teacher' ? null : _workStudent(cid, sub.sender);
      var day =
        sub.sent_at || sub.created_at ? formatShortDate(String(sub.sent_at || sub.created_at).slice(0, 10)) : '';
      return (
        (by ? 'Sent by ' + _workShortName(by) + ' for the group' : 'Added by you for the group') +
        (day ? ', ' + day : '') +
        ' · ' +
        _workPhotos((sub.files || []).length)
      );
    }
    if (sub) {
      // A revision in (S11-F3): "Revised Nov 9, 7:12 pm · 1 new page".
      var rv = _graderRevisionOf(cid, a, sid);
      if (_revisionIn(rv) && rv.revision_submission_id === sub.id) {
        var n = (sub.files || []).length;
        var at = _revisionWhen(rv.revision_sent_at);
        return 'Revised' + (at ? ' ' + at : '') + ' · ' + n + (n === 1 ? ' new page' : ' new pages');
      }
      if (sub.on_paper) return 'Handed in on paper';
      var when = _workWhen(sub.sent_at || sub.created_at);
      var verb = sub.sent_by === 'teacher' ? 'Added by you' : 'Submitted';
      return verb + (when ? ' ' + when : '') + ' · ' + _workPhotosAndLinks(sub);
    }
    var status = getAssignmentStatus(cid, sid, a.id);
    if (status === 'EXC') return 'Excused';
    var head = status === 'NS' ? 'Missing' : 'Not In';
    var due = a.dueDate || a.due_date || null;
    if (!due) return head;
    var days = Math.round((Date.parse(courseToday(cid)) - Date.parse(String(due).slice(0, 10))) / 86400000);
    if (days > 0) return head + ' · ' + days + (days === 1 ? ' day late' : ' days late');
    return head + ' · Due ' + formatShortDate(String(due).slice(0, 10));
  }

  // "Mia K."
  /** @param {FvStudent | null | undefined} st @returns {string} */
  function _workShortName(st) {
    if (!st) return '';
    var last = String(st.lastName || '').trim();
    return displayNameFirst(st) + (last ? ' ' + last.charAt(0) + '.' : '');
  }

  /* The top bar's chip for what came in ("Handed In Jun 12", "Not In"),
     and a second for lateness: Late (the status, or sent after the due
     day) or "7 Days Late" while nothing is in. */
  /** @param {string} cid @param {FvAssessment} a @param {string} sid @param {GraderWorkSub | null} sub @returns {GraderWorkChip} */
  function _workChip(cid, a, sid, sub) {
    if (!sub && window.GraderAudio && GraderAudio.has(cid, a, sid)) return GraderAudio.chip(cid, a, sid);
    var due = String(a.dueDate || a.due_date || '').slice(0, 10);
    var status = getAssignmentStatus(cid, sid, a.id);
    if (!sub) {
      if (status === 'EXC') return { text: 'Excused' };
      var days = due ? Math.round((Date.parse(courseToday(cid)) - Date.parse(due)) / 86400000) : 0;
      var late = days > 0 ? days + (days === 1 ? ' Day Late' : ' Days Late') : '';
      return { text: status === 'NS' ? 'Missing' : 'Not In', late: late };
    }
    // The day it came in where the class is (as GraderWork counts it), not the UTC day.
    var ts = sub.sent_at || sub.created_at;
    var at = !ts ? '' : typeof courseDayOf === 'function' ? courseDayOf(cid, ts) : String(ts).slice(0, 10);
    var day = at ? ' ' + formatShortDate(at) : '';
    var lateIn = status === 'LATE' || (!!due && !!at && at > due) ? 'Late' : '';
    var rv = sub.group ? null : _graderRevisionOf(cid, a, sid);
    if (_revisionIn(rv) && rv.revision_submission_id === sub.id)
      return { text: 'Revised' + (rv.revision_sent_at ? ' ' + formatShortDate(rv.revision_sent_at) : '') };
    if (sub.on_paper) return { text: 'Handed In on Paper', late: lateIn };
    if (sub.sent_by === 'teacher') return { text: 'Added by You' + day, late: lateIn };
    if (sub.group) return { text: 'Sent by ' + _workShortName(_workStudent(cid, sub.sender)) + day, late: lateIn };
    return { text: 'Handed In' + day, late: lateIn };
  }

  /* The chips: what came in (its whole line on hover), Late, and Same
     photo as. Redrawn only when they change. */
  /** @param {string} cid @param {FvAssessment} a @param {string} sid @returns {string} */
  // html-safe: names and words go through esc; ids are ours
  function _workLineHtml(cid, a, sid) {
    var sub = GraderGroupRows.ownSub(cid, sid, a.id, _workSubOf(cid, sid, a.id));
    var chip = GraderGroupRows.ownChip(cid, a, sid, sub, _workChip(cid, a, sid, sub));
    var html =
      GraderTools.chipHtml(chip.text, _workLineText(cid, a, sid, sub)) +
      (chip.late ? '<span class="grader-chip is-late">' + esc(chip.late) + '</span>' : '');
    /** @type {string[]} */ (GraderWork.samePhotoAs(cid, a.id, sid, pageState._grader.studentIds)).forEach(
      function (other) {
        var st = _workStudent(cid, other);
        if (!st) return;
        html +=
          '<button type="button" class="grader-chip grader-work-same" data-grader="work-open" data-sid="' +
          other +
          '" title="' +
          esc('A page of this work is the same photo, byte for byte, as one of ' + displayNameWithLast(st) + '’s.') +
          '">' +
          esc('Same Photo as ' + _workShortName(st)) +
          '</button>';
      },
    );
    return html;
  }

  /** @param {HTMLElement} dialog @param {string} cid @param {FvAssessment} a @param {string} sid */
  function _refreshGraderWorkLine(dialog, cid, a, sid) {
    var line = dialog.querySelector('.grader-work-line');
    if (!line) return;
    var html = _workLineHtml(cid, a, sid);
    if (pageState._grader.workLineHtml === html) return;
    pageState._grader.workLineHtml = html;
    // html-safe: built by _workLineHtml
    line.innerHTML = html;
  }

  /* The work the pane shows: _workSubOf's, or, while a revision is in and
     First is chosen (S11-F3), the first version. */
  /** @param {string} cid @param {string} sid @param {string} aid @returns {GraderWorkSub | null} */
  function _workPaneSubOf(cid, sid, aid) {
    var sub = GraderGroupRows.ownSub(cid, sid, aid, _workSubOf(cid, sid, aid));
    var w = pageState._grader && pageState._grader.work;
    if (!w || w.version !== 'first' || !sub || sub.group) return sub;
    var a = _assessmentById(cid, aid);
    var r = _graderRevisionOf(cid, a, sid);
    if (!_revisionIn(r) || r.revision_submission_id !== sub.id) return sub;
    return _revisionFirstSub(cid, a, sid, r) || sub;
  }

  /* New and First, while a revision is in (S11-F3): which version's pages
     the pane shows. '' otherwise. */
  /** @param {string} cid @param {FvAssessment} a @param {string} sid @returns {string} */
  // html-safe: dates from formatShortDate through esc; labels are fixed words
  function _workVersionsHtml(cid, a, sid) {
    var r = _graderRevisionOf(cid, a, sid);
    var sub = _workSubOf(cid, sid, a.id);
    if (!_revisionIn(r) || !sub || r.revision_submission_id !== sub.id) return '';
    var firstSub = _revisionFirstSub(cid, a, sid, r);
    if (!firstSub || firstSub.id === sub.id) return '';
    var first = pageState._grader.work.version === 'first';
    var newDay = r.revision_sent_at ? formatShortDate(r.revision_sent_at) : '';
    var firstDay = _revisionFirstDay(cid, a, sid, r);
    return (
      '<div class="seg seg-sm grader-work-versions" role="group" aria-label="Version">' +
      '<button type="button" class="seg-btn"' +
      segAttr(!first) +
      ' data-grader="work-version" data-version="new">' +
      esc('New' + (newDay ? ' · ' + newDay : '')) +
      '</button><button type="button" class="seg-btn"' +
      segAttr(first) +
      ' data-grader="work-version" data-version="first">' +
      esc('First' + (firstDay ? ' · ' + firstDay : '')) +
      '</button></div>'
    );
  }

  // Mark Up is kept for the student to read: only where the student page's rows are kept.
  /** @param {string} cid */
  function _markUpHere(cid) {
    return _formWorkDemo() || (typeof studentWorkLive === 'function' && studentWorkLive(cid));
  }

  /* The pane for `st`: their pages, or Add Work when nothing is in. Each
     page is a sheet with its surface (S9-T1): the picture and whatever is
     drawn over it (Mark Up), turned together inside it. Its size, turn and
     fit are GraderView's, set on the elements, so a zoom moves nothing in
     the markup and the pages glide. */
  /** @param {string} cid @param {FvAssessment} a @param {FvStudent} st @param {GraderWorkFor | null | undefined} view @param {GraderWorkSub | null} sub @param {string} versions @returns {string} */
  // html-safe: names and the note go through esc; ids are ours; labels are fixed words
  function _workPaneHtml(cid, a, st, view, sub, versions) {
    var w = pageState._grader.work;
    // The first version is for looking at: Mark Up and Unsubmit are the new one's.
    var onFirst = !!versions && w.version === 'first';
    var first = view ? view.label : displayNameFirst(st);
    var files = (sub && sub.files) || [];
    // Unsubmit puts one student's own piece back to not handed in (in ⋯); a group's is not offered here.
    w.canUnsubmit = !!sub && !sub.group && !onFirst;
    if (window.GraderAudio && GraderAudio.has(cid, a, st.id)) return GraderAudio.graPaneHtml(cid, a, st);
    if (!sub) return _addWorkHtml(cid, a, st, first, !!(view && view.noPaper));
    var links = GraderTools.linksHtml(sub);
    if (!files.length && !links && !WritingWork.has(sub))
      return KeptFile.paneOr(cid, sub, 'Handed in on paper. Grade it from the paper.'); // or a kept .doc or Pages file
    var html =
      !files.length && !WritingWork.has(sub)
        ? ''
        : // Every page the student sent at once (Colin, Nov 13: "I shouldn't have to switch pages"), writing first.
          '<div class="grader-work-pages">' +
          WritingWork.sheetHtml(sub) +
          files
            .map(function (file, at) {
              return GraderTools.sheetHtml(a, file, at, files.length);
            })
            .join('') +
          '</div>';
    // Links the teacher attached from the row's + (Demo Mode), under the pages.
    html += links;
    // A revision's note is on its Revision card (S11-F3).
    if (sub.note && !(versions && !onFirst)) {
      var noteBy = sub.group ? _workStudent(cid, sub.noteBy) : null;
      html +=
        '<div class="grader-work-note"><h3 class="grader-work-note-title">' +
        esc(
          sub.group
            ? (noteBy ? displayNameFirst(noteBy) : 'The group') + '’s Note, Sent for the Group'
            : first + '’s Note, Sent With the Work',
        ) +
        '</h3><p>' +
        esc(sub.note) +
        '</p></div>';
    }
    return html;
  }

  /* Nothing in: Add Work, and Grade From Paper's Set Logan To. */
  /** @param {string} cid @param {FvAssessment} a @param {FvStudent} st @param {string} first @param {boolean} noPaper @returns {string} */
  // html-safe: the name goes through esc; labels are fixed words; levels are numbers
  function _addWorkHtml(cid, a, st, first, noPaper) {
    var w = pageState._grader.work;
    var levels = !noPaper && !isPointsScored(a) && !isCompletionScored(a) && _setEveryonePlan(cid, a.id).perStudent > 0;
    var open = w.setTo === st.id;
    return (
      '<div class="grader-addwork">' +
      '<h3 class="grader-addwork-title">' +
      esc('Add Work for ' + first) +
      '</h3>' +
      '<p class="grader-addwork-hint">Photos or PDFs. Photos are made smaller before they upload.</p>' +
      '<label class="grader-addwork-choose' +
      (w.busy ? ' is-busy' : '') +
      '"><input type="file" class="grader-work-files" multiple accept="image/*,.heic,.heif,application/pdf,.docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document"' +
      (w.busy ? ' disabled' : '') +
      '>' +
      (w.busy ? 'Adding…' : 'Choose Files') +
      '</label>' +
      '<p class="grader-addwork-msg" role="status">' +
      esc(w.msg || '') +
      '</p>' +
      (levels
        ? '<h3 class="grader-addwork-title">Grade From Paper</h3>' +
          '<div class="grader-setto"><button type="button" class="grader-setto-btn" data-grader="work-setto-menu" aria-haspopup="menu" aria-expanded="' +
          open +
          '">' +
          esc('Set ' + first + ' To') +
          '</button>' +
          '<div class="grader-setto-menu" role="menu"' +
          (open ? '' : ' hidden') +
          '>' +
          // The same options as a grid row's fill: a dot and the level's name.
          _rowFillOptionsHtml(cid, 'graderSetTo', a.id, st.id) +
          '</div></div>'
        : '') +
      '</div>'
    );
  }

  /* The floating tool bar, drawn only when it changes (it hides with no
     pages to show). */
  /** @param {HTMLElement} dialog @param {string} cid @param {GraderWorkSub | null} sub @param {string} versions @param {boolean} recording @param {FvAssessment} a @param {FvStudent} st @returns {boolean} */
  function _drawWorkTools(dialog, cid, sub, versions, recording, a, st) {
    var tools = /** @type {HTMLElement | null} */ (dialog.querySelector('.grader-work-bar'));
    var w = pageState._grader.work;
    var onFirst = !!versions && w.version === 'first';
    var n = ((sub && sub.files) || []).length;
    var markUp = !recording && !!(window.MarkUp && n && !onFirst && _markUpHere(cid));
    var html = recording
      ? GraderAudio.graToolsHtml(cid, a, st.id)
      : GraderView.toolsHtml(w, WritingWork.pages(sub, w), versions, markUp, markUp && MarkUp.isOpen());
    if (!tools || pageState._grader.workToolsHtml === html) return markUp;
    pageState._grader.workToolsHtml = html;
    // html-safe: built by GraderView.toolsHtml
    tools.innerHTML = html;
    tools.hidden = !html;
    return markUp;
  }

  /* The pane, drawn only when it changes; every page's picture is fetched
     once, and let go when its page is no longer shown. Where the pages had
     been scrolled to is kept when the pane is drawn again for the same
     student; another student opens at the top. */
  /** @param {HTMLElement} dialog @param {string} cid @param {FvAssessment} a @param {FvStudent} st @param {GraderWorkFor | null | undefined} view */
  function _drawGraderWork(dialog, cid, a, st, view) {
    var pane = /** @type {HTMLElement | null} */ (dialog.querySelector('.grader-work-scroll'));
    if (!pane) return;
    var g = pageState._grader;
    // The submission and its versions, read once for the whole draw.
    var sub = _workPaneSubOf(cid, st.id, a.id);
    var versions = view ? '' : _workVersionsHtml(cid, a, st.id);
    var rec = !!window.GraderAudio && GraderAudio.has(cid, a, st.id);
    var markUp = _drawWorkTools(dialog, cid, sub, versions, rec, a, st);
    var html = _workPaneHtml(cid, a, st, view, sub, versions);
    var same = pane.dataset.sid === st.id;
    // Another student's work opens at its home: the top, centred (GraderView.putPane).
    var at = same ? { top: pane.scrollTop, left: pane.scrollLeft } : null;
    if (g.workHtml !== html) {
      g.workHtml = html;
      // html-safe: built by _workPaneHtml
      pane.innerHTML = html;
    }
    pane.dataset.sid = st.id;
    GraderView.bind(dialog, g);
    GraderFoot.syncHandle(dialog, g.work);
    GraderView.layout(dialog, g.work);
    GraderView.putPane(pane, at);
    MarkUp.sync(dialog, markUp ? { cid: cid, aid: a.id, sid: st.id, version: g.work.version || 'new' } : null);
    _fetchPages(pane, cid, a, st, sub);
  }

  /** @param {HTMLElement} pane @param {string} cid @param {FvAssessment} a @param {FvStudent} st @param {GraderWorkSub | null} sub */
  function _fetchPages(pane, cid, a, st, sub) {
    if (window.GraderAudio && GraderAudio.mount(pane, cid, a, st)) return;
    var files = (sub && sub.files) || [];
    var surfaces = pane.querySelectorAll('.grader-work-surface');
    WritingWork.fill(pane, cid, sub);
    if (!surfaces.length || !files.length) return _graderReleasePage(pageState._grader);
    var w = pageState._grader.work;
    if (!w.pics) w.pics = {};
    var g = pageState._grader;
    /** @type {Record<string, boolean>} */ var keep = {};
    Array.prototype.forEach.call(surfaces, function (/** @type {HTMLElement} */ surface) {
      var file = files.find(function (f) {
        return f && String(f.id) === surface.dataset.fileId;
      });
      var img = surface.querySelector('.grader-work-img');
      if (!file || !img) return;
      MarkUp.drawSurface(surface, cid, file.id);
      var key = [cid, a.id, st.id, file.id, file.path].join('|');
      keep[key] = true;
      var pic = w.pics[key];
      if (pic) {
        // The pane was drawn again: a picture already fetched goes back in.
        if (pic.url) GraderView.showPage(surface, img, pic.url, pic.loaded, pic);
        return;
      }
      pic = w.pics[key] = { url: null, release: null };
      openStudentWorkPage(cid, file, 'page').then(function (res) {
        // The dialog moved on (another student, version or piece, or closed).
        if (pageState._grader !== g || g.work.pics[key] !== pic) {
          if (res) res.release();
          return;
        }
        if (!res) return;
        pic.url = res.url;
        pic.release = res.release;
        Array.prototype.forEach.call(
          g.overlay.querySelectorAll('.grader-work-surface'),
          function (/** @type {HTMLElement} */ el) {
            var shown =
              el.dataset.fileId === String(/** @type {GraderWorkFile} */ (file).id) &&
              el.querySelector('.grader-work-img');
            if (shown) GraderView.showPage(el, shown, res.url, false, pic);
          },
        );
      });
    });
    // Pictures of pages no longer shown are let go.
    Object.keys(w.pics).forEach(function (key) {
      if (keep[key]) return;
      if (w.pics[key].release) w.pics[key].release();
      delete w.pics[key];
    });
  }

  /* The page on screen in the work pane, for a layer drawn over it (S9-T1,
     Mark Up): { el, img, cid, aid, sid, fileId, page, turn }, or null when
     no page shows. `el` is the surface: the picture fills it, it turns and
     fits with the picture, and a child placed over it with position:
     absolute and inset: 0 lies exactly on the page. */
  /** @returns {GraderSurface | null} */
  function workSurface() {
    if (!pageState._grader || !pageState._grader.workShell) return null;
    // The page last acted on (Rotate or Mark Up on its bar), else the first.
    var el = /** @type {HTMLElement | null} */ (
      pageState._grader.overlay.querySelector(
        '.grader-work-surface[data-page="' + (pageState._grader.work.page + 1) + '"]',
      ) || pageState._grader.overlay.querySelector('.grader-work-surface')
    );
    if (!el) return null;
    var a = _assessmentById(pageState.activeCourse, pageState._grader.aid);
    var sub = /** @type {GraderWorkSub | null} */ (
      a && _workPaneSubOf(pageState.activeCourse, GraderGroupRows.workSid(pageState), a.id)
    );
    var file =
      sub &&
      (sub.files || []).find(function (f) {
        return f && String(f.id) === /** @type {HTMLElement} */ (el).dataset.fileId;
      });
    if (!file) return null;
    return {
      el: el,
      img: el.querySelector('.grader-work-img'),
      cid: pageState.activeCourse,
      aid: a.id,
      sid: GraderGroupRows.workSid(pageState),
      fileId: file.id,
      page: parseInt(/** @type {string} */ (el.dataset.page), 10),
      turn: pageState._grader.work.turns[file.id] || 0,
    };
  }

  // EMG, DEV, PRF and EXT on the level buttons (GraderFoot.shortLevels).
  /** @param {HTMLElement} dialog */
  function _graderShortLevels(dialog) {
    GraderFoot.shortLevels(dialog);
  }

  /** @param {string} what @param {HTMLElement} btn */
  function _graderWorkAction(what, btn) {
    if (!pageState._grader) return;
    var cid = pageState.activeCourse;
    var a = _assessmentById(cid, pageState._grader.aid);
    var sid = GraderGroupRows.workSid(pageState);
    if (!a || !sid) return;
    var w = pageState._grader.work;
    var dialog = /** @type {HTMLElement} */ (pageState._grader.overlay.querySelector('.grader-dialog'));
    /** @type {any} */ var again = null;
    if (what === 'work-fit' || what === 'work-zoom') {
      if (what === 'work-fit') GraderView.chooseFit(w, btn.dataset.fit);
      else GraderView.chooseZoom(w, btn);
      again = btn.dataset.step ? '[data-grader="work-zoom"][data-step="' + btn.dataset.step + '"]' : null;
      if (what === 'work-fit') again = '[data-grader="work-fit"][data-fit="' + w.fit + '"]';
      return _graderViewChanged(dialog, again || '.grader-zoom-btn');
    } else if (what === 'work-version') {
      // New or First (S11-F3): the chosen version opens on its first page.
      var version = btn.dataset.version === 'first' ? 'first' : null;
      if (w.version !== version) w.page = 0;
      w.version = version;
      again = '[data-grader="work-version"][data-version="' + (version || 'new') + '"]';
    } else if (what === 'work-rotate') {
      return _graderTurn(dialog, cid, a, sid, btn);
    } else if (what === 'work-focus') {
      // The handle: the rubric narrows (or widens) and the pages fill the width it gives, gliding.
      GraderView.chooseNarrow(w, !w.focus);
      if (w.focus) w.fit = 'width';
      GraderView.glide(dialog, 'rubric-glide');
      again = '[data-grader="work-focus"]';
    } else if (what === 'work-open') {
      if (!btn.dataset.sid || pageState._grader.studentIds.indexOf(btn.dataset.sid) < 0) return;
      pageState._grader.menuSid = null;
      pageState.focusStudentId = btn.dataset.sid;
      _graderToTop();
    } else if (what === 'work-setto-menu') {
      w.setTo = w.setTo === sid ? null : sid;
      again = '[data-grader="work-setto-menu"]';
    } else if (what === 'work-setto') {
      w.setTo = null;
      _graderSetTo(
        cid,
        a,
        sid,
        parseInt(/** @type {string} */ (btn.dataset.score), 10),
        btn.textContent.replace(/^\s*\d\s*/, '').trim(),
      );
    } else if (what === 'work-unsubmit') {
      return _graderAskUnsubmit(cid, a, sid, btn);
    } else if (what === 'work-markup') {
      return MarkUp.toggle();
    } else return;
    render();
    var to = again && pageState._grader && pageState._grader.overlay.querySelector(again);
    if (to && !to.disabled) to.focus({ preventScroll: true });
  }

  /* Rotate, the view only: a page's own (Side by Side) turns it, the bar's the page at the pane's centre. */
  /** @param {HTMLElement} dialog @param {string} cid @param {FvAssessment} a @param {string} sid @param {HTMLElement} btn */
  function _graderTurn(dialog, cid, a, sid, btn) {
    var w = pageState._grader.work;
    w.page = btn.dataset.at ? parseInt(btn.dataset.at, 10) : GraderView.pageAtCentre(dialog);
    var sub = _workPaneSubOf(cid, sid, a.id);
    var file = sub && (sub.files || [])[w.page];
    if (file) w.turns[file.id] = ((w.turns[file.id] || 0) + 90) % 360;
    var again = btn.dataset.at ? '.grader-work-turn[data-at="' + w.page + '"]' : '.grader-work-rotate';
    _graderViewChanged(dialog, again);
  }

  /* A fit, zoom or turn: the pages are resized where they are, gliding,
     with the point at the pane's centre held; then the bar is drawn again. */
  /** @param {HTMLElement} dialog @param {string} again */
  function _graderViewChanged(dialog, again) {
    GraderView.layout(dialog, pageState._grader.work, { glide: true });
    render();
    var to = /** @type {HTMLButtonElement | null} */ (
      pageState._grader && pageState._grader.overlay.querySelector(again)
    );
    if (to && !to.disabled) to.focus({ preventScroll: true });
  }

  // A page clicked in Side by Side: every page full width, this one at the top. Not kept as the choice.
  /** @param {HTMLElement} tile */
  function _graderWorkEnlarge(tile) {
    var surface = /** @type {HTMLElement | null} */ (tile.querySelector('.grader-work-surface'));
    var at = surface ? parseInt(/** @type {string} */ (surface.dataset.page), 10) - 1 : 0;
    pageState._grader.work.fit = 'width';
    pageState._grader.work.zoom = 100;
    pageState._grader.work.page = Math.max(0, at);
    render();
    // Read only when `sheet` is set, which needs the pane.
    var scroll = /** @type {HTMLElement} */ (
      pageState._grader && pageState._grader.overlay.querySelector('.grader-work-scroll')
    );
    var sheet = scroll && scroll.querySelectorAll('.grader-work-sheet:not(.is-writing)')[pageState._grader.work.page];
    if (sheet)
      scroll.scrollTop = sheet.getBoundingClientRect().top - scroll.getBoundingClientRect().top + scroll.scrollTop - 64;
  }

  /* A new student opens on their first page. */
  function _graderWorkStudentChanged() {
    var w = pageState._grader && pageState._grader.work;
    if (!w || w.sid === GraderGroupRows.workSid(pageState)) return;
    w.sid = GraderGroupRows.workSid(pageState);
    w.page = 0;
    w.msg = '';
    w.setTo = null;
    w.version = null;
    pageState._grader.revisionMsg = null;
  }

  /* Grade From Paper: Set Logan To (GraderWork.setToFromPaper, which the
     phone's not-in card can call too). Undo puts the levels back. */
  /** @param {string} cid @param {FvAssessment} a @param {string} sid @param {number} level @param {string} label */
  function _graderSetTo(cid, a, sid, level, label) {
    var before = structuredClone(getScores(cid));
    var done = GraderWork.setToFromPaper(cid, a.id, sid, level);
    refreshSidebarGrades(sid);
    var after = structuredClone(getScores(cid));
    var st = _workStudent(cid, sid);
    var g = pageState._grader;
    done.paper.then(function () {
      if (pageState._grader === g && pageState.activeCourse === cid && g.aid === a.id) render();
    });
    if (!done.set) return;
    _showFillUndo((st ? displayNameFirst(st) : 'Student') + ' set to ' + label, function () {
      Grader.undo(cid, before, after);
      render();
      refreshSidebarGrades();
    });
  }

  /* Add Work's Choose Files: the files are shrunk and their pages kept in
     order by AddWorkFiles (shared/add-work-files.js), then recorded as the
     teacher's work (addStudentWorkPages). */
  /** @param {HTMLInputElement} input */
  function _graderAddWorkFiles(input) {
    if (!pageState._grader || pageState._grader.work.busy) return;
    var files = Array.prototype.slice.call(input.files || []);
    input.value = '';
    if (!files.length || !window.PhotoShrink) return;
    var cid = pageState.activeCourse;
    var aid = pageState._grader.aid;
    var sid = GraderGroupRows.workSid(pageState);
    var g = pageState._grader;
    var same = function () {
      return pageState._grader === g && pageState.activeCourse === cid && g.aid === aid && g.work.sid === sid;
    };
    g.work.busy = true;
    g.work.msg = '';
    render();
    var said = '';
    AddWorkFiles.prepare(files, { word: true })
      .then(function (/** @type {any} */ got) {
        said = got.said;
        if (said || (!got.pages.length && !got.writing)) return { result: 'refused' };
        return AddWorkFiles.hand(cid, sid, aid, got);
      })
      .then(null, function () {
        return { result: 'store_failed' };
      })
      .then(function (/** @type {any} */ res) {
        g.work.busy = false;
        if (pageState._grader !== g) return;
        // A line about this student's files is said only on their screen.
        if (same()) {
          g.work.msg = res.result === 'sent' ? '' : said || AddWorkFiles.answer(res);
          g.work.page = 0;
        }
        render();
      });
  }

  /* Unsubmit (was Delete Work, ruling 87; Nov 17 2026): the work goes, the piece is back to not handed
     in, the grade and comments stay. The words are GraderWork.unsubmitAsk's, the phone's too. */
  /** @param {string} cid @param {FvAssessment} a @param {string} sid @param {HTMLElement} button */
  function _graderAskUnsubmit(cid, a, sid, button) {
    var st = _workStudent(cid, sid);
    var sub = getStudentSubmission(cid, sid, a.id);
    if (!st || !sub) return;
    var g = pageState._grader;
    var ask = GraderWork.unsubmitAsk(a, st, sub);
    var more = button && button.closest && button.closest('.grader-more'); // from ⋯: its button keeps the keys
    button = (more && more.querySelector('.grader-more-btn')) || button;
    if (button && button.focus) button.focus({ preventScroll: true });
    showConfirm(
      ask.title,
      ask.message,
      'Unsubmit',
      ask.danger ? 'danger' : 'primary',
      function () {
        if (pageState._grader !== g || pageState.activeCourse !== cid || pageState.focusStudentId !== sid) return;
        GraderWork.deleteWork(cid, sid, a.id).then(function () {
          if (pageState._grader !== g || pageState.activeCourse !== cid) return;
          if (pageState.focusStudentId === sid) g.work.page = 0;
          render();
        });
      },
      'Keep It',
    );
  }

  return {
    configure: configure,
    _drawGraderWork: _drawGraderWork,
    _graderAddWorkFiles: _graderAddWorkFiles,
    _graderForgetDrawn: _graderForgetDrawn,
    _graderReleasePage: _graderReleasePage,
    _graderShortLevels: _graderShortLevels,
    _graderWorkAction: _graderWorkAction,
    _graderWorkEnlarge: _graderWorkEnlarge,
    _graderWorkShellHtml: _graderWorkShellHtml,
    _graderWorkStudentChanged: _graderWorkStudentChanged,
    _refreshGraderWorkLine: _refreshGraderWorkLine,
    _workLineText: _workLineText,
    _workShortName: _workShortName,
    _workStudent: _workStudent,
    _workSubOf: _workSubOf,
    workSurface: workSurface,
  };
})();
