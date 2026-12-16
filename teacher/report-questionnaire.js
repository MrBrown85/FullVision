// @ts-check
/* report-questionnaire.js — the Term Questionnaire's review screen
   (fullvision-generate-plan, PR 11a; the "Review screen" mockup). One
   student at a time: the header with the grade, Work Habits as a radio
   grid, At a Glance (Work and Skills), the student's Voice, the Teacher
   Comment with Generate Comment, and the one-line Attendance card. The
   comment is plain text; Generate drafts it from the bank
   (teacher/comment-bank.js). The class's roster is the app's sidebar, which
   this page marks Needs Approval or ticked. Approve and Next in the toolbar
   saves the comment as approved and opens the next student. */
import { CommentRealiser } from './comment-realiser.js';
import { REPORTING_BASIS_NOTE, studentGradeBadges } from '../shared/calc.js';
import { ReportQnBrowseCases } from './report-qn-browse-cases.js';
import { ReportQnVoiceObservations } from './report-qn-voice-observations.js';
import { ReportWc } from './report-wc.js';
import { ReportWcComment } from './report-wc-comment.js';
import { ReportWcEnv } from './report-wc-env.js';
import { ReportWcHabits } from './report-wc-habits.js';
import { ReportWcHost } from './report-wc-host.js';
import { ReportWcLook } from './report-wc-look.js';
import { ReportWcParts } from './report-wc-parts.js';
import { saveReportConfig, saveTermAttendance } from '../shared/data-term-ratings.js';

export const ReportQuestionnaire = (function () {
  'use strict';

  /* What this file holds while its page is open: every variable that is
     assigned again as the teacher works. One object, so a part of this
     file that moves to its own file can be handed it once. */
  /**
   * @typedef {object} ReportQuestionnaireState
   * @property {string} _activeCourse
   * @property {(() => void) | null} _renderReports
   * @property {(() => void) | null} _onLastStudent
   * @property {((cid: string, sid: string) => void) | null} _openEditStudent
   * @property {number} tqStudentIndex
   * @property {boolean} tqNarrativeDirty
   * @property {boolean} _notReadyOnly
   * @property {string} _commentTab
   * @property {number | null} _saveTimer
   * @property {{ key: string, f: QnFacts } | null} _factsCache
   * @property {string | null} _tqSid
   * @property {Object<string, { sig: string, v: QnStale | null }>} _staleCache
   * @property {boolean} _hsWired
   * @property {number | null} _warnTimer
   * @property {string | null} _iePending
   * @property {Object<string, { sig: string, v: QnClaim[] }>} _claimCache
   * @property {{ month: string } | null} _cal
   * @property {string | null} _calDay
   * @property {number | null} _alignTimer
   * @property {boolean} _strictAlign
   * @property {{ row: QnRow, at: number } | null} _added
   * @property {number | null} _addedTimer
   * @property {any} _browse
   * @property {any} _own
   * @property {string | null} _lineEdit
   * @property {boolean} _supportMenu
   * @property {boolean} _langMenu
   * @property {any} _shared
   * @property {any} _drawer
   * @property {Element | null} _drawerFrom
   * @property {any} _obsIndex
   * @property {any} _screen
   */
  var pageState = /** @type {ReportQuestionnaireState} */ (/** @type {unknown} */ ({})); // each field is set below, at load, before any use

  /* The Term Questionnaire's set of scores (teacher/report-scores.js). The
     facts come from CommentBank.facts, which runs in it. The five functions
     here that work a grade out themselves run inside
     ReportScores.withReportScores every time they are called, from a
     click, a timer or a redraw alike. What this screen keeps to draw
     faster (_factsCache, _staleCache, _claimCache, _shared) is keyed by the set. */
  var _inReportScores = function (/** @type {Function} */ fn) {
    return ReportScores.scoped('questionnaire', fn);
  };
  var headerGrade = _inReportScores(headerGradeBare);
  var notHandedIn = _inReportScores(notHandedInBare);
  var missingAndLate = _inReportScores(missingAndLateBare);
  var _basisHtml = _inReportScores(_basisHtmlBare);
  var _requiredSource = _inReportScores(_requiredSourceBare);
  function _scoreSetKey() {
    return ReportScores.reportScoreSet('questionnaire');
  }

  /* ── Parent state injection ──────────────────────────────── */
  pageState._activeCourse = /** @type {string} */ (/** @type {unknown} */ (null)); // set by configure(), called by page-reports.js before any use
  pageState._renderReports = null;
  pageState._onLastStudent = null;
  pageState._openEditStudent = null;

  function configure(/** @type {QnConfigureOpts} */ opts) {
    pageState._activeCourse = opts.activeCourse;
    pageState._renderReports = opts.renderReports;
    if (opts.onLastStudent) pageState._onLastStudent = opts.onLastStudent;
    if (opts.openEditStudent) pageState._openEditStudent = opts.openEditStudent;
  }
  function rerender() {
    if (pageState._renderReports) (0, pageState._renderReports)();
  }

  var getTermId = ReportBlocks.getTermId;

  pageState.tqStudentIndex = 0;
  pageState.tqNarrativeDirty = false;
  pageState._notReadyOnly = false;
  pageState._commentTab = 'this'; // 'this' or an earlier report's term id
  pageState._saveTimer = null;

  /* What FullVision has for the student on screen, read once per drawing
     and again only after something it depends on changes (a habit,
     attendance); typing never re-reads it. */
  pageState._factsCache = null;
  /**
   * @param {FvStudent} student
   * @param {boolean} [fresh]
   */
  function _facts(student, fresh) {
    var key = pageState._activeCourse + '|' + student.id + '|' + getTermId() + '|' + _scoreSetKey();
    if (fresh || !pageState._factsCache || pageState._factsCache.key !== key) {
      pageState._factsCache = {
        key: key,
        f: /** @type {any} */ (CommentBank).facts(pageState._activeCourse, student, getTermId()),
      };
    }
    return pageState._factsCache.f;
  }

  // The sidebar's order (its Sort, ui.js); the student on screen is kept by id when the Sort changes.
  pageState._tqSid = null;
  function getTqStudents() {
    var students = /** @type {FvStudent[]} */ (
      _sortedRoster(pageState._activeCourse, _rosterSortMode(pageState._activeCourse))
    );
    var at = students.findIndex(s => s.id === pageState._tqSid);
    if (at >= 0) pageState.tqStudentIndex = at;
    else pageState._tqSid = (students[pageState.tqStudentIndex] || {}).id;
    return students;
  }
  function _current() {
    return getTqStudents()[pageState.tqStudentIndex] || null;
  }

  /* ── Moving between students ─────────────────────────────── */
  function _goTo(/** @type {number} */ idx) {
    tqSaveCurrentIfNeeded();
    var students = getTqStudents();
    pageState.tqStudentIndex = Math.max(0, Math.min(students.length - 1, idx));
    pageState._tqSid = (students[pageState.tqStudentIndex] || {}).id;
    pageState._commentTab = 'this';
    pageState._drawer = null;
    rerender();
  }
  function tqPrevStudent() {
    getTqStudents();
    _goTo(pageState.tqStudentIndex - 1);
  }
  /* The roster and ↑ ↓ move without approving. */
  function tqNextStudent() {
    var students = getTqStudents();
    if (pageState.tqStudentIndex >= students.length - 1) {
      tqSaveCurrentIfNeeded();
      if (pageState._onLastStudent) (0, pageState._onLastStudent)();
      return;
    }
    _goTo(pageState.tqStudentIndex + 1);
  }
  function tqSelectStudent(/** @type {string} */ sid) {
    var idx = getTqStudents().findIndex(function (s) {
      return s.id === sid;
    });
    if (idx >= 0) _goTo(idx);
  }

  /* ── The comment ─────────────────────────────────────────── */

  /* A comment saved as HTML by the old editor, as plain text: block ends
     and line breaks become new lines, tags go, entities are read. */
  function plainComment(/** @type {string | null | undefined} */ stored) {
    var s = String(stored || '');
    if (!/<\/?(p|div|br|ul|ol|li|b|i|u|strong|em|span)\b[^>]*>/i.test(s)) return s;
    s = s
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<\/(p|div|li|h[1-6])\s*>/gi, '\n')
      .replace(/<li[^>]*>/gi, '')
      .replace(/<[^>]*>/g, '');
    s = s
      .replace(/&nbsp;/g, ' ')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"')
      .replace(/&#(\d+);/g, function (m, n) {
        return String.fromCharCode(Number(n));
      })
      .replace(/&#x([0-9a-f]+);/gi, function (m, n) {
        return String.fromCharCode(parseInt(n, 16));
      })
      .replace(/&amp;/g, '&');
    return s
      .replace(/[ \t]+\n/g, '\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
  }

  /** @returns {HTMLTextAreaElement | null} */
  function _box() {
    return /** @type {HTMLTextAreaElement | null} */ (document.getElementById('tq-narrative'));
  }

  /* Saves the box's text for the class, student and report the box was
     drawn for (its data attributes), so a save that runs after the report,
     the class or the tab has changed still lands where it was typed. An
     edit after approval clears it (upsertTermRating does, as the server
     does). */
  function tqSaveNarrative() {
    var el = _box();
    clearTimeout(/** @type {number | undefined} */ (pageState._saveTimer));
    if (!el || !el.dataset.sid) return;
    var cid = el.dataset.cid || pageState._activeCourse;
    var sid = el.dataset.sid;
    var termId = el.dataset.term || getTermId();
    var before = getStudentTermRating(cid, sid, termId) || {};
    var text = el.value.replace(/\s+$/, '');
    pageState.tqNarrativeDirty = false;
    if (text === plainComment(before.narrative || '').replace(/\s+$/, '')) {
      // The same words, but a sentence became the teacher's (Keep This
      // Sentence): only the record is saved.
      var rec = _withTeacherText(cid, sid, termId, _withName(cid, sid, termId, { narrative: text })).draftMeta;
      var was = (before.draftMeta || {}).teacher_text;
      if (rec && JSON.stringify(rec.teacher_text) !== JSON.stringify(was || null))
        upsertTermRating(cid, sid, termId, { draftMeta: rec });
      return;
    }
    upsertTermRating(
      cid,
      sid,
      termId,
      _withTeacherText(cid, sid, termId, _withName(cid, sid, termId, { narrative: text })),
    );
    _syncStatus();
  }
  /* A save with the sentences the teacher wrote or changed
     (draft_meta.teacher_text), from the rows as the box has them. Only
     those are kept by Generate after a reload; any other sentence not
     from the bank is the Earlier Comment's (a comment from before this
     record, or from the old generator) and Generate replaces it. With no
     rows for the box nothing is recorded. */
  /**
   * @param {string} cid
   * @param {string} sid
   * @param {string} termId
   * @param {QnRating} data
   */
  function _withTeacherText(cid, sid, termId, data) {
    var key = cid + '|' + sid + '|' + termId;
    var r = getStudentTermRating(cid, sid, termId) || {};
    var rows = _rows[key];
    // A comment typed into an empty box before its rows were drawn (the
    // teacher moved on within the align delay): every sentence is theirs.
    if (!rows && !plainComment(r.narrative || '').trim()) rows = [];
    if (!rows) return data;
    var text = teacherText(alignRows(rows, String(data.narrative || ''), _replacedEarlier[key]));
    var meta = data.draftMeta || r.draftMeta || { v: 1, sentences: [] };
    return Object.assign({}, data, { draftMeta: Object.assign({}, meta, { teacher_text: text }) });
  }
  /* The texts of the rows the teacher typed or edited. */
  function teacherText(/** @type {QnRow[] | null | undefined} */ rows) {
    var out = /** @type {string[]} */ ([]);
    (rows || []).forEach(function (r) {
      if (!r || r.earlier || !String(r.text || '').trim()) return;
      // A sentence from the teacher's own bank (My Bank) is theirs too, so
      // it stays theirs if they later delete it from the bank.
      var own = (r.s && r.s.mine) || /^mine:/.test(String(r.id || ''));
      if ((isTyped(r) || r.edited || own) && out.indexOf(r.text) < 0) out.push(String(r.text));
    });
    return out;
  }
  /* A draft's save with the name it was written with (draft_meta.name),
     when its record has none yet, so a name changed later is found after
     a reload (nameWas), as an approval's record finds it. A name already
     kept stays: it is the one the comment was written with. */
  /**
   * @param {string} cid
   * @param {string} sid
   * @param {string} termId
   * @param {QnRating} data
   */
  function _withName(cid, sid, termId, data) {
    var r = getStudentTermRating(cid, sid, termId) || {};
    var meta = r.draftMeta || null;
    if (meta && meta.name) return data;
    var st = /** @type {FvStudent[]} */ (getStudents(cid) || []).find(function (s) {
      return String(s.id) === String(sid);
    });
    // The rows on screen may have been drawn before a rename (nameWas).
    var name = st
      ? nameWas(r, st, cid === pageState._activeCourse ? _rows[_rowKey(st)] : null) || displayNameFirst(st)
      : '';
    if (!name || !String(data.narrative || '').trim()) return data;
    return Object.assign({}, data, { draftMeta: Object.assign({}, meta || { v: 1, sentences: [] }, { name: name }) });
  }
  /* Before anything replaces the page: the class, the report, the tab, the
     student. */
  function tqSaveCurrentIfNeeded() {
    if (pageState.tqNarrativeDirty) tqSaveNarrative();
  }

  /* Typing: the box grows with its text, the count follows, and the text is
     saved shortly after the teacher pauses. */
  function tqNarrativeInput() {
    pageState.tqNarrativeDirty = true;
    _syncNote();
    _alignSoon();
    clearTimeout(/** @type {number | undefined} */ (pageState._saveTimer));
    pageState._saveTimer = setTimeout(tqSaveNarrative, 600);
  }

  /* The comment grows with its text: no inner scrolling. */
  function _fitBox() {
    var el = _box();
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = el.scrollHeight + 'px';
  }

  /* "1 skill", "2 skills". */
  function _plural(/** @type {number} */ n, /** @type {string} */ one, /** @type {string} */ many) {
    return n + ' ' + (Number(n) === 1 ? one : many);
  }
  /* "1 character", "1,032 characters". */
  function _countText(/** @type {string | null | undefined} */ text) {
    var n = String(text || '').length;
    return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',') + (n === 1 ? ' character' : ' characters');
  }
  function _syncCount() {
    var el = _box();
    var out = document.getElementById('tq-count');
    if (el && out) out.textContent = _countText(el.value);
    syncApprove();
  }

  /* The count under the comment. */
  function _countHtml(/** @type {string} */ cid, /** @type {string} */ text) {
    return `<span class="qn-count-wrap"><span class="qn-count" id="tq-count-pill"><span class="qn-count-text" id="tq-count">${esc(_countText(text))}</span></span></span>`;
  }

  /* Copy: the comment as plain text, ready to paste (⌘⇧C too). */
  function tqCopyNarrative() {
    var el = _box();
    var text = el ? el.value : '';
    var btn = /** @type {HTMLElement} */ (document.getElementById('tq-copy-btn'));
    if (!text.trim() || !navigator.clipboard) return;
    navigator.clipboard.writeText(text).then(function () {
      if (!btn) return;
      var label = /** @type {HTMLElement} */ (btn.querySelector('.qn-copy-label'));
      if (!label) return;
      // A green "✓ Copied" pill for a moment (the States mockup).
      label.textContent = 'Copied';
      btn.classList.add('copied');
      setTimeout(function () {
        label.textContent = 'Copy';
        btn.classList.remove('copied');
      }, 1600);
    });
  }

  /* The next student not yet approved, after this one and round to the
     top; -1 once every comment is approved. */
  function _nextUnapproved() {
    var students = getTqStudents();
    for (var k = 1; k <= students.length; k++) {
      var i = (pageState.tqStudentIndex + k) % students.length;
      if (!_approved(students[i].id)) return i;
    }
    return -1;
  }

  /* Approve and Next: saves the comment as approved and opens the next
     student not yet approved, round to the top (⌘ Return too). Once every
     comment is approved it stays on this student, drawn as approved, and
     "Suggested for Your Bank" opens when there is anything to offer. */
  function tqApproveNext() {
    var st = _current();
    var el = _box();
    if (!st) return;
    if (_resync(st)) return;
    // The rows follow the box first, so the bank's suggestions read the
    // comment as approved (plan PR 10), and the claims are checked against
    // today's marks.
    clearTimeout(/** @type {number | undefined} */ (pageState._alignTimer));
    _alignNow();
    _facts(st, true);
    var blocked = approveBlockers(st);
    if (blocked.length) {
      // A sentence found out of date just now: its row shows it.
      if (blocked.indexOf('claims') >= 0) rerender();
      syncApprove();
      _pointAtBlocker(blocked);
      return;
    }
    var termId = getTermId();
    var rating = getStudentTermRating(pageState._activeCourse, st.id, termId) || {};
    var data = /** @type {QnRating} */ ({ approvedAt: new Date().toISOString() });
    if (el && el.value.replace(/\s+$/, '') !== plainComment(rating.narrative || '').replace(/\s+$/, '')) {
      data.narrative = el.value.replace(/\s+$/, '');
    }
    // What the comment was built from, kept with the approval (plan PR 12).
    data.draftMeta = /** @type {any} */ (
      metaFor(
        st,
        'narrative' in data ? /** @type {string} */ (data.narrative) : plainComment(rating.narrative || ''),
        /** @type {string} */ (data.approvedAt),
      )
    );
    clearTimeout(/** @type {number | undefined} */ (pageState._saveTimer));
    upsertTermRating(pageState._activeCourse, st.id, termId, data);
    pageState.tqNarrativeDirty = false;
    _noteForBank(st, true);
    _syncStatus();
    var next = _nextUnapproved();
    if (next >= 0) _goTo(next);
    else rerender();
    _offerBank(true);
  }

  /* ── The personal bank (plan PR 10, teacher/comment-personal.js) ── */

  /* An approved comment's sentences that the teacher wrote or changed, as
     suggestions for their bank, read with the facts that were true now. */
  function _noteForBank(/** @type {FvStudent} */ st, /** @type {boolean} */ current) {
    if (!window.PersonalBank) return;
    var termId = getTermId();
    var f = current ? _facts(st) : /** @type {any} */ (CommentBank).facts(pageState._activeCourse, st, termId);
    var others = /** @type {string[]} */ ([]);
    /** @type {FvStudent[]} */ (getStudents(pageState._activeCourse)).forEach(function (s) {
      if (s.id === st.id) return;
      _namesOf(s).forEach(function (n) {
        if (others.indexOf(n) < 0) others.push(n);
      });
    });
    var items = PersonalBank.fromRows(
      /** @type {any} */ (_rowsFor(st, f)),
      _bankContext(pageState._activeCourse, st, f),
      f,
      st,
      {
        others: others,
      },
    );
    PersonalBank.noteApproved(pageState._activeCourse, termId, st.id, displayNameWithLast(st), items);
  }

  /* "Suggested for Your Bank", once the class's last comment is approved
     (after), or again after Later. Comments approved before this visit
     are read from their saved text. */
  function _offerBank(/** @type {boolean} */ after) {
    if (!window.PersonalBank) return;
    var termId = getTermId();
    var students = getTqStudents();
    if (!students.length || !students.every(s => _approved(s.id))) return;
    if (!PersonalBank.shouldOffer(pageState._activeCourse, termId, after)) return;
    students.forEach(function (s) {
      if (!PersonalBank.hasNote(pageState._activeCourse, termId, s.id)) _noteForBank(s, false);
    });
    PersonalBank.open({
      cid: pageState._activeCourse,
      termId: termId,
      order: students.map(function (s) {
        return s.id;
      }),
      course: _courseName(pageState._activeCourse),
      total: students.length,
    });
  }

  function _approved(/** @type {string} */ sid) {
    var r = getStudentTermRating(pageState._activeCourse, sid, getTermId());
    return !!(r && r.approvedAt);
  }

  function _syncNote() {
    _fitBox();
    _syncEmpty();
    _syncCount();
    _syncMarks();
    _syncWarnSoon();
  }

  function _syncMarks() {
    ReportWc.syncReading();
  }

  /* The Ready count and the roster. */
  function _syncStatus() {
    syncRoster();
    // An edit takes the approval off: so does the comment's Approved chip.
    var cur = _current();
    var chip = document.getElementById('tq-approved-chip');
    if (chip && cur && !_approved(cur.id)) chip.remove();
    _syncStale();
  }
  /* The "approved sentences no longer match" card follows the saved
     comment: drawn again in place when a save changed it (Generate, a
     sentence edited, a habit rated), taken off once the approval is gone.
     Without this the card kept the old sentences while the box held the
     new ones, and its buttons found nothing to act on. */
  function _syncStale() {
    var st = _current();
    var card = document.getElementById('tq-comment-card');
    var el = _box();
    if (!st || !card || !el || String(el.dataset.sid) !== String(st.id)) return;
    var old = document.getElementById('tq-stale');
    var stale = pageState._commentTab === 'this' ? staleFor(pageState._activeCourse, st) : null;
    var rating = getStudentTermRating(pageState._activeCourse, st.id, getTermId()) || {};
    if (!stale) {
      if (old) old.remove();
      return;
    }
    var html = _staleHtml(pageState._activeCourse, st, rating, stale);
    if (old) {
      // html-safe: _staleHtml escapes every value with esc
      old.outerHTML = html;
      return;
    }
    var top = card.querySelector('.qn-comment-top');
    // html-safe: _staleHtml escapes every value with esc
    if (top) top.insertAdjacentHTML('afterend', html);
  }

  /* ── Before Generate (the States mockup) ─────────────────── */

  /* "No comment yet" over the empty box, with the habits rated so far.
     Clicking it puts the cursor in the box (it is the box's label). */
  function _emptyHtml(/** @type {string} */ cid, /** @type {FvStudent} */ student, /** @type {string} */ text) {
    var habits = (getStudentTermRating(cid, student.id, getTermId()) || {}).habits || {};
    // Under the no-marks line (Generate pressed with no marked work), no
    // hint to press Generate.
    var noDraft = !!_noDraft[_rowKey(student)] && noMarkedWork(_facts(student));
    return `<label class="qn-empty" id="tq-empty" for="tq-narrative"${String(text || '').trim() ? ' hidden' : ''}>
          <span class="qn-empty-title">No comment yet</span>
          <span class="qn-empty-hint"${noDraft ? ' hidden' : ''}>Rate the six work habits, then press Generate Comment. You can also type here.</span>
          <span class="qn-empty-chip" id="tq-empty-rated">${_ratedCount(habits)} of 6 habits rated</span>
        </label>`;
  }
  function _syncEmpty() {
    var el = _box();
    var box = document.getElementById('tq-empty');
    // No count or Copy under "No comment yet" (the States mockup).
    var foot = document.getElementById('tq-comment-foot');
    if (el && foot) foot.hidden = !el.value.trim();
    if (el && box) box.hidden = !!el.value.trim();
    var first = document.getElementById('tq-generate-first');
    if (el && first) first.hidden = !!el.value.trim();
    var read = document.getElementById('tq-read');
    if (el && read && !ReportWc.typing()) read.hidden = !el.value.trim();
  }

  /* ── Marks changed after approval (plan PR 12) ───────────── */

  /* With each approval the comment's record is kept (term_rating.draft_meta,
     CommentBank.draftMeta). When a mark it states has changed since, or a
     class sentence it used was edited, the Teacher Comment card shows the
     approved sentence struck through and the sentence that is true now,
     with Keep as Approved or Use the New Sentence, and the roster shows an
     orange dot in place of the ✓. The app never changes approved text by
     itself. A rating with no record (approved before the record was kept,
     or a server without the column) is never flagged. */
  /* Only an approved comment has approved sentences to keep: once the
     approval is gone (typing, Generate) the comment is a draft again, and a
     sentence that no longer matches shows on its row (claimChanges). */
  pageState._staleCache = {};
  /**
   * @param {string} cid
   * @param {FvStudent} student
   * @param {string} [termId]
   */
  function staleFor(cid, student, termId) {
    termId = termId || getTermId();
    var r = getStudentTermRating(cid, student.id, termId) || {};
    var meta = r.draftMeta;
    if (!meta || !r.approvedAt) return null;
    var marks = Array.isArray(meta.sentences) && meta.sentences.length > 0;
    // The pronouns changed since the approval (draft_meta.pronouns).
    var pron = !!r.approvedAt && !!meta.pronouns && !_samePronouns(meta.pronouns, ReportBlocks.getPronouns(student));
    // The name changed since the approval (draft_meta.name).
    var renamed = r.approvedAt ? nameWas(r, student) : null;
    if (!marks && !pron && !renamed) return null;
    var text = plainComment(r.narrative || '');
    var key = cid + '|' + student.id + '|' + termId + '|' + _scoreSetKey();
    var sig =
      JSON.stringify(meta) +
      '\u0000' +
      text +
      '\u0000' +
      (r.approvedAt || '') +
      '\u0000' +
      String(student.pronouns || '') +
      '\u0000' +
      displayNameFirst(student);
    var hit = pageState._staleCache[key];
    if (hit && hit.sig === sig) return hit.v;
    var cur = _current();
    var f =
      cid === pageState._activeCourse && termId === getTermId() && cur && cur.id === student.id
        ? _facts(student)
        : /** @type {any} */ (CommentBank).facts(cid, student, termId);
    var v = /** @type {QnStale | null} */ (
      marks ? CommentBank.staleness(meta, f, _picksFor(cid, student, f, termId), { text: text }) : null
    );
    var p = pron ? pronounChanges(cid, student, r, f, renamed) : [];
    if (p.length) {
      // A sentence shows once: as a pronoun change when that is all that
      // changed in it, else as out of date for its marks.
      var only = function (/** @type {QnChange} */ c) {
        return p.some(function (x) {
          return x.before === c.before && x.after === c.after;
        });
      };
      var marksNow = ((v && v.changes) || []).filter(function (c) {
        return !(c.kind === 'marks' && only(c));
      });
      var seen = marksNow.map(function (c) {
        return c.before;
      });
      p = p.filter(function (c) {
        return !c.keptAsApproved && seen.indexOf(c.before) < 0;
      });
      v = v ? Object.assign({}, v, { changes: marksNow.concat(p) }) : { changes: p, pieces: [] };
      if (!v.changes.length) v = null;
    }
    if (renamed) {
      // A sentence shows once: the old name in one already on the card is
      // put right there (the marks and pronoun sentences are filled now).
      var shown = ((v && v.changes) || []).map(function (c) {
        return c.before;
      });
      var n = nameChanges(r, student, renamed).filter(function (c) {
        return !c.keptAsApproved && shown.indexOf(c.before) < 0;
      });
      if (n.length) v = v ? Object.assign({}, v, { changes: v.changes.concat(n) }) : { changes: n, pieces: [] };
      if (v) v.renamed = renamed;
    }
    pageState._staleCache[key] = { sig: sig, v: v };
    return v;
  }
  /* An approved comment that no longer matches: the orange dot. */
  function _flagged(/** @type {string} */ sid) {
    var st = /** @type {FvStudent[]} */ (getStudents(pageState._activeCourse) || []).find(function (s) {
      return String(s.id) === String(sid);
    });
    return !!st && !!staleFor(pageState._activeCourse, st);
  }

  /* The record kept with an approval: the rows on screen as the box has
     them now. */
  function metaFor(/** @type {FvStudent} */ st, /** @type {string | null} */ text, /** @type {string} */ at) {
    var f = _facts(st, true);
    var key = _rowKey(st);
    var rows = _rowsFor(st, f);
    if (text != null) {
      rows = alignRows(rows, text, _replacedEarlier[key]);
      _rows[key] = rows;
    }
    var prev = (getStudentTermRating(pageState._activeCourse, st.id, getTermId()) || {}).draftMeta || null;
    var meta = CommentBank.draftMeta(/** @type {any} */ (rows), /** @type {any} */ (f), { approvedAt: at, prev: prev });
    /** @type {any} */ (meta).teacher_text = teacherText(rows);
    if (prev && Array.isArray(prev.grade_kept)) /** @type {any} */ (meta).grade_kept = prev.grade_kept.slice();
    if (prev && prev.habit_choice) /** @type {any} */ (meta).habit_choice = prev.habit_choice;
    return meta;
  }

  /* Last report's approved sentences, for draft()'s exclude: the bank
     sentences in the record of the latest earlier report that was approved
     (none when that report has no record). */
  function lastTermIds(/** @type {string} */ cid, /** @type {string} */ sid, /** @type {string} */ termId) {
    var n = Number(String(termId).replace(/\D/g, ''));
    var mine = (getTermRatings(cid) || {})[sid] || {};
    var best = /** @type {{ draftMeta?: any } | null} */ (null);
    var bestN = 0;
    Object.keys(mine).forEach(function (k) {
      if (!/^term-\d+$/.test(k)) return;
      var m = Number(k.replace(/\D/g, ''));
      var r = mine[k];
      if (!(m < n) || m <= bestN || !r || !r.approvedAt) return;
      best = r;
      bestN = m;
    });
    return best && best.draftMeta ? CommentBank.approvedIds(best.draftMeta) : [];
  }

  /* "Oct 28" */
  function _shortDay(/** @type {string | undefined} */ iso) {
    var d = new Date(/** @type {string} */ (iso));
    return isNaN(/** @type {number} */ (/** @type {unknown} */ (d)))
      ? ''
      : d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  }

  function _cap(/** @type {string} */ t) {
    return t ? t.charAt(0).toUpperCase() + t.slice(1) : '';
  }

  /**
   * @param {string} cid
   * @param {FvStudent} student
   * @param {QnRating} rating
   * @param {QnStale} stale
   */
  function _staleHtml(cid, student, rating, stale) {
    var meta = rating.draftMeta || {};
    var day = _shortDay(rating.approvedAt || meta.approved_at);
    var marks = stale.changes.some(function (c) {
      return c.kind === 'marks';
    });
    var grade = '';
    if (marks && stale.hasGrade) {
      grade =
        'The grade is now ' +
        /** @type {any} */ (headerGrade)(cid, student.id, _facts(student), getTermId()).big +
        '.' +
        (stale.gradeChanged ? '' : ' The grade sentence still holds.');
    }
    var boxes = stale.changes
      .map(function (c, k) {
        var now = c.after
          ? `<span class="qn-stale-now">${esc(c.after)}</span>`
          : '<span class="qn-stale-none">Leave this sentence out.</span>';
        return `<div class="qn-stale-change">
          <div class="qn-stale-line"><span class="qn-stale-label">Approved</span><span class="qn-stale-was">${esc(c.before)}</span></div>
          <div class="qn-stale-line"><span class="qn-stale-label">Now true</span>${now}</div>
          <div class="qn-stale-foot"><span class="qn-stale-grade">${k === 0 ? esc(grade) : ''}</span><button type="button" class="qn-stale-keep" data-action="tqStale" data-do="keep" data-i="${k}" title="Keeps the approved sentence as it is. The comment stays approved.">Keep as Approved</button><button type="button" class="qn-stale-use" data-action="tqStale" data-do="use" data-i="${k}" title="Puts the sentence that is true now in the comment. The comment then needs your approval again.">Use the New Sentence</button></div>
        </div>`;
      })
      .join('');
    return `<div class="qn-stale" id="tq-stale">
        <div class="qn-stale-note">${esc(ReportWcComment.staleNote(stale, day))}</div>
        ${boxes}
        ${rating.approvedAt ? '<span class="qn-stale-hint">Using the new sentence clears the approval until you approve again. In the roster, flagged students show an orange dot instead of a ✓.</span>' : ''}
      </div>`;
  }

  /* Keep as Approved or Use the New Sentence on change i of the student on
     screen. Only the teacher's click changes the comment: Use the New
     Sentence puts the new sentence in place of the approved one, which
     clears the approval (upsertTermRating does). */
  function tqStale(/** @type {string} */ what, /** @type {string | number} */ i) {
    var st = _current();
    if (!st || _resync(st)) return;
    tqSaveCurrentIfNeeded();
    var termId = getTermId();
    var r = getStudentTermRating(pageState._activeCourse, st.id, termId) || {};
    var stale = staleFor(pageState._activeCourse, st, termId);
    var c = stale && stale.changes[Number(i)];
    if (!c) return rerender();
    if (what === 'keep' && c.kind === 'pronouns') {
      var kept = (Array.isArray(r.draftMeta.pronoun_kept) ? r.draftMeta.pronoun_kept : []).concat(c.before);
      upsertTermRating(pageState._activeCourse, st.id, termId, {
        draftMeta: Object.assign({}, r.draftMeta, { pronoun_kept: kept }),
      });
    } else if (what === 'keep' && c.kind === 'name') {
      var keptName = (Array.isArray(r.draftMeta.name_kept) ? r.draftMeta.name_kept : []).concat(c.before);
      upsertTermRating(pageState._activeCourse, st.id, termId, {
        draftMeta: Object.assign({}, r.draftMeta, { name_kept: keptName }),
      });
    } else if (what === 'keep') {
      upsertTermRating(pageState._activeCourse, st.id, termId, {
        draftMeta: CommentBank.keepApproved(
          r.draftMeta,
          /** @type {any} */ (c),
          /** @type {any} */ (stale),
          /** @type {any} */ (_facts(st, true)),
        ),
      });
    } else if (what === 'use') {
      var text = plainComment(r.narrative || '');
      var key = _rowKey(st);
      var f = _facts(st, true);
      var rows = _rowsFor(st, f).slice();
      // The approval goes with the first new sentence, so a pronoun or name
      // change puts in every sentence the pronouns or name changed (as for
      // a comment not yet approved); one kept as approved stays.
      var who = function (/** @type {QnChange} */ x) {
        return x.kind === 'pronouns' || x.kind === 'name';
      };
      var todo = who(c) ? /** @type {QnStale} */ (stale).changes.filter(who) : [c];
      var next = text;
      todo.forEach(function (x) {
        var swapped = ReportWcParts.swapSentence(next, x.before, x.after);
        if (swapped === next) return;
        next = swapped;
        var at = rows.findIndex(function (y) {
          return y.text === x.before;
        });
        if (at < 0) {
          rows = alignRows(rows, next, _replacedEarlier[key]);
          return;
        }
        var step = rows[at].step || (r.draftMeta.sentences[/** @type {number} */ (x.i)] || {}).step || null;
        if (!x.after) rows.splice(at, 1);
        else if (x.kind === 'class') rows[at] = _classRow(step, x.after);
        else {
          var s = x.id ? _bankById(x.id) : null;
          var row = s
            ? rowFromSentence(s, /** @type {any} */ (_bankContext(pageState._activeCourse, st, f)), step, at === 0)
            : null;
          // A sentence the teacher wrote stays theirs with the name now.
          rows[at] = row || Object.assign({}, rows[at], x.kind === 'name' ? {} : { edited: false });
          rows[at].text = rows[at].drafted = x.after;
        }
      });
      if (next === text) return rerender();
      _rows[key] = rows;
      upsertTermRating(pageState._activeCourse, st.id, termId, { narrative: next });
      _syncLast(key, _rows[key], next);
    } else return;
    rerender();
    var b = /** @type {HTMLElement | null} */ (document.querySelector('#tq-stale button') || _box());
    if (b) b.focus();
  }

  /* ── The roster (the app's sidebar) ───────────────────────── */

  /* The sidebar's annotator (ui.js setSidebarAnnotator): under each name
     Needs Approval until the comment is approved, then a tick in place of
     the grade; All · Not Ready above the list. The grades come back on any
     other tab (restoreRoster). */
  function syncRoster() {
    var students = getTqStudents();
    var ready = students.filter(function (s) {
      return _approved(s.id);
    }).length;
    ReportToolbar.setReady(ready, students.length);
    var cur = _current();
    var why = /** @type {Record<string, unknown>} */ ({});
    students.forEach(function (s) {
      why[s.id] = ReportWcLook.reason(s);
    });
    var looks = students.filter(function (s) {
      return !!why[s.id];
    }).length;
    var annotate = function (/** @type {string} */ sid) {
      var ok = _approved(sid);
      var flag = ok && _flagged(sid);
      return {
        sub: why[sid] || ReportWcLook.basic(sid),
        mark: flag
          ? '<span class="student-row-mark flag" role="img" aria-label="Approved, Something Changed" title="Approved, but a sentence no longer matches the gradebook or your class settings. Open the student to see what changed.">●</span>'
          : ok
            ? '<span class="student-row-mark ok" aria-label="Ready">✓</span>'
            : '',
        hidden: pageState._notReadyOnly && !why[sid] && !(cur && cur.id === sid),
      };
    };
    annotate.top = function () {
      var btn = function (/** @type {string} */ filter, /** @type {string} */ label, /** @type {boolean} */ on) {
        return `<button type="button" class="seg-btn${on ? ' active' : ''}" data-action="tqRosterFilter" data-filter="${filter}" aria-pressed="${on}">${label}</button>`;
      };
      return `<div class="seg qn-roster-filter" role="group" aria-label="Show Students">${btn('all', 'All ' + students.length, !pageState._notReadyOnly)}${btn('not-ready', 'Needs a Look ' + looks, pageState._notReadyOnly)}</div>`;
    };
    if (typeof setSidebarAnnotator === 'function') setSidebarAnnotator(/** @type {any} */ (annotate));
    document.querySelectorAll('#gb-sidebar .student-row[data-sid]').forEach(function (row) {
      row.classList.toggle('selected', !!cur && cur.id === row.getAttribute('data-sid'));
    });
    document.body.classList.add('qn-roster');
  }
  function restoreRoster() {
    if (typeof setSidebarAnnotator === 'function') setSidebarAnnotator(null);
    document.body.classList.remove('qn-roster');
  }
  function tqRosterFilter(/** @type {string} */ which) {
    pageState._notReadyOnly = which === 'not-ready';
    syncRoster();
  }

  /* ── The header ──────────────────────────────────────────── */

  /* The grade on the right of the header: the big line as the class shows
     it ("B · 82.9%" in a Letter class, the level in a Proficiency class,
     both in a Both class), and under it the assignments handed in ("21 of
     31 handed in"). With the report's term id, a reporting basis the
     teacher chose shows as the report prints it: "IE" over "Insufficient
     Evidence", or "No Letter Grade" over "Assessed on language goals"
     (calc.js). An IE from calc.js says Insufficient Evidence under it too. */
  /**
   * @param {string} cid
   * @param {string} sid
   * @param {QnFacts} f
   * @param {string} termId
   */
  function headerGradeBare(cid, sid, f, termId) {
    var mode = courseGradeMode(cid);
    var b = studentGradeBadges(cid, sid, termId);
    var big = [];
    if (b.prof) big.push(b.prof.text);
    var basis = b.letter && b.letter.basis;
    if (b.letter) big.push(basis || mode !== 'letter' ? b.letter.text : b.letter.grade + ' · ' + b.letter.pct);
    if (basis)
      return { big: big.join(' · '), small: /** @type {Record<string, string>} */ (REPORTING_BASIS_NOTE)[basis] };
    if (b.letter && b.letter.grade === 'IE') return { big: big.join(' · '), small: REPORTING_BASIS_NOTE.ie };
    var rec = f.record || { handed: 0, total: 0 };
    return {
      big: big.join(' · ') || '—',
      small: rec.total ? rec.handed + ' of ' + rec.total + ' handed in' : '',
    };
  }

  /* ── Work Habits ─────────────────────────────────────────── */

  /* Work Habits: each habit's name and what it means, always in view, and
     a slider with four stops, Rarely to Consistently (Colin, Nov 4: the
     radios were hard to hit in a rush and the hints hid in a tooltip). A
     habit left blank was not seen; a Not Seen saved before shows blank. */
  var HS_STOPS = 4;

  /* How many habits are rated Rarely to Consistently. */
  function _ratedCount(/** @type {Record<string, number>} */ habits) {
    return CommentBank.HABITS.filter(function (h) {
      var v = habits && Number(habits[h.key]);
      return v >= 1 && v <= HS_STOPS;
    }).length;
  }

  /* The rating a habit's slider shows: the teacher's saved rating, 1 to 4,
     else 0, blank (an old Not Seen shows blank). Nothing from the
     assignment record (Nov 4: blank means blank). */
  function _sliderValue(/** @type {Record<string, number>} */ stored, /** @type {string} */ key) {
    var s = Number(stored[key]);
    return s >= 1 && s <= HS_STOPS ? s : 0;
  }
  function _sliderText(/** @type {number} */ v) {
    return v ? CommentBank.SCALE[v - 1] : 'Not rated';
  }

  /* A slider drawn at a stop (1 to 4) or blank (0), without saving: while
     it is dragged, and after a rating is saved. */
  function _paintSlider(/** @type {HTMLElement | null} */ el, /** @type {number} */ v) {
    if (!el) return;
    el.classList.toggle('set', v > 0);
    el.style.setProperty('--at', String(Math.max(0, v - 1)));
    el.dataset.value = String(v);
    if (v > 0) el.setAttribute('aria-valuenow', String(v));
    else el.removeAttribute('aria-valuenow');
    el.setAttribute('aria-valuetext', _sliderText(v));
  }

  /* The habit's slider drawn from what is saved. */
  function _syncSlider(/** @type {string} */ key) {
    var st = _current();
    var el = /** @type {HTMLElement | null} */ (document.querySelector('.qn-hs[data-habit="' + key + '"]'));
    if (!st || !el) return;
    var stored = (getStudentTermRating(pageState._activeCourse, st.id, getTermId()) || {}).habits || {};
    _paintSlider(el, _sliderValue(stored, key));
  }

  /* The stop (1 to 4) nearest a point across a slider's track. The track
     spans the four columns of the scale over it, each stop at the middle
     of its column (half a column in from each end); a point past an end
     stop takes it. */
  function _stopAt(/** @type {HTMLElement} */ el, /** @type {number} */ x) {
    var track = el.querySelector('.qn-hs-track') || el;
    var r = track.getBoundingClientRect();
    var inset = r.width / (2 * HS_STOPS);
    var span = r.width - 2 * inset;
    if (!(span > 0)) return 1;
    var at = Math.round(((x - r.left - inset) / span) * (HS_STOPS - 1));
    return Math.max(0, Math.min(HS_STOPS - 1, at)) + 1;
  }
  /* The rating the teacher saved for a habit, 1 to 4, else 0. */
  function _savedRating(/** @type {string} */ key) {
    var st = _current();
    var stored = (st && (getStudentTermRating(pageState._activeCourse, st.id, getTermId()) || {}).habits) || {};
    var v = Number(stored[key]);
    return v >= 1 && v <= HS_STOPS ? v : 0;
  }

  /* Pressing on a slider: a click snaps to the nearest stop (the chosen
     stop again clears the habit); a drag moves between the stops and
     saves where it is let go. */
  pageState._hsWired = false;
  function _wireSliders() {
    if (pageState._hsWired || typeof document === 'undefined' || !document.addEventListener) return;
    pageState._hsWired = true;
    document.addEventListener('pointerdown', function (e) {
      var el = /** @type {HTMLElement} */ (
        e.target && /** @type {Element} */ (e.target).closest && /** @type {Element} */ (e.target).closest('.qn-hs')
      );
      if (!el || e.button !== 0) return;
      e.preventDefault();
      el.focus();
      var key = /** @type {string} */ (el.dataset.habit);
      var startX = e.clientX;
      var before = Number(el.dataset.value) || 0;
      var moved = false;
      var move = function (/** @type {PointerEvent} */ ev) {
        if (!moved && Math.abs(ev.clientX - startX) < 4) return;
        moved = true;
        _paintSlider(el, _stopAt(el, ev.clientX));
      };
      var up = function (/** @type {PointerEvent} */ ev) {
        document.removeEventListener('pointermove', move);
        document.removeEventListener('pointerup', up);
        document.removeEventListener('pointercancel', cancel);
        var stop = _stopAt(el, ev.clientX);
        var saved = _savedRating(key);
        if (!moved && stop === saved) tqRate(key, 0);
        else if (stop !== saved) tqRate(key, stop);
        else _paintSlider(el, before);
      };
      var cancel = function () {
        document.removeEventListener('pointermove', move);
        document.removeEventListener('pointerup', up);
        document.removeEventListener('pointercancel', cancel);
        _paintSlider(el, before);
      };
      document.addEventListener('pointermove', move);
      document.addEventListener('pointerup', up);
      document.addEventListener('pointercancel', cancel);
    });
  }

  /* A key on a focused slider: ← → (and ↓ ↑) step, Home and End go to the
     ends, 1 to 4 set, Delete or Backspace clears. True when it was one. */
  function _sliderKey(/** @type {HTMLElement} */ el, /** @type {KeyboardEvent} */ e) {
    var key = /** @type {string} */ (el.dataset.habit);
    var v = Number(el.dataset.value) || 0;
    var next = /** @type {number | null} */ (null);
    if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') next = Math.max(1, v - 1);
    else if (e.key === 'ArrowRight' || e.key === 'ArrowUp') next = v ? Math.min(HS_STOPS, v + 1) : 1;
    else if (e.key === 'Home') next = 1;
    else if (e.key === 'End') next = HS_STOPS;
    else if (/^[1-4]$/.test(e.key)) next = Number(e.key);
    else if (e.key === 'Delete' || e.key === 'Backspace') next = 0;
    else return false;
    e.preventDefault();
    if (next !== _savedRating(key)) tqRate(key, next);
    return true;
  }

  /* A habit rated on its slider, or cleared (0): saved with the others
     (the whole map); a cleared habit is taken out of it. The slider, the
     count and the comment's habits sentence change in place, nothing else
     redraws. */
  function tqRate(/** @type {string} */ key, /** @type {number} */ value) {
    var st = _current();
    if (!st) return;
    tqSaveCurrentIfNeeded();
    var termId = getTermId();
    var habits = Object.assign({}, (getStudentTermRating(pageState._activeCourse, st.id, termId) || {}).habits || {});
    var v = Number(value) || 0;
    if (v >= 1 && v <= HS_STOPS) habits[key] = v;
    else delete habits[key];
    upsertTermRating(pageState._activeCourse, st.id, termId, { habits: habits });
    _facts(st, true);
    _syncSlider(key);
    var rated = document.getElementById('tq-rated');
    if (rated) rated.textContent = _ratedCount(habits) + ' of 6 rated';
    var chip = document.getElementById('tq-empty-rated');
    if (chip) chip.textContent = _ratedCount(habits) + ' of 6 habits rated';
    _redrawHabits(st);
    _syncRequired();
  }

  /* After a rating: the comment's habits sentence written again for the new
     ratings (plan PR 7), when Generate wrote this comment and the teacher
     has not edited that sentence or approved the comment. The rest of the
     comment stays as it is. A comment with no habits sentence gets one only
     while it is exactly as Generate wrote it. The Sentences card redraws
     so its rows follow the comment (a row added, changed or taken out).
     steps: the attendance sentence instead (CommentBank.ATTENDANCE_STEPS),
     after the Attendance card changes. */
  /**
   * @param {FvStudent} st
   * @param {string[]} [steps]
   */
  function _redrawHabits(st, steps) {
    var termId = getTermId();
    var key = pageState._activeCourse + '|' + st.id + '|' + termId;
    var last = _lastDraft[key];
    var el = _box();
    if (!last || !el || String(el.dataset.sid) !== String(st.id) || _approved(st.id)) return;
    var d = CommentBank.redrawHabits(_bankContext(pageState._activeCourse, st, _facts(st)), /** @type {any} */ (last), {
      comments: _classmateComments(pageState._activeCourse, st.id, termId),
      exclude: lastTermIds(pageState._activeCourse, st.id, termId),
      steps: /** @type {any} */ (steps),
    });
    if (!d) return;
    var text = el.value;
    var before = d.habits.before;
    var after = d.habits.after;
    var next;
    if (text.trim() === last.text.trim()) next = d.text;
    else if (before && text.indexOf(before) >= 0) next = ReportWcParts.swapSentence(text, before, after);
    else return;
    _lastDraft[key] = d;
    _adoptDraft(key, d);
    if (next !== text) {
      el.value = next;
      pageState.tqNarrativeDirty = true;
      tqSaveNarrative();
      _syncNote();
    }
    // The rows are the draft's now, so _alignNow sees no change of its
    // own: the card and the marks are redrawn here.
    _alignNow();
    _syncMarks();
    _syncRequired();
  }

  /* The grader on one piece, this student only. Closing it reads the
     facts again, so a new mark or note shows here and in the comment. */
  function tqOpenGrader(/** @type {string} */ aid) {
    var st = _current();
    if (!st || !aid || !window.PageAssignments || !PageAssignments.openGrader) return;
    PageAssignments.openGrader(pageState._activeCourse, aid, st.id, {
      studentIds: [st.id],
      onClose: function () {
        _facts(st, true);
        rerender();
      },
    });
  }
  /* Add a note for the report: the grader on the best piece. */
  function tqAddReportNote(/** @type {string} */ aid) {
    tqOpenGrader(aid);
  }

  /* The best piece in the year to date, by the comment's rule (CommentBank.bestPieceOf),
     so At a Glance and the comment name the same piece. f: the facts. */
  function bestPiece(/** @type {QnFacts} */ f) {
    return CommentBank.bestPieceOf(/** @type {any} */ (f));
  }
  /* A piece's mark on a row's source: in a Letter class points work's own
     % (CommentBank.workMark, calc.js), as At a Glance and the comment
     print it, never its level as a %; else its proficiency word. */
  function _pieceMark(/** @type {string} */ cid, /** @type {QnFacts} */ f, /** @type {QnWork} */ w) {
    return courseGradeMode(cid) === 'letter'
      ? CommentBank.workMark(/** @type {any} */ (f), /** @type {any} */ (w))
      : f.levelText(w.v);
  }

  /* Work labelled Missing (status NS), whatever its due date, up to the
     report's end, whatever term it was assigned in (Colin, 2026-11-03):
     the one rule everywhere (Decision 4; facts().notHandedIn counts the
     same work). */
  function notHandedInBare(/** @type {string} */ cid, /** @type {string} */ sid) {
    return /** @type {FvAssessment[]} */ (getAssignedAssessments(cid) || [])
      .filter(function (a) {
        return assessmentInYearToDate(cid, a) && assessmentCellValue(cid, sid, a).status === 'NS';
      })
      .map(function (a) {
        return a.title || '';
      });
  }

  /* Strongest: the competencies past the comment's "strongest" evidence
     gate (CommentBank.strongestOf), so the tag and the comment agree; Next
     step: the competency the comment's next step names
     (CommentBank.nextStepOf), the lowest with 2+ scored pieces in the year
     to date. */
  function skillTags(/** @type {QnComp[] | undefined} */ comps) {
    var list = (comps || []).filter(function (c) {
      return c.level > 0;
    });
    var out = /** @type {Record<string, string>} */ ({});
    CommentBank.strongestOf(/** @type {any} */ (list)).forEach(function (/** @type {QnComp} */ c) {
      out[c.id] = 'Strength';
    });
    var low = CommentBank.nextStepOf(/** @type {any} */ (list));
    if (low) out[low.id] = 'Next step';
    return out;
  }

  /* A competency's colour step for .qn-level, 1 to 4. */
  function _levelStep(/** @type {number} */ v) {
    return Math.max(1, Math.min(4, roundLevel(v)));
  }
  /* "5 pieces", "1 piece": a competency's scored pieces. */
  function _pieces(/** @type {QnComp} */ c) {
    var n = (c.scores || []).length;
    return n + (n === 1 ? ' piece' : ' pieces');
  }
  /* A competency's year-to-date level at the earlier report's end, or 0:
     facts() reads it as c.start when c.since is set (CommentBank.compsOf,
     calc.js readAsOfTerm), the same level Growth Since Last Report prints. */
  function _levelThen(/** @type {QnFacts} */ f, /** @type {QnComp} */ c) {
    return f.lastReport && c.since && c.start > 0 ? c.start : 0;
  }
  /* The change since the earlier report: "↑ from 3.0", "↓ from 3.0",
     "No change", or "New since the report" for a competency with no level
     then; '' with no earlier report. */
  function glanceChange(/** @type {string} */ cid, /** @type {QnFacts} */ f, /** @type {QnComp} */ c) {
    if (!f.lastReport) return '';
    var then = _levelThen(f, c);
    if (!then) return 'New since the report';
    if (Math.abs(c.level - then) < 0.05) return 'No change';
    return (c.level > then ? '↑ from ' : '↓ from ') + formatLevel(cid, then);
  }
  /* The rows' competencies, from the year to date as of the report's end
     (f.comps, the comment's own list): Strongest is the comment's
     strongest (CommentBank.strongestOf) or, when none clears its gate, the
     highest with 3+ pieces, then the highest of any (Colin: "Show the
     highest anyway"); Next step is the comment's (CommentBank.nextStepOf);
     Biggest change is the one with 3+ pieces that moved most since the
     earlier report, null when none moved by 0.05 or there is no report. */
  function glanceRows(/** @type {QnFacts} */ f) {
    var comps = (f.comps || []).filter(function (c) {
      return c.level > 0;
    });
    var enough = comps.filter(function (c) {
      return (c.scores || []).length >= 3;
    });
    var top = function (/** @type {QnComp[]} */ list) {
      return list.reduce(function (/** @type {QnComp | null} */ a, /** @type {QnComp} */ c) {
        return !a || c.level > a.level ? c : a;
      }, null);
    };
    var strongest = CommentBank.strongestOf(/** @type {any} */ (comps))[0] || top(enough) || top(comps);
    var move = /** @type {QnComp | null} */ (null);
    var moved = 0;
    if (f.lastReport)
      enough.forEach(function (c) {
        var then = _levelThen(f, c);
        var d = then ? Math.abs(c.level - then) : 0;
        if (d > moved) {
          move = c;
          moved = d;
        }
      });
    return {
      comps: comps,
      strongest: strongest,
      next: CommentBank.nextStepOf(/** @type {any} */ (comps)),
      change: moved >= 0.05 ? move : null,
    };
  }

  /* The work labelled Missing and the work handed in late, in the year to
     date as of the report's end, by the comment's record's rule
     (CommentBank.facts: Missing is status NS; Late is a scored or marked
     piece with status LATE), oldest first. */
  function _dateOf(/** @type {FvAssessment} */ a) {
    return (typeof _assessmentDate === 'function' ? _assessmentDate(a) : a.date) || '';
  }
  function missingAndLateBare(/** @type {string} */ cid, /** @type {string} */ sid) {
    var out = /** @type {{ id: string, title: string, d: string, missing: boolean }[]} */ ([]);
    /** @type {FvAssessment[]} */ (getAssignedAssessments(cid) || []).forEach(function (a) {
      if (!assessmentInYearToDate(cid, a)) return;
      var cell = assessmentCellValue(cid, sid, a);
      if (cell.status === 'NS') out.push({ id: a.id, title: a.title || '', d: _dateOf(a), missing: true });
      else if (cell.late && ['level', 'points', 'complete'].indexOf(cell.kind) >= 0)
        out.push({ id: a.id, title: a.title || '', d: _dateOf(a), missing: false });
    });
    return out.sort(function (x, y) {
      return String(x.d).localeCompare(String(y.d)) || String(x.title).localeCompare(String(y.title));
    });
  }

  /* ── Observations, the student's Voice and the class's report (teacher/report-qn-voice-observations.js) ── */
  ReportQnVoiceObservations.configure({ box: _box });
  var studentObs = ReportQnVoiceObservations.studentObs;
  var obsCounts = ReportQnVoiceObservations.obsCounts;
  var _obsStripHtml = ReportQnVoiceObservations._obsStripHtml;
  var _answer = ReportQnVoiceObservations._answer;
  var voiceRows = ReportQnVoiceObservations.voiceRows;
  var _partLabel = ReportQnVoiceObservations._partLabel;
  var _parts = ReportQnVoiceObservations._parts;

  /* ── Attendance ──────────────────────────────────────────── */

  /* The report a term id names, as the report picker shows it. */
  function _reportLabel(/** @type {string} */ termId) {
    var sel = /** @type {HTMLSelectElement | null} */ (document.getElementById('report-period'));
    var n = String(termId || '').match(/(\d+)$/);
    var opt =
      sel && n
        ? Array.prototype.find.call(sel.options, o => o.value === 'Report ' + /** @type {RegExpMatchArray} */ (n)[1])
        : null;
    return opt ? opt.text : n ? 'Report ' + n[1] : '';
  }

  /* The line at the right of the card (the States mockup): "Added to the
     comment." once a total is entered, the note until then, and a warning
     when a total is lower than the last report's (totals are to date). */
  // html-safe: counts are whole numbers (_attendanceCount); the report label is esc()'d
  function _attendanceNoteHtml(/** @type {QnAttendance} */ att) {
    var lower = ['absences', 'lates'].find(function (f) {
      var prev = att['prev' + f[0].toUpperCase() + f.slice(1)];
      return att[f] != null && prev != null && att[f] < prev;
    });
    if (lower) {
      var prev = /** @type {number} */ (att[lower === 'absences' ? 'prevAbsences' : 'prevLates']);
      var what = lower === 'absences' ? _plural(prev, 'absence', 'absences') : _plural(prev, 'late', 'lates');
      return `<span class="qn-att-warn">Lower than the ${what} entered for the ${esc(
        _reportLabel(att[lower + 'PrevTerm']),
      )} report. Enter the total to date.</span>`;
    }
    var entered = att.absences != null || att.lates != null;
    return entered ? 'Added to the comment.' : 'Optional. Left out until entered.';
  }

  /* A box's total: a whole number from 0 to 200, '' for an empty box, or
     null for anything else (a decimal, a negative, 1e+21), which is never
     rounded, saved or printed. */
  var ATTENDANCE_MAX = 200;
  var ATTENDANCE_BAD = 'Enter a whole number from 0 to 200.';
  function attendanceValue(/** @type {HTMLInputElement | null} */ input) {
    if (input && input.validity && input.validity.badInput) return null;
    var v = String((input && input.value) == null ? '' : /** @type {HTMLInputElement} */ (input).value).trim();
    if (v === '') return '';
    if (!/^\d+$/.test(v)) return null;
    var n = Number(v);
    return n <= ATTENDANCE_MAX ? n : null;
  }

  /* A box changed: save both totals and redraw only the note, so the
     cursor stays where the teacher put it. A box that does not hold a
     whole number from 0 to 200 saves nothing and says so. */
  function tqSetAttendance(/** @type {string} */ sid) {
    var abs = /** @type {HTMLInputElement | null} */ (document.getElementById('tq-att-absences'));
    var late = /** @type {HTMLInputElement | null} */ (document.getElementById('tq-att-lates'));
    if (!abs || !late) return;
    var termId = getTermId();
    var a = attendanceValue(abs);
    var l = attendanceValue(late);
    var bad = function (/** @type {HTMLInputElement} */ el, /** @type {number | string | null} */ v) {
      if (el.classList) el.classList.toggle('bad', v === null);
      if (v === null && el.setAttribute) el.setAttribute('aria-invalid', 'true');
      else if (el.removeAttribute) el.removeAttribute('aria-invalid');
    };
    bad(abs, a);
    bad(late, l);
    if (a === null || l === null) {
      var warnNote = document.getElementById('tq-att-note');
      // html-safe: ATTENDANCE_BAD is a fixed sentence
      if (warnNote) warnNote.innerHTML = `<span class="qn-att-warn">${ATTENDANCE_BAD}</span>`;
      return;
    }
    saveTermAttendance(pageState._activeCourse, sid, termId, a, l);
    var att = /** @type {QnAttendance} */ (getTermAttendance(pageState._activeCourse, sid, termId));
    var note = document.getElementById('tq-att-note');
    if (note) note.innerHTML = _attendanceNoteHtml(att);
    abs.classList.toggle('warn', att.absences != null && att.prevAbsences != null && att.absences < att.prevAbsences);
    late.classList.toggle('warn', att.lates != null && att.prevLates != null && att.lates < att.prevLates);
    var st = _current();
    if (!st) return;
    _facts(st, true);
    // The comment's attendance sentence follows the totals, as the habits
    // sentence follows a rating: added once a total is entered, taken out
    // once both are cleared (the States mockup's "Attendance entered").
    _redrawHabits(st, /** @type {any} */ (CommentBank.ATTENDANCE_STEPS));
  }

  /* ── Where This Information Comes From ───────────────────── */

  var SCREEN_SOURCES = [
    ['Grade', 'Your gradebook: the year to date to this report’s end, with your category weights.', 'FullVision'],
    ['Work Habits', 'Your six ratings, Rarely to Consistently.', 'You'],
    ['Best Piece', 'The highest-marked assignment so far this year, and your note for the report on it.', 'FullVision'],
    ['Missing Work', 'Assignments labelled Missing.', 'FullVision'],
    ['Skills', 'Competency scores so far this year.', 'FullVision'],
    ['Goal and Voice', 'Answers to About Me and the goal check-in, sent from the student’s phone.', 'Student'],
    [
      'Attendance',
      'Classes absent and times late, typed in by you. Optional; left out of the comment until entered.',
      'You',
    ],
    [
      'Teacher Comment',
      'Written by Generate from everything above and your class settings. You edit and approve it.',
      'You',
    ],
  ];

  /* Where each part of the class's report gets its content. */
  function _blockSource(/** @type {string} */ cid, /** @type {string} */ id) {
    var phones = /** @type {string | string[]} */ ('');
    if (typeof Questionnaires !== 'undefined' && Questionnaires.list) {
      phones = /** @type {{ kind: string, title: string, archived_at?: string | null }[]} */ (Questionnaires.list(cid))
        .filter(function (q) {
          return (q.kind === 'core_reflection' || q.kind === 'goal_checkin') && !q.archived_at;
        })
        .map(function (q) {
          return q.title;
        })
        .filter(function (t, i, a) {
          return t && a.indexOf(t) === i;
        });
    }
    var map = {
      header: ['Nothing to fill in. Comes from Class Settings.', 'FullVision'],
      proficiency: ['Nothing to fill in. Comes from scores.', 'FullVision'],
      legend: ['Nothing to fill in. Same for everyone.', 'FullVision'],
      'competency-table': ['Nothing to fill in. Comes from scores.', 'FullVision'],
      assessments: ['Nothing to fill in. Each assessment and its score, from your gradebook.', 'FullVision'],
      'category-summary': ['Nothing to fill in. Comes from scores and your category weights.', 'FullVision'],
      'course-grade': [SCREEN_SOURCES[0][1], 'FullVision'],
      'teacher-narrative': [SCREEN_SOURCES[7][1], 'You'],
      'term-attendance': [SCREEN_SOURCES[6][1], 'You'],
      'learner-dimensions': [SCREEN_SOURCES[1][1], 'You'],
      'next-steps': ['The Focus Area: the competency that changed most since the last report.', 'FullVision'],
      progress: ['The Focus Area: the competency that changed most since the last report.', 'FullVision'],
      'self-assessment': [
        (phones.length ? CommentBank.list(phones) : 'The reflection and Goal Check-In') + ', on phones.',
        'Student',
      ],
      'student-reflection-learning': ['Nothing to fill in. The student writes on the printed page.', 'Student'],
      'student-reflection-habits': ['Nothing to fill in. The student writes on the printed page.', 'Student'],
      'parent-response': ['Nothing to fill in. The family writes it.', 'Family'],
      'text-block': ['Nothing to fill in. Your text on the form, in Print Reports.', 'You'],
      'fb-rubrics': ['Nothing to fill in. Your rubrics on each assessment, on pages after the report.', 'You'],
      'fb-comments': ['Nothing to fill in. Your comments on each assessment, on pages after the report.', 'You'],
      'fb-observations': ['Nothing to fill in. Your observations this term, on pages after the report.', 'You'],
    };
    return (
      /** @type {Record<string, string[]>} */ (map)[id] || ['Nothing to fill in. Comes from FullVision.', 'FullVision']
    );
  }

  function _whoChip(/** @type {string} */ who) {
    return `<span class="qn-info-who who-${who.toLowerCase()}">${esc(who)}</span>`;
  }
  function _sourceRow(/** @type {string} */ part, /** @type {string} */ from, /** @type {string} */ who) {
    return `<div class="qn-info-row"><span class="qn-info-part">${esc(part)}</span><span class="qn-info-from">${esc(from)}</span>${_whoChip(who)}</div>`;
  }

  /* Where the Work Habits come from for the student on screen: "Your six
     ratings" only once the teacher has rated all six; else how many so
     far. Only the habits the teacher rates are used. */
  function _habitsInfo(/** @type {string} */ cid, /** @type {FvStudent | null} */ st) {
    if (!st) return SCREEN_SOURCES[1][1];
    var f = _facts(st);
    var n = Object.keys(_ratedByYou(cid, st, f)).length;
    if (n === CommentBank.HABITS.length) return SCREEN_SOURCES[1][1];
    var so = n ? CommentBank.numberWords(n) + ' of six so far' : 'none yet';
    return 'Rated by you, Rarely to Consistently: ' + so + '. Only the habits you rate are used.';
  }

  var INFO_ID = 'tq-info-overlay';
  // html-safe: course, report and part labels esc()'d; sources and who chips are fixed text
  function _infoHtml(/** @type {string} */ cid) {
    var parts = _parts(cid);
    var name = function (/** @type {string} */ k) {
      return _partLabel(parts.model, k, cid);
    };
    var course = (typeof COURSES !== 'undefined' && COURSES[cid] && COURSES[cid].name) || '';
    var report = _reportLabel(getTermId());
    var habitsFrom = _habitsInfo(cid, _current());
    var screen = SCREEN_SOURCES.map(function (r, i) {
      return _sourceRow(r[0], i === 1 ? habitsFrom : r[1], r[2]);
    }).join('');
    var blocks = parts.on
      .map(function (/** @type {string} */ id) {
        var s = _blockSource(cid, id);
        return _sourceRow(name(id), id === 'learner-dimensions' ? habitsFrom : s[0], s[1]);
      })
      .join('');
    var off = parts.off.map(name);
    return `<div class="qn-info" role="document">
      <div class="qn-info-top"><span class="qn-info-title" id="tq-info-title">Where This Information Comes From</span><button type="button" class="qn-btn" data-action="tqCloseInfo">Done</button></div>
      <span class="qn-info-label">On This Screen</span>
      <div class="qn-info-card">${screen}</div>
      <span class="qn-info-label">On ${esc(course)}’s ${esc(report)}</span>
      <div class="qn-info-card">
        ${blocks}
        ${
          off.length
            ? `<div class="qn-info-off"><span class="qn-info-off-title">Not on this report</span><span>${esc(off.join(' · '))}</span><span>Add them in Print Reports.</span></div>`
            : ''
        }
      </div>
      <div class="qn-info-card qn-info-never"><span class="qn-info-part">Never printed</span><span class="qn-info-from">Student Voice answers marked Private.</span></div>
    </div>`;
  }

  function tqOpenInfo() {
    tqCloseInfo();
    var overlay = document.createElement('div');
    overlay.id = INFO_ID;
    overlay.className = 'confirm-overlay qn-info-overlay';
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.setAttribute('aria-labelledby', 'tq-info-title');
    overlay.innerHTML = _infoHtml(pageState._activeCourse);
    overlay.addEventListener('click', function (e) {
      if (e.target === overlay) tqCloseInfo();
    });
    document.body.appendChild(overlay);
    var done = /** @type {HTMLElement | null} */ (overlay.querySelector('[data-action="tqCloseInfo"]'));
    if (done) done.focus();
  }
  /* Tab from the sheet's last control goes to its first, Shift-Tab from
     its first to its last; focus outside the sheet comes back to it. */
  function _trapTab(/** @type {KeyboardEvent} */ e, /** @type {HTMLElement} */ sheet) {
    var items = Array.prototype.slice
      .call(sheet.querySelectorAll('button:not([disabled]), a[href], input, select, textarea, [tabindex="0"]'))
      .filter(function (x) {
        return !x.hidden;
      });
    if (!items.length) return;
    var first = items[0];
    var last = items[items.length - 1];
    var at = document.activeElement;
    if (!sheet.contains(at)) {
      e.preventDefault();
      (e.shiftKey ? last : first).focus();
    } else if (e.shiftKey && at === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && at === last) {
      e.preventDefault();
      first.focus();
    }
  }
  function tqCloseInfo() {
    var o = document.getElementById(INFO_ID);
    if (!o) return;
    o.remove();
    var b = document.getElementById('tq-more-btn');
    if (b) b.focus();
  }

  /* ⋯'s Edit Student: the Student Dashboard's own dialog, for the
     student on screen. */
  function tqEditStudent() {
    var st = _current();
    if (!st || !pageState._openEditStudent) return;
    tqSaveCurrentIfNeeded();
    (0, pageState._openEditStudent)(pageState._activeCourse, st.id);
  }

  /* ── The Teacher Comment ─────────────────────────────────── */

  /* Classmates' comments this report as { sid, text }, for the bank's
     least-used order (CommentBank.classUsage). */
  function _classmateComments(/** @type {string} */ cid, /** @type {string} */ sid, /** @type {string} */ termId) {
    var all = getTermRatings(cid) || {};
    return Object.keys(all)
      .filter(function (k) {
        return k !== sid && all[k] && all[k][termId] && all[k][termId].narrative;
      })
      .map(function (k) {
        var s = /** @type {FvStudent[]} */ (getStudents(cid)).find(function (x) {
          return x.id === k;
        });
        return { sid: k, text: plainComment(all[k][termId].narrative), names: s ? _namesOf(s) : [] };
      });
  }
  function _namesOf(/** @type {FvStudent} */ student) {
    return [student.firstName, student.lastName, student.preferredName, _first(student)].filter(Boolean);
  }

  /* ── Class warnings (plan PR 5, PR 11c) ──────────────────── */

  /* The classmate whose comment shares the most sentences with this one
     (CommentBank.nearIdentical, five or more), as { student, shared,
     pairs: [[mine, theirs]] by sentence index }, else null. */
  function nearTwin(/** @type {string} */ cid, /** @type {FvStudent} */ student, /** @type {string} */ text) {
    if (!String(text || '').trim()) return null;
    var termId = getTermId();
    var mine = { sid: student.id, text: text, names: _namesOf(student) };
    // The class's own lines and the grade sentence never count as shared.
    var out = CommentBank.nearIdentical([mine].concat(_classmateComments(cid, student.id, termId)), { cid: cid });
    var hit = out.find(function (/** @type {{ a: string, b: string }} */ p) {
      return p.a === student.id || p.b === student.id;
    });
    if (!hit) return null;
    var other = hit.a === student.id ? hit.b : hit.a;
    var twin = /** @type {FvStudent[]} */ (getStudents(cid)).find(function (s) {
      return s.id === other;
    });
    if (!twin) return null;
    var pairs = hit.pairs.map(function (/** @type {number[]} */ pr) {
      return /** @type {any} */ (hit).a === student.id ? pr : [pr[1], pr[0]];
    });
    return { student: twin, shared: hit.shared, pairs: pairs };
  }
  /* "Five of these sentences are also in Ava Martin’s comment. Press
     Generate Comment for another version, or change a sentence." with Show
     Both (the States mockup). Nothing when no comment is that alike. */
  function _warnHtml(/** @type {string} */ cid, /** @type {FvStudent} */ student, /** @type {string} */ text) {
    var w = nearTwin(cid, student, text);
    if (!w) return '';
    var who = displayNameWithLast(w.student);
    var n = w.shared.toString();
    var count = CommentBank.numberWords(w.shared);
    count = count.charAt(0).toUpperCase() + count.slice(1);
    return `<div class="qn-warn" id="tq-warn" role="status">
        <span class="qn-warn-text">${esc(count)} of these sentences are also in ${esc(who)}’s comment. Press Generate Comment for another version, or change a sentence.</span>
        <button type="button" class="qn-warn-link" data-action="tqShowBoth" data-sid="${esc(w.student.id)}" aria-haspopup="dialog" title="Shows this comment beside ${esc(who)}’s, with the ${esc(n)} shared sentences marked.">Show Both</button>
      </div>`;
  }
  pageState._warnTimer = null;
  function _syncWarnSoon() {
    clearTimeout(/** @type {number | undefined} */ (pageState._warnTimer));
    pageState._warnTimer = setTimeout(_syncWarn, 300);
  }
  function _syncWarn() {
    var st = _current();
    var el = _box();
    var wrap = document.getElementById('tq-warn-wrap');
    // A late timer (the student or page changed in the 300 ms) does nothing.
    if (!st || !el || !el.dataset || !wrap || String(el.dataset.sid) !== String(st.id)) return;
    wrap.innerHTML = _warnHtml(pageState._activeCourse, st, el.value);
  }

  /* Show Both: the two comments side by side, each shared sentence marked. */
  var BOTH_ID = 'tq-both-overlay';
  /**
   * @param {FvStudent} student
   * @param {string} text
   * @param {Record<number, boolean>} marks
   * @param {string} grade
   */
  function _bothColumn(student, text, marks, grade) {
    var parts = sentencesOf(text).map(function (t, i) {
      return `<span class="qn-both-s${marks[i] ? ' shared' : ''}">${esc(t)}</span>`;
    });
    return `<div class="qn-both-col">
        <div class="qn-both-head"><span class="qn-both-name">${esc(displayNameWithLast(student))}</span>${grade ? `<span class="qn-both-grade">${esc(grade)}</span>` : ''}</div>
        <p class="qn-both-text">${parts.join(' ')}</p>
      </div>`;
  }
  /**
   * @param {string} cid
   * @param {FvStudent} student
   * @param {string} text
   * @param {QnTwin} w
   */
  // html-safe: both comments, names and grades esc()'d per sentence
  function _bothHtml(cid, student, text, w) {
    var mine = /** @type {Record<number, boolean>} */ ({});
    var theirs = /** @type {Record<number, boolean>} */ ({});
    w.pairs.forEach(function (pr) {
      mine[pr[0]] = true;
      theirs[pr[1]] = true;
    });
    var other = plainComment((getStudentTermRating(cid, w.student.id, getTermId()) || {}).narrative || '');
    var gradeOf = function (/** @type {FvStudent} */ s) {
      var h = /** @type {any} */ (headerGrade)(cid, s.id, _facts(s, true), getTermId());
      return h && h.big ? h.big : '';
    };
    var g1 = gradeOf(student);
    var g2 = gradeOf(w.student);
    _facts(student, true);
    var n = CommentBank.numberWords(w.shared);
    return `<div class="qn-info qn-both" role="document">
      <div class="qn-info-top"><span class="qn-info-title" id="tq-both-title">Both Comments</span><span class="qn-sub">${esc(n.charAt(0).toUpperCase() + n.slice(1))} shared sentences are marked.</span><button type="button" class="qn-btn" data-action="tqCloseBoth">Done</button></div>
      <div class="qn-both-cols">${_bothColumn(student, text, mine, g1)}${_bothColumn(w.student, other, theirs, g2)}</div>
    </div>`;
  }
  function tqShowBoth() {
    var st = _current();
    var el = _box();
    if (!st) return;
    var text = el
      ? el.value
      : plainComment((getStudentTermRating(pageState._activeCourse, st.id, getTermId()) || {}).narrative || '');
    var w = nearTwin(pageState._activeCourse, st, text);
    if (!w) return;
    tqCloseBoth();
    var overlay = document.createElement('div');
    overlay.id = BOTH_ID;
    overlay.className = 'confirm-overlay qn-info-overlay';
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.setAttribute('aria-labelledby', 'tq-both-title');
    overlay.innerHTML = _bothHtml(pageState._activeCourse, st, text, w);
    overlay.addEventListener('click', function (e) {
      if (e.target === overlay) tqCloseBoth();
    });
    document.body.appendChild(overlay);
    var done = /** @type {HTMLElement | null} */ (overlay.querySelector('[data-action="tqCloseBoth"]'));
    if (done) done.focus();
  }
  function tqCloseBoth() {
    var o = document.getElementById(BOTH_ID);
    if (!o) return;
    o.remove();
    var link = /** @type {HTMLElement | null} */ (document.querySelector('[data-action="tqShowBoth"]'));
    if (link) link.focus();
  }

  /* The teacher's picks a draft is built with: the habit ratings and the
     focus. */
  /**
   * @param {string} cid
   * @param {FvStudent} student
   * @param {QnFacts} f
   * @param {string} [termId]
   */
  function _picksFor(cid, student, f, termId) {
    var rating = getStudentTermRating(cid, student.id, termId || getTermId()) || {};
    var meta = rating.draftMeta || {};
    return { habits: rating.habits || {}, focus: rating.focusSectionId || f.focusId, habitChoice: meta.habit_choice };
  }
  function _bankContext(/** @type {string} */ cid, /** @type {FvStudent} */ student, /** @type {QnFacts} */ f) {
    return CommentBank.context(/** @type {any} */ (f), _picksFor(cid, student, f));
  }

  /* Generate Comment: a draft from the bank, filled in for the student, in
     the box in place of what was there (typed in, so ⌘ Z brings the old
     text back). Each press gives another version; the student's own seed
     keeps the first draft the same between visits. */
  var _generated = /** @type {Record<string, number>} */ ({});
  // The last draft Generate wrote per student and report (as draft() gives
  // it), so choosing IE or goals can redraw a draft the teacher has not
  // edited, and a habit rating can redraw its habits sentence.
  var _lastDraft = /** @type {Record<string, QnDraft>} */ ({});
  // The Earlier Comment sentences Generate replaced, per comment: one that
  // comes back (⌘Z in the box) is the Earlier Comment's again, not a
  // sentence the teacher typed.
  var _replacedEarlier = /** @type {Record<string, Record<string, boolean>>} */ ({});
  // And the seed it was drafted with, so a class line's change can draft it
  // again with only that line different.
  var _lastSeed = /** @type {Record<string, number>} */ ({});
  function tqGenerate() {
    var st = _current();
    var el = _box();
    if (!st || !el) return;
    var termId = getTermId();
    var key = _rowKey(st);
    var f = _facts(st, true);
    // No marked work this term: nothing to draft from, so nothing is
    // drafted and the card says so.
    if (noMarkedWork(f)) {
      _noDraft[key] = true;
      var line = document.getElementById('tq-nodraft');
      var hint = /** @type {HTMLElement | null} */ (document.querySelector('#tq-empty .qn-empty-hint'));
      if (line) line.hidden = false;
      if (hint) hint.hidden = true;
      if (!line) rerender();
      return;
    }
    var n = (_generated[st.id] || 0) + 1;
    _generated[st.id] = n;
    // Sentences the teacher edited stay, as written, and so does the order
    // they set (plan PR 11b); every sentence they typed stays as a Your
    // Sentence row at its place in the order (keepTyped, the InsertRows
    // mockup), with the bank's parts filled in around it. A sentence not
    // known to be theirs (the Earlier Comment: saved before the app
    // recorded what they typed, or from the old generator) is replaced,
    // with Undo (Nov 3: such sentences stuck through every Generate).
    // The rows follow the box first, so a sentence just deleted (⌘A,
    // Delete, Generate at once) never comes back.
    clearTimeout(/** @type {number | undefined} */ (pageState._alignTimer));
    _alignNow();
    var rows = _rowsFor(st, f);
    // The comment being replaced, for the Undo toast.
    var before = String(el.value || '').trim() ? _snapshot(st) : null;
    var kept = /** @type {Record<string, string>} */ ({});
    rows.forEach(function (r) {
      if (r.edited && r.step && !kept[r.step]) kept[r.step] = r.text;
    });
    // The teacher's own meeting sentence stands for the Meeting part.
    var meet = meetingRowAt(rows, CommentBank.reportPath(/** @type {any} */ (f)));
    if (meet >= 0 && !kept.ieMeeting) kept.ieMeeting = rows[meet].text;
    var order = _ordered[key]
      ? rows
          .map(function (r) {
            return r.step;
          })
          .filter(Boolean)
      : undefined;
    var d = CommentBank.draft(_bankContext(pageState._activeCourse, st, f), {
      seed: CommentBank.seedFor(st.id + '|' + termId) + n,
      comments: _classmateComments(pageState._activeCourse, st.id, termId),
      // Each press gives another version: never the text already in the box.
      previous: el.value,
      // Last term's approved sentences are left out (its draft_meta).
      exclude: lastTermIds(pageState._activeCourse, st.id, termId),
      kept: kept,
      order: /** @type {any} */ (order),
    });
    if (!d.text) return;
    _lastDraft[key] = d;
    _lastSeed[key] = d.seed;
    _adoptDraft(key, d, true);
    if (!_ordered[key])
      _original[key] = d.sentences
        .map(function (/** @type {QnRaw} */ x) {
          return x.step;
        })
        .filter(Boolean);
    _writeRows(st);
    // Each press replaces the draft: Undo brings the last one back (⌘ Z
    // still works in the box too).
    // Sentences of the Earlier Comment are replaced too, and the toast
    // says so.
    var gone = rows.filter(function (r) {
      return r.earlier;
    });
    var earlierN = gone.length;
    if (earlierN) {
      var was = _replacedEarlier[key] || (_replacedEarlier[key] = {});
      gone.forEach(function (r) {
        was[r.text] = true;
        sentencesOf(r.text).forEach(function (t) {
          was[t] = true;
        });
      });
    }
    if (before && before.text !== el.value)
      _undoToast(
        st,
        earlierN
          ? 'Replaced, with ' + earlierN + (earlierN === 1 ? ' sentence' : ' sentences') + ' from the earlier comment.'
          : 'Replaced with a new version.',
        before,
      );
  }

  /* Whether the student has no marked work yet (a mark on none of
     the class's marked work), so Generate has nothing true to draft from.
     The IE comment, which is about the missing marks, still drafts. */
  var _noDraft = /** @type {Record<string, boolean>} */ ({}); // key: Generate was pressed with no marked work
  function noMarkedWork(/** @type {QnFacts} */ f) {
    var g = (f && f.grade) || {};
    if (g.basis === 'ie') return false;
    return !(g.marked && g.marked.mine > 0);
  }
  function _noDraftHtml(/** @type {FvStudent} */ student, /** @type {QnFacts} */ f) {
    if (!noMarkedWork(f)) return '';
    var shown = !!_noDraft[_rowKey(student)];
    return `<div class="qn-hint qn-nodraft" id="tq-nodraft" role="status"${shown ? '' : ' hidden'}>No marked work for ${esc(
      _first(student),
    )} yet, so there is nothing to draft from. You can write the comment yourself.</div>`;
  }

  /* Earlier reports with a comment, newest first, as tabs beside This Report. */
  function _earlierReports(/** @type {string} */ cid, /** @type {string} */ sid, /** @type {string} */ termId) {
    var n = Number(String(termId).replace(/\D/g, ''));
    var mine = (getTermRatings(cid) || {})[sid] || {};
    return Object.keys(mine)
      .filter(function (k) {
        var m = Number(String(k).replace(/\D/g, ''));
        return /^term-\d+$/.test(k) && m < n && plainComment(mine[k].narrative).trim();
      })
      .sort(function (a, b) {
        return Number(b.replace(/\D/g, '')) - Number(a.replace(/\D/g, ''));
      });
  }

  var COPY_ICON =
    '<svg width="13" height="13" viewBox="0 0 13 13" fill="none" stroke="currentColor" stroke-width="1.3" aria-hidden="true"><rect x="4" y="4" width="7.5" height="7.5" rx="1.5"></rect><path d="M8.5 4 V2.5 A1 1 0 0 0 7.5 1.5 H2.5 A1 1 0 0 0 1.5 2.5 V7.5 A1 1 0 0 0 2.5 8.5 H4"></path></svg>';

  function tqCommentTab(/** @type {string} */ tab) {
    tqSaveCurrentIfNeeded();
    pageState._commentTab = tab || 'this';
    rerender();
  }

  /* ── IE, language goals and IEP goals (plan PR 3) ────────── */

  /* What the Teacher Comment card's switch offers: { ie, goals, basis }.
     IE when the student has marks on fewer than half the class's marked
     work (CommentBank.ieOffered), unless calc.js already reports IE (that
     path needs no switch); Language Goals for an ELL designation and IEP
     Goals for an IEP; a stored choice always stays on offer so it can be
     undone. Nothing in a Proficiency class. */
  function basisChoices(/** @type {QnFacts} */ f) {
    var g = f.grade || {};
    var basis = g.basis || 'grade';
    var ie = basis === 'ie' || (CommentBank.ieOffered(/** @type {any} */ (f)) && g.letter !== 'IE');
    var goals = CommentBank.goalsOffered(/** @type {any} */ (f));
    if ((basis === 'language_goals' || basis === 'iep_goals') && goals.indexOf(basis) < 0) goals = goals.concat(basis);
    return { ie: ie, goals: goals, basis: basis };
  }

  var BASIS_LABEL = /** @type {Record<string, string>} */ ({
    grade: 'Letter Grade',
    ie: 'IE',
    language_goals: 'Language Goals',
    iep_goals: 'IEP Goals',
  });
  var BASIS_TIP = /** @type {Record<string, string>} */ ({
    ie: 'Report IE. The comment then must give the problem, a plan, a deadline and a chance to meet.',
    language_goals: 'No letter grade. The comment must say the student is assessed against language goals.',
    iep_goals: 'No letter grade. The comment must say the student is assessed against the goals in the IEP.',
  });

  /* The line beside the switch, per choice on offer, in plain sentences. */
  function _basisLines(/** @type {FvStudent} */ student, /** @type {QnFacts} */ f, /** @type {QnBasisChoices} */ c) {
    var first = student.firstName || displayNameFirst(student);
    var p = ReportBlocks.getPronouns(student);
    var m = (f.grade && f.grade.marked) || { mine: 0, all: 0 };
    var they = p.subj === 'they';
    var lines = [];
    if (c.ie && CommentBank.ieOffered(/** @type {any} */ (f)))
      lines.push(
        'Only ' +
          m.mine +
          ' of ' +
          m.all +
          ' assignments are marked. You can report IE (Insufficient Evidence) instead of a letter grade.',
      );
    if (c.goals.indexOf('language_goals') >= 0)
      lines.push(
        first +
          ' has an ELL designation. If ' +
          p.poss +
          ' English level keeps ' +
          p.obj +
          ' from showing the learning, assess ' +
          p.obj +
          ' against ' +
          p.poss +
          ' language goals instead of a letter grade.',
      );
    if (c.goals.indexOf('iep_goals') >= 0)
      lines.push(
        first +
          ' has an IEP. If ' +
          p.subj +
          (they ? ' are' : ' is') +
          ' working on the goals in ' +
          p.poss +
          ' IEP instead of the course, assess ' +
          p.obj +
          ' against those goals instead of a letter grade.',
      );
    return lines;
  }

  /* The switch at the top of the Teacher Comment card: "Letter Grade | IE",
     "Letter Grade | Language Goals" or "Letter Grade | IEP Goals" (one
     group when more than one is on offer). Letter Grade is the default. */
  function _basisHtmlBare(/** @type {string} */ cid, /** @type {FvStudent} */ student, /** @type {QnFacts} */ f) {
    var c = basisChoices(f);
    var pending = c.ie && pageState._iePending === _rowKey(student);
    var opts = ['grade'];
    if (c.ie) opts.push('ie');
    opts = opts.concat(c.goals);
    if (opts.length < 2) return '';
    var lg = getCourseLetterData(cid, student.id);
    var m = (f.grade && f.grade.marked) || { mine: 0 };
    var letterTip =
      c.ie && lg && lg.S && lg.R != null
        ? 'Report ' + lg.S + ' ' + lg.R + '% from the ' + m.mine + ' marked assignments.'
        : 'Report a letter grade, as for every other student.';
    var btns = opts
      .map(function (b) {
        // IE waiting for its date: shown as picked, not yet saved.
        var wait = pending && b === 'ie';
        var on = !pending && c.basis === b;
        return `<button type="button" role="radio" class="seg-btn${wait ? ' pending' : ''}" aria-checked="${on}" data-action="tqSetBasis" data-basis="${b}" title="${esc(wait ? IE_PENDING_TIP : b === 'grade' ? letterTip : BASIS_TIP[b])}">${esc(BASIS_LABEL[b])}</button>`;
      })
      .join('');
    var lines = _basisLines(student, f, c)
      .concat(pending ? [IE_PENDING_LINE] : [])
      .map(function (t) {
        return `<span>${esc(t)}</span>`;
      })
      .join('');
    return `<div class="qn-basis${pending ? ' has-cal' : ''}" id="tq-basis">
      <span class="qn-basis-text">${lines}</span>
      <div class="seg seg-sm qn-basis-seg" role="radiogroup" aria-label="${c.ie ? 'Report this term as' : 'Assess this student against'}">${btns}</div>
      ${pending ? _calendarHtml('') : ''}
    </div>`;
  }

  /* IE chosen with no deadline yet: nothing is saved until a date is
     picked (an IE without its date would stay on this device only). The
     calendar opens at once and the switch shows IE waiting; Escape, a click
     outside or Letter Grade leaves Letter Grade. */
  pageState._iePending = null; // the student's row key while IE waits for its date
  var IE_PENDING_TIP = 'IE once you pick the deadline. Press Escape to keep Letter Grade.';
  var IE_PENDING_LINE = 'Pick the deadline to report IE. Until then the report shows the letter grade.';
  function _cancelIePending() {
    if (!pageState._iePending) return false;
    pageState._iePending = null;
    pageState._cal = null;
    rerender();
    _focusSel('#tq-basis [data-basis="ie"]');
    return true;
  }

  /* A choice on the switch: saved with the deadline for this report (the
     report and gradebook read it), then the screen redraws. IE with no
     deadline yet waits for the date (_iePending): picking it saves both
     together. A comment Generate wrote and the teacher has not edited is
     written again for the new path; an edited one is left as it is. */
  function tqSetBasis(/** @type {string} */ basis) {
    var st = _current();
    if (!st || !BASIS_LABEL[basis]) return;
    tqSaveCurrentIfNeeded();
    var termId = getTermId();
    var rating = getStudentTermRating(pageState._activeCourse, st.id, termId) || {};
    if (pageState._iePending && basis !== 'ie') _cancelIePending();
    if ((rating.reportingBasis || 'grade') === basis) return;
    // A saved date that has passed or falls after the school year counts
    // as none.
    if (basis === 'ie' && !CommentBank.deadlineOk(pageState._activeCourse, rating.ieDeadline, _today())) {
      pageState._iePending = _rowKey(st);
      pageState._cal = { month: _deadlineRange().min.slice(0, 7) };
      pageState._calDay = _deadlineRange().min;
      rerender();
      _focusAny(['#tq-cal .qn-cal-day:not([disabled])', '#tq-cal']);
      return;
    }
    var text = plainComment(rating.narrative || '').trim();
    var last = _lastDraft[pageState._activeCourse + '|' + st.id + '|' + termId];
    var redraft = !!text && !!last && text === last.text.trim();
    upsertTermRating(pageState._activeCourse, st.id, termId, {
      reportingBasis: basis,
      ieDeadline: rating.ieDeadline || null,
    });
    pageState._cal = null;
    _facts(st, true);
    rerender();
    if (redraft) tqGenerate();
  }

  /* ── Checks before approving ─────────────────────────────── */

  /* ── Sentences that no longer match the gradebook ───────── */

  /* The comment's bank sentences checked against today's facts before
     approval (CommentBank.verify, through staleness on the record the
     approval would keep): a sentence whose claim fails shows on its row
     what it says and what is true now, with Use the New Sentence or Keep as
     Written, and pressing Approve and Next goes to it until each is chosen. A sentence
     the teacher edited, wrote or kept is theirs and is not checked. An
     approved comment shows the same on the Teacher Comment card instead
     (staleFor). Each: { row, before, after, id }. */
  pageState._claimCache = {};
  function claimChanges(/** @type {FvStudent} */ st) {
    if (!st) return [];
    var termId = getTermId();
    var r = getStudentTermRating(pageState._activeCourse, st.id, termId) || {};
    if (r.approvedAt) return [];
    var f = _facts(st);
    var rows = _rowsFor(st, f);
    if (!rows.length) return [];
    var at = /** @type {number[]} */ ([]);
    rows.forEach(function (x, i) {
      if (String(x.text || '').trim()) at.push(i);
    });
    // A sentence kept as approved before stays kept (as metaFor keeps it).
    var meta = CommentBank.draftMeta(/** @type {any} */ (rows), /** @type {any} */ (f), { prev: r.draftMeta || null });
    var key = _rowKey(st);
    var picks = _picksFor(pageState._activeCourse, st, f, termId);
    var sig =
      JSON.stringify([
        meta.sentences,
        picks,
        (r.draftMeta || {}).name || '',
        (r.draftMeta || {}).name_kept || [],
        (r.draftMeta || {}).grade_kept || [],
      ]) +
      '\u0000' +
      meta.facts_hash +
      '\u0000' +
      displayNameFirst(st);
    var hit = pageState._claimCache[key + '|' + _scoreSetKey()];
    if (hit && hit.sig === sig) return hit.v;
    var stale = /** @type {QnStale | null} */ (CommentBank.staleness(meta, /** @type {any} */ (f), picks, {}));
    var v = ((stale && stale.changes) || [])
      .filter(function (c) {
        return c.kind === 'marks' && at[/** @type {number} */ (c.i)] != null;
      })
      .map(function (c) {
        return /** @type {QnClaim} */ ({
          row: at[/** @type {number} */ (c.i)],
          before: c.before,
          after: c.after,
          id: c.id || null,
        });
      });
    // A sentence that still calls the student by the name before an Edit
    // Student change, typed and edited ones too: a name is a word, not
    // the teacher's wording. One kept as written is theirs.
    var was = nameWas(r, st, rows);
    if (was) {
      var now = displayNameFirst(st);
      // Kept with Keep as Approved or Keep as Written (draft_meta.name_kept).
      var nameKept = r.draftMeta && Array.isArray(r.draftMeta.name_kept) ? r.draftMeta.name_kept : [];
      rows.forEach(function (x, i) {
        var shown = v.some(function (c) {
          return c.row === i;
        });
        if (shown || x.kept || x.classLine || nameKept.indexOf(x.text) >= 0 || !_holdsName(x.text, was)) return;
        v.push({
          row: i,
          before: x.text,
          after: _renamed(x.text, /** @type {string} */ (was), now),
          id: null,
          kind: 'name',
        });
      });
      v.sort(function (a, b) {
        return a.row - b.row;
      });
    }
    // An Earlier Comment sentence that gives a letter grade or an overall %
    // the gradebook does not show (Nov 3: "Academically, … has a C- (58.3%)
    // overall" sat under a C+ grade sentence). The teacher's own sentences
    // are theirs and never checked ("don't block users from custom
    // actions"); one kept as written becomes theirs (draft_meta.grade_kept).
    var g = f.grade || {};
    var gradeKept = r.draftMeta && Array.isArray(r.draftMeta.grade_kept) ? r.draftMeta.grade_kept : [];
    rows.forEach(function (x, i) {
      if (x.kept || !x.earlier) return;
      if (gradeKept.indexOf(x.text) >= 0 || !gradeClaimWrong(x.text, g, (COURSES[pageState._activeCourse] || {}).name))
        return;
      if (
        v.some(function (c) {
          return c.row === i;
        })
      )
        return;
      v.push({ row: i, before: x.text, after: null, id: null, kind: 'grade', now: g.letter + ' · ' + g.pct + '%' });
    });
    v.sort(function (a, b) {
      return a.row - b.row;
    });
    pageState._claimCache[key + '|' + _scoreSetKey()] = { sig: sig, v: v };
    return v;
  }

  /* Whether a sentence states a course letter grade, or an overall %, other
     than the gradebook's (g, the facts' grade). Only in a class with letter
     grades. A letter counts only in a sentence about the course grade
     ("overall", "this term", "grade", "standing", "average", "mark"), and
     never when it is a piece's ("an A on the essay") or an initial ("A.
     Singh"). A % counts only beside a letter ("C- (58.3%)") or after
     "overall" or "average", never a piece's ("90% on the unit test"). */
  var GRADE_SAID_RE =
    /(?:^|[\s(])(?:[Aa]n?|earns?|earned|earning|has|had|have|got|gets|getting|of|is|at|with|receives?|received|receiving)\s+(?:an?\s+)?(A|B|C|F|IE)([+\u2212-]?)(?=$|[\s,;:!?()]|\.(?!\s*[A-Z]))/g;
  var GRADE_CONTEXT_RE =
    /\b(overall|this term|so far|grade|standing|average|mark|in the course|in this course|for the term|for the year)\b/i;
  var PIECE_AFTER_RE =
    /^\s*(?:\([^)]*\)\s*)?(?:on|in|for)\s+(?:the|her|his|their|a|an|this|that|my|each|every)\b(?!\s+(?:course|class|term|year)\b)/i;
  /**
   * @param {string} text
   * @param {QnGrade} g
   * @param {string | undefined} course
   */
  function gradeClaimWrong(text, g, course) {
    if (!g || g.letter == null || g.mode === 'proficiency') return false;
    var t = String(text || '');
    // "a C- in History 12" is about the course grade too.
    var inCourse = !!course && t.toLowerCase().indexOf('in ' + String(course).toLowerCase()) >= 0;
    if (!inCourse && !GRADE_CONTEXT_RE.test(t)) return false;
    var m;
    GRADE_SAID_RE.lastIndex = 0;
    while ((m = GRADE_SAID_RE.exec(t))) {
      if (PIECE_AFTER_RE.test(t.slice(m.index + m[0].length))) continue;
      var letter = m[1] + (m[2] === '\u2212' ? '-' : m[2] || '');
      if (letter !== String(g.letter)) return true;
    }
    if (g.pct == null || g.pct === '') return false;
    var pctRe =
      /(?:[ABCF][+\u2212-]?\s*\(\s*(\d{1,3}(?:\.\d+)?)\s?%\s*\))|(?:\b(?:overall|average)\b[^.%\d]{0,30}(\d{1,3}(?:\.\d+)?)\s?%)|(?:(\d{1,3}(?:\.\d+)?)\s?%\s+overall)/gi;
    var p;
    while ((p = pctRe.exec(t))) {
      var after = t.slice(p.index + p[0].length);
      if (PIECE_AFTER_RE.test(after)) continue;
      var n = Number(p[1] || p[2] || p[3]);
      if (Math.abs(n - Number(g.pct)) >= 0.5) return true;
    }
    return false;
  }
  /* An approved comment with a sentence that no longer matches: Approve
     and Next waits for Keep as Approved or Use the New Sentence. */
  function _approvedChanged(/** @type {FvStudent} */ st) {
    var r = getStudentTermRating(pageState._activeCourse, st.id, getTermId()) || {};
    var stale = r.approvedAt ? staleFor(pageState._activeCourse, st) : null;
    return (
      !!stale &&
      stale.changes.some(function (c) {
        return c.kind === 'marks' || c.kind === 'pronouns' || c.kind === 'name';
      })
    );
  }

  /* What a row says and what is true now, under the row (the marks-changed
     board of the States mockup, for a comment not yet approved). */
  function _claimHtml(/** @type {QnClaim} */ c) {
    if (c.kind === 'grade')
      return `<div class="qn-stale qn-claim" data-claim-row="${c.row}">
        <div class="qn-stale-change">
          <div class="qn-stale-line"><span class="qn-stale-label">Written</span><span class="qn-stale-was">${esc(c.before)}</span></div>
          <div class="qn-stale-line"><span class="qn-stale-label">Now true</span><span class="qn-stale-now">The gradebook shows ${esc(c.now)}.</span></div>
          <div class="qn-stale-foot"><span class="qn-stale-grade">This sentence gives a grade the gradebook does not show.</span><button type="button" class="qn-stale-keep" data-action="tqClaim" data-do="keep" data-row="${c.row}" title="Keeps the sentence as it is written. It is yours, and it is not checked again.">Keep as Written</button><button type="button" class="qn-stale-use" data-action="tqClaim" data-do="use" data-row="${c.row}" title="Takes this sentence out of the comment. Undo puts it back.">Remove It</button></div>
        </div>
      </div>`;
    var now = c.after
      ? `<span class="qn-stale-now">${esc(c.after)}</span>`
      : '<span class="qn-stale-none">Leave this sentence out.</span>';
    return `<div class="qn-stale qn-claim" data-claim-row="${c.row}">
        <div class="qn-stale-change">
          <div class="qn-stale-line"><span class="qn-stale-label">Written</span><span class="qn-stale-was">${esc(c.before)}</span></div>
          <div class="qn-stale-line"><span class="qn-stale-label">Now true</span>${now}</div>
          <div class="qn-stale-foot"><span class="qn-stale-grade">${c.kind === 'name' ? 'The student’s name changed after this sentence was written.' : 'This sentence no longer matches the gradebook.'}</span><button type="button" class="qn-stale-keep" data-action="tqClaim" data-do="keep" data-row="${c.row}" title="Keeps the sentence as it is written. It is yours, and it is not checked again.">Keep as Written</button><button type="button" class="qn-stale-use" data-action="tqClaim" data-do="use" data-row="${c.row}" title="Puts the sentence that is true now in the comment.">Use the New Sentence</button></div>
        </div>
      </div>`;
  }

  /* Use the New Sentence or Keep as Written on row i of the student on
     screen. */
  function tqClaim(/** @type {string} */ what, /** @type {string | number} */ i) {
    var st = _current();
    if (!st || _resync(st)) return;
    tqSaveCurrentIfNeeded();
    var key = _rowKey(st);
    var f = _facts(st, true);
    i = Number(i);
    var c = claimChanges(st).find(function (x) {
      return x.row === i;
    });
    var rows = (_rowsFor(st, f) || []).slice();
    if (!c || !rows[i]) return rerender();
    if (what === 'keep') {
      rows[i] = Object.assign({}, rows[i], { kept: true });
      _rows[key] = rows;
      // A sentence kept with the old name stays kept after a reload.
      var r0 = getStudentTermRating(pageState._activeCourse, st.id, getTermId()) || {};
      if (c.kind === 'name' && r0.draftMeta)
        upsertTermRating(pageState._activeCourse, st.id, getTermId(), {
          draftMeta: Object.assign({}, r0.draftMeta, {
            name_kept: (Array.isArray(r0.draftMeta.name_kept) ? r0.draftMeta.name_kept : []).concat(c.before),
          }),
        });
      // A grade kept as written stays kept, and the sentence is the
      // teacher's (an Earlier Comment one too).
      if (c.kind === 'grade') {
        rows[i] = Object.assign({}, rows[i], rows[i].earlier ? { earlier: false, edited: true, drafted: null } : {});
        var m0 = r0.draftMeta || { v: 1, sentences: [] };
        upsertTermRating(pageState._activeCourse, st.id, getTermId(), {
          draftMeta: Object.assign({}, m0, {
            grade_kept: (Array.isArray(m0.grade_kept) ? m0.grade_kept : []).concat(c.before),
            teacher_text: teacherText(rows),
          }),
        });
      }
      _syncRequired();
      syncApprove();
      _focusAny([
        '#tq-sentences [data-claim-row] .qn-stale-use',
        '#tq-sentences [data-row="' + i + '"] .qn-srow-handle[tabindex]',
      ]);
      return;
    }
    if (what !== 'use') return;
    var undo = c.kind === 'grade' ? _snapshot(st) : null;
    if (c.kind === 'name') {
      // The row's own words with the name now; a bank sentence is named by
      // the realiser with the student as they are now.
      var renamed = Object.assign(
        {},
        pronounsChanged([rows[i]], /** @type {any} */ (_bankContext(pageState._activeCourse, st, f)))[0],
        {
          text: c.after,
        },
      );
      if (!renamed.edited) renamed.drafted = c.after;
      rows[i] = renamed;
    } else if (!c.after) rows.splice(i, 1);
    else {
      var s = c.id ? _bankById(c.id) : null;
      var row = s
        ? rowFromSentence(s, /** @type {any} */ (_bankContext(pageState._activeCourse, st, f)), rows[i].step, i === 0)
        : null;
      rows[i] = row || Object.assign({}, rows[i], { edited: false });
      rows[i].text = rows[i].drafted = c.after;
    }
    _rows[key] = rows;
    _writeRows(st);
    if (undo) _undoToast(st, 'Removed from the comment.', undo);
    _syncRequired();
    syncApprove();
    _focusAny(['#tq-sentences [data-claim-row] .qn-stale-use', '#tq-approve-next']);
  }

  /* What would print wrong if Approve and Next went ahead for the student
     on screen: 'deadline' until an IE's deadline is picked, 'claims' while
     a sentence no longer matches the gradebook. The button is never off:
     pressing it with a blocker goes to the box that needs the teacher
     (_pointAtBlocker). The length never blocks. */
  function approveBlockers(/** @type {FvStudent | null} */ st) {
    if (!st) return [];
    var f = _facts(st);
    var out = [];
    if (CommentBank.reportPath(/** @type {any} */ (f)) === 'ie' && !_pickedDeadline(f))
      out.push(_staleDeadline(f) ? 'deadlineRange' : 'deadline');
    if (claimChanges(st).length || _approvedChanged(st)) out.push('claims');
    return out;
  }

  /* Pressing Approve and Next with a blocker: scroll to the box that needs
     the teacher, focus its control and draw its attention ring once. */
  function _pointAtBlocker(/** @type {string[]} */ blocked) {
    var date = blocked.indexOf('deadline') >= 0 || blocked.indexOf('deadlineRange') >= 0;
    var sels = date
      ? ['#tq-deadline-btn']
      : ['#tq-sentences [data-claim-row] .qn-stale-use', '#tq-stale .qn-stale-keep', '#tq-stale .qn-stale-use'];
    var ctrl = /** @type {HTMLElement | null} */ (null);
    sels.some(function (sel) {
      ctrl = /** @type {HTMLElement | null} */ (document.querySelector(sel));
      return !!ctrl;
    });
    if (!ctrl) return;
    var box = /** @type {HTMLElement} */ (
      ctrl.closest('.qn-box') || ctrl.closest('[data-claim-row], #tq-stale, .qn-req-row') || ctrl
    );
    var calm = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    if (box.scrollIntoView) box.scrollIntoView({ block: 'center', behavior: calm ? 'auto' : 'smooth' });
    if (ctrl.focus) ctrl.focus({ preventScroll: true });
    box.classList.remove('qn-attn');
    void box.offsetWidth;
    box.classList.add('qn-attn');
    setTimeout(function () {
      box.classList.remove('qn-attn');
    }, 1400);
  }

  var APPROVE_TIP = 'Saves this comment to the report card and opens the next student. ⌘ Return';
  function syncApprove() {
    var btn = document.getElementById('tq-approve-next');
    if (!btn) return;
    ReportToolbar.setApprove(btn, approveBlockers(_current()).length > 0, APPROVE_TIP);
  }

  /* ── The deadline calendar ───────────────────────────────── */

  /* The school year the deadline is picked in: the class's first reporting
     term's start to its last term's end; with no terms, September 1 to June
     30 of the school year today falls in. { start, end } as YYYY-MM-DD. */
  function schoolYear(/** @type {string} */ cid, /** @type {string} */ today) {
    return CommentBank.schoolYear(cid, today);
  }

  function _today() {
    return typeof courseToday === 'function'
      ? courseToday(pageState._activeCourse)
      : new Date().toISOString().slice(0, 10);
  }
  function _pad(/** @type {number} */ n) {
    return (n < 10 ? '0' : '') + n;
  }
  function _ymd(/** @type {number} */ y, /** @type {number} */ m, /** @type {number} */ d) {
    return y + '-' + _pad(m) + '-' + _pad(d);
  }
  /* "January 26" for a YYYY-MM-DD. */
  function _longDay(/** @type {string} */ iso) {
    var d = parseLocalDate(iso);
    return isNaN(/** @type {number} */ (/** @type {unknown} */ (d)))
      ? ''
      : d.toLocaleDateString('en-US', { month: 'long', day: 'numeric' });
  }

  pageState._cal = null; // { month: 'YYYY-MM' } while the calendar is open

  /* The days a deadline can fall on: from today (or the year's start) to
     the end of the school year. */
  function _deadlineRange() {
    return CommentBank.deadlineRange(pageState._activeCourse, _today());
  }
  /* The deadline picked for the student, '' while none is picked or the
     saved one cannot stand (passed, or after the school year). */
  function _pickedDeadline(/** @type {QnFacts} */ f) {
    var g = (f && f.grade) || {};
    return g.ieDeadline && g.ieDeadlineOk !== false ? g.ieDeadline : '';
  }
  /* A saved deadline that has passed or falls after the school year. */
  function _staleDeadline(/** @type {QnFacts} */ f) {
    var g = (f && f.grade) || {};
    return !!g.ieDeadline && g.ieDeadlineOk === false;
  }
  /* The plain line for a deadline that cannot stand. */
  function _rangeLine() {
    return 'Pick a deadline from today to ' + _longDay(_deadlineRange().max) + '.';
  }

  function _calendarHtml(/** @type {string} */ picked) {
    if (!pageState._cal) return '';
    var range = _deadlineRange();
    var y = Number(pageState._cal.month.slice(0, 4));
    var mo = Number(pageState._cal.month.slice(5, 7));
    var first = new Date(y, mo - 1, 1);
    var days = new Date(y, mo, 0).getDate();
    var title = first.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
    var cells = '';
    for (var i = 0; i < first.getDay(); i++) cells += '<span></span>';
    for (var d = 1; d <= days; d++) {
      var iso = _ymd(y, mo, d);
      var dow = new Date(y, mo - 1, d).getDay();
      var out = iso < range.min || iso > range.max;
      var cls = 'qn-cal-day' + (iso === picked ? ' on' : '') + (dow === 0 || dow === 6 ? ' weekend' : '');
      cells += `<button type="button" class="${cls}" data-action="tqPickDeadline" data-date="${iso}"${out ? ' disabled' : ''} aria-label="${esc(_longDay(iso))}"${iso === picked ? ' aria-pressed="true"' : ''}>${d}</button>`;
    }
    var prevOk = pageState._cal.month > range.min.slice(0, 7);
    var nextOk = pageState._cal.month < range.max.slice(0, 7);
    // The note names the last day that can be picked: the school year's
    // last day, in every term (the plan: limited to the school year).
    var note = `<span class="qn-cal-note">Pick a date on or before ${esc(_longDay(range.max))}.</span>`;
    return `<div class="qn-cal" role="dialog" aria-label="Pick a deadline" id="tq-cal" tabindex="-1">
      <div class="qn-cal-top"><span class="qn-cal-title">${esc(title)}</span>
        <span class="qn-cal-nav"><button type="button" data-action="tqDeadlineMonth" data-dir="-1" aria-label="Previous month" title="Previous month"${prevOk ? '' : ' disabled'}>‹</button><button type="button" data-action="tqDeadlineMonth" data-dir="1" aria-label="Next month" title="Next month"${nextOk ? '' : ' disabled'}>›</button></span></div>
      <div class="qn-cal-week" aria-hidden="true"><span>S</span><span>M</span><span>T</span><span>W</span><span>T</span><span>F</span><span>S</span></div>
      <div class="qn-cal-grid">${cells}</div>
      ${note}
    </div>`;
  }

  function tqOpenDeadline() {
    var st = _current();
    if (!st) return;
    // A saved date that has passed or falls after the school year is not
    // picked: the calendar opens on today's month, with its days to pick.
    var picked = _pickedDeadline(_facts(st));
    var range = _deadlineRange();
    var start = picked || range.min;
    pageState._cal = { month: start.slice(0, 7) };
    _syncRequired();
    // The focus stays in the calendar: the picked day, else the first that
    // can be picked, else the calendar itself.
    var on = /** @type {HTMLElement | null} */ (
      document.querySelector('#tq-cal .qn-cal-day.on') ||
        document.querySelector('#tq-cal .qn-cal-day:not([disabled])') ||
        document.getElementById('tq-cal')
    );
    pageState._calDay = (on && on.dataset && on.dataset.date) || picked || range.min;
    if (on) on.focus();
  }
  function tqCloseDeadline() {
    if (!pageState._cal) return;
    if (_cancelIePending()) return;
    pageState._cal = null;
    _syncRequired();
    var b = document.getElementById('tq-deadline-btn');
    if (b) b.focus();
  }
  function tqDeadlineMonth(/** @type {string | number} */ dir) {
    if (!pageState._cal) return;
    var y = Number(pageState._cal.month.slice(0, 4));
    var m = Number(pageState._cal.month.slice(5, 7)) + (Number(dir) || 0);
    if (m < 1) {
      m = 12;
      y--;
    } else if (m > 12) {
      m = 1;
      y++;
    }
    pageState._cal.month = y + '-' + _pad(m);
    if (pageState._iePending) rerender();
    else _syncRequired();
    // The focus stays in the calendar (the card was drawn again): on the
    // button pressed, else (at the end of the range) the same day number in
    // the new month, else its first day that can be picked, else the
    // calendar itself. So ↑ and ↓ never move to another student.
    var day = _ymd(
      y,
      m,
      Math.min(Number(String(pageState._calDay || '').slice(8, 10)) || 1, new Date(y, m, 0).getDate()),
    );
    _focusAny([
      '#tq-cal [data-dir="' + (Number(dir) < 0 ? -1 : 1) + '"]:not([disabled])',
      '#tq-cal .qn-cal-day[data-date="' + day + '"]:not([disabled])',
      '#tq-cal .qn-cal-day:not([disabled])',
      '#tq-cal',
    ]);
  }
  // The day the calendar opened on (the picked day, else the first that
  // can be picked), for the same day number in another month.
  pageState._calDay = null;

  /* Whether a sentence holds the date as the comment says it (`was`:
     "December 18", or [date] until one is picked), as a whole: "December 1"
     is not in "December 18". */
  function _holdsDate(/** @type {string} */ text, /** @type {string} */ was) {
    if (!was) return false;
    var at = String(text || '').indexOf(was);
    while (at >= 0) {
      if (!/[0-9]/.test(text.charAt(at + was.length))) return true;
      at = text.indexOf(was, at + 1);
    }
    return false;
  }
  /* The deadline sentence in a comment, whichever IE Deadline frame it is:
     the drafted sentence of that step (this session's draft, else the rows),
     never one the teacher edited; else, of the sentences of the text that
     hold the date, one that also says "IE" before any other, so a date the
     teacher typed elsewhere in the comment is left alone. '' when none
     holds it. */
  /**
   * @param {string} text
   * @param {string} was
   * @param {QnDraft | undefined} last
   * @param {QnRow[]} rows
   */
  function _deadlineSentence(text, was, last, rows) {
    var drafted = ((last && last.sentences) || rows || []).find(function (x) {
      return x.step === 'ieDeadline' && !x.edited && !x.kept && _holdsDate(x.text, was);
    });
    if (drafted && text.indexOf(drafted.text) >= 0) return drafted.text;
    var holds = String(text || '')
      .split(/(?<=[.!?][”"]?)\s+/)
      .filter(function (x) {
        return _holdsDate(x, was);
      });
    return (
      holds.find(function (x) {
        return /\bIE\b/.test(x);
      }) ||
      holds[0] ||
      ''
    );
  }

  /* Where the Deadline sentence goes among the rows: after the Plan, else
     before the Support, Meeting or Closing row, else last (the IEPath
     mockup's order: Plan, Deadline, Support, Meeting). */
  function deadlineAt(/** @type {QnRow[]} */ rows) {
    var at = -1;
    rows.forEach(function (r, i) {
      if (r.step === 'iePlan') at = i + 1;
    });
    if (at >= 0) return at;
    at = rows.findIndex(function (r) {
      return r.step === 'support' || r.step === 'ieMeeting' || r.step === 'closer';
    });
    return at >= 0 ? at : rows.length;
  }

  /* The Deadline sentence's row once a date is picked: the frame a draft
     would use for the student now (the class's usage counted, last term's
     sentences left out), filled with the date. null when none fits. */
  function _deadlineRow(/** @type {FvStudent} */ st, /** @type {QnFacts} */ f) {
    var ctx = _bankContext(pageState._activeCourse, st, f);
    var termId = getTermId();
    var key = _rowKey(st);
    var d = CommentBank.draft(ctx, {
      quiet: true,
      seed: _lastSeed[key] || CommentBank.seedFor(st.id + '|' + termId) + 1,
      comments: _classmateComments(pageState._activeCourse, st.id, termId),
      exclude: lastTermIds(pageState._activeCourse, st.id, termId),
    });
    var x = (d.sentences || []).find(function (/** @type {QnRaw} */ y) {
      return y.step === 'ieDeadline';
    });
    var s = x
      ? _bankById(x.id)
      : CommentBank.stepPool(_stepDef('ieDeadline'), ctx, /** @type {any} */ (COMMENT_BANK))[0];
    return s ? rowFromSentence(s, /** @type {any} */ (ctx), 'ieDeadline') : null;
  }

  /* The rows written as the comment and saved, without the box (the screen
     redraws after). */
  function _saveRows(/** @type {FvStudent} */ st, /** @type {QnRow[]} */ rows) {
    var key = _rowKey(st);
    _rows[key] = rows;
    var text = composeRows(rows);
    upsertTermRating(
      pageState._activeCourse,
      st.id,
      getTermId(),
      _withName(pageState._activeCourse, st.id, getTermId(), { narrative: text }),
    );
    _syncLast(key, rows, text);
  }

  /* A day picked: saved with the reporting basis for this report. The
     comment has no Deadline sentence until then: picking the first date
     puts it in at its place (deadlineAt); a new date replaces the date in
     that sentence only (the date picked before, as a whole), whichever
     frame it is. */
  function tqPickDeadline(/** @type {string} */ iso) {
    var st = _current();
    if (!st || !/^\d{4}-\d{2}-\d{2}$/.test(String(iso))) return;
    var range = _deadlineRange();
    if (iso < range.min || iso > range.max) return;
    tqSaveCurrentIfNeeded();
    var termId = getTermId();
    var rating = getStudentTermRating(pageState._activeCourse, st.id, termId) || {};
    var was = CommentBank.deadlineText(rating.ieDeadline);
    var now = CommentBank.deadlineText(iso);
    // IE waiting for this date: the choice and the date saved together. A
    // comment Generate wrote and the teacher has not edited is written again
    // for the IE path (tqSetBasis).
    var pending = pageState._iePending === _rowKey(st);
    var redraft = false;
    if (pending) {
      var t0 = plainComment(rating.narrative || '').trim();
      var last0 = _lastDraft[_rowKey(st)];
      redraft = !!t0 && !!last0 && t0 === last0.text.trim();
      pageState._iePending = null;
    }
    upsertTermRating(pageState._activeCourse, st.id, termId, {
      reportingBasis: pending ? 'ie' : rating.reportingBasis || 'grade',
      ieDeadline: iso,
    });
    var f = _facts(st, true);
    if (redraft) {
      pageState._cal = null;
      rerender();
      tqGenerate();
      _focusSel('#tq-deadline-btn');
      return;
    }
    var text = _shownText(getStudentTermRating(pageState._activeCourse, st.id, termId));
    var key = _rowKey(st);
    var last = _lastDraft[key];
    var rows = text.trim() ? _rowsFor(st, f) : [];
    var before = was ? _deadlineSentence(text, was, last, rows) : '';
    var after = before ? before.replace(was, now) : '';
    if (before && after !== before && text.indexOf(before) >= 0) {
      upsertTermRating(pageState._activeCourse, st.id, termId, { narrative: text.replace(before, after) });
      if (last) {
        last.text = last.text.replace(before, after);
        last.sentences.forEach(function (x) {
          if (x.text !== before) return;
          x.text = after;
          // Its realiser tokens hold the old date: keep the new text as written.
          delete x.toks;
        });
        _adoptDraft(key, last);
      } else if (_rows[key]) {
        _rows[key].forEach(function (r) {
          if (r.text !== before) return;
          r.text = r.drafted = after;
          if (r.raw) delete r.raw.toks;
        });
      }
    } else if (
      !before &&
      rows.length &&
      CommentBank.reportPath(/** @type {any} */ (f)) === 'ie' &&
      !rows.some(function (r) {
        return r.step === 'ieDeadline';
      })
    ) {
      // No Deadline sentence yet: it goes in at its place, with the date.
      var row = _deadlineRow(st, f);
      if (row) {
        rows.splice(deadlineAt(_asParts(rows, 'ie')), 0, row);
        _saveRows(st, rows);
      }
    }
    // A comment shown without its old [date] sentence (_shownText) is saved
    // as shown.
    var now2 = getStudentTermRating(pageState._activeCourse, st.id, termId) || {};
    if (text.trim() && plainComment(now2.narrative || '').indexOf('[date]') >= 0 && !now2.approvedAt)
      upsertTermRating(pageState._activeCourse, st.id, termId, { narrative: _shownText(now2) });
    pageState._cal = null;
    rerender();
    var b = document.getElementById('tq-deadline-btn');
    if (b) b.focus();
  }

  /* The comment as the screen shows it. One saved before Nov 2 may still
     say [date] in its Deadline sentence: while it is not approved, the
     sentence is left out while no deadline is picked, else it says the
     date (CommentBank.withDeadline). Nothing is written on load; the
     cleaned text is saved the next time the teacher edits, generates,
     picks a date or approves. An approved comment is never changed
     (approval always waited for a picked date). */
  function _shownText(/** @type {QnRating | null} */ rating) {
    var text = plainComment((rating && rating.narrative) || '');
    if (!rating || rating.approvedAt) return text;
    var ok = !rating.ieDeadline || CommentBank.deadlineOk(pageState._activeCourse, rating.ieDeadline, _today());
    return CommentBank.withDeadline(text, /** @type {string} */ (rating.ieDeadline), ok);
  }

  /* ── The Required sentences ──────────────────────────────── */

  var CAL_ICON =
    '<svg width="13" height="13" viewBox="0 0 13 13" fill="none" stroke="currentColor" stroke-width="1.3" aria-hidden="true"><rect x="1.5" y="2.5" width="10" height="9" rx="1.5"></rect><path d="M1.5 5.5 H11.5 M4.5 1 V3.5 M8.5 1 V3.5"></path></svg>';

  /* Where each Required sentence comes from, as the mockup words it. */
  /**
   * @param {string} cid
   * @param {FvStudent} student
   * @param {QnFacts} f
   * @param {string} key
   */
  function _requiredSourceBare(cid, student, f, key) {
    var g = f.grade || {};
    var m = g.marked || { mine: 0, all: 0 };
    var problem = CommentBank.ieProblemOf(/** @type {any} */ (f));
    if (CommentBank.reportPath(/** @type {any} */ (f)) !== 'ie')
      return (
        'Required when ' +
        (g.basis === 'iep_goals' ? 'IEP Goals' : 'Language Goals') +
        ' is chosen. Fixed wording; it cannot be reworded.'
      );
    if (key === 'grade') {
      if (CommentBank.ieSource(/** @type {any} */ (f)) === 'calc')
        return 'Your gradebook: under 50%, so IE until the course ends';
      var lg = getCourseLetterData(cid, student.id);
      return (
        'You chose IE above' +
        (lg && lg.S && lg.R != null ? ' · ' + lg.S + ' ' + lg.R + '% from the ' + m.mine + ' marked assignments' : '')
      );
    }
    if (key === 'ieProblem') {
      if (problem === 'missing') return (f.notHandedIn.count || 0) + ' of ' + (m.all || f.record.total) + ' missing';
      if (problem === 'marks' || problem === 'noMarks') return m.mine + ' of ' + m.all + ' assignments marked';
      return 'Your gradebook';
    }
    if (key === 'iePlan')
      return problem === 'missing'
        ? 'From the work not handed in'
        : problem === 'marks' || problem === 'noMarks'
          ? 'From the work with no mark yet'
          : 'Your gradebook';
    if (key === 'ieDeadline')
      return _pickedDeadline(f)
        ? 'The date you picked'
        : _staleDeadline(f)
          ? _rangeLine()
          : 'Pick the date by which the IE must become a grade.';
    return 'Gives the student and family a chance to talk with you';
  }

  /* One Required row: the part, Required, the sentence, where it comes
     from, and Pick a Date on the deadline row. `i` and `handle` place it
     among the draft's rows (the Sentences card); without them it stands
     alone. */
  // Where a Required part the comment has no sentence for would go: the
  // number of rows before it, set as its row is drawn.
  var _emptyGap = 0;
  /**
   * @param {string} cid
   * @param {FvStudent} student
   * @param {QnFacts} f
   * @param {QnRequiredPart} p
   * @param {string | null} path
   * @param {number | null | undefined} i
   * @param {string | undefined} handle
   */
  function _requiredRowHtml(cid, student, f, p, path, i, handle) {
    var picked = _pickedDeadline(f);
    var date = p.key === 'ieDeadline';
    var flag = date && !picked;
    var source = p.source || /** @type {any} */ (_requiredSource)(cid, student, f, p.key);
    // The source reads as the box's tooltip. A part with no sentence shows
    // one button in its place, never grey text; only a date that cannot
    // stand says in a line what to pick.
    var empty = !p.text && !date && path === 'ie';
    var gap = i == null || i < 0 ? _emptyGap : i;
    var sourceHtml = date && _staleDeadline(f) ? `<span class="qn-req-source">${esc(source)}</span>` : '';
    var own =
      empty && pageState._own && pageState._own.where === 'gap' && pageState._own.step === p.key
        ? _ownBoxHtml(student)
        : '';
    var emptyHtml = !empty
      ? ''
      : own ||
        `<span class="qn-line-empty-row"><button type="button" class="qn-line-choose" data-action="tqSentences" data-do="ownPart" data-step="${esc(p.key)}" data-gap="${gap}" title="${esc(source)}">+ ${esc(p.label)} Sentence</button></span>`;
    var ctrl = date
      ? `<button type="button" class="qn-req-ctrl" id="tq-deadline-btn" data-action="tqOpenDeadline" aria-haspopup="dialog" aria-expanded="${!!pageState._cal}" title="Pick the date by which the IE must become a grade.">${CAL_ICON}${picked ? esc(_longDay(picked)) : 'Pick a Date'}</button>`
      : '';
    return `<div class="qn-req-row${flag ? ' flag' : ''}${path !== 'ie' ? ' statement' : ''}${date ? ' has-cal' : ''}"${i != null && i >= 0 ? ' data-row="' + i + '"' : ''}>
          ${handle || ''}<div class="qn-req-part"><span class="qn-req-label">${esc(p.label)}</span></div>
          <div class="qn-req-body">${p.text ? `<span class="qn-req-text" title="${esc(source)}">${esc(p.text)}</span>` : ''}${sourceHtml}${emptyHtml}</div>
          ${ctrl}
          ${date ? _calendarHtml(picked) : ''}
        </div>`;
  }

  /* The sentence per step of the draft the next Generate Comment press
     writes (its seed, classmates and last term, as tqGenerate drafts):
     what a row shows before the comment has that sentence. */
  function _previewSteps(/** @type {string} */ cid, /** @type {FvStudent} */ student, /** @type {QnFacts} */ f) {
    var termId = getTermId();
    var d = CommentBank.draft(_bankContext(cid, student, f), {
      seed: CommentBank.seedFor(student.id + '|' + termId) + ((_generated[student.id] || 0) + 1),
      comments: _classmateComments(cid, student.id, termId),
      exclude: lastTermIds(cid, student.id, termId),
      quiet: true,
    });
    var out = /** @type {Record<string, string>} */ ({});
    ((d && d.sentences) || []).forEach(function (/** @type {QnRaw} */ x) {
      if (x.step && !out[x.step]) out[x.step] = x.text;
    });
    return out;
  }

  /* ── The Sentences card (plan PR 11b) ────────────────────── */

  /* The parts a sentence is labelled with, each the draft's steps it
     covers (CommentBank.DRAFT_STEPS). Browse Sentences is split the same
     way (the Browse Sentences mockup). */
  var PARTS = [
    { id: 'grade', label: 'Grade', steps: ['grade'] },
    { id: 'bestPiece', label: 'Best Piece', steps: ['example'] },
    { id: 'strengths', label: 'Strength', steps: ['opening', 'overall', 'growth'] },
    {
      id: 'habits',
      label: 'Work Habits',
      steps: ['habits', 'habitsMore', 'habitsBuild', 'attendance', 'strongHabits'],
    },
    { id: 'notHandedIn', label: 'Missing Work', steps: ['notHandedIn', 'lateWork'] },
    { id: 'nextStep', label: 'Next Step', steps: ['nextStep', 'goWords', 'home'] },
    { id: 'support', label: 'Support', steps: ['support'] },
    { id: 'closing', label: 'Closing', steps: ['closer'] },
  ];
  var IE_LABELS = /** @type {Record<string, string>} */ ({
    ieProblem: 'Problem',
    iePlan: 'Plan',
    ieDeadline: 'Deadline',
    ieMeeting: 'Meeting',
  });

  function partOf(/** @type {string} */ step) {
    return (
      PARTS.find(function (p) {
        return p.steps.indexOf(step) >= 0;
      }) || null
    );
  }
  function _stepAt(/** @type {string} */ step) {
    return CommentBank.DRAFT_STEPS.findIndex(function (/** @type {any} */ x) {
      return x.key === step;
    });
  }
  function _stepDef(/** @type {string} */ step) {
    return CommentBank.DRAFT_STEPS[_stepAt(step)] || null;
  }
  /* Whether a step is a Required part on the comment's path. */
  function _isRequired(/** @type {string} */ step, /** @type {string | null} */ path) {
    if (!path) return false;
    return step === 'grade' || (path === 'ie' && !!IE_LABELS[step]);
  }
  /* The row of the plan's best-piece sentence (n36: "{His} best piece was
     “{title}”, where {he} {note}."): the only one labelled Best Piece and
     tinted, on the card and in the comment (the LayoutE mockup). */
  function _isBestRow(/** @type {QnRow | null} */ row) {
    if (!row || row.step !== 'example') return false;
    // The plan's best-piece sentence (n36) and the frames around the same
    // title and note (bank expansion, Nov 1): any sentence claiming it.
    var s =
      row.s ||
      COMMENT_BANK.sentences.find(function (x) {
        return x.id === row.id;
      });
    return !!s && (s.claims || []).indexOf('bestPiece') >= 0;
  }
  /* A row's label: its part, or on the IE path Problem, Plan, Deadline and
     Meeting, and Statement for the goals sentence. In the example step
     only the best-piece sentence is Best Piece; a Student Voice quote is
     Voice and any other example Example. The attendance sentence is
     Attendance (the States mockup). A sentence the teacher typed is Your
     Sentence (the InsertRows mockup). */
  /**
   * @param {QnRow} row
   * @param {string | null} path
   * @param {FvStudent | undefined} student
   */
  function rowLabel(row, path, student) {
    if (!row.step) return isTyped(row) ? 'Your Sentence' : row.earlier ? 'Earlier Comment' : '';
    if (_isRequired(row.step, path)) {
      if (row.step === 'grade') return path === 'ie' ? 'Grade' : 'Statement';
      return IE_LABELS[row.step];
    }
    if (row.step === 'example' && !_isBestRow(row)) {
      return row.s && row.s.group === "In the Student's Words"
        ? (student ? _first(student) + '’s ' : '') + 'Voice'
        : 'Example';
    }
    if (row.step === 'attendance') return 'Attendance';
    var p = partOf(row.step);
    return p ? p.label : '';
  }

  /* A comment's sentences, as the realiser splits them: after . ! ? or …
     (and a closing quote) where the next sentence starts, never after a
     title such as Ms., e.g. or an initial, or inside a quotation. */
  function sentencesOf(/** @type {string} */ text) {
    return /** @type {string[]} */ (CommentRealiser.sentences(text));
  }

  function _setSentence(/** @type {string} */ id) {
    if (!/^set:/.test(String(id || ''))) return null;
    var st = _current();
    if (!st) return null;
    var ctx = _bankContext(pageState._activeCourse, st, _facts(st));
    return (
      /** @type {any} */ ((ctx && ctx._extra) || []).find(function (/** @type {QnSentence} */ x) {
        return x.id === id;
      }) || null
    );
  }
  function _bankById(/** @type {string} */ id) {
    var find = function (/** @type {string} */ k) {
      return (
        COMMENT_BANK.sentences.find(function (s) {
          return s.id === k;
        }) || null
      );
    };
    // A sentence of the teacher's own drawn before its save landed is
    // found under the server's id; a course-set sentence among the current
    // student's own (CommentBank.setSentencesFor).
    return (
      find(id) ||
      (window.PersonalBank && PersonalBank.currentId ? find(PersonalBank.currentId(id)) : null) ||
      _setSentence(id) ||
      _retiredSentence(id) ||
      null
    );
  }
  // A retired sentence a saved comment may still hold, found by id, never offered.
  function _retiredSentence(/** @type {string} */ id) {
    return /** @type {QnSentence[]} */ (COMMENT_BANK.retired || []).find(function (/** @type {QnSentence} */ s) {
      return s.id === id && Array.isArray(s.claims);
    });
  }

  /* The rows of the comment on screen, per class, student and report: one
     per sentence, { id, step, text, drafted (the text as the bank filled
     it, null for the teacher's own), edited, raw (the draft's sentence),
     prov (its provenance), s (the bank sentence), classLine }. The comment
     in the box follows the rows' order; typing in the box changes the
     rows (alignRows). Kept in memory only. */
  var _rows = /** @type {Record<string, QnRow[]>} */ ({});
  var _ordered = /** @type {Record<string, boolean>} */ ({}); // key: true once the teacher moved a row
  var _original = /** @type {Record<string, string[]>} */ ({}); // key: the step order Generate gave, for Reset Order
  function _rowKey(/** @type {FvStudent} */ st) {
    return pageState._activeCourse + '|' + st.id + '|' + getTermId();
  }

  /* The rows for a draft (as draft() or redrawHabits() return it). A
     sentence kept as the teacher wrote it takes its row as it was (prev),
     so Edited and the bank text it replaced survive a redraw. */
  function rowsFromDraft(/** @type {QnDraft | null} */ d, /** @type {QnRow[] | undefined} */ prev) {
    var prov = (d && d.provenance) || [];
    var old = (prev || []).slice();
    return ((d && d.sentences) || []).map(function (x, i) {
      var row = /** @type {QnRow} */ ({
        id: x.id,
        step: x.step || null,
        text: x.text,
        drafted: x.text,
        edited: false,
        raw: x,
        prov: prov[i] || null,
        s: x.kept || x.classLine ? null : _bankById(x.id),
        classLine: !!x.classLine,
      });
      if (x.kept) {
        var at = old.findIndex(function (r) {
          return r.text === x.text && (!r.step || r.step === row.step);
        });
        var was = at >= 0 ? old.splice(at, 1)[0] : null;
        row.edited = was ? was.edited : true;
        row.drafted = was ? was.drafted : null;
        if (was) {
          row.id = was.id;
          row.raw = was.raw || x;
          row.prov = was.prov;
          row.s = was.s;
          row.classLine = was.classLine;
        }
      }
      return row;
    });
  }

  /* Whether a row is a sentence the teacher typed into the comment: no
     bank sentence, no class line (the Your Sentence row). */
  function isTyped(/** @type {QnRow | null} */ row) {
    return !!row && !row.step && !row.classLine && !row.placeholder && !row.earlier;
  }
  /* A sentence of the Earlier Comment: saved before the app recorded what
     the teacher typed (or written by the old generator), neither from the
     bank nor known to be theirs. Generate replaces it, with Undo; Keep
     This Sentence or an edit makes it theirs. */
  function earlierRow(/** @type {string} */ t, /** @type {number} */ i) {
    return /** @type {QnRow} */ ({
      id: 'text:' + i,
      step: null,
      text: t,
      drafted: t,
      edited: false,
      earlier: true,
      raw: null,
      prov: null,
      s: null,
      classLine: false,
    });
  }
  /* The teacher's typed sentences (old rows with no step) put back among
     the new rows at their place in the order: after the row they followed,
     found by its text or its step; else before the row that followed them;
     else where they were, after the grade sentence when Generate put it
     first (the grade leads unless the teacher moved it). */
  function keepTyped(/** @type {QnRow[]} */ old, /** @type {QnRow[]} */ rows) {
    var out = rows.slice();
    var find = function (/** @type {QnRow | undefined} */ r) {
      if (!r) return -1;
      return out.findIndex(function (x) {
        return x.text === r.text || (!!r.step && x.step === r.step);
      });
    };
    old.forEach(function (r, i) {
      if (!isTyped(r) || find(r) >= 0) return;
      var at = find(old[i - 1]);
      if (at >= 0) at++;
      else {
        var next = -1;
        for (var k = i + 1; k < old.length && next < 0; k++) next = find(old[k]);
        at = next >= 0 ? next : Math.min(i, out.length);
        if (next < 0 && at === 0 && out[0] && out[0].step === 'grade') at = 1;
      }
      out.splice(at, 0, r);
    });
    return out;
  }
  /* A draft adopted as the rows: the teacher's typed sentences go back at
     their place (keepTyped). */
  /**
   * @param {string} key
   * @param {QnDraft} d
   * @param {boolean} [habits]
   */
  function _adoptDraft(key, d, habits) {
    var old = _rows[key] || [];
    _rows[key] = keepTyped(old, rowsFromDraft(d, old));
    // Generate keeps the habits the teacher switched on and leaves out those switched off.
    if (habits) ReportWcHabits.reconcile(_current());
    return _rows[key];
  }
  /* A row for a sentence the teacher typed. */
  /**
   * @param {string} text
   * @param {number} [n]
   */
  function typedRow(text, n) {
    return /** @type {QnRow} */ ({
      id: 'text:' + (n == null ? Date.now().toString(36) : n),
      step: null,
      text: text,
      drafted: null,
      edited: true,
      raw: null,
      prov: null,
      s: null,
      classLine: false,
    });
  }
  /* The rows with a row put in at `at` (a gap: how many rows come before
     it). */
  function insertRow(/** @type {QnRow[]} */ rows, /** @type {QnRow} */ row, /** @type {number} */ at) {
    var out = rows.slice();
    var i = Math.max(0, Math.min(out.length, Number(at) || 0));
    out.splice(i, 0, row);
    return out;
  }

  /* Who a context is about, for the realiser. */
  function _whoOf(/** @type {QnCtx} */ ctx) {
    return ctx._who || { name: ctx.name || '', p: ctx._p, onFile: !!ctx._p };
  }

  /* A row for a bank sentence filled for the student, in a step, with its
     tokens so the realiser can name the student in it when it comes first
     (composeRows). first: filled as the comment's first sentence. */
  /**
   * @param {QnSentence} s
   * @param {QnCtx} ctx
   * @param {string | null} [step]
   * @param {boolean} [first]
   */
  function rowFromSentence(s, ctx, step, first) {
    var text = CommentBank.fill(/** @type {any} */ (s), /** @type {any} */ (ctx), { first: !!first });
    var at = step || CommentBank.stepOf(/** @type {any} */ (s));
    return /** @type {QnBankRow} */ ({
      id: s.id,
      step: at,
      text: text,
      drafted: text,
      edited: false,
      raw: {
        id: s.id,
        part: s.part,
        step: at,
        text: text,
        toks: CommentBank.sentenceTokens(/** @type {any} */ (s), /** @type {any} */ (ctx)),
        who: _whoOf(ctx),
      },
      prov: CommentBank.provenance(/** @type {any} */ (s), /** @type {any} */ (ctx)),
      s: s,
      classLine: false,
    });
  }

  /* The rows after the box was typed in: each row's text found among the
     box's sentences stays; a sentence that changed takes the row it
     replaced, marked Edited (a run of changed sentences fills the run of
     rows they replaced, the last row taking the rest); a sentence with no
     row becomes the teacher's own row; a row whose sentence is gone goes.
     A row of several sentences (a teacher line) matches as a run. */
  function _wasEarlier(/** @type {Record<string, boolean> | undefined} */ earlierTexts, /** @type {string} */ t) {
    if (!earlierTexts) return false;
    if (earlierTexts[t]) return true;
    var ss = sentencesOf(t);
    return (
      ss.length > 1 &&
      ss.every(function (x) {
        return !!earlierTexts[x];
      })
    );
  }
  function _typedFrom(/** @type {string} */ t, /** @type {number} */ n) {
    return /** @type {QnRow} */ ({
      id: 'text:' + n,
      step: null,
      text: t,
      drafted: null,
      edited: true,
      raw: null,
      prov: null,
      s: null,
      classLine: false,
    });
  }
  /* The most rows kept in place, as a longest common subsequence. */
  /**
   * @param {QnUnitLen[]} units
   * @param {number} n
   * @param {number} m
   * @param {(i: number, j: number) => boolean} hit
   */
  function _lcs(units, n, m, hit) {
    var L = /** @type {number[][]} */ ([]);
    for (var i = n; i >= 0; i--) {
      L[i] = [];
      for (var j = m; j >= 0; j--) {
        if (i === n || j === m) L[i][j] = 0;
        else {
          var best = Math.max(L[i + 1][j], L[i][j + 1]);
          if (hit(i, j)) best = Math.max(best, 1 + L[i + 1][j + units[i].len]);
          L[i][j] = best;
        }
      }
    }
    return L;
  }
  /**
   * @param {QnRow[]} rows
   * @param {string} text
   * @param {Record<string, boolean> | undefined} earlierTexts
   * @param {boolean} [strict]
   */
  function alignRows(rows, text, earlierTexts, strict) {
    var ss = sentencesOf(text);
    var units = rows.map(function (r) {
      var k = sentencesOf(r.text).length || 1;
      return { len: k, text: sentencesOf(r.text).join(' ') };
    });
    var n = rows.length;
    var m = ss.length;
    var hit = function (/** @type {number} */ i, /** @type {number} */ j) {
      var u = units[i];
      return j + u.len <= m && ss.slice(j, j + u.len).join(' ') === u.text;
    };
    var L = _lcs(units, n, m, hit);
    var out = [];
    var pendR = /** @type {QnRow[]} */ ([]);
    var pendS = /** @type {string[]} */ ([]);
    var flush = function () {
      pendR.forEach(function (r, k) {
        if (k >= pendS.length) return;
        var t = k === pendR.length - 1 ? pendS.slice(k).join(' ') : pendS[k];
        // An Earlier Comment sentence put back (⌘Z after Generate), or a
        // run of them taken by one row.
        if (_wasEarlier(earlierTexts, t)) return out.push(earlierRow(t, out.length));
        // Typed in the comment: a sentence takes the old one's place only when half its words are the old one's.
        if (strict && !ReportWcParts.isReword(t, r.text)) {
          sentencesOf(t).forEach(function (x) {
            out.push(_typedFrom(x, out.length));
          });
          return;
        }
        var c = Object.assign({}, r, { text: t });
        c.edited = c.drafted == null || t !== c.drafted;
        // An Earlier Comment sentence the teacher changed is theirs now.
        if (c.earlier && c.edited) {
          c.earlier = false;
          c.drafted = null;
        }
        out.push(c);
      });
      if (!pendR.length)
        pendS.forEach(function (t) {
          if (_wasEarlier(earlierTexts, t)) return out.push(earlierRow(t, out.length));
          out.push(_typedFrom(t, out.length));
        });
      pendR = [];
      pendS = [];
    };
    var a = 0;
    var b = 0;
    while (a < n || b < m) {
      if (a < n && b < m && hit(a, b) && L[a][b] === 1 + L[a + 1][b + units[a].len]) {
        flush();
        out.push(rows[a]);
        b += units[a].len;
        a++;
      } else if (a < n && (b >= m || L[a + 1][b] >= L[a][b + 1])) {
        pendR.push(rows[a]);
        a++;
      } else {
        pendS.push(ss[b]);
        b++;
      }
    }
    flush();
    return _movedBack(rows, out);
  }
  /* A sentence cut and pasted elsewhere in the box reads as a new sentence
     where it lands and a gone one where it was: it is the same row again,
     with its fact. */
  function _movedBack(/** @type {QnRow[]} */ rows, /** @type {QnRow[]} */ out) {
    var gone = rows.filter(function (r) {
      return out.indexOf(r) < 0 && r.step;
    });
    return out.map(function (r) {
      if (r.step || !r.edited || !/^text:/.test(String(r.id))) return r;
      var at = gone.findIndex(function (g) {
        return g.text === r.text;
      });
      return at < 0 ? r : gone.splice(at, 1)[0];
    });
  }

  /* A class line's row: the support line, the closing sentence or the
     late-work line, as typed. */
  function _classRow(/** @type {string} */ step, /** @type {string} */ t) {
    var def = _stepDef(step);
    return /** @type {QnRow} */ ({
      id: 'class:' + step,
      step: step,
      text: t,
      drafted: t,
      edited: false,
      raw: { id: 'class:' + step, part: def.part, step: step, text: t, classLine: true },
      prov: {
        sentenceId: 'class:' + step,
        part: def.part,
        claims: [],
        factKeys: ['class.' + step],
        values: {},
        classLine: true,
      },
      s: null,
      classLine: true,
    });
  }

  /* A row for a sentence of an approved comment, from its record
     (draft_meta's sentences): the bank sentence it was, with the values it
     was filled with, Edited as it was; a class line; the teacher's own when
     the record says they wrote it (yours), else the Earlier Comment's. */
  /**
   * @param {QnMetaSentence} x
   * @param {string} t
   * @param {number} i
   * @param {QnCtx} ctx
   * @param {(t: string) => boolean} yours
   */
  function _rowFromMeta(x, t, i, ctx, yours) {
    var s = _bankById(x.id);
    if (s && !x.class_line) {
      var r = rowFromSentence(s, ctx, x.step || null, i === 0);
      // Its realiser tokens hold today's values: the text as written.
      if (t !== r.text) delete r.raw.toks;
      r.text = t;
      r.edited = !!x.edited;
      if (!r.edited) r.drafted = t;
      if (x.kept) r.kept = true;
      if (x.values) r.prov = Object.assign({}, r.prov, { values: x.values, sources: x.sources || r.prov.sources });
      return r;
    }
    if (x.class_line && x.step && _stepDef(x.step) && _stepDef(x.step).line && !x.edited) return _classRow(x.step, t);
    if (x.earlier || !yours(t)) return earlierRow(t, i);
    return {
      id: 'text:' + i,
      step: null,
      text: t,
      drafted: null,
      edited: true,
      raw: null,
      prov: null,
      s: null,
      classLine: false,
    };
  }

  /* The rows for a comment with no draft in memory (the page reloaded, or
     a comment typed by hand): each sentence matched to the sentence of the
     approved comment's record that it is (meta, draft_meta), exactly; else
     to the bank sentence that fills to it, else to one whose pattern it
     holds, else to a class line; the rest are the teacher's own when the
     record says they wrote them (draft_meta.teacher_text), else the
     Earlier Comment's. */
  /**
   * @param {string} text
   * @param {QnCtx} ctx
   * @param {QnDraftMeta | null | undefined} meta
   */
  function recoverRows(text, ctx, meta) {
    var ss = sentencesOf(text);
    var used = /** @type {Record<string, boolean>} */ ({});
    var mine = (meta && Array.isArray(meta.sentences) ? meta.sentences : []).map(function (x) {
      return x && x.id != null ? x : null;
    });
    var theirs = /** @type {Record<string, boolean>} */ ({});
    var recorded = !!meta && Array.isArray(meta.teacher_text);
    (recorded ? /** @type {string[]} */ (/** @type {QnDraftMeta} */ (meta).teacher_text) : []).forEach(function (x) {
      theirs[String(x)] = true;
      sentencesOf(String(x)).forEach(function (s) {
        theirs[s] = true;
      });
    });
    var yours = function (/** @type {string} */ t) {
      return !!theirs[t];
    };
    var rows = ss.map(function (t, i) {
      var at = mine.findIndex(function (x) {
        return x && String(x.text) === t;
      });
      if (at >= 0) {
        var x = /** @type {QnMetaSentence} */ (mine[at]);
        mine[at] = null;
        used[x.id] = true;
        return _rowFromMeta(x, t, i, ctx, yours);
      }
      var exact = COMMENT_BANK.sentences.find(function (s) {
        return (
          !used[s.id] &&
          CommentBank.fits(s, /** @type {any} */ (ctx)) &&
          (CommentBank.fill(s, /** @type {any} */ (ctx)) === t ||
            CommentBank.fill(s, /** @type {any} */ (ctx), { first: true }) === t)
        );
      });
      if (exact) {
        used[exact.id] = true;
        var r = rowFromSentence(exact, ctx, null, i === 0);
        r.text = r.drafted = t;
        return r;
      }
      return /** @type {QnPending} */ ({ text: t, i: i });
    });
    return rows.map(function (r) {
      if (r.id) return r;
      var t = r.text;
      // A bank sentence's wording with other values in its slots (the marks
      // moved since it was written): the bank sentence, with the values as
      // written, so verify() checks it; only a real edit is Edited.
      // One that fits the student today first, then one on the comment's
      // own path (IE or not), then the first in the bank.
      var read = null;
      var b = /** @type {{ id: string } | null} */ (null);
      var rank = -1;
      var ie = ctx._path === 'ie';
      COMMENT_BANK.sentences.forEach(function (x) {
        if (used[x.id] || rank === 2) return;
        var v = CommentBank.valuesIn(x, t);
        if (!v) return;
        var k = CommentBank.fits(x, /** @type {any} */ (ctx)) ? 2 : (x.claims || []).indexOf('ie') >= 0 === ie ? 1 : 0;
        if (k > rank) {
          rank = k;
          b = x;
          read = /** @type {any} */ (v);
        }
      });
      if (b) {
        used[b.id] = true;
        var br = rowFromSentence(b, ctx);
        br.text = br.drafted = t;
        // A skill chosen among several valid ones is checked as named.
        br.prov = CommentBank.provenanceAs(/** @type {any} */ (b), /** @type {any} */ (ctx), /** @type {any} */ (read));
        // Its realiser tokens hold today's values: the text as written.
        delete br.raw.toks;
        return br;
      }
      var s = COMMENT_BANK.sentences.find(function (x) {
        return !used[x.id] && CommentBank.usedBy(x, [t]) > 0;
      });
      if (s) {
        used[s.id] = true;
        var row = rowFromSentence(s, ctx);
        row.text = t;
        row.edited = row.drafted == null || t !== row.drafted;
        if (!CommentBank.fits(s, /** @type {any} */ (ctx))) row.drafted = null;
        // The record says the teacher did not write this wording: the
        // bank's sentence, which Generate replaces.
        if (row.edited && recorded && !yours(t)) {
          row.edited = false;
          row.drafted = t;
        }
        return row;
      }
      var line = ['closer', 'support', 'lateWork'].find(function (k) {
        var def = _stepDef(k);
        return String(ctx[/** @type {any} */ (def.line)] || '').trim() === t;
      });
      if (line) return _classRow(line, t);
      if (!yours(t)) return earlierRow(t, /** @type {QnPending} */ (r).i);
      return /** @type {QnRow} */ ({
        id: 'text:' + /** @type {QnPending} */ (r).i,
        step: null,
        text: t,
        drafted: null,
        edited: true,
        raw: null,
        prov: null,
        s: null,
        classLine: false,
      });
    });
  }

  /* Whether the rows in memory are still the saved comment. Another tab or
     device can save a newer one (the class bundle, the cross-tab sync):
     then they are not, unless the box on screen is this student's and the
     teacher is typing in it, or it holds the saved text (the rows follow
     the box, _alignNow). */
  function _sameSentences(/** @type {string} */ a, /** @type {string} */ b) {
    return sentencesOf(a).join(' ') === sentencesOf(b).join(' ');
  }
  function _rowsCurrent(/** @type {FvStudent} */ student) {
    var rows = _rows[_rowKey(student)];
    if (!rows) return true;
    var rating = getStudentTermRating(pageState._activeCourse, student.id, getTermId()) || {};
    var text = _shownText(rating);
    var mine = rows
      .map(function (r) {
        return r.text;
      })
      .join(' ');
    if (_sameSentences(mine, text)) return true;
    var el = _box();
    var shown =
      el &&
      String(el.dataset.sid) === String(student.id) &&
      (!el.dataset.cid || el.dataset.cid === String(pageState._activeCourse)) &&
      (!el.dataset.term || el.dataset.term === getTermId());
    return (
      !!shown && (pageState.tqNarrativeDirty || _sameSentences(/** @type {HTMLTextAreaElement} */ (el).value, text))
    );
  }
  /* Before an action on the rows: rows built from an older comment are
     dropped and the screen is drawn again from the saved one, and the
     action does not run (its row numbers were the old rows'). */
  function _resync(/** @type {FvStudent | null} */ st) {
    if (!st || _rowsCurrent(st)) return false;
    delete _rows[_rowKey(st)];
    pageState._own = null;
    rerender();
    return true;
  }

  /* The rows on screen for a student: the draft's, or recovered from the
     saved comment, or none before anything is written. Rows built from an
     older comment than the one saved are built again from the saved one. */
  function _rowsFor(/** @type {FvStudent} */ student, /** @type {QnFacts} */ f) {
    var key = _rowKey(student);
    if (_rows[key] && _rowsCurrent(student)) return _rows[key];
    delete _rows[key];
    var rating = getStudentTermRating(pageState._activeCourse, student.id, getTermId()) || {};
    var text = _shownText(rating).trim();
    if (!text) return [];
    var ctx = _bankContext(pageState._activeCourse, student, f);
    // The pronouns may have changed since the comment was written, with
    // the questionnaire closed (Class Settings, the Student Dashboard).
    var was = writtenWith(rating, f, text, student);
    _pronounsSeen[key] = (f && f.pronouns) || null;
    if (!was || rating.approvedAt) {
      // An approved comment is never changed for the teacher: its sentences
      // that read with the old pronouns show on the card (staleFor) with
      // Keep as Approved or Use the New Sentence.
      if (was) _recordPronouns(student, was);
      _rows[key] = markWords(recoverRows(text, /** @type {any} */ (ctx), rating.draftMeta), student, f);
      return _rows[key];
    }
    return _applyPronouns(
      student,
      f,
      was,
      markWords(recoverRows(text, /** @type {any} */ (_pronounContext(student, f, was)), rating.draftMeta), student, f),
    );
  }

  /* ── Pronouns changed (Edit Student) ────────────────────── */

  /* The pronouns each student's rows were last drawn with, per row key.
     When they change, every bank sentence the teacher has not edited is
     filled again with the new ones at once (the realiser); a sentence the
     teacher typed or edited is left as written and, when it still holds
     an old pronoun, its row says "Pronouns changed". An approved comment
     is never changed for the teacher: its sentences show on the card as
     the marks-changed pattern does (staleFor, pronounChanges), and Use the
     New Sentence clears the approval. */
  var _pronounsSeen = /** @type {Record<string, QnPronouns | null>} */ ({});
  function _pronounWords(/** @type {QnPronouns | null | undefined} */ p) {
    return p ? /** @type {string[]} */ ([p.subj, p.obj, p.poss, p.refl].filter(Boolean)) : [];
  }
  function _holdsWord(/** @type {string} */ text, /** @type {string[]} */ words) {
    var t = String(text || '');
    return (words || []).some(function (w) {
      return new RegExp('(^|[^A-Za-z])' + w + '($|[^A-Za-z])', 'i').test(t);
    });
  }
  /* The rows with every bank sentence the teacher has not edited filled
     for the pronouns now; the rest as written. ctxWas: the context the
     rows were read with. A sentence is filled again from the values it
     was written with (CommentBank.valuesIn), so only its pronouns change;
     one too short to read back keeps its tokens, filled again from today's
     facts only when they still give the same sentence (a slot filled whole
     with the pronouns, like the best piece). */
  function _writtenToks(/** @type {QnRow} */ r, /** @type {QnWho} */ whoWas) {
    if (!r.s) return null;
    var v = CommentBank.valuesIn(/** @type {any} */ (r.s), r.text);
    if (!v) return null;
    var toks = CommentRealiser.tokens(r.s.text, function (/** @type {string} */ k) {
      var x = /** @type {any} */ (v)[k] == null ? '' : String(/** @type {any} */ (v)[k]);
      // A title is read with its quotes; the realiser puts them back.
      return /** @type {any} */ (CommentRealiser.TITLE_SLOTS)[k] ? x.replace(/^[“"]/, '').replace(/[”"]$/, '') : x;
    });
    var back = function (/** @type {boolean} */ named) {
      return CommentRealiser.render(toks, whoWas, { named: named }) === r.text;
    };
    return back(true) || back(false) ? toks : null;
  }
  /**
   * @param {QnRow[]} rows
   * @param {QnCtx} ctx
   * @param {QnCtx} [ctxWas]
   */
  function pronounsChanged(rows, ctx, ctxWas) {
    var who = _whoOf(ctx);
    var whoWas = ctxWas ? _whoOf(ctxWas) : null;
    return rows.map(function (r) {
      if (r.edited || r.kept || r.classLine) return r;
      var toks = whoWas ? _writtenToks(r, whoWas) : null;
      if (!toks && r.raw && r.raw.toks) {
        toks = /** @type {any} */ (r.raw.toks);
        if (
          ctxWas &&
          r.s &&
          JSON.stringify(CommentBank.sentenceTokens(/** @type {any} */ (r.s), /** @type {any} */ (ctxWas))) ===
            JSON.stringify(toks)
        )
          toks = CommentBank.sentenceTokens(/** @type {any} */ (r.s), /** @type {any} */ (ctx));
      }
      if (!toks) return r;
      var raw = r.raw || { id: r.id, part: r.s ? r.s.part : null, step: r.step, text: r.text };
      return Object.assign({}, r, { raw: Object.assign({}, raw, { who: who, toks: toks }) });
    });
  }

  /* The pronouns as a comment's record keeps them (draft_meta.pronouns). */
  function pronounSet(/** @type {QnPronouns | null | undefined} */ p) {
    if (!p) return null;
    var out = /** @type {Record<string, string>} */ ({});
    /** @type {('subj' | 'obj' | 'poss' | 'refl' | 'verb' | 'capSubj')[]} */ ([
      'subj',
      'obj',
      'poss',
      'refl',
      'verb',
      'capSubj',
    ]).forEach(function (k) {
      if (p[k] != null) out[k] = p[k];
    });
    return out;
  }
  /**
   * @param {QnPronouns | null | undefined} a
   * @param {QnPronouns | null | undefined} b
   */
  function _samePronouns(a, b) {
    return JSON.stringify(pronounSet(a)) === JSON.stringify(pronounSet(b));
  }
  /* A context for the student with other pronouns (and another name, the
     one the comment was written with). */
  /**
   * @param {FvStudent} student
   * @param {QnFacts} f
   * @param {QnPronouns} p
   * @param {string | null} [name]
   */
  function _pronounContext(student, f, p, name) {
    var g = Object.assign({}, f, { pronouns: Object.assign({}, p, { onFile: true }), pronounsOnFile: true });
    if (name) g.name = name;
    return CommentBank.context(/** @type {any} */ (g), _picksFor(pageState._activeCourse, student, f));
  }
  /* The bank sentences, not edited, that a comment's text holds word for
     word when read with a context's pronouns (a row read with other values
     has no realiser tokens). */
  function _bankRowCount(/** @type {string} */ text, /** @type {QnCtx} */ ctx) {
    return recoverRows(text, ctx, null).filter(function (r) {
      return !!r.s && !r.edited && !!r.raw && !!r.raw.toks;
    }).length;
  }
  var PRONOUN_SETS = ['he/him', 'she/her', 'they/them'];
  /* The pronouns a saved comment was written with, when they are not the
     student's now; null when they are the same. The set kept with the
     approval (draft_meta.pronouns) while the comment is still the approved
     text; else the set its bank sentences read with, when that finds more
     of them than the pronouns on file do (a comment written before the set
     was kept, or changed since). */
  /**
   * @param {QnRating | null} rating
   * @param {QnFacts} f
   * @param {string} text
   * @param {FvStudent} student
   */
  function writtenWith(rating, f, text, student) {
    var now = f && f.pronouns;
    if (!now) return null;
    var meta = (rating && rating.draftMeta) || null;
    var stored = meta && meta.pronouns;
    var approvedText =
      meta && Array.isArray(meta.sentences)
        ? meta.sentences
            .map(function (x) {
              return x && x.text;
            })
            .join(' ')
        : null;
    var plain = String(text || '')
      .replace(/\s+/g, ' ')
      .trim();
    if (stored && stored.subj && approvedText === plain) return _samePronouns(stored, now) ? null : stored;
    var nowWords = _pronounWords(now);
    var cands = PRONOUN_SETS.map(function (s) {
      return ReportBlocks.getPronouns(/** @type {any} */ ({ pronouns: s }));
    });
    if (stored && stored.subj) cands.unshift(/** @type {any} */ (stored));
    var best = /** @type {QnPronouns | null} */ (null);
    var bestN = -1;
    var cur = /** @type {number | null} */ (null);
    cands.forEach(function (p) {
      if (_samePronouns(p, now) || (best && _samePronouns(p, best))) return;
      var extra = _pronounWords(p).filter(function (w) {
        return nowWords.indexOf(w) < 0;
      });
      if (!_holdsWord(plain, extra)) return;
      if (cur == null)
        cur = _bankRowCount(plain, /** @type {any} */ (_bankContext(pageState._activeCourse, student, f)));
      var n = _bankRowCount(plain, /** @type {any} */ (_pronounContext(student, f, p)));
      if (n > /** @type {number} */ (cur) && n > bestN) {
        best = p;
        bestN = n;
      }
    });
    return best;
  }

  function _syncPronouns(/** @type {string} */ cid, /** @type {FvStudent} */ student, /** @type {QnFacts} */ f) {
    var key = _rowKey(student);
    var now = (f && f.pronouns) || null;
    if (!_rows[key]) {
      // First drawn since the page loaded: the saved comment is compared
      // with the pronouns on file as its rows are recovered (_rowsFor).
      _rowsFor(student, f);
      return;
    }
    var was = _pronounsSeen[key];
    _pronounsSeen[key] = now;
    var rows = _rows[key];
    if (!was || !rows || !rows.length || JSON.stringify(was) === JSON.stringify(now)) return;
    if ((getStudentTermRating(cid, student.id, getTermId()) || {}).approvedAt) _recordPronouns(student, was);
    else _applyPronouns(student, f, was, rows);
  }

  /* The record told which pronouns the comment was written with, when it
     does not say yet (draft_meta.pronouns); a comment with no record gets
     one that holds only them. */
  /**
   * @param {QnDraftMeta | null} meta
   * @param {QnPronouns} was
   * @param {QnPronouns} now
   */
  function _pronounRecord(meta, was, now) {
    var kept = meta && meta.pronouns;
    if (kept && kept.subj && !_samePronouns(kept, now)) return null;
    var out = Object.assign({}, meta || { v: 1, sentences: [] }, { pronouns: pronounSet(was) });
    delete out.pronoun_ok;
    delete out.pronoun_kept;
    return out;
  }
  function _recordPronouns(/** @type {FvStudent} */ student, /** @type {QnPronouns} */ was) {
    var termId = getTermId();
    var rating = getStudentTermRating(pageState._activeCourse, student.id, termId) || {};
    var meta = _pronounRecord(rating.draftMeta || null, was, ReportBlocks.getPronouns(student));
    if (meta) upsertTermRating(pageState._activeCourse, student.id, termId, { draftMeta: meta });
  }

  /* An approved comment's sentences that read with the pronouns it was
     written with (draft_meta.pronouns), as changes for the card (the
     marks-changed pattern): { kind: 'pronouns', i, id, before, after,
     keptAsApproved }. Only bank sentences the teacher did not edit; one
     kept as approved (draft_meta.pronoun_kept) is marked so staleFor leaves
     it off the card. [] when the pronouns are the same. nameWas: the name
     it was written with when that changed too, so a sentence that names
     the student is read back and filled with both. */
  /**
   * @param {string} cid
   * @param {FvStudent} student
   * @param {QnRating | null} rating
   * @param {QnFacts} f
   * @param {string | null} nameWas
   */
  function pronounChanges(cid, student, rating, f, nameWas) {
    var meta = /** @type {QnDraftMeta} */ ((rating && rating.draftMeta) || null);
    var was = meta && meta.pronouns;
    if (!rating || !rating.approvedAt || !was || !was.subj || !f || _samePronouns(was, f.pronouns)) return [];
    var text = plainComment(rating.narrative || '').trim();
    if (!text) return [];
    var keep = Array.isArray(meta.pronoun_kept) ? meta.pronoun_kept : [];
    var ctxWas = _pronounContext(student, f, was, nameWas);
    var old = recoverRows(text, /** @type {any} */ (ctxWas), meta);
    var before = old.map(function (r) {
      return r.text;
    });
    var next = pronounsChanged(
      old,
      /** @type {any} */ (CommentBank.context(/** @type {any} */ (f), _picksFor(cid, student, f))),
      /** @type {any} */ (ctxWas),
    );
    composeRows(next);
    var out = /** @type {QnChange[]} */ ([]);
    next.forEach(function (r, i) {
      if (r.edited || r.kept || r.text === before[i]) return;
      out.push({
        kind: 'pronouns',
        // Kept as approved (draft_meta.pronoun_kept): not shown again.
        keptAsApproved: keep.indexOf(before[i]) >= 0,
        id: r.s ? r.id : null,
        i: (meta.sentences || []).findIndex(function (x) {
          return x && x.text === before[i];
        }),
        before: before[i],
        after: r.text,
      });
    });
    return out;
  }

  /* ── Name changed (Edit Student) ────────────────────────── */

  /* The name a comment was written with, when the student goes by another
     now: the one kept with its record (draft_meta.name), else the one the
     rows on screen were drawn with. null when it is the same. A sentence
     still holding it shows what it says and the same sentence with the
     name now, as a pronoun change does: on the row before approval
     (claimChanges), on the Teacher Comment card after (staleFor). */
  /**
   * @param {QnRating | null} rating
   * @param {FvStudent} student
   * @param {QnRow[] | null} [rows]
   */
  function nameWas(rating, student, rows) {
    var now = displayNameFirst(student);
    var kept = rating && rating.draftMeta && rating.draftMeta.name;
    if (kept) return kept !== now ? kept : null;
    var drawn = (rows || [])
      .map(function (r) {
        return r && r.raw && r.raw.who && r.raw.who.name;
      })
      .find(function (n) {
        return !!n && n !== now;
      });
    return drawn || null;
  }
  function _nameRe(/** @type {string} */ name) {
    return new RegExp('(^|[^\\p{L}])' + String(name).replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?![\\p{L}])', 'gu');
  }
  function _holdsName(/** @type {string} */ text, /** @type {string | null} */ name) {
    return !!name && _nameRe(name).test(String(text || ''));
  }
  function _renamed(/** @type {string} */ text, /** @type {string} */ was, /** @type {string} */ now) {
    return String(text || '').replace(_nameRe(was), function (m, lead) {
      return lead + now;
    });
  }
  /* An approved comment's sentences that hold the name it was written
     with, as changes for the card: { kind: 'name', i, id, before, after,
     keptAsApproved }. One kept as approved (draft_meta.name_kept) is
     marked so staleFor leaves it off the card. */
  function nameChanges(/** @type {QnRating} */ rating, /** @type {FvStudent} */ student, /** @type {string} */ was) {
    var meta = rating.draftMeta || {};
    var mine = Array.isArray(meta.sentences) ? meta.sentences : [];
    var keep = Array.isArray(meta.name_kept) ? meta.name_kept : [];
    var now = displayNameFirst(student);
    return sentencesOf(plainComment(rating.narrative || '').trim())
      .filter(function (t) {
        return _holdsName(t, was);
      })
      .map(function (t) {
        var i = mine.findIndex(function (x) {
          return x && x.text === t;
        });
        var x = mine[i] || {};
        return {
          kind: 'name',
          keptAsApproved: keep.indexOf(t) >= 0,
          id: !x.edited && !x.class_line && x.id && _bankById(x.id) ? x.id : null,
          i: i,
          before: t,
          after: _renamed(t, was, now),
        };
      });
  }

  /* Rows read with the pronouns `was` filled again with the student's
     pronouns now, the comment saved from them, and the record told which
     pronouns the comment was written with (draft_meta.pronouns), so the
     typed and edited sentences are checked against them on every load
     until the comment is approved again. A new text clears an approval
     (upsertTermRating), as Use the New Sentence does. */
  /**
   * @param {FvStudent} student
   * @param {QnFacts} f
   * @param {QnPronouns} was
   * @param {QnRow[]} rows
   */
  function _applyPronouns(student, f, was, rows) {
    var key = _rowKey(student);
    var termId = getTermId();
    var next = pronounsChanged(
      rows,
      /** @type {any} */ (_bankContext(pageState._activeCourse, student, f)),
      /** @type {any} */ (_pronounContext(student, f, was)),
    );
    _rows[key] = next;
    var text = composeRows(next);
    var rating = getStudentTermRating(pageState._activeCourse, student.id, termId) || {};
    var data = /** @type {QnRating} */ ({});
    if (text !== plainComment(rating.narrative || '').replace(/\s+$/, '')) data.narrative = text;
    var meta = _pronounRecord(rating.draftMeta || null, was, f.pronouns);
    if (meta) data.draftMeta = meta;
    if (Object.keys(data).length) upsertTermRating(pageState._activeCourse, student.id, termId, data);
    _syncLast(key, next, text);
    return next;
  }

  /* The old pronoun words a typed or edited sentence is checked for: the
     words of the pronouns the comment was written with (draft_meta) that
     the student's pronouns now do not use, and the sentences the teacher
     kept as they are (Dismiss). Read on every load. */
  function pronounCheck(/** @type {QnRating | null} */ rating, /** @type {QnFacts} */ f) {
    var meta = /** @type {QnDraftMeta} */ ((rating && rating.draftMeta) || null);
    var was = meta && meta.pronouns;
    var now = f && f.pronouns;
    if (!was || !was.subj || !now || _samePronouns(was, now)) return { gone: [], ok: [] };
    return {
      gone: pronounWordsNotIn(now, was),
      ok: Array.isArray(meta.pronoun_ok) ? meta.pronoun_ok : [],
    };
  }
  /* Every pronoun word (he, she, they and the other sets ReportBlocks
     knows) that the pronouns `now` do not use, so a sentence written for
     any earlier set is caught, not only the last one. "it" and "its" are
     left out unless the comment was written with them: they are in most
     sentences about a thing. */
  /**
   * @param {QnPronouns | null | undefined} now
   * @param {QnPronouns | null | undefined} was
   */
  function pronounWordsNotIn(now, was) {
    var sets = (window.ReportBlocks && ReportBlocks.PRONOUN_SETS) || {};
    var keep = _pronounWords(now).concat(sets[/** @type {string} */ (now && now.subj)] || []);
    var all = /** @type {string[]} */ ([]);
    Object.keys(sets).forEach(function (subj) {
      if (subj === 'it' && !(was && was.subj === 'it')) return;
      [subj].concat(sets[subj]).forEach(function (w) {
        if (all.indexOf(w) < 0) all.push(w);
      });
    });
    _pronounWords(was).forEach(function (w) {
      if (all.indexOf(w) < 0) all.push(w);
    });
    return all.filter(function (w) {
      return keep.indexOf(w) < 0;
    });
  }
  function _pronounCheckFor(/** @type {FvStudent} */ student, /** @type {QnFacts} */ f) {
    return pronounCheck(getStudentTermRating(pageState._activeCourse, student.id, getTermId()) || {}, f);
  }
  /* Whether a row says "Pronouns changed": a sentence the teacher typed or
     edited that still holds an old pronoun word and was not kept as it is. */
  function pronounNote(/** @type {QnRow | null} */ row, /** @type {QnPronounCheck} */ check) {
    if (!row || !(row.edited || row.earlier) || row.classLine || row.placeholder || !check || !check.gone.length)
      return false;
    return check.ok.indexOf(row.text) < 0 && _holdsWord(row.text, check.gone);
  }
  /* The line in the comment card once the change took the approval away. */
  function _pronounNoticeHtml(/** @type {QnRating | null} */ rating, /** @type {QnFacts} */ f) {
    var meta = (rating && rating.draftMeta) || null;
    if (
      !meta ||
      !meta.approved_at ||
      /** @type {QnRating} */ (rating).approvedAt ||
      !pronounCheck(rating, f).gone.length
    )
      return '';
    return '<div class="qn-hint qn-pron-notice" id="tq-pron-notice" role="status">Pronouns changed since this comment was approved. Check the marked sentences, then approve again.</div>';
  }
  /* Dismiss on a row's note: the sentence stays as written, unmarked. */
  function _pronounOk(/** @type {FvStudent} */ st, /** @type {QnRow[]} */ unit) {
    var termId = getTermId();
    var rating = getStudentTermRating(pageState._activeCourse, st.id, termId) || {};
    var meta = rating.draftMeta;
    if (!meta) return;
    var ok = (Array.isArray(meta.pronoun_ok) ? meta.pronoun_ok : []).slice();
    unit.forEach(function (r) {
      if (ok.indexOf(r.text) < 0) ok.push(r.text);
    });
    upsertTermRating(pageState._activeCourse, st.id, termId, {
      draftMeta: Object.assign({}, meta, { pronoun_ok: ok }),
    });
  }

  /* The comment from the rows, in their order, through the realiser (plan
     PR 9, CommentBank.realise): the name moves to whichever sentence comes
     first and pronouns follow; a sentence the teacher edited, or a class
     line, is used as written. The rows' texts follow what was written. */
  function composeRows(/** @type {QnRow[]} */ rows) {
    var r = /** @type {any} */ (CommentBank).realise(
      rows.map(function (row) {
        return row.edited || row.kept || !row.raw
          ? { id: row.id, text: row.text }
          : Object.assign({}, row.raw, { text: row.text });
      }),
    );
    (r.sentences || []).forEach(function (/** @type {QnRaw} */ x, /** @type {number} */ i) {
      if (rows[i] && !rows[i].edited && !rows[i].kept && x.text) {
        rows[i].text = x.text;
        rows[i].drafted = x.text;
      }
    });
    return r.text;
  }

  /* The last draft kept in step with the rows, so a habit rating, a
     deadline or a class line's change redraws from what is on screen. Only
     a comment Generate wrote has one. */
  function _syncLast(/** @type {string} */ key, /** @type {QnRow[]} */ rows, /** @type {string} */ text) {
    var last = _lastDraft[key];
    if (!last) return;
    last.text = text;
    last.sentences = rows.map(function (r) {
      var def = r.step ? _stepDef(r.step) : null;
      var x = /** @type {QnRaw} */ (
        Object.assign({}, r.raw || { id: r.id, part: def ? def.part : null, step: r.step }, { text: r.text })
      );
      if (r.edited) x.kept = true;
      else delete x.kept;
      return x;
    });
    last.provenance = rows.map(function (r) {
      return r.prov || { sentenceId: r.id, part: null, claims: [], factKeys: [], values: {}, sources: {}, kept: true };
    });
    last.ids = rows.map(function (r) {
      return r.id;
    });
  }

  /* Text into the box as typing would (one ⌘ Z step brings the old text
     back). */
  function _putText(/** @type {HTMLTextAreaElement} */ el, /** @type {string} */ text) {
    if (el.hidden) {
      el.value = text;
      return;
    }
    el.focus();
    el.select();
    var ok = false;
    try {
      ok = document.execCommand('insertText', false, text);
    } catch (e) {
      ok = false;
    }
    if (!ok || el.value !== text) el.value = text;
  }

  /* The rows written to the box, saved, and the card redrawn. */
  /* The comment as it is now, for an Undo toast: its text, rows (copied:
     composeRows changes a row's text in place), last draft and seed. */
  function _snapshot(/** @type {FvStudent} */ st) {
    var key = _rowKey(st);
    var el = _box();
    var r = getStudentTermRating(pageState._activeCourse, st.id, getTermId()) || {};
    return {
      key: key,
      termId: getTermId(),
      text: el && String(el.dataset.sid) === String(st.id) ? el.value : plainComment(r.narrative || ''),
      rows: (_rows[key] || []).map(function (x) {
        return Object.assign({}, x);
      }),
      last: _lastDraft[key] ? Object.assign({}, _lastDraft[key]) : null,
      seed: _lastSeed[key],
    };
  }
  /* An Undo toast that puts the comment back as the snapshot had it, while
     the same report is on screen (Undo toasts, not confirm boxes). */
  /**
   * @param {FvStudent} st
   * @param {string} message
   * @param {QnSnapshot | null} snap
   */
  function _undoToast(st, message, snap) {
    if (typeof showUndoToast !== 'function' || !snap) return;
    if (typeof document === 'undefined' || typeof document.createElement !== 'function') return;
    showUndoToast(message, _restore.bind(null, st, snap), null, 6000);
  }
  /* The comment put back as a snapshot had it. */
  function _restore(/** @type {FvStudent} */ st, /** @type {QnSnapshot} */ snap) {
    if (getTermId() !== snap.termId) return;
    _rows[snap.key] = snap.rows.map(function (x) {
      return Object.assign({}, x);
    });
    if (snap.last) _lastDraft[snap.key] = snap.last;
    else delete _lastDraft[snap.key];
    if (snap.seed != null) _lastSeed[snap.key] = snap.seed;
    else delete _lastSeed[snap.key];
    _writeRows(st, snap.text);
    if (pageState._browse) _syncBrowse();
  }

  /**
   * @param {FvStudent} st
   * @param {string} [given]
   */
  function _writeRows(st, given) {
    var key = _rowKey(st);
    var rows = _rows[key] || [];
    var text = given != null ? given : composeRows(rows);
    var el = _box();
    if (el && String(el.dataset.sid) === String(st.id)) {
      _putText(el, text);
      pageState.tqNarrativeDirty = true;
      tqSaveNarrative();
      _syncNote();
      _syncMarks();
    } else {
      upsertTermRating(
        pageState._activeCourse,
        st.id,
        getTermId(),
        _withTeacherText(
          pageState._activeCourse,
          st.id,
          getTermId(),
          _withName(pageState._activeCourse, st.id, getTermId(), { narrative: text }),
        ),
      );
    }
    _syncLast(key, rows, text);
    _syncRequired();
  }

  /* After typing: the rows follow the box, and the card redraws only when
     a row changed. */
  pageState._alignTimer = null;
  function _alignSoon() {
    clearTimeout(/** @type {number | undefined} */ (pageState._alignTimer));
    pageState._alignTimer = setTimeout(_alignNow, 300);
  }
  pageState._strictAlign = false;
  function _alignNow() {
    var st = _current();
    var el = _box();
    if (!st || !el || String(el.dataset.sid) !== String(st.id)) return;
    var key = _rowKey(st);
    var rows = _rows[key] || _rowsFor(st, _facts(st));
    var next = alignRows(rows, el.value, _replacedEarlier[key], pageState._strictAlign);
    var mark = function (/** @type {QnRow[]} */ xs) {
      return JSON.stringify(
        xs.map(function (r) {
          return [r.id, r.text, r.edited];
        }),
      );
    };
    if (mark(next) === mark(rows)) return;
    _rows[key] = next;
    _syncLast(key, next, el.value);
    _syncMarks();
    _syncRequired();
  }

  /* ── Moving rows ─────────────────────────────────────────── */

  /* The rows as the card shows them: the Not Handed In sentence and the
     late-work line after it are one row, and the next-step sentences (the
     next step, the student's own words, the family's part) are one Next
     Step row; a support row among them is shown after that row, never
     between its sentences (the LayoutE and InContext mockups). */
  var NEXT_KEYS = ['nextStep', 'goWords', 'home'];
  function _isNext(/** @type {QnRow | null} */ row) {
    // The student's own words (S18-F1) are a row of their own, never joined to the bank's next step.
    return !!row && !row.words && NEXT_KEYS.indexOf(/** @type {string} */ (row.step)) >= 0;
  }
  function _units(/** @type {QnRow[]} */ rows) {
    var out = /** @type {QnRow[][]} */ ([]);
    for (var i = 0; i < rows.length; i++) {
      var u = [rows[i]];
      if (rows[i].step === 'notHandedIn' && rows[i + 1] && rows[i + 1].step === 'lateWork') {
        u.push(rows[++i]);
      } else if (_isNext(rows[i])) {
        var held = [];
        while (rows[i + 1] && (_isNext(rows[i + 1]) || (rows[i + 1].step === 'support' && _isNext(rows[i + 2])))) {
          i++;
          if (rows[i].step === 'support') held.push([rows[i]]);
          else u.push(rows[i]);
        }
        out.push(u);
        held.forEach(function (h) {
          out.push(h);
        });
        continue;
      }
      out.push(u);
    }
    return out;
  }
  function _unitOf(/** @type {QnRow[][]} */ units, /** @type {QnRow} */ row) {
    return units.findIndex(function (u) {
      return u.indexOf(row) >= 0;
    });
  }
  function _flat(/** @type {QnRow[][]} */ units) {
    return /** @type {QnRow[]} */ ([]).concat.apply([], units);
  }
  /* The rows with row i moved one place up (dir -1) or down (1); null at
     the end. */
  function moveRow(/** @type {QnRow[]} */ rows, /** @type {number} */ i, /** @type {number} */ dir) {
    var us = _units(rows);
    var u = _unitOf(us, rows[i]);
    var v = u + (dir < 0 ? -1 : 1);
    if (u < 0 || v < 0 || v >= us.length) return null;
    var m = us.splice(u, 1)[0];
    us.splice(v, 0, m);
    return _flat(us);
  }
  /* The rows with row i dropped before or after row j; null when nothing
     moves. */
  /**
   * @param {QnRow[]} rows
   * @param {number} i
   * @param {number} j
   * @param {boolean} before
   */
  function dropRow(rows, i, j, before) {
    var us = _units(rows);
    var u = _unitOf(us, rows[i]);
    var v = _unitOf(us, rows[j]);
    if (u < 0 || v < 0 || u === v) return null;
    var m = us.splice(u, 1)[0];
    if (u < v) v--;
    us.splice(before ? v : v + 1, 0, m);
    return _flat(us);
  }
  /* The rows back in the order Generate gave (step keys); a sentence of
     the teacher's own stays after the row it follows. */
  function resetOrder(/** @type {QnRow[]} */ rows, /** @type {string[]} */ original) {
    var at = /** @type {number[]} */ ([]);
    var last = -1;
    rows.forEach(function (r, i) {
      var k = r.step ? original.indexOf(r.step) : -1;
      if (k < 0) k = r.step ? original.length + i : last + 0.5;
      else last = k;
      at.push(k);
    });
    return rows
      .map(function (r, i) {
        return { r: r, k: at[i], i: i };
      })
      .sort(function (x, y) {
        return x.k - y.k || x.i - y.i;
      })
      .map(function (x) {
        return x.r;
      });
  }

  // the rows as they were when the drag began

  /* The sentence changed in the comment box as if typed there. */
  function _applyEdit(/** @type {FvStudent} */ st, /** @type {string} */ orig, /** @type {string} */ next) {
    var box = _box();
    if (!box || String(box.dataset.sid) !== String(st.id)) return;
    var at = box.value.indexOf(orig);
    if (at < 0) return;
    box.value = box.value.slice(0, at) + next + box.value.slice(at + orig.length);
    box.dispatchEvent(new Event('input', { bubbles: true }));
    _fitBox();
    clearTimeout(/** @type {number | undefined} */ (pageState._alignTimer));
    _alignNow();
  }

  /* ── Options: other wording (was "Other Wording", Nov 6) ─── */

  /* How many classmates have each bank sentence this report. */
  function _usage(/** @type {string} */ cid, /** @type {FvStudent} */ student) {
    return /** @type {any} */ (CommentBank).classUsage(
      COMMENT_BANK,
      _classmateComments(cid, student.id, getTermId()),
      cid,
      student.id,
    );
  }

  /* Up to two other sentences that fit the same facts as a row's: the
     same step, fitting the student, claiming the same things, not in the
     comment already, the least used in the class first. On a Habit Ratings
     row (one habit at one rating, `habit` and `level`), only that cell's
     other frames; on the summary row, the summary's frames and any cell
     frame whose rating matches. */
  var FAMILY_HABIT_GROUPS = /** @type {Record<string, number>} */ ({
    'Habits in Class': 1,
    'More Habits in Class': 1,
    'Habits That Would Help': 1,
  });
  /**
   * @param {QnRow} row
   * @param {QnCtx} ctx
   * @param {Record<string, number>} usage
   * @param {Record<string, boolean>} taken
   * @param {QnBank} [bank]
   * @param {number} [limit]
   */
  function alternatives(row, ctx, usage, taken, bank, limit) {
    var step = row.step ? _stepDef(row.step) : null;
    if (!step || step.line || !row.s) return [];
    var claims = function (/** @type {QnSentence} */ s) {
      return (s.claims || []).slice().sort().join(',');
    };
    var same = claims(row.s);
    var cell = row.s.habit ? { habit: row.s.habit, level: row.s.level } : null;
    var at = /** @type {Record<string, number>} */ ({});
    (bank || COMMENT_BANK).sentences.forEach(function (s, i) {
      at[s.id] = i;
    });
    return (bank || COMMENT_BANK).sentences
      .filter(function (s) {
        if (
          s.id === row.id ||
          s.part !== /** @type {any} */ (/** @type {any} */ (/** @type {any} */ (step).part)) ||
          /** @type {any} */ (
            /** @type {any} */ (
              /** @type {any} */ (/** @type {any} */ (/** @type {any} */ (step).groups.indexOf(s.group)))
            )
          ) < 0
        )
          return false;
        if (cell && (s.habit !== cell.habit || s.level !== cell.level)) return false;
        // A sentence of the habits part for families: only its own group's
        // frames (the same slot fits), never a one-habit Habit Ratings frame.
        if (
          FAMILY_HABIT_GROUPS[/** @type {string} */ (/** @type {QnSentence} */ (row.s).group)] &&
          s.group !== /** @type {QnSentence} */ (row.s).group
        )
          return false;
        if (taken[s.id] || !CommentBank.fits(s, /** @type {any} */ (ctx)) || claims(s) !== same) return false;
        if (
          /** @type {any} */ (/** @type {any} */ (/** @type {any} */ (step).prefer)) &&
          ctx[/** @type {any} */ (/** @type {any} */ (/** @type {any} */ (step).prefer))] &&
          (s.needs || []).indexOf(
            /** @type {any} */ (
              /** @type {any} */ (/** @type {any} */ (/** @type {any} */ (/** @type {any} */ (step).prefer)))
            ),
          ) < 0
        )
          return false;
        if (
          /** @type {any} */ (
            /** @type {any} */ (/** @type {any} */ (/** @type {any} */ (/** @type {any} */ (step).never)))
          ) &&
          (s.needs || []).some(function (/** @type {string} */ k) {
            return (
              /** @type {any} */ (
                /** @type {any} */ (
                  /** @type {any} */ (/** @type {any} */ (/** @type {any} */ (step).never.indexOf(k)))
                )
              ) >= 0
            );
          })
        )
          return false;
        return true;
      })
      .sort(function (a, b) {
        return (usage[a.id] || 0) - (usage[b.id] || 0) || at[a.id] - at[b.id];
      })
      .slice(0, limit || 2);
  }

  /* How many bank sentences of a part fit the student. */
  function _fitCount(/** @type {QnPart} */ part, /** @type {QnCtx} */ ctx) {
    return COMMENT_BANK.sentences.filter(function (s) {
      return (
        part.steps.indexOf(/** @type {string} */ (CommentBank.stepOf(s))) >= 0 &&
        CommentBank.fits(s, /** @type {any} */ (ctx))
      );
    }).length;
  }

  /* A search with no match in the part and filter on screen: where else in
     the bank it matches (every sentence for this part, then the other
     parts), each a button that shows them (Nov 3 sweep). */
  /**
   * @param {QnBrowse} b
   * @param {QnCtx} ctx
   * @param {Record<string, boolean>} used
   * @param {string} cid
   * @param {FvStudent} student
   */
  // html-safe: the query, part labels and counts esc()'d or numbers
  function _searchElsewhereHtml(b, ctx, used, cid, student) {
    var opts = { fits: false, q: b.q, usage: _usage(cid, student), inUse: used };
    var here = /** @type {(typeof PARTS)[number]} */ (
      PARTS.find(function (p) {
        return p.id === b.part;
      })
    );
    var btn = function (/** @type {string} */ part, /** @type {string} */ label, /** @type {number} */ n) {
      return `<button type="button" class="qn-card-link qn-browse-elsewhere-btn" data-action="tqSentences" data-do="searchIn" data-part="${esc(part)}" title="Shows every ${esc(label)} sentence that matches.">${esc(label)} (${n})</button>`;
    };
    var out = [];
    if (b.fits) {
      var all = browseList(b.part, ctx, opts).rows.length;
      if (all) out.push(btn(b.part, 'Every ' + here.label + ' Sentence', all));
    }
    PARTS.forEach(function (p) {
      if (p.id === b.part || p.id === 'support' || p.id === 'closing') return;
      var n = browseList(p.id, ctx, opts).rows.length;
      if (n) out.push(btn(p.id, p.label, n));
    });
    var said = '“' + b.q.trim() + '”';
    var text = b.fits
      ? 'No ' + here.label + ' sentences that fit match ' + said + '.'
      : 'No ' + here.label + ' sentences match ' + said + '.';
    return `<div class="qn-browse-empty">${esc(text)}${
      out.length
        ? `<span class="qn-browse-elsewhere">Matches elsewhere: ${out.join(' ')}</span>`
        : `<span class="qn-browse-elsewhere">No sentence in the bank matches ${esc(said)}.</span>`
    }</div>`;
  }

  /* Pick the Piece (Best Piece) and Pick the Skill (Strength), above Other
     Ways to Say This. The pick is saved with the term rating: the first
     assessment the report mentions is the best piece, the first strength
     tag the skill named as the strength. */
  /* A pick saved, and the row's sentence written again for it: the same
     bank sentence when it still fits, else the first other one that does. */
  function _repick(/** @type {FvStudent} */ st, /** @type {number} */ i, /** @type {QnRating} */ patch) {
    tqSaveCurrentIfNeeded();
    var key = _rowKey(st);
    var rows = _rows[key] || [];
    var row = rows[i];
    if (!row || !row.s) return;
    upsertTermRating(pageState._activeCourse, st.id, getTermId(), patch);
    var f = _facts(st, true);
    var ctx = _bankContext(pageState._activeCourse, st, f);
    var sentence = row.s;
    var own =
      patch.strengths && /^set:/.test(row.id)
        ? /** @type {any} */ ((ctx && ctx._extra) || []).find(function (/** @type {QnSentence} */ x) {
            return String(x.id).indexOf('set:' + /** @type {string[]} */ (patch.strengths)[0] + ':s') === 0;
          })
        : null;
    if (own) sentence = /** @type {any} */ (own);
    else if (!CommentBank.fits(/** @type {any} */ (sentence), ctx)) {
      var alt = alternatives(row, /** @type {any} */ (ctx), _usage(pageState._activeCourse, st), {})[0];
      if (alt) sentence = alt;
    }
    rows[i] = rowFromSentence(sentence, /** @type {any} */ (ctx), row.step, i === 0);
    _writeRows(st);
    // The left column (At a Glance) reads the pick too.
    rerender();
  }

  /* ── Where each sentence's fact came from ────────────────── */

  function _gradeSource(/** @type {string} */ cid, /** @type {QnFacts} */ f) {
    var g = f.grade || {};
    if (g.mode === 'proficiency' || g.letter == null) {
      return f.overall > 0
        ? levelWord(cid, f.overall) + ' overall, from the year’s scores to this report'
        : 'No scores yet';
    }
    var head = g.letter + ' · ' + g.pct + '%';
    var nx = g.next;
    if (!nx) return head;
    var gap = Math.round((nx.min - Number(g.pct)) * 10) / 10;
    var next = CommentBank.aOrAn(nx.letter);
    // Plain sentences (Nov 3 sweep, group 3 #71: "Not called close to an
    // A: 13 points short." read as jargon).
    var pts = gap + (gap === 1 ? ' point' : ' points');
    var below = pts + ' below ' + next;
    if (CommentBank.closeTo(/** @type {any} */ (g))) return head + '. Close to ' + next + ', ' + pts + ' below it.';
    if (gap > 2) return head + '. ' + _cap(below) + '.';
    var why = (g.pieces || []).length < 6 ? 'there are fewer than six marked pieces' : 'the marks are going down';
    return head + '. ' + _cap(below) + ', but the comment does not say close because ' + why + '.';
  }

  function _habitName(/** @type {string} */ k) {
    var h = CommentBank.HABITS.find(function (x) {
      return x.key === k;
    });
    return h ? h.name : k;
  }
  /* The teacher's own habit ratings for the student this report
     (CommentBank.effectiveHabits: nothing from the assignment record). */
  function _habitsOf(/** @type {string} */ cid, /** @type {FvStudent} */ student, /** @type {QnFacts} */ f) {
    return CommentBank.effectiveHabits((getStudentTermRating(cid, student.id, getTermId()) || {}).habits || f.habits);
  }
  /* The habits the teacher rated for the student this report (Not Seen
     included), as { key: true }. */
  function _ratedByYou(/** @type {string} */ cid, /** @type {FvStudent} */ student, /** @type {QnFacts} */ f) {
    var stored = (getStudentTermRating(cid, student.id, getTermId()) || {}).habits || f.habits || {};
    var out = /** @type {Record<string, boolean>} */ ({});
    CommentBank.HABITS.forEach(function (h) {
      var v = Number(stored[h.key]);
      if (v >= 1 && v <= CommentBank.NOT_SEEN) out[h.key] = true;
    });
    return out;
  }
  /* The habits sentence's source line: what the teacher rated ("Works With
     Others rated Sometimes", "All six rated Consistently"). */
  function _habitsSource(/** @type {string} */ cid, /** @type {FvStudent} */ student, /** @type {QnFacts} */ f) {
    var habits = _habitsOf(cid, student, f);
    var h = CommentBank.habitSummary(habits);
    var rated = function (/** @type {string} */ k) {
      return _habitName(k) + ' rated ' + CommentBank.SCALE[habits[k] - 1];
    };
    if (h.excellent || h.good) {
      var how = h.excellent ? ' rated Consistently' : ' rated Usually or Consistently';
      return 'All ' + CommentBank.numberWords(h.seen.length) + how;
    }
    if (h.build.length) return h.build.map(rated).join(' · ');
    if (h.strong.length) return h.strong.map(_habitName).join(', ') + ' rated Consistently';
    return 'From your Work Habits ratings';
  }

  /* One fact key of a sentence's provenance in plain words. */
  /**
   * @param {string} k
   * @param {string} cid
   * @param {FvStudent} student
   * @param {QnFacts} f
   * @param {QnCtx} ctx
   */
  function _factWords(k, cid, student, f, ctx) {
    var first = _first(student);
    var course = _courseName(cid);
    var g = f.grade || {};
    var m;
    var find = function (/** @type {{ id: string }[] | undefined} */ xs, /** @type {string} */ id) {
      return (xs || []).find(function (/** @type {{ id: string }} */ x) {
        return String(x.id) === String(id);
      });
    };
    if (k === 'grade.letter') return g.letter != null ? g.letter + ' · ' + g.pct + '%' : '';
    if (k === 'grade.marked') return g.marked ? g.marked.mine + ' of ' + g.marked.all + ' assignments marked' : '';
    if (k === 'overall' || k === 'letter') return f.overall > 0 ? 'Overall ' + f.levelText(f.overall) : '';
    if (k === 'work') return 'The year’s marks to this report';
    if (k === 'picture') return ctx.picture ? 'The term’s picture: ' + ctx.picture : '';
    if ((m = k.match(/^comp:(.+)$/))) {
      var c = /** @type {QnComp | undefined} */ (find(f.comps, m[1]));
      return c ? c.name + ' · ' + f.levelText(c.level) : '';
    }
    if ((m = k.match(/^work:(.+)$/))) {
      var w = /** @type {QnWork | undefined} */ (find(f.work, m[1]));
      return w ? w.title + ' · ' + _pieceMark(cid, f, w) : '';
    }
    if ((m = k.match(/^habit:(.+)$/))) {
      var v = _habitsOf(cid, student, f)[m[1]];
      return v ? _habitName(m[1]) + ' rated ' + CommentBank.SCALE[v - 1] : '';
    }
    if (/^confidence:/.test(k)) return first + '’s self-assessment';
    if (k === 'voice.goal') return 'From ' + first + '’s goal check-in';
    if (/^voice\./.test(k)) return 'From ' + first + '’s About Me answers';
    if (k === 'attendance.absent') return /** @type {number} */ (f.absent) > 0 ? f.absent + ' absent' : '';
    if (k === 'attendance.late') return /** @type {number} */ (f.late) > 0 ? f.late + ' late' : '';
    if (k === 'notHandedIn') return _missingSource(f);
    if (k === 'record.late') return f.record && f.record.late ? f.record.late + ' handed in late' : '';
    if (k === 'class.closer') return 'From your class settings';
    if (k === 'class.support') return 'One of your support lines for ' + course;
    if (k === 'class.lateWork') return course + '’s Late Work Policy';
    return '';
  }

  /* Where a row's fact came from, in plain words: the grade and its
     distance from the next band, the piece and its mark, the ratings, the
     weakest skill. An edited sentence says so instead. */
  /**
   * @param {QnRow} row
   * @param {string} cid
   * @param {FvStudent} student
   * @param {QnFacts} f
   * @param {QnCtx} ctx
   */
  function rowSource(row, cid, student, f, ctx) {
    var first = _first(student);
    // The student's own words, quoted (S18-F1).
    if (row.words) return wordsSource(student, row.words);
    // A sentence put in from Browse with a fact missing shows it as …
    if (isTyped(row))
      return /…/.test(row.text)
        ? 'Typed by you · fill in the … · kept when you regenerate'
        : 'Typed by you · kept when you regenerate';
    if (row.earlier) return 'From the earlier comment · Generate Comment replaces it';
    if (row.edited) return 'Edited by you · kept when you regenerate';
    if (row.step === 'attendance') return 'From Attendance above · new';
    if (row.step === 'grade') return _gradeSource(cid, f);
    if (/^(habits|habitsMore|habitsBuild|strongHabits)$/.test(row.step || '')) return _habitsSource(cid, student, f);
    var keys = ((row.prov && row.prov.factKeys) || []).slice();
    var bits = /** @type {string[]} */ ([]);
    var next = row.step === 'nextStep' ? CommentBank.nextSkillOf(/** @type {any} */ (f)) : null;
    // Every competency at the same level: said once, not as a list.
    var comps = keys.filter(function (k) {
      return /^comp:/.test(k);
    });
    if (comps.length > 2 && comps.length === (f.comps || []).length) {
      var levels = f.comps.map(function (c) {
        return f.levelText(c.level);
      });
      if (
        levels.every(function (l) {
          return l === levels[0];
        })
      ) {
        bits.push('All ' + CommentBank.numberWords(comps.length) + ' competencies at ' + levels[0]);
        keys = keys.filter(function (k) {
          return !/^comp:/.test(k);
        });
      }
    }
    keys.forEach(function (k) {
      var w;
      if (next && k === 'comp:' + next.comp.id)
        w = 'Weakest skill: ' + next.comp.name + ', ' + _plural((next.comp.scores || []).length, 'piece', 'pieces');
      else w = _factWords(k, cid, student, f, ctx);
      if (w && bits.indexOf(w) < 0) bits.push(w);
    });
    if (_isBestRow(row)) {
      var top = bestPiece(f);
      if (top && String(top.note || '').trim()) bits.push('your note for the report');
    }
    return bits.join(' · ') || 'A general sentence. It states no fact about ' + first + '.';
  }

  /* ── Typed rows and adding between rows (the InsertRows mockup) ── */

  /* The row put in just now, tinted for a few seconds with "added just
     now" on its source line. */
  var ADDED_FOR = 5000;
  pageState._added = null; // { row, at }
  pageState._addedTimer = null;
  function _justAdded(/** @type {QnRow} */ row) {
    return !!pageState._added && pageState._added.row === row && Date.now() - pageState._added.at < ADDED_FOR;
  }
  /* When the fade ends, the tint and "added just now" go from the row and
     the comment's mark, in place (no redraw, so an open menu or box
     stays). */
  function _markAdded(/** @type {FvStudent} */ st, /** @type {QnRow} */ row) {
    pageState._added = { row: row, at: Date.now() };
    clearTimeout(/** @type {number | undefined} */ (pageState._addedTimer));
    pageState._addedTimer = setTimeout(function () {
      pageState._added = null;
      if (typeof document === 'undefined' || !document.querySelectorAll) return;
      document.querySelectorAll('#tq-sentences .qn-srow.added').forEach(function (el) {
        el.classList.remove('added');
        var tip = /** @type {HTMLElement | null} */ (el.querySelector('.qn-req-text'));
        if (tip) tip.title = tip.title.replace(/ · added just now$/, '');
      });
      _syncMarks();
    }, ADDED_FOR);
  }

  /* The sentences the + menu offers at a gap: one for each part missing
     from the comment that has a sentence fitting the student, drafted
     around the comment's own sentences (CommentBank.draft with every row
     kept in its place), so the engine's rules hold: never a second grade
     sentence, a second next step or a second advising sentence, and a
     class line only when the class has one. A Required part (the grade on
     the IE and goals paths, the IE parts; the Deadline sentence comes
     only from picking a date) is never offered. Each: { step, part, label,
     id, s, classLine, text }. */
  /**
   * @param {QnRow[]} rows
   * @param {QnCtx} ctx
   * @param {QnInsertOpts | undefined} opts
   */
  function insertChoices(rows, ctx, opts) {
    opts = opts || {};
    var path = opts.path !== undefined ? opts.path : CommentBank.reportPath(/** @type {any} */ (ctx._f || {}));
    var has = /** @type {Record<string, boolean>} */ ({});
    var kept = /** @type {Record<string, string>} */ ({});
    var order = /** @type {string[]} */ ([]);
    rows.forEach(function (r) {
      if (!r.step) return;
      if (has[r.step]) return;
      has[r.step] = true;
      order.push(r.step);
      // Keyed by the bank sentence when it is one, so its facts count as
      // said; by the step otherwise.
      var byId = r.s && !r.edited && CommentBank.stepOf(/** @type {any} */ (r.s)) === r.step;
      kept[byId ? r.id : r.step] = r.text;
    });
    var d = CommentBank.draft(/** @type {any} */ (ctx), {
      seed: opts.seed || 1,
      comments: opts.comments,
      exclude: opts.exclude,
      kept: kept,
      order: order,
      bank: /** @type {any} */ (opts.bank),
      quiet: true,
    });
    var out = /** @type {QnChoice[]} */ ([]);
    PARTS.forEach(function (p) {
      if (
        p.steps.some(function (k) {
          return has[k];
        })
      )
        return;
      var at = (d.sentences || []).findIndex(function (/** @type {QnRaw} */ x) {
        return !x.kept && !!x.step && p.steps.indexOf(x.step) >= 0;
      });
      if (at < 0) return;
      var x = d.sentences[at];
      if (_isRequired(x.step, path)) return;
      var s = x.classLine ? null : _bankById(x.id);
      if (!x.classLine && !s) return;
      out.push({ step: x.step, part: p.id, label: p.label, id: x.id, s: s, classLine: !!x.classLine, text: x.text });
    });
    return out;
  }
  function _insertOpts(/** @type {string} */ cid, /** @type {FvStudent} */ st) {
    var termId = getTermId();
    var key = _rowKey(st);
    return {
      seed: _lastSeed[key] || CommentBank.seedFor(st.id + '|' + termId),
      comments: _classmateComments(cid, st.id, termId),
      exclude: lastTermIds(cid, st.id, termId),
    };
  }

  /* ── In Their Words (S18-F1) ─────────────────────────────────
     A Next Step sentence that quotes what the student wrote on the
     questionnaire, exactly: only the name and pronoun around it are filled
     in, from the student's record, in one of two fixed frames. No model
     writes it. It is offered in Add Here, first, and never by Generate.
     Only answers the student shared are offered: Wants to Get Better At,
     Hard Right Now, Good At, and the goal from the Goal Check-In. An
     answer marked To You Only (teacher_only) is never offered. Quoting a
     plan waits for Reflect on Feedback (S10). */
  var WORDS = [
    { key: 'better', from: 'about', item: 'goal', label: 'Wants to Get Better At' },
    { key: 'hard', from: 'about', item: 'hard', label: 'Hard Right Now' },
    { key: 'good', from: 'about', item: 'goodAt', label: 'Good At' },
    { key: 'goal', from: 'checkin', item: 'coreGoal', label: 'Goal' },
  ];
  /* The two fixed frames for each answer. {N} the name, {s} she, {O} her
     (object), {P} her (possessive), {V} the verb's s, {IS} is or are, {Q}
     the answer in quotation marks. */
  var WORDS_FRAMES = /** @type {Record<string, string[]>} */ ({
    better: [
      'Asked what {s} want{V} to get better at, {N} wrote: {Q}',
      '{N} named what {s} want{V} to get better at: {Q}',
    ],
    hard: ['Asked what is hard for {O} right now, {N} wrote: {Q}', '{N} named what is hard for {O} right now: {Q}'],
    good: [
      'Asked what {s} {IS} good at as a learner, {N} wrote: {Q}',
      '{N} named what {s} {IS} good at as a learner: {Q}',
    ],
    goal: ['{N}’s goal, in {P} own words: {Q}', '{N} set this goal: {Q}'],
  });
  /* The student's shared answers on file, in WORDS order: { key, label,
     question, text, status }. The text is the answer's first paragraph as
     written, with each run of spaces and line breaks made one space. */
  function wordsAnswers(/** @type {QnFacts} */ f) {
    var prof = /** @type {NonNullable<QnFacts['voice']['profile']>} */ (f && f.voice && f.voice.profile);
    if (!prof) return [];
    var out = /** @type {QnWordsAnswer[]} */ ([]);
    WORDS.forEach(function (w) {
      var it = prof[w.from] && prof[w.from][w.item];
      if (!it || (it.q && it.q.teacher_only)) return;
      // Its first paragraph, as Generate reads the goal (CommentBank.facts): a plan below it is not quoted.
      var text = _answer(it)
        .trim()
        .split(/\n\s*\n/)[0]
        .replace(/\s+/g, ' ')
        .trim();
      if (!text) return;
      out.push({
        key: w.key,
        label: w.label,
        question: (it.q && String(it.q.prompt || '').trim()) || w.label,
        text: text,
        status: w.key === 'goal' && f.voice.goalStatus ? f.voice.goalStatus : '',
      });
    });
    return out;
  }
  /* One frame filled for the student: the answer inside “ ”, unchanged. A
     full stop follows the closing mark only when the answer has no ending
     of its own. */
  /**
   * @param {FvStudent} student
   * @param {QnWordsAnswer} answer
   * @param {number | undefined} frame
   */
  function wordsSentence(student, answer, frame) {
    var p = ReportBlocks.getPronouns(student);
    var they = p.subj === 'they';
    var q = '“' + answer.text + '”' + (/[.!?…]$/.test(answer.text) ? '' : '.');
    return WORDS_FRAMES[answer.key][frame || 0].replace(/\{(\w+)\}/g, function (m, k) {
      if (k === 'N') return _first(student);
      if (k === 's') return p.subj;
      if (k === 'O') return p.obj;
      if (k === 'P') return p.poss;
      if (k === 'V') return they ? '' : 's';
      if (k === 'IS') return they ? 'are' : 'is';
      if (k === 'Q') return q;
      return m;
    });
  }
  /* One frame filled for the student: the answer inside “ ”, unchanged. A
     full stop follows the closing mark only when the answer has no ending
     of its own. */
  /**
   * @param {FvStudent} student
   * @param {QnWordsAnswer} answer
   * @param {number | undefined} frame
   */
  function wordsSentence(student, answer, frame) {
    var p = ReportBlocks.getPronouns(student);
    var they = p.subj === 'they';
    var q = '“' + answer.text + '”' + (/[.!?…]$/.test(answer.text) ? '' : '.');
    return WORDS_FRAMES[answer.key][frame || 0].replace(/\{(\w+)\}/g, function (m, k) {
      if (k === 'N') return _first(student);
      if (k === 's') return p.subj;
      if (k === 'O') return p.obj;
      if (k === 'P') return p.poss;
      if (k === 'V') return they ? '' : 's';
      if (k === 'IS') return they ? 'are' : 'is';
      if (k === 'Q') return q;
      return m;
    });
  }
  function _wordsId(/** @type {string} */ key, /** @type {number | undefined} */ frame) {
    return 'words:' + key + ':' + (frame || 0);
  }

  /**
   * @param {FvStudent} student
   * @param {QnWordsAnswer} answer
   * @param {number | undefined} frame
   */
  function wordsRow(student, answer, frame) {
    var text = wordsSentence(student, answer, frame);
    return /** @type {QnRow} */ ({
      id: _wordsId(answer.key, frame),
      step: 'nextStep',
      text: text,
      drafted: text,
      edited: false,
      // Kept as written: the realiser never rewords or renames it.
      kept: true,
      raw: null,
      prov: null,
      s: null,
      classLine: false,
      words: answer.key,
    });
  }
  /* The rows, with each run of sentences that reads exactly as one of the
     student's quoted answers in a frame made its words row again: a
     comment read back from its record, or the box after typing, gives
     plain sentences. A sentence the teacher edited is theirs and stays so. */
  function markWords(/** @type {QnRow[]} */ rows, /** @type {FvStudent} */ student, /** @type {QnFacts} */ f) {
    var answers = wordsAnswers(f);
    if (!answers.length || !rows || !rows.length) return rows;
    var known = /** @type {Record<string, { a: QnWordsAnswer, k: number }>} */ ({});
    answers.forEach(function (a) {
      [0, 1].forEach(function (k) {
        known[wordsSentence(student, a, k)] = { a: a, k: k };
      });
    });
    var out = /** @type {QnRow[]} */ ([]);
    for (var i = 0; i < rows.length; i++) {
      var hit = /** @type {{ end: number, w: any } | null} */ (null);
      var text = '';
      for (var j = i; j < rows.length && j < i + 6 && !hit && !rows[i].words; j++) {
        if (rows[j].words || rows[j].classLine || (rows[j].edited && !isTyped(rows[j]))) break;
        text = text ? text + ' ' + rows[j].text : rows[j].text;
        if (known[text]) hit = { end: j, w: known[text] };
      }
      if (!hit) {
        out.push(rows[i]);
        continue;
      }
      out.push(wordsRow(student, hit.w.a, hit.w.k));
      i = hit.end;
    }
    return out;
  }
  // Where a words row's sentence came from: "Her words, from her questionnaire".
  function wordsSource(/** @type {FvStudent} */ student, /** @type {string} */ key) {
    var p = ReportBlocks.getPronouns(student);
    var poss = p.poss.charAt(0).toUpperCase() + p.poss.slice(1);
    return key === 'goal'
      ? poss + ' goal, from ' + p.poss + ' Goal Check-In'
      : poss + ' words, from ' + p.poss + ' questionnaire';
  }

  /* A sentence of the teacher's own asking the family to get in touch or
     meet: on the IE path it is the comment's Meeting part, as Written by
     you, and Generate keeps it there instead of adding a second one. */
  var MEETING_RE =
    /\b(contact me|call me|e-?mail me|reach (out to )?me|get in touch|(like|want|hope) to meet|meet with (me|you)|set up a (meeting|time)|book a (meeting|time)|a (short )?meeting)\b/i;
  function meetingRowAt(/** @type {QnRow[]} */ rows, /** @type {string | null} */ path) {
    if (
      path !== 'ie' ||
      !rows ||
      rows.some(function (r) {
        return r.step === 'ieMeeting';
      })
    )
      return -1;
    return rows.findIndex(function (r) {
      return isTyped(r) && MEETING_RE.test(r.text || '');
    });
  }
  /* The rows with the teacher's meeting sentence standing for the Meeting
     part, for placing the other parts around it. */
  function _asParts(/** @type {QnRow[]} */ rows, /** @type {string | null} */ path) {
    var at = meetingRowAt(rows, path);
    return at < 0
      ? rows
      : rows.map(function (r, k) {
          return k === at ? Object.assign({}, r, { step: 'ieMeeting' }) : r;
        });
  }

  var _habKept = /** @type {Record<string, boolean>} */ ({});
  var _HAB_KEEP_STORE = 'fv-tq-habit-keep';
  function _habKeepKey(/** @type {FvStudent} */ st) {
    return pageState._activeCourse + '|' + st.id + '|' + getTermId();
  }
  function _habitKept(/** @type {FvStudent} */ st) {
    var k = _habKeepKey(st);
    if (_habKept[k] != null) return !!_habKept[k];
    var on = false;
    try {
      on = !!(JSON.parse(localStorage.getItem(_HAB_KEEP_STORE) || '{}') || {})[k];
    } catch (e) {
      /* no storage: the choice lasts for this page only */
    }
    _habKept[k] = on;
    return on;
  }
  function _keepHabitNote(/** @type {FvStudent} */ st) {
    var k = _habKeepKey(st);
    _habKept[k] = true;
    try {
      var all = JSON.parse(localStorage.getItem(_HAB_KEEP_STORE) || '{}') || {};
      all[k] = true;
      localStorage.setItem(_HAB_KEEP_STORE, JSON.stringify(all));
    } catch (e) {
      /* no storage */
    }
  }
  /* The amber note under the habit sentences when one of them says the student
     usually or consistently hands in work on time and the gradebook has work
     labelled Missing (the same count the Missing Work box shows). Rate It
     lowers that one rating a step through the ordinary rating; Keep It hides
     the note for this student and report. It changes no status. */
  /* What the note says: the frequency word is the one the habit sentence
     itself uses before "hand(s) in" (always, usually, consistently ...); a
     sentence that uses none gets none. */
  var _FREQ =
    /\b(always|usually|consistently|regularly|generally|typically|often|mostly|normally|reliably)\s+hands?\s+in\b/i;
  /**
   * @param {string} sentence
   * @param {QnPronouns} pron
   * @param {QnFacts["notHandedIn"]} nh
   */
  function habitNoteText(sentence, pron, nh) {
    var m = _FREQ.exec(String(sentence || ''));
    return (
      'This says ' +
      pron.subj +
      ' ' +
      (m ? m[1].toLowerCase() + ' ' : '') +
      (pron.subj === 'they' ? 'hand' : 'hands') +
      ' in ' +
      pron.poss +
      ' work on time. ' +
      CommentBank.notHandedInSentence(/** @type {any} */ (nh))
    );
  }
  /* "+ Close to a C+" on the Grade box, only where the comment already says
     a student is close to the next band (CommentBank.closeTo, from
     calc.js's band): a letter grade within reach, no sentence about it yet.
     It adds no grade math and prints no figure. */
  function _closeNext(/** @type {QnFacts} */ f, /** @type {QnRow[]} */ rows) {
    var c = f.grade && f.grade.mode !== 'proficiency' ? CommentBank.closeTo(/** @type {any} */ (f.grade)) : null;
    if (!c || CommentBank.reportPath(/** @type {any} */ (f))) return null;
    var said = rows.some(function (r) {
      return /\bclose to\b/i.test(r.text || '');
    });
    return said ? null : c;
  }
  function _addClose(/** @type {FvStudent} */ st) {
    tqSaveCurrentIfNeeded();
    var key = _rowKey(st);
    var f = _facts(st);
    var rows = _rows[key] || [];
    var c = _closeNext(f, rows);
    var at = rows.findIndex(function (r) {
      return r.step === 'grade';
    });
    if (!c || at < 0) return;
    var ctx = _bankContext(pageState._activeCourse, st, f);
    var text = CommentBank.fill(
      /** @type {any} */ ({ text: '{He} [is|are] close to ' + CommentBank.aOrAn(c.letter) + '.' }),
      ctx,
    );
    var row = Object.assign(typedRow(text), { step: 'grade', id: 'close:' + c.letter, derived: true, edited: false });
    _rows[key] = insertRow(rows, row, at + 1);
    _markAdded(st, row);
    _writeRows(st);
  }

  /* The card redrawn in place (a row moved, a menu opened, the calendar
     opened or moved a month). */
  function _syncRequired() {
    ReportWc.redraw();
    _syncStale();
    _fitMenus();
  }

  /* An open menu or calendar on the Sentences card kept inside the window
     (Nov 3 sweep: Other Wording, Support and Pick a Date opened past the
     bottom): it opens upward when there is room above its row, else its
     list scrolls inside a box that ends at the window's foot. */
  function _fitMenus() {
    if (typeof document === 'undefined' || !document.querySelectorAll || typeof window.innerHeight !== 'number') return;
    var pane = document.getElementById('report-output');
    var box = pane && pane.getBoundingClientRect ? pane.getBoundingClientRect() : null;
    var top = (box ? Math.max(0, box.top) : 0) + 12;
    var bottom = (box ? Math.min(window.innerHeight, box.bottom) : window.innerHeight) - 12;
    /** @type {NodeListOf<HTMLElement>} */ (document.querySelectorAll('.wc .qn-menu, .wc .qn-cal')).forEach(
      function (m) {
        if (!m.getBoundingClientRect || !m.parentElement) return;
        m.classList.remove('up');
        m.style.maxHeight = '';
        m.style.overflowY = '';
        var r = m.getBoundingClientRect();
        if (r.bottom <= bottom) return;
        var row = m.parentElement.getBoundingClientRect();
        if (r.height <= row.top - top) {
          m.classList.add('up');
          return;
        }
        m.style.maxHeight = Math.max(160, bottom - r.top) + 'px';
        m.style.overflowY = 'auto';
      },
    );
  }

  /* ── Browse Sentences ────────────────────────────────────── */

  var BROWSE_ID = 'tq-browse-overlay';
  var HEIGHT_KEY = 'fv-browse-sentences-height';
  var SHEET_DEFAULT = 420;
  var SHEET_MIN = 160;
  pageState._browse = null; // { part, fits, q, menu } while the sheet is open

  /* The list's height on this device, as last dragged; the mockup's
     until then. */
  function sheetHeight() {
    try {
      var v = Number(localStorage.getItem(HEIGHT_KEY));
      return v >= SHEET_MIN ? v : SHEET_DEFAULT;
    } catch (e) {
      return SHEET_DEFAULT;
    }
  }
  function _saveHeight(/** @type {number} */ h) {
    try {
      localStorage.setItem(HEIGHT_KEY, String(Math.round(h)));
    } catch (e) {
      /* no storage: the height lasts for this sheet only */
    }
  }
  function _heightMax() {
    return Math.max(SHEET_MIN, (window.innerHeight || 900) - 300);
  }
  function _setHeight(/** @type {number} */ h, /** @type {boolean | undefined} */ save) {
    var list = document.getElementById('tq-browse-list');
    h = Math.max(SHEET_MIN, Math.min(_heightMax(), Math.round(h)));
    if (list) list.style.maxHeight = h + 'px';
    if (save) _saveHeight(h);
    return h;
  }

  /* A sentence's text for the student (named in a grade sentence, which
     comes first), missing facts shown as …, so a sentence that does not
     fit still reads. `over` fills slots for a case the student is not in
     (the letter and standing word of another grade): the sentence then
     reads as it would print for that case. */
  /**
   * @param {QnSentence} s
   * @param {QnCtx} ctx
   * @param {Record<string, unknown> | null} [over]
   */
  function _preview(s, ctx, over) {
    var first = { first: CommentBank.stepOf(/** @type {any} */ (s)) === 'grade' };
    if (!over && CommentBank.fits(/** @type {any} */ (s), /** @type {any} */ (ctx)))
      return CommentBank.fill(/** @type {any} */ (s), /** @type {any} */ (ctx), first);
    var c = over ? Object.assign({}, ctx, over) : ctx;
    var own = Object.prototype.hasOwnProperty;
    var text = String(s.text).replace(/\{(\w+)\}/g, function (m, k) {
      if (/^(He|he|him|His|his|himself|name)$/.test(k) || (own.call(c, k) && c[k])) return m;
      return '…';
    });
    return CommentBank.fill(/** @type {any} */ (Object.assign({}, s, { text: text })), /** @type {any} */ (c), first);
  }

  /* ── Browse Sentences: the cases are in teacher/report-qn-browse-cases.js ── */
  var browseCases = ReportQnBrowseCases.browseCases;
  var browseCase = ReportQnBrowseCases.browseCase;
  var _caseFill = ReportQnBrowseCases._caseFill;
  var browseOwn = ReportQnBrowseCases.browseOwn;

  /* The bank's sentences for a part, the least used in the class first:
     [{ id, text, fits, used, mine, inUse, case }], one row per sentence and
     case (a frame that serves several cases has a row under each,
     previewed for that case; it fits only under the student's own), with
     how many sentences fit and how many there are, and the rows under
     their cases (groups: [{ id, label, own, rows }], the student's own
     cases first, then the fixed order; empty cases left out, except the
     habit cells, which stay so a teacher sees which have no sentences
     yet). opts: { fits: only those that fit, q: a search, usage, inUse: {
     id: true }, bank, own: the student's own case ids (browseOwn by
     default) }. */
  /**
   * @param {string | QnPart | undefined} part
   * @param {QnCtx} ctx
   * @param {QnBrowseOpts | undefined} opts
   */
  function browseList(part, ctx, opts) {
    opts = opts || {};
    var p = typeof part === 'string' ? PARTS.find(x => x.id === part) : part;
    var pid = p ? p.id : '';
    var bank = opts.bank || COMMENT_BANK;
    var usage = opts.usage || {};
    var inUse = opts.inUse || {};
    var q = String(opts.q || '')
      .trim()
      .toLowerCase();
    var inPart = function (/** @type {QnSentence} */ s) {
      return !!p && p.steps.indexOf(/** @type {string} */ (CommentBank.stepOf(/** @type {any} */ (s)))) >= 0;
    };
    // The course-set sentences for the student's own competencies (Nov 4),
    // each under its competency's name.
    var extra = ((ctx && ctx._extra) || []).filter(inPart);
    var all = bank.sentences.filter(inPart).concat(extra);
    var fit = all.filter(function (s) {
      return CommentBank.fits(s, /** @type {any} */ (ctx));
    });
    var setCases = /** @type {QnCase[]} */ ([]);
    extra.forEach(function (s) {
      if (!setCases.some(c => c.id === s.setCase))
        setCases.push({ id: /** @type {string} */ (s.setCase), label: /** @type {string} */ (s.setComp) });
    });
    var cases = setCases.concat(browseCases(pid));
    var known = function (/** @type {string} */ id) {
      return cases.some(function (c) {
        return c.id === id;
      });
    };
    var own = setCases
      .map(c => c.id)
      .concat(opts.own || browseOwn(pid, ctx))
      .filter(known);
    var rows = /** @type {QnBrowseRow[]} */ ([]);
    all.forEach(function (s, i) {
      var ids = browseCase(pid, s).map(function (/** @type {string} */ c) {
        return known(c) ? c : 'other';
      });
      var fitsStudent = CommentBank.fits(s, /** @type {any} */ (ctx));
      ids.forEach(function (/** @type {string} */ c) {
        // A frame under a case that is not the student's: previewed for
        // that case, and not one that fits.
        var elsewhere = ids.length > 1 && own.indexOf(c) < 0;
        var fits = fitsStudent && !elsewhere;
        if (opts.fits && !fits) return;
        rows.push({
          id: s.id,
          text: _preview(s, ctx, elsewhere ? _caseFill(pid, c, s) : null),
          fits: fits,
          used: usage[s.id] || 0,
          mine: !!s.mine,
          general: !!s.general,
          inUse: !!inUse[s.id] && !elsewhere,
          case: c,
          at: i,
        });
      });
    });
    rows = rows
      .filter(function (r) {
        return !q || r.text.toLowerCase().indexOf(q) >= 0;
      })
      .sort(function (a, b) {
        return a.used - b.used || a.at - b.at;
      });
    var ordered = own
      .map(function (id) {
        return /** @type {QnCase} */ (
          cases.find(function (c) {
            return c.id === id;
          })
        );
      })
      .concat(
        cases.filter(function (c) {
          return own.indexOf(c.id) < 0;
        }),
      );
    // A sentence that reads the same under two cases is listed once, under the first.
    var seen = /** @type {Record<string, boolean>} */ ({});
    var groups = ordered
      .map(function (c) {
        var mine = rows.filter(function (r) {
          if (r.case !== c.id || seen[r.text]) return false;
          seen[r.text] = true;
          return true;
        });
        return { id: c.id, label: c.label, own: own.indexOf(c.id) >= 0, rows: mine };
      })
      .filter(function (g) {
        if (g.rows.length) return true;
        // The habit cells stay, every one with Every sentence and the
        // student's rated ones with Fits, so an empty cell is seen.
        return pid === 'habits' && /^cell:/.test(g.id) && !q && (!opts.fits || g.own);
      });
    return { rows: rows, fit: fit.length, total: all.length, groups: groups, own: own };
  }

  /* Whether a case's group is open: the student's own cases open when a
     part is first shown, the rest closed; while a search is typed every
     group with a match opens, until it is closed by hand. */
  function _groupKey(/** @type {string} */ part, /** @type {string} */ id) {
    return part + '|' + id;
  }
  function _groupOpen(/** @type {string} */ part, /** @type {string} */ id) {
    var b = pageState._browse;
    var k = _groupKey(part, id);
    if (b.q.trim()) return b.openQ[k] !== false;
    return !!b.open[k];
  }
  function _initGroups(/** @type {string} */ part, /** @type {string[]} */ own) {
    var b = pageState._browse;
    if (b.init[part]) return;
    b.init[part] = true;
    own.forEach(function (id) {
      b.open[_groupKey(part, id)] = true;
    });
  }
  var CHEVRON =
    '<svg width="8" height="10" viewBox="0 0 8 10" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><path d="M2 1.5 L6 5 L2 8.5"></path></svg>';
  /* A case's heading and its rows: the heading opens and closes the
     group. A case with no sentences yet says so. */
  /**
   * @param {string} part
   * @param {string} id
   * @param {string} label
   * @param {boolean} own
   * @param {string} rowsHtml
   * @param {number} n
   */
  function _groupHtml(part, id, label, own, rowsHtml, n) {
    var isOpen = _groupOpen(part, id);
    var body = n ? rowsHtml : '<div class="qn-browse-none">No sentences yet.</div>';
    return `<div class="qn-browse-group${own ? ' own' : ''}" data-case="${esc(id)}"><button type="button" class="qn-browse-head" aria-expanded="${isOpen}" data-action="tqSentences" data-do="group" data-case="${esc(id)}" title="${isOpen ? 'Hides' : 'Shows'} the sentences for this case.">${CHEVRON}<span class="qn-browse-head-label">${esc(label)}</span><span class="qn-browse-head-n">${n}</span></button><div class="qn-browse-group-rows"${isOpen ? '' : ' hidden'}>${body}</div></div>`;
  }

  /* The rows for a part. Support lists the lines ticked for the class and
     Closing the class's sentence, as their rows on the card use them. */
  /**
   * @param {string} cid
   * @param {FvStudent} student
   * @param {QnFacts} f
   * @param {QnCtx} ctx
   */
  // html-safe: sentences, class lines, case labels, ids and names esc()'d; counts are numbers
  function _browseRowsHtml(cid, student, f, ctx) {
    var b = pageState._browse;
    var first = _first(student);
    var course = _courseName(cid);
    var q = b.q.trim().toLowerCase();
    var match = function (/** @type {string} */ t) {
      return !q || t.toLowerCase().indexOf(q) >= 0;
    };
    // yours: null, or { id, general } for a sentence of the teacher's own:
    // the Yours chip ("Yours · Any Student" when it is bound to no case) and
    // a × that removes it from their bank, with Undo. n: the other students
    // in the class it is used for, a chip when above 0.
    var row = function (
      /** @type {string} */ text,
      /** @type {number} */ n,
      /** @type {string} */ ctrl,
      /** @type {boolean} */ on,
      /** @type {{ id: string, general: boolean } | null} */ yours,
    ) {
      var chip = yours
        ? `<span class="qn-chip-yours" title="${yours.general ? 'A sentence of your own for this part, for any student: Generate uses it when nothing more specific fits.' : 'A sentence of your own.'}">${yours.general ? 'Yours · Any Student' : 'Yours'}</span>`
        : '';
      var del = yours
        ? `<button type="button" class="qn-browse-del" data-action="tqSentences" data-do="ownDelete" data-sentence="${esc(yours.id)}" aria-label="Delete this sentence from your bank" title="Removes this sentence from your bank. Undo for a few seconds.">×</button>`
        : '';
      var shared = n
        ? `<span class="qn-browse-shared" title="Used for ${_plural(n, 'other student', 'other students')} in this class">${PERSON}${n}</span>`
        : '';
      return `<div class="qn-browse-row${on ? ' on' : ''}" tabindex="-1"><span class="qn-browse-sentence">${esc(text)}</span>${chip}${shared}${ctrl}${del}</div>`;
    };
    // A sentence in the comment: the words, and Remove, which takes it out.
    var inUse = function (/** @type {string} */ attrs) {
      return `<span class="qn-browse-inuse">${CHECK}In the Comment</span><button type="button" class="btn btn-ghost qn-browse-unuse" data-action="tqSentences" data-do="unuse" ${attrs} aria-label="Remove From Comment" title="Takes this sentence out of ${esc(first)}’s comment.">Remove</button>`;
    };
    var none = function (/** @type {string} */ text) {
      return `<div class="qn-browse-empty">${esc(text)}</div>`;
    };
    var group = function (
      /** @type {string} */ id,
      /** @type {string} */ label,
      /** @type {boolean} */ own,
      /** @type {string} */ rowsHtml,
      /** @type {number} */ n,
    ) {
      return _groupHtml(b.part, id, label, own, rowsHtml, n);
    };
    if (b.part === 'support') {
      // The class's ticked lines, under the class's name; the checklist is
      // managed from the Support Line menu on the Sentences card.
      var habits = _habitsOf(cid, student, f);
      var choice = CommentBank.supportChoice(/** @type {any} */ (f), habits);
      var lines = CommentBank.supportChecklist(cid, /** @type {any} */ (f.family)).filter(
        function (/** @type {QnLine} */ l) {
          return l.on && match(l.text);
        },
      );
      if (!lines.length)
        return none(
          q
            ? 'No support lines match “' + b.q.trim() + '”.'
            : 'No support lines are ticked for ' + course + '. Tick some under Support Line on the Sentences card.',
        );
      _initGroups(b.part, ['class']);
      var ticked = lines
        .map(function (/** @type {QnLine} */ l) {
          var on = !!choice && choice.line.id === l.id && !(f.classLines && f.classLines.pick === 'none');
          return row(
            l.text,
            0,
            on
              ? inUse('data-step="support"')
              : `<button type="button" class="btn btn-ghost qn-browse-use" data-action="tqSentences" data-do="useLine" data-line="${esc(l.id)}" title="Uses this line in ${esc(first)}’s comment.">Use</button>`,
            on,
            null,
          );
        })
        .join('');
      return group('class', course, true, ticked, lines.length);
    }
    if (b.part === 'closing') {
      var closing = CommentBank.classSettings(cid).closing;
      if (!closing) return none('No closing sentence for ' + course + '. Add one in its row on the Sentences card.');
      if (!match(closing)) return none('No sentences match “' + b.q.trim() + '”.');
      _initGroups(b.part, ['class']);
      return group('class', course, true, row(closing, 0, inUse('data-step="closer"'), true, null), 1);
    }
    var rows = _rowsFor(student, f);
    var used = /** @type {Record<string, boolean>} */ ({});
    rows.forEach(function (r) {
      used[r.id] = true;
      if (r.from) used[r.from] = true;
    });
    var list = browseList(b.part, ctx, { fits: b.fits, q: b.q, usage: _usage(cid, student), inUse: used });
    _initGroups(b.part, list.own);
    if (!list.rows.length && q) return _searchElsewhereHtml(b, ctx, used, cid, student);
    if (!list.rows.length)
      return none(
        q
          ? 'No sentences match “' + b.q.trim() + '”.'
          : b.fits
            ? 'No sentences here fit ' + first + '. Choose every sentence to see them all.'
            : 'No sentences for this part.',
      );
    var rowHtml = function (/** @type {QnBrowseRow} */ r) {
      var ctrl = r.inUse
        ? inUse(`data-sentence="${esc(r.id)}"`)
        : `<button type="button" class="btn btn-ghost qn-browse-use" data-action="tqSentences" data-do="use" data-sentence="${esc(r.id)}" data-case="${esc(r.case)}" title="${esc(
            !r.fits
              ? 'Puts this sentence in ' +
                  first +
                  '’s comment as written, as your own sentence. It may not match ' +
                  first +
                  '’s marks, so check it.'
              : b.gap != null
                ? 'Puts this sentence in ' + first + '’s comment, at the place you chose.'
                : 'Puts this sentence in ' + first + '’s comment.',
          )}">Use</button>`;
      return row(r.text, r.used, ctrl, r.inUse, r.mine ? { id: r.id, general: r.general } : null);
    };
    return list.groups
      .map(function (g) {
        return group(g.id, g.label, g.own, g.rows.map(rowHtml).join(''), g.rows.length);
      })
      .join('');
  }

  var PERSON =
    '<svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><circle cx="8" cy="5" r="3"></circle><path d="M2.5 14c0-3 2.5-5 5.5-5s5.5 2 5.5 5"></path></svg>';
  var CHECK =
    '<svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 8.5l3.2 3.2L13 5"></path></svg>';

  /* The Fits switch: only the sentences that fit the student, or every
     sentence for the part, each with its count. */
  function _fitsHtml(/** @type {FvStudent} */ student, /** @type {QnCtx} */ ctx) {
    var b = pageState._browse;
    var first = _first(student);
    var p = PARTS.find(function (x) {
      return x.id === b.part;
    });
    var list = browseList(p, ctx, {});
    // Support and Closing hold the class's own lines, all of which fit.
    if (b.part === 'support' || b.part === 'closing') {
      var f = /** @type {QnFacts} */ (ctx._f || {});
      var n =
        b.part === 'support'
          ? CommentBank.supportChecklist(pageState._activeCourse, /** @type {any} */ (f.family)).filter(
              function (/** @type {QnLine} */ l) {
                return l.on;
              },
            ).length
          : CommentBank.classSettings(pageState._activeCourse).closing
            ? 1
            : 0;
      list = /** @type {typeof list} */ ({ fit: n, total: n });
    }
    var opt = function (/** @type {boolean} */ fits, /** @type {string} */ label, /** @type {number} */ n) {
      return `<button type="button" class="seg-btn" id="${fits ? 'tq-browse-fits' : 'tq-browse-all'}" aria-pressed="${b.fits === fits}" data-action="tqSentences" data-do="fits" data-fits="${fits ? '1' : '0'}" title="${fits ? 'Shows only sentences that fit ' + esc(first) + '.' : 'Shows every sentence for this part.'}">${label} · ${n}</button>`;
    };
    return `<div class="seg qn-browse-fits" role="group" aria-label="Which sentences to show">${opt(true, 'Fits ' + esc(first), list.fit)}${opt(false, 'All', list.total)}</div>`;
  }

  // html-safe: first name, search text and part labels esc()'d; rows from _browseRowsHtml
  function _browseHtml(/** @type {string} */ cid, /** @type {FvStudent} */ student, /** @type {QnFacts} */ f) {
    var b = pageState._browse;
    var first = _first(student);
    var ctx = _bankContext(cid, student, f);
    var tabs = PARTS.map(function (p) {
      var on = p.id === b.part;
      return `<button type="button" role="tab" class="seg-btn qn-browse-tab" aria-selected="${on}" data-action="tqSentences" data-do="part" data-part="${p.id}" title="${esc(p.label)} sentences.">${esc(p.label)}</button>`;
    }).join('');
    return `<div class="qn-browse" role="document">
      <div class="qn-browse-top">
        <span class="qn-browse-title"><span id="tq-browse-title">Comment Bank for ${esc(first)}</span>${b.gap == null ? '' : `<span class="qn-browse-goes">${esc(ReportWcComment.goesText(_rowsFor(student, f), b.gap))}</span>`}</span>
        <input type="search" class="qn-browse-search" id="tq-browse-search" placeholder="Search sentences" aria-label="Search sentences" value="${esc(b.q)}" title="Finds sentences with these words in this part.">
        <button type="button" class="btn btn-primary qn-browse-done" data-action="tqSentences" data-do="close" title="Closes Browse Sentences.">Done</button>
      </div>
      <div class="qn-browse-body">
        <div class="seg qn-browse-parts" role="tablist" aria-label="Part">${tabs}</div>
        <div class="qn-browse-bar">${_fitsHtml(student, /** @type {any} */ (ctx))}<button type="button" class="btn btn-ghost qn-browse-write" id="tq-browse-write" data-action="tqSentences" data-do="ownOpen" data-where="top" data-mode="write" title="Write a sentence of your own. It goes in your bank, marked Yours.">+ Write Your Own</button></div>
        ${pageState._own && pageState._own.where === 'top' ? `<div class="qn-browse-ownwrap">${_ownBoxHtml(student)}</div>` : ''}
        <div class="qn-browse-listwrap"><div class="qn-browse-list" id="tq-browse-list" style="max-height:${sheetHeight()}px">${_browseRowsHtml(cid, student, f, /** @type {any} */ (ctx))}</div></div>
      </div>
      <div class="qn-browse-handle" id="tq-browse-handle" role="separator" aria-orientation="horizontal" aria-label="Resize the sentence list" tabindex="0" title="Drag to make the sheet taller or shorter. It stays that size next time."><span class="qn-browse-grip"></span></div>
    </div>`;
  }

  function browseOpen() {
    return !!pageState._browse && !!document.getElementById(BROWSE_ID);
  }

  /* The sheet, over the page, on a part. From a gap's + menu (gap: the
     rows before it), Use puts the sentence in at that gap instead of in
     the row of its step; each pick goes after the one before. */
  /**
   * @param {string | undefined} part
   * @param {number | string | null} [gap]
   */
  function _openBrowse(part, gap) {
    var st = _current();
    if (!st) return;
    tqSaveCurrentIfNeeded();
    _closeBrowse(true);
    // open: the groups opened by hand per part and case; openQ: the same
    // while a search is typed; init: the parts whose own cases were opened.
    pageState._browse = {
      part: part || 'grade',
      fits: true,
      q: '',
      open: {},
      openQ: {},
      init: {},
      gap: gap == null ? null : Number(gap),
    };
    var overlay = document.createElement('div');
    overlay.id = BROWSE_ID;
    overlay.className = 'confirm-overlay qn-info-overlay qn-browse-overlay';
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.setAttribute('aria-labelledby', 'tq-browse-title');
    overlay.innerHTML = _browseHtml(pageState._activeCourse, st, _facts(st));
    overlay.addEventListener('click', function (e) {
      if (e.target === overlay) _closeBrowse();
    });
    // The bottom edge drags the list taller or shorter.
    overlay.addEventListener('pointerdown', function (e) {
      var h =
        e.target &&
        /** @type {Element} */ (e.target).closest &&
        /** @type {Element} */ (e.target).closest('#tq-browse-handle');
      var list = document.getElementById('tq-browse-list');
      if (!h || !list) return;
      e.preventDefault();
      var y0 = e.clientY;
      var h0 = parseFloat(list.style.maxHeight) || sheetHeight();
      var last = h0;
      var move = function (/** @type {PointerEvent} */ ev) {
        last = _setHeight(h0 + (ev.clientY - y0), false);
      };
      var up = function () {
        document.removeEventListener('pointermove', move);
        document.removeEventListener('pointerup', up);
        _saveHeight(last);
      };
      document.addEventListener('pointermove', move);
      document.addEventListener('pointerup', up);
    });
    document.body.appendChild(overlay);
    _syncRequired();
    var search = document.getElementById('tq-browse-search');
    if (search) search.focus();
  }
  /**
   * @param {boolean} [quiet]
   */
  function _closeBrowse(quiet) {
    var o = document.getElementById(BROWSE_ID);
    var gap = pageState._browse ? pageState._browse.gap : null;
    pageState._browse = null;
    if (!o) return;
    o.remove();
    if (quiet) return;
    _focusSel(gap != null ? '#tq-comment-bank' : '.wc-box [data-do="wcBrowse"]');
  }
  /* The sheet redrawn for a new part, filter or comment. */
  /**
   * @param {string} [focusId]
   */
  function _syncBrowse(focusId) {
    var st = _current();
    var o = document.getElementById(BROWSE_ID);
    if (!st || !o || !pageState._browse) return;
    o.innerHTML = _browseHtml(pageState._activeCourse, st, _facts(st));
    var el = focusId && document.getElementById(focusId);
    if (el) el.focus();
  }
  /* Only the list and the count, so the search box keeps its cursor. */
  function _syncBrowseList() {
    var st = _current();
    var list = document.getElementById('tq-browse-list');
    if (!st || !list || !pageState._browse) return;
    var f = _facts(st);
    list.innerHTML = _browseRowsHtml(
      pageState._activeCourse,
      st,
      f,
      /** @type {any} */ (_bankContext(pageState._activeCourse, st, f)),
    );
  }

  /* Use: the sentence in a new row where its step falls, after any row of
     that step. */
  function useSentence(/** @type {QnRow[]} */ rows, /** @type {QnSentence} */ s, /** @type {QnCtx} */ ctx) {
    var step = CommentBank.stepOf(/** @type {any} */ (s));
    if (!step) return rows;
    return insertRow(rows, rowFromSentence(s, ctx, step), _stepPos(rows, step));
  }
  /* Where a row of `step` goes in: after the last row of a step at or
     before it. */
  function _stepPos(/** @type {QnRow[]} */ rows, /** @type {string} */ step) {
    var si = _stepAt(step);
    var pos = 0;
    rows.forEach(function (r, i) {
      if (r.step && _stepAt(r.step) <= si) pos = i + 1;
    });
    return pos;
  }
  /* The part Browse Sentences opens on from a gap: the first that can be
     put in there, else the first the comment has no row for, else Grade. */
  /**
   * @param {QnRow[]} rows
   * @param {QnCtx} ctx
   * @param {QnInsertOpts | undefined} opts
   */
  function _gapPart(rows, ctx, opts) {
    var missing = insertChoices(rows, ctx, opts);
    if (missing.length) return missing[0].part;
    var p = PARTS.find(function (x) {
      return !rows.some(function (r) {
        return !!r.step && x.steps.indexOf(r.step) >= 0;
      });
    });
    return p ? p.id : 'grade';
  }
  /* The Browse row a Use came from: the sentence under its case, with the
     text it shows and whether it fits the student. A frame can fit the
     student and still sit under another case, previewed for that case
     ("{He} is {gradeWord}" under Emerging): that row does not fit. */
  function _browseRow(/** @type {QnSentence} */ s, /** @type {QnCtx} */ ctx, /** @type {string | undefined} */ caseId) {
    var b = pageState._browse || {};
    var part = b.part || (partOf(/** @type {string} */ (CommentBank.stepOf(/** @type {any} */ (s)))) || {}).id;
    return (
      browseList(part, ctx, {}).rows.find(function (r) {
        return r.id === s.id && (!caseId || r.case === caseId);
      }) || null
    );
  }
  /* Use in Browse Sentences adds the sentence to the comment, at the gap
     the sheet was opened from, else where its step falls, after any row
     of that step; it never takes another row's place, so a teacher can
     add as many as they like (Colin, 2026-11-02: "when i'm browsing
     sentences, i should be able to add ones i like, and make the comment
     longer"). A sentence that does not fit the student (a fact missing, or
     another case's sentence) goes in as the row shows it, as the teacher's
     own sentence, so it is theirs to check and is never checked against
     the marks ("don't block users from custom actions"). */
  /**
   * @param {FvStudent} st
   * @param {string} id
   * @param {string | undefined} caseId
   */
  function _useSentence(st, id, caseId) {
    var s = _bankById(id);
    if (!s) return;
    var f = _facts(st);
    var ctx = _bankContext(pageState._activeCourse, st, f);
    var b = pageState._browse || {};
    var step = /** @type {string} */ (CommentBank.stepOf(s));
    var hit = _browseRow(s, /** @type {any} */ (ctx), caseId);
    var row;
    if (hit ? hit.fits : CommentBank.fits(s, ctx)) row = rowFromSentence(s, /** @type {any} */ (ctx), step);
    else {
      row = typedRow(hit ? hit.text : _preview(s, /** @type {any} */ (ctx)));
      row.from = s.id;
    }
    var key = _rowKey(st);
    var rows = _rowsFor(st, f);
    _rows[key] = insertRow(rows, row, b.gap != null ? b.gap : _stepPos(rows, step));
    _markAdded(st, row);
    if (b.gap != null) b.gap++;
    _writeRows(st);
    _syncBrowse();
    _focusSel('#tq-browse-list .qn-browse-row.on');
  }

  /* Remove, on a sentence in the comment: the Sentences card's own remove
     (with Undo), then the sheet shows it with Use again. */
  function _unuse(/** @type {string} */ key, /** @type {Record<string, string>} */ ds) {
    var at = (_rows[key] || []).findIndex(function (r) {
      return ds.step ? r.step === ds.step : r.id === ds.sentence || r.from === ds.sentence;
    });
    if (at < 0) return;
    tqSentences('remove', { dataset: { row: String(at) } });
    _syncBrowse();
    _focusSel('#tq-browse-list [data-do="use"][data-sentence="' + ds.sentence + '"], #tq-browse-list .qn-browse-row');
  }

  /* The Sentences card's and Browse Sentences' controls:
     data-action="tqSentences" with data-do. */
  function tqSentences(/** @type {string} */ what, /** @type {QnControl} */ el) {
    var st = _current();
    if (!st || _resync(st)) return;
    var ds = /** @type {Record<string, string>} */ ((el && el.dataset) || {});
    var key = _rowKey(st);
    var i = Number(ds.row);
    if (/^wc/.test(what)) return ReportWc.act(what, el);
    switch (what) {
      case 'pronounOk': {
        tqSaveCurrentIfNeeded();
        var unitAt = _units(_rows[key] || []).find(function (u) {
          return u[0] === (_rows[key] || [])[i];
        });
        if (!unitAt) return;
        _pronounOk(st, unitAt);
        _syncRequired();
        return;
      }
      case 'keepEarlier': {
        tqSaveCurrentIfNeeded();
        var keep = (_rows[key] || [])[i];
        if (!keep || !keep.earlier) return;
        _rows[key] = (_rows[key] || []).map(function (r) {
          return r === keep ? Object.assign({}, r, { earlier: false, edited: true, drafted: null }) : r;
        });
        // Saved with the comment's record, so it stays the teacher's.
        _writeRows(st);
        _focusAny(['#tq-sentences [data-row="' + i + '"] [data-do="options"]', '#tq-generate']);
        return;
      }
      case 'remove': {
        tqSaveCurrentIfNeeded();
        var gone = (_rows[key] || [])[i];
        if (!gone) return;
        var removed = _snapshot(st);
        _rows[key] = (_rows[key] || []).filter(function (r) {
          return r !== gone;
        });
        _writeRows(st);
        // A typed sentence was never in a bank: Undo is the way back.
        _undoToast(st, 'Removed from the comment.', removed);
        ReportWc.focusAfter(el, [
          '#tq-sentences [data-row="' + Math.min(i, _rows[key].length - 1) + '"] .qn-srow-handle[tabindex]',
        ]);
        return;
      }
      case 'browseAt': {
        pageState._own = null;
        var at = Number(ds.gap);
        var rowsNow = _rows[key] || [];
        _openBrowse(
          _gapPart(
            rowsNow,
            /** @type {any} */ (_bankContext(pageState._activeCourse, st, _facts(st))),
            _insertOpts(pageState._activeCourse, st),
          ),
          at,
        );
        return;
      }
      case 'habitNoteRate': {
        var low = Number(ds.to);
        if (low >= 1) tqRate('completes', low);
        _syncRequired();
        return;
      }
      case 'habitNoteKeep':
        _keepHabitNote(st);
        _syncRequired();
        return;
      case 'closeAdd':
        _addClose(st);
        return;
      case 'pickPiece':
        _repick(st, i, { mentionAssessments: [ds.aid] });
        return;
      case 'pickSkill':
        _repick(st, i, { strengths: [ds.comp] });
        return;
      case 'all': {
        var row = (_rows[key] || [])[i];
        var p = row && row.step ? partOf(row.step) : null;
        _openBrowse(p ? p.id : 'grade');
        return;
      }
      case 'browse':
        _openBrowse('grade');
        return;
      case 'close':
        _closeBrowse();
        return;
      case 'part':
        if (!pageState._browse) return;
        pageState._browse.part = PARTS.some(function (p) {
          return p.id === ds.part;
        })
          ? ds.part
          : 'grade';
        _syncBrowse();
        _focusSel('#tq-browse-overlay [role="tab"][aria-selected="true"]');
        return;
      case 'searchIn':
        // A search's match elsewhere: that part, every sentence, same words.
        if (!pageState._browse) return;
        pageState._browse.part = PARTS.some(function (p) {
          return p.id === ds.part;
        })
          ? ds.part
          : pageState._browse.part;
        pageState._browse.fits = false;
        _syncBrowse();
        _focusSel('#tq-browse-overlay [role="tab"][aria-selected="true"]');
        return;
      case 'fits':
        if (!pageState._browse) return;
        pageState._browse.fits = ds.fits === '1';
        _syncBrowse(pageState._browse.fits ? 'tq-browse-fits' : 'tq-browse-all');
        return;
      case 'unuse':
        _unuse(key, ds);
        return;
      case 'search':
        if (!pageState._browse) return;
        pageState._browse.q = String(el.value || '');
        pageState._browse.openQ = {};
        clearTimeout(pageState._browse.timer);
        pageState._browse.timer = setTimeout(_syncBrowseList, 120); // the list follows once typing pauses
        return;
      case 'group': {
        if (!pageState._browse) return;
        var gid = String(ds.case || '');
        var map = pageState._browse.q.trim() ? pageState._browse.openQ : pageState._browse.open;
        map[_groupKey(pageState._browse.part, gid)] = !_groupOpen(pageState._browse.part, gid);
        _syncBrowseList();
        _focusSel('#tq-browse-list .qn-browse-head[data-case="' + gid + '"]');
        return;
      }
      case 'use':
        tqSaveCurrentIfNeeded();
        _useSentence(st, ds.sentence, ds.case);
        return;
      case 'useLine':
        tqLine('pickSupport', { dataset: { line: ds.line } });
        _syncBrowse();
        _focusSel('#tq-browse-list .qn-browse-row.on');
        return;
      case 'ownPart':
        _ownOpen('gap', 'write', { gap: ds.gap, step: ds.step });
        return;
      case 'ownOpen':
        _ownOpen(ds.where, ds.mode || 'write', {
          index: i,
          part: ds.part || '',
          gap: ds.gap,
        });
        return;
      case 'ownAdd': {
        var own = (_rows[key] || [])[i];
        _ownOpen('row', 'add', { index: i, text: own ? own.text : '' });
        return;
      }
      case 'ownFromBox': {
        // The typed text is read back into sentences first, so the box opens under its line.
        ReportWc.endTyping();
        st = _current();
        var at = Number(ds.row);
        var sel = (_rows[key] || [])[at];
        if (!(at >= 0) || !sel) return;
        _ownOpen('row', 'add', { index: at, text: sel.text });
        return;
      }
      case 'ownInput':
        if (!pageState._own) return;
        pageState._own.text = String(el.value || '');
        _ownSync(st);
        return;
      case 'ownBind':
        if (!pageState._own) return;
        if (ds.tqOwn === 'part') {
          pageState._own.part = String(el.value || '');
          pageState._own.caseKey = pageState._own.where === 'top' ? _ownFirstCase(st, pageState._own.part) : '';
          _ownRedraw(st, 'tq-own-part');
        } else {
          pageState._own.caseKey = String(el.value || '');
          _ownSync(st);
        }
        return;
      case 'ownCancel':
        _ownCancel();
        return;
      case 'ownSave':
        _ownSave();
        return;
      case 'ownDelete':
        _ownDelete(ds.sentence);
        return;
    }
  }

  /* ── A sentence of the teacher's own (Colin, Nov 1) ──────────
     "Can teachers just write their own and add to a bank easily?" One
     line, written for the student on screen, into the teacher's bank
     (PersonalBank.compose and keep) from three places: "+ Write Your Own"
     in Browse Sentences' bar (the part and the case it goes under are
     chosen in its box) and as the last item of a row's Other Wording
     menu (bound to that row's case and used in the row); and "Add to
     My Bank" on a sentence the teacher typed or changed (its row on the
     Sentences card, or the sentence selected in the comment box). A
     sentence with no row's case takes a "Belongs Under" picker: the part,
     and a case or Any Case. The box shows the slotted result in plain
     words ("Saved as: …") and the lint's advice in orange; only a health
     or designation word or a classmate's name stops the save. */
  pageState._own = null; // { where: 'top' | 'row' | 'gap', mode: 'write' | 'add', index, text, part, caseKey }

  /* The parts a sentence of the teacher's own can take, and a part's
     first such step. */
  function _ownParts() {
    return PARTS.filter(function (p) {
      return !!_ownStep(p.id);
    });
  }
  function _ownStep(/** @type {string} */ partId) {
    var p = PARTS.find(function (x) {
      return x.id === partId;
    });
    if (!p || !window.PersonalBank) return null;
    return (
      p.steps.find(function (k) {
        return PersonalBank.stepAllowed(k);
      }) || null
    );
  }
  function _ownRow(/** @type {FvStudent} */ st) {
    if (!pageState._own || pageState._own.where !== 'row') return null;
    return (_rows[_rowKey(st)] || [])[pageState._own.index] || null;
  }
  /* Whether the open box is bound already (no picker): to its row's case. */
  function _ownBound(/** @type {FvStudent} */ st) {
    var r = _ownRow(st);
    return !!r && !!r.step && !!r.s && PersonalBank.stepAllowed(r.step);
  }
  /* The facts a case needs, beyond the slots a sentence names. */
  var CASE_NEEDS = [
    'habitsExcellent',
    'habitsGood',
    'habitToBuild',
    'habitsToBuild',
    'missingWork',
    'missingTitle',
    'missingTitles',
    'missingGroup',
    'missingMany',
    'missingCount',
    'climb',
    'slide',
    'split',
    'hidden',
    'newcomer',
    'new',
    'bestNote',
    'assignment',
    'absentOnly',
    'lateOnly',
    'absentClasses',
    'lateTimes',
    'attendance',
  ];
  /* What a case heading binds a sentence to: a habit cell or summary by
     its id; any other case by the shared sentence written for it (its
     `when`, the facts it needs, its group and step); a case with no
     sentence yet, or one with no condition, binds to the part alone. */
  function _ownCaseBind(/** @type {string} */ part, /** @type {string | undefined} */ id, /** @type {QnCtx} */ ctx) {
    var p = /** @type {(typeof PARTS)[number]} */ (
      PARTS.find(function (x) {
        return x.id === part;
      })
    );
    var step = _ownStep(part);
    if (!p || !step) return null;
    var m = /^cell:(\w+):([1-4])$/.exec(id || '');
    if (m) {
      var when = /** @type {Record<string, number>} */ ({});
      when[m[1]] = Number(m[2]);
      return { step: 'habits', when: when, group: 'Work Habits' };
    }
    var sum = {
      'sum:excellent': 'habitsExcellent',
      'sum:good': 'habitsGood',
      'sum:one': 'habitToBuild',
      'sum:two': 'habitsToBuild',
    }[/** @type {string} */ (id)];
    if (sum) return { step: 'habits', needs: [sum], group: 'Work Habits' };
    var ok = COMMENT_BANK.sentences.filter(function (x) {
      var st = CommentBank.stepOf(x);
      return (
        !x.mine &&
        p.steps.indexOf(/** @type {string} */ (st)) >= 0 &&
        PersonalBank.stepAllowed(st) &&
        browseCase(part, x).indexOf(/** @type {string} */ (id)) >= 0
      );
    });
    var one = ok.filter(function (x) {
      return browseCase(part, x).length === 1;
    });
    var pool = one.length ? one : ok;
    var s =
      pool.find(function (x) {
        return CommentBank.fits(x, /** @type {any} */ (ctx));
      }) || pool[0];
    if (!s) return { step: step };
    var needs = (s.needs || []).filter(function (/** @type {string} */ k) {
      return CASE_NEEDS.indexOf(k) >= 0;
    });
    return { step: CommentBank.stepOf(s), when: Object.assign({}, s.when || {}), needs: needs, group: s.group };
  }
  function _ownGeneral(/** @type {QnBind | null} */ bind) {
    return !bind || (!Object.keys(bind.when || {}).length && !(bind.needs || []).length);
  }
  /* The cases the "Belongs under" picker offers: the student's own cases
     of the part, as the sheet's headings name them, each one that binds
     to something. */
  function _ownCases(/** @type {QnCtx} */ ctx, /** @type {string} */ part, /** @type {boolean} */ onSheet) {
    var labels = /** @type {Record<string, string>} */ ({});
    browseCases(part).forEach(function (/** @type {QnCase} */ c) {
      labels[c.id] = c.label;
    });
    // On the sheet: every case the part's list shows, in its order.
    var ids = onSheet
      ? browseList(part, ctx, {}).groups.map(function (g) {
          return g.id;
        })
      : browseOwn(part, ctx);
    return ids
      .filter(function (/** @type {string} */ id) {
        return !!labels[id] && !_ownGeneral(_ownCaseBind(part, id, ctx));
      })
      .map(function (/** @type {string} */ id) {
        return { key: id, label: labels[id] };
      });
  }
  /* The case the sheet's box starts on: the first group the part shows. */
  function _ownFirstCase(/** @type {FvStudent} */ st, /** @type {string} */ part) {
    if (!pageState._browse) return '';
    var f = _facts(st);
    var ctx = _bankContext(pageState._activeCourse, st, f);
    var g = browseList(part, /** @type {any} */ (ctx), { fits: pageState._browse.fits, q: pageState._browse.q })
      .groups[0];
    var ok =
      !!g &&
      _ownCases(/** @type {any} */ (ctx), part, true).some(function (/** @type {{ key: string, label: string }} */ c) {
        return c.key === g.id;
      });
    return ok ? g.id : '';
  }
  function _ownBind(/** @type {FvStudent} */ st, /** @type {QnCtx} */ ctx) {
    if (_ownBound(st)) return { row: _ownRow(st) };
    if (pageState._own.caseKey)
      return _ownCaseBind(pageState._own.part, pageState._own.caseKey, ctx) || { step: _ownStep(pageState._own.part) };
    return { step: _ownStep(pageState._own.part) };
  }
  /* Classmates' names, so a sentence naming one is not saved. */
  function _othersOf(/** @type {FvStudent} */ st) {
    var others = /** @type {string[]} */ ([]);
    /** @type {FvStudent[]} */ (getStudents(pageState._activeCourse)).forEach(function (s) {
      if (s.id === st.id) return;
      _namesOf(s).forEach(function (n) {
        if (others.indexOf(n) < 0) others.push(n);
      });
    });
    return others;
  }
  function _ownCompose(/** @type {FvStudent} */ st) {
    if (!pageState._own || !window.PersonalBank) return null;
    var f = _facts(st);
    var ctx = _bankContext(pageState._activeCourse, st, f);
    var bind = _ownBind(st, /** @type {any} */ (ctx));
    if (!(/** @type {{ row?: any, step?: string }} */ (bind).row) && !bind.step) return null;
    return PersonalBank.compose(pageState._own.text, /** @type {any} */ (bind), ctx, /** @type {any} */ (f), st, {
      others: _othersOf(st),
    });
  }
  /* What the box shows under the line: the sentence as it will be saved,
     when it is offered, and any advice. */
  function _ownOutHtml(/** @type {QnCompose | null} */ c) {
    if (!c || !c.template) return '';
    var out = `<span class="qn-own-saved">Saved as: ${esc(c.preview)}</span><span class="qn-own-offered">${esc(c.offered)}</span>`;
    if (c.blocked) return out + `<span class="qn-own-why">${esc(c.blocked)}</span>`;
    return (
      out +
      c.advice
        .map(function (a) {
          return `<span class="qn-own-why">${esc(a)}</span>`;
        })
        .join('')
    );
  }
  /* The box's Cancel and Save; on the sheet, the app's ghost and blue buttons. */
  function _ownActionsHtml(/** @type {QnOwn} */ o, /** @type {boolean} */ ok) {
    var top = o.where === 'top';
    var label = (PARTS.find(x => x.id === o.part) || {}).label || 'My Bank';
    return `<div class="qn-line-actions"><button type="button" class="${top ? 'btn btn-ghost' : 'qn-line-cancel'}" data-action="tqSentences" data-do="ownCancel" title="Closes without saving.">Cancel</button><button type="button" class="${top ? 'btn btn-primary' : 'qn-line-save'}" id="tq-own-save" data-action="tqSentences" data-do="ownSave"${ok ? '' : ' disabled'} title="Adds this sentence to your bank.">${top ? 'Add to ' + esc(label) : 'Save'}</button></div>`;
  }
  /* A sentence of the teacher's own, typed at a gap (Write Your Own…):
     a Your Sentence row there. Its Options menu offers Add to My Bank. */
  /**
   * @param {FvStudent} st
   * @param {number} g
   * @param {string} text
   * @param {string | undefined} step
   */
  function _insertTyped(st, g, text, step) {
    var t = String(text || '')
      .replace(/\s+/g, ' ')
      .trim();
    if (!t) return false;
    if (!/[.!?…]["”]?$/.test(t)) t += '.';
    var key = _rowKey(st);
    var rows = _rows[key] || _rowsFor(st, _facts(st));
    var row = typedRow(t);
    // Written in a Required part's box: it is that part's sentence.
    if (step) row.step = step;
    _rows[key] = insertRow(rows, row, g);
    _markAdded(st, row);
    _writeRows(st);
    _focusSel('#tq-sentences [data-row="' + Math.min(g, _rows[key].length - 1) + '"] [data-do="options"]');
    return true;
  }

  // html-safe: the sentence, names, part labels, ids and titles esc()'d; gap and row indexes are numbers; the choice buttons are drawn above with esc()
  function _ownBoxHtml(/** @type {FvStudent} */ st) {
    var o = pageState._own;
    var first = _first(st);
    if (o.where === 'gap') {
      // At a gap: the sentence goes into the comment there, not the bank.
      // Under it, everything the Add Here menu offered, as buttons.
      return `<div class="qn-own qn-own-gap" id="tq-own" role="group" aria-label="A sentence of your own">
      <textarea class="qn-line-input qn-own-text" id="tq-own-input" rows="2" autocomplete="off" spellcheck="true" aria-label="A sentence of your own for ${esc(first)}" title="One sentence in plain words about ${esc(first)}. It goes into the comment here. Return adds it. Its row’s Options menu can add it to your bank.">${esc(o.text)}</textarea>
      <div class="qn-own-picks"><button type="button" class="qn-own-pick" data-action="tqSentences" data-do="browseAt" data-gap="${o.gap}" title="Opens the full sentence bank. The sentence you pick goes here.">Browse Sentences…</button></div>
      <div class="qn-line-actions"><button type="button" class="qn-line-cancel" data-action="tqSentences" data-do="ownCancel" title="Closes without adding anything.">Cancel</button><button type="button" class="qn-line-save" id="tq-own-save" data-action="tqSentences" data-do="ownSave"${o.text.trim() ? '' : ' disabled'} title="Puts this sentence in the comment here.">Add Here</button></div>
    </div>`;
    }
    var c = _ownCompose(st);
    var picker = '';
    if (!_ownBound(st)) {
      var ctx = _bankContext(pageState._activeCourse, st, _facts(st));
      var parts = _ownParts()
        .map(function (p) {
          return `<option value="${esc(p.id)}"${p.id === o.part ? ' selected' : ''}>${esc(p.label)}</option>`;
        })
        .join('');
      var cases = _ownCases(/** @type {any} */ (ctx), o.part, o.where === 'top')
        .map(function (/** @type {{ key: string, label: string }} */ x) {
          return `<option value="${esc(x.key)}"${x.key === o.caseKey ? ' selected' : ''}>${esc(x.label)}</option>`;
        })
        .join('');
      // Grade, Support and Closing take no sentence of the teacher's own:
      // the grade sentence states the mark, and Support and Closing are
      // the class's lines, set on their rows.
      var fromPart = o.from
        ? PARTS.find(function (x) {
            return x.id === o.from;
          })
        : null;
      var note = fromPart
        ? `<span class="qn-own-hint">My Bank keeps no ${esc(fromPart.label)} sentences${fromPart.id === 'grade' ? ': the grade sentence states the mark' : ': they are set for the class on their row'}. Pick the part this one belongs under.</span>`
        : '';
      picker = `${note}<div class="qn-own-under"><span class="qn-own-label">Belongs Under</span><select class="qn-own-select" id="tq-own-part" data-tq-own="part" aria-label="The part of the comment this sentence belongs under" title="The part of the comment this sentence belongs under.">${parts}</select><label class="qn-own-label" for="tq-own-case">Used For</label><select class="qn-own-select" id="tq-own-case" data-tq-own="case" title="When Generate may use it: a case that is true for ${esc(first)} now, or any student."><option value=""${o.caseKey ? '' : ' selected'}>Any Student</option>${cases}</select></div>`;
    }
    var ok = !!c && !!c.template && !c.blocked;
    return `<div class="qn-own" id="tq-own" role="group" aria-label="A sentence of your own">
      <textarea class="qn-line-input qn-own-text" id="tq-own-input" rows="2" autocomplete="off" spellcheck="true" aria-label="A sentence of your own for ${esc(first)}" title="One sentence in plain words about ${esc(first)}. Return saves it.">${esc(o.text)}</textarea>
      ${picker}
      <div class="qn-own-out" id="tq-own-out">${_ownOutHtml(c)}</div>
      ${_ownActionsHtml(o, ok)}
    </div>`;
  }
  /* The preview and advice follow typing in place, so the line keeps its
     cursor. */
  function _ownSync(/** @type {FvStudent} */ st) {
    var out = document.getElementById('tq-own-out');
    var save = /** @type {HTMLButtonElement | null} */ (document.getElementById('tq-own-save'));
    if (pageState._own && pageState._own.where === 'gap') {
      if (save) save.disabled = !pageState._own.text.trim();
      return;
    }
    if (!out || !pageState._own) return;
    var c = _ownCompose(st);
    out.innerHTML = _ownOutHtml(c);
    if (save) save.disabled = !(c && c.template && !c.blocked);
  }
  /* The box drawn again (the part changed, so the cases change). */
  function _ownRedraw(/** @type {FvStudent} */ st, /** @type {string | undefined} */ focusId) {
    var box = document.getElementById('tq-own');
    if (!box || !pageState._own) return;
    box.outerHTML = _ownBoxHtml(st);
    var el = focusId && document.getElementById(focusId);
    if (el) el.focus();
  }
  function _ownFocus() {
    var input = /** @type {HTMLTextAreaElement | null} */ (document.getElementById('tq-own-input'));
    if (!input) return;
    input.focus();
    var n = input.value.length;
    try {
      input.setSelectionRange(n, n);
    } catch (e) {
      /* not a text field */
    }
    if (input.scrollIntoView) input.scrollIntoView({ block: 'nearest' });
  }
  /* Open the box: where (browse: the end of the part's list; top: under
     the sheet's bar; row: under a row of the Sentences card), mode
     (write: a new sentence, used in the row when opened from Other
     Wording; add: the row's own text), opts { index, text, part }. */
  /**
   * @param {string} where
   * @param {string} mode
   * @param {QnOwnOpts | undefined} opts
   */
  function _ownOpen(where, mode, opts) {
    var st = _current();
    opts = opts || {};
    if (!st || (where !== 'gap' && !window.PersonalBank)) return;
    tqSaveCurrentIfNeeded();
    pageState._supportMenu = false;
    if (where === 'gap') {
      pageState._own = {
        where: 'gap',
        mode: 'write',
        gap: Number(opts.gap) || 0,
        step: String(opts.step || ''),
        text: '',
        part: '',
        caseKey: '',
        key: _rowKey(st),
      };
      _syncRequired();
      _ownFocus();
      return;
    }
    var part = opts.part || '';
    var index = Number(opts.index);
    // The part it was opened from, to say so when My Bank keeps none of it.
    var from = part;
    if (where === 'row' && !part) {
      var r = (_rows[_rowKey(st)] || [])[index];
      var p = r
        ? partOf(
            r.step || (ReportWcParts.BOX_STEPS[/** @type {keyof typeof ReportWcParts.BOX_STEPS} */ (r.inBox)] || [])[0],
          )
        : null;
      from = p ? p.id : '';
      part = p && _ownStep(p.id) ? p.id : '';
    }
    // The sheet's top button starts on the part that is open.
    if (where === 'top' && !part && pageState._browse) {
      from = pageState._browse.part || '';
      if (_ownStep(pageState._browse.part)) part = pageState._browse.part;
    }
    if (!part) part = (_ownParts()[0] || {}).id || '';
    pageState._own = {
      where: where,
      mode: mode,
      index: index,
      text: String(opts.text || ''),
      part: part,
      caseKey: where === 'top' ? _ownFirstCase(st, part) : '',
      from: from && !_ownStep(from) ? from : '',
      key: _rowKey(st),
    };
    if (where === 'row') _syncRequired();
    else _syncBrowse();
    _ownFocus();
  }
  function _ownCancel() {
    var was = pageState._own;
    pageState._own = null;
    if (!was) return;
    if (was.where === 'gap') {
      _syncRequired();
      _focusSel('.qn-line-choose[data-do="ownPart"][data-step="' + was.step + '"]');
      return;
    }
    if (was.where === 'row') {
      _syncRequired();
      _focusSel(
        '#tq-sentences [data-row="' +
          was.index +
          '"] [data-do="wording"], #tq-sentences [data-row="' +
          was.index +
          '"] .qn-own-add',
      );
    } else {
      _syncBrowse();
      _focusSel('#tq-browse-write');
    }
  }
  /* Save: into the bank now (and to the server through the outbox); from
     Other Wording, into the row as well. In Browse Sentences the sheet
     shows it under its part, marked Yours. */
  function _ownSave() {
    var st = _current();
    if (!st || !pageState._own) return;
    // Opened for another student, class or report: dropped, never saved
    // into this comment.
    if (pageState._own.key !== _rowKey(st)) {
      pageState._own = null;
      _syncRequired();
      return;
    }
    if (_resync(st)) return;
    if (pageState._own.where === 'gap') {
      var atGap = pageState._own;
      if (!atGap.text.trim()) return;
      pageState._own = null;
      _insertTyped(st, atGap.gap, atGap.text, atGap.step);
      return;
    }
    var c = _ownCompose(st);
    if (!c || !c.template || c.blocked) return;
    var entry = PersonalBank.keep(c.template);
    var was = pageState._own;
    pageState._own = null;
    var s = entry ? _bankById('mine:' + entry.id) : null;
    var key = _rowKey(st);
    if (was.where === 'row') {
      var rows = _rows[key] || [];
      var row = rows[was.index];
      var ctx = _bankContext(pageState._activeCourse, st, _facts(st));
      if (was.mode === 'write' && s && row && row.step && !row.edited && CommentBank.fits(s, ctx)) {
        rows[was.index] = rowFromSentence(s, /** @type {any} */ (ctx), row.step, was.index === 0);
        _writeRows(st);
      } else _syncRequired();
      _focusSel(
        '#tq-sentences [data-row="' +
          was.index +
          '"] [data-do="wording"], #tq-sentences [data-row="' +
          was.index +
          '"] .qn-own-add',
      );
      return;
    }
    if (pageState._browse && s) {
      var p = partOf(/** @type {string} */ (CommentBank.stepOf(s)));
      if (p) pageState._browse.part = p.id;
      // The new sentence's case opens, so it is seen at once.
      browseCase(pageState._browse.part, s).forEach(function (/** @type {string} */ c) {
        pageState._browse.open[_groupKey(pageState._browse.part, c)] = true;
        pageState._browse.openQ[_groupKey(pageState._browse.part, c)] = true;
      });
    }
    _syncBrowse();
    if (s) _focusSel('#tq-browse-list [data-sentence="' + s.id + '"]');
  }
  /* The × on a Yours row: gone from the bank now, with Undo; the server
     is told when the toast closes. */
  function _ownDelete(/** @type {string} */ id) {
    var entry = PersonalBank.forget(id);
    if (!entry) return;
    _syncBrowseList();
    var undo = function () {
      PersonalBank.restore(entry);
      _syncBrowseList();
    };
    var commit = function () {
      PersonalBank.purge(entry);
    };
    if (typeof showUndoToast === 'function') showUndoToast('Removed from your bank.', undo, commit, 6000);
    else commit();
  }

  /* "Add to My Bank" in the comment's foot while a sentence the teacher
     typed or changed is selected in the box: the row the selection sits
     in, or -1. */
  function _selRow(/** @type {FvStudent} */ st) {
    var el = _box();
    if (!el || el.selectionStart == null || el.selectionStart === el.selectionEnd) return -1;
    var a = el.selectionStart;
    var b = el.selectionEnd;
    var text = el.value;
    var rows = _rows[_rowKey(st)] || _rowsFor(st, _facts(st));
    var at = 0;
    var hit = -1;
    sentencesOf(text).forEach(function (sent, i) {
      var from = text.indexOf(sent, at);
      if (from < 0) from = at;
      var to = from + sent.length;
      if (hit < 0 && a < to && b > from) hit = i;
      at = to;
    });
    if (hit < 0) return -1;
    var k = 0;
    for (var r = 0; r < rows.length; r++) {
      var n = sentencesOf(rows[r].text).length || 1;
      if (hit < k + n) return !rows[r].classLine && (rows[r].edited || !rows[r].step) ? r : -1;
      k += n;
    }
    return -1;
  }
  function _syncSelAdd() {
    var st = _current();
    var btn = document.getElementById('tq-sel-add');
    if (!st || !btn) return;
    var r = _selRow(st);
    btn.hidden = r < 0 || ReportWcEnv.rowInBank(st, r);
    btn.dataset.row = String(r);
  }
  function _wireSelAdd() {
    var el = /** @type {(HTMLTextAreaElement & { _selAdd?: boolean }) | null} */ (_box());
    if (!el || el._selAdd) return;
    el._selAdd = true;
    ['select', 'keyup', 'mouseup'].forEach(function (ev) {
      /** @type {HTMLTextAreaElement} */ (el).addEventListener(ev, _syncSelAdd);
    });
    var btn = document.getElementById('tq-sel-add');
    // The button keeps the box's selection: no blur on its mousedown.
    if (btn)
      btn.addEventListener('mousedown', function (e) {
        e.preventDefault();
      });
  }

  /* ── The class's lines (plan PR 8) ───────────────────────── */

  /* Each class line is edited where it shows, and saved with the class's
     report settings (report_config, under commentSettings); the late-work
     line is the class's Late Work Policy (course.late_work_policy, as Class
     Management edits it). Teacher text is used exactly as typed. */
  pageState._lineEdit = null; // 'closing', 'late' or 'own' while its box is open
  pageState._supportMenu = false;
  pageState._langMenu = false; // the Language Goals row's menu

  function _courseName(/** @type {string} */ cid) {
    return (typeof COURSES !== 'undefined' && COURSES[cid] && COURSES[cid].name) || 'this class';
  }

  /* Merges a patch into the class's comment settings and saves the report
     settings, as Progress Reports saves them. */
  function _saveSettings(/** @type {Record<string, unknown>} */ patch) {
    var rc = Object.assign(
      {},
      (typeof getReportConfig === 'function' && getReportConfig(pageState._activeCourse)) || {},
    );
    rc.commentSettings = Object.assign({}, rc.commentSettings || {}, patch);
    saveReportConfig(pageState._activeCourse, rc);
  }

  function _first(/** @type {FvStudent} */ student) {
    return student.firstName || displayNameFirst(student);
  }

  /* "2 of 28". */
  function _missingSource(/** @type {QnFacts} */ f) {
    var n = (f.notHandedIn && f.notHandedIn.count) || 0;
    var total = (f.record && f.record.total) || n;
    return n + ' of ' + total;
  }

  /* ── See the N (Missing Work) ────────────────────────────────
     A button on the sentence's row opens the list of the work labelled
     Missing; each piece opens in the grader. It only lists and opens: it
     changes no status. */

  /* What a support line fits, in words: the fit for this student, else the
     first skill or habit it names that this class has. */
  function _fitWords(/** @type {QnSupportLine} */ line, /** @type {QnFacts} */ f, /** @type {unknown} */ fit) {
    if (fit) return CommentBank.fitName(/** @type {any} */ (fit), /** @type {any} */ (f));
    for (var i = 0; i < line.fits.length; i++) {
      var n = CommentBank.fitName(/** @type {any} */ (line.fits[i]), /** @type {any} */ (f));
      if (n) return n;
    }
    return '';
  }

  /**
   * @param {string} cid
   * @param {FvStudent} student
   * @param {QnFacts} f
   * @param {{ line: { id: string } } | null} choice
   */
  function _supportMenuHtml(cid, student, f, choice) {
    var course = _courseName(cid);
    var first = _first(student);
    var habits = CommentBank.effectiveHabits(
      (getStudentTermRating(cid, student.id, getTermId()) || {}).habits || f.habits,
    );
    var lines = CommentBank.supportChecklist(cid, /** @type {any} */ (f.family));
    var on = lines.filter(function (/** @type {QnSupportLine} */ l) {
      return l.on;
    });
    var left = f.classLines && f.classLines.pick === 'none';
    var item = function (
      /** @type {string} */ id,
      /** @type {string} */ text,
      /** @type {string} */ meta,
      /** @type {boolean} */ checked,
      /** @type {string} */ tip,
    ) {
      return `<button type="button" role="menuitemradio" aria-checked="${checked}" class="qn-menu-item${checked ? ' on' : ''}" data-action="tqLine" data-do="pickSupport" data-line="${esc(id)}" title="${esc(tip)}"><span class="qn-menu-mark" aria-hidden="true">${checked ? '✓' : ''}</span><span class="qn-menu-body"><span class="qn-menu-text">${esc(text)}</span>${meta ? `<span class="qn-menu-meta">${esc(meta)}</span>` : ''}</span></button>`;
    };
    var use = on
      .map(function (/** @type {QnSupportLine} */ l) {
        var inUse = !left && !!choice && choice.line.id === l.id;
        var fit = CommentBank.supportFit(/** @type {any} */ (l), /** @type {any} */ (f), habits);
        var words = _fitWords(l, f, fit);
        // In use: what it fits for this student, when it does; else what
        // the line is for.
        var meta = inUse ? 'In use' + (fit ? ' · fits ' + words : '') : words ? 'Fits ' + words : '';
        return item(l.id, l.text, meta, inUse, 'Use this line in ' + first + '’s comment.');
      })
      .join('');
    var useHtml = on.length
      ? `<span class="qn-menu-head">Use for ${esc(first)}</span>${use}${item('none', 'Leave this sentence out', 'For ' + first + ' only', left, 'Leaves the support line out of ' + first + '’s comment only.')}<div class="qn-menu-sep" role="separator"></div>`
      : '';
    var checks = lines
      .map(function (/** @type {QnSupportLine} */ l) {
        return `<label class="qn-menu-check" title="${esc(l.on ? 'Untick to stop using this line in ' + course + '.' : 'Tick if you will do this in ' + course + '.')}"><input type="checkbox" data-tq-support="${esc(l.id)}"${l.on ? ' checked' : ''}>${esc(l.text)}</label>`;
      })
      .join('');
    var own =
      pageState._lineEdit === 'own'
        ? `<div class="qn-line-edit qn-menu-own">
            <input type="text" class="qn-line-input" id="tq-line-own" data-tq-line-input="own" aria-label="Your own support line for ${esc(course)}" title="Write what you will do in class. It is used exactly as you type it.">
            <div class="qn-line-actions"><button type="button" class="qn-line-cancel" data-action="tqLine" data-do="cancel" title="Closes without adding a line.">Cancel</button><button type="button" class="qn-line-save" data-action="tqLine" data-do="saveOwn" title="Adds this line to ${esc(course)}’s list and ticks it.">Save for Class</button></div>
          </div>`
        : `<button type="button" class="qn-menu-add" data-action="tqLine" data-do="writeOwn" title="Write a support line of your own for ${esc(course)}.">+ Write Your Own</button>`;
    return `<div class="qn-menu" role="menu" aria-label="Support lines for ${esc(course)}" id="tq-support-menu">
      ${useHtml}
      <span class="qn-menu-head">Lines you will do in ${esc(course)}</span>
      ${checks}
      ${own}
    </div>`;
  }

  /* The Language Goals row (plan PR 3b): only for a student assessed on
     language goals. FullVision has no language-proficiency facts, so the
     teacher ticks the lines used in the class and picks one for each
     student here; until one is picked the comment leaves the sentence
     out. Each line is a template, shown filled for the student. */
  /**
   * @param {string} cid
   * @param {FvStudent} student
   * @param {QnFacts} f
   * @param {{ line: { id: string } } | null} choice
   */
  function _langMenuHtml(cid, student, f, choice) {
    var course = _courseName(cid);
    var first = _first(student);
    var ctx = _bankContext(cid, student, f);
    var filled = function (/** @type {string} */ text) {
      return CommentBank.fill(/** @type {any} */ ({ text: text }), ctx);
    };
    var lines = CommentBank.languageGoalsChecklist(cid);
    var on = lines.filter(function (/** @type {QnLine} */ l) {
      return l.on;
    });
    var item = function (
      /** @type {string} */ id,
      /** @type {string} */ text,
      /** @type {string} */ meta,
      /** @type {boolean} */ checked,
      /** @type {string} */ tip,
    ) {
      return `<button type="button" role="menuitemradio" aria-checked="${checked}" class="qn-menu-item${checked ? ' on' : ''}" data-action="tqLine" data-do="pickLang" data-line="${esc(id)}" title="${esc(tip)}"><span class="qn-menu-mark" aria-hidden="true">${checked ? '✓' : ''}</span><span class="qn-menu-body"><span class="qn-menu-text">${esc(text)}</span>${meta ? `<span class="qn-menu-meta">${esc(meta)}</span>` : ''}</span></button>`;
    };
    var use = on
      .map(function (/** @type {QnLine} */ l) {
        var inUse = !!choice && choice.line.id === l.id;
        return item(l.id, filled(l.text), inUse ? 'In use' : '', inUse, 'Use this line in ' + first + '’s comment.');
      })
      .join('');
    var useHtml = on.length
      ? `<span class="qn-menu-head">Use for ${esc(first)}</span>${use}${item('none', 'Leave this sentence out', 'For ' + first + ' only', !choice, 'Leaves the language goal out of ' + first + '’s comment.')}<div class="qn-menu-sep" role="separator"></div>`
      : '';
    var checks = lines
      .map(function (/** @type {QnLine} */ l) {
        return `<label class="qn-menu-check" title="${esc(l.on ? 'Untick to stop using this line in ' + course + '.' : 'Tick if you use this line in ' + course + '.')}"><input type="checkbox" data-tq-lang="${esc(l.id)}"${l.on ? ' checked' : ''}>${esc(filled(l.text))}</label>`;
      })
      .join('');
    var own =
      pageState._lineEdit === 'ownLang'
        ? `<div class="qn-line-edit qn-menu-own">
            <input type="text" class="qn-line-input" id="tq-line-own-lang" data-tq-line-input="ownLang" aria-label="Your own language goal line for ${esc(course)}" title="Say what the student can do in English and one next step. Write {He} and {his} where the pronouns go.">
            <div class="qn-line-actions"><button type="button" class="qn-line-cancel" data-action="tqLine" data-do="cancel" title="Closes without adding a line.">Cancel</button><button type="button" class="qn-line-save" data-action="tqLine" data-do="saveOwnLang" title="Adds this line to ${esc(course)}’s list and ticks it.">Save for Class</button></div>
          </div>`
        : `<button type="button" class="qn-menu-add" data-action="tqLine" data-do="writeOwnLang" title="Write a language goal line of your own for ${esc(course)}.">+ Write Your Own</button>`;
    return `<div class="qn-menu" role="menu" aria-label="Language goal lines for ${esc(course)}" id="tq-lang-menu">
      ${useHtml}
      <span class="qn-menu-head">Lines you use in ${esc(course)}</span>
      ${checks}
      ${own}
    </div>`;
  }

  /* The next step most of the class shares (CommentBank.sharedNextStep),
     shown with the Closing row for the teacher's own closing line (Nov 2
     mockup). Worked out once per drawing of the page. */
  pageState._shared = null;
  function _sharedStepHtml(/** @type {string} */ cid) {
    var termId = getTermId();
    var key = cid + '|' + termId + '|' + _scoreSetKey();
    if (!pageState._shared || pageState._shared.key !== key)
      pageState._shared = {
        key: key,
        r: CommentBank.sharedNextStep(cid, { termId: termId, students: getTqStudents() }),
      };
    var r = pageState._shared.r;
    if (!r) return '';
    var step = r.text.charAt(0).toUpperCase() + r.text.slice(1).replace(/[.!?]*$/, '.');
    return `<span class="qn-shared-step"><b>Shared next step:</b> ${esc(step)} <span class="qn-shared-count">${r.count} of ${r.total} students</span></span>`;
  }

  /* After a class line changes: the comment on screen, when it is still
     the draft Generate wrote, is drafted again with the same seed, so only
     the class's lines differ; otherwise the old line is swapped for the new
     where it appears (taken out when the new is empty). With `everyone`,
     every other comment this report not yet approved gets the same swap.
     An approved comment is never rewritten (Decision 1; PR 12 flags it). */
  /**
   * @param {string | null | undefined} oldText
   * @param {string | null | undefined} newText
   * @param {boolean} everyone
   */
  function _swapLine(oldText, newText, everyone) {
    var st = _current();
    var termId = getTermId();
    var swap = function (/** @type {string} */ text) {
      if (!oldText || text.indexOf(oldText) < 0) return null;
      if (newText) return text.replace(oldText, newText);
      return text
        .replace(oldText, '')
        .replace(/[ \t]{2,}/g, ' ')
        .trim();
    };
    var all = getTermRatings(pageState._activeCourse) || {};
    var sids = everyone ? Object.keys(all) : st ? [String(st.id)] : [];
    sids.forEach(function (sid) {
      var r = (all[sid] || {})[termId];
      if (!r || r.approvedAt) return;
      var key = pageState._activeCourse + '|' + sid + '|' + termId;
      var text = plainComment(r.narrative || '');
      var last = _lastDraft[key];
      if (st && String(st.id) === sid && text && last && text.trim() === last.text.trim()) {
        _redraft(st);
        return;
      }
      var next = swap(text);
      if (next == null || next === text) return;
      upsertTermRating(pageState._activeCourse, sid, termId, { narrative: next });
      if (last) {
        last.text = swap(last.text) || last.text;
        last.sentences = last.sentences
          .map(function (x) {
            return x.text === oldText ? Object.assign({}, x, { text: newText }) : x;
          })
          .filter(function (x) {
            return x.text;
          });
        last.provenance = /** @type {QnProv[]} */ (last.provenance).filter(function (p, i) {
          return !!last.sentences[i];
        });
        _adoptDraft(key, last);
      } else if (_rows[key]) {
        _rows[key] = alignRows(_rows[key], next, _replacedEarlier[key]);
      }
    });
  }

  /* The draft on screen again, with the seed it was drafted with, the
     teacher's edited sentences and order kept. */
  function _redraft(/** @type {FvStudent} */ st) {
    var termId = getTermId();
    var key = pageState._activeCourse + '|' + st.id + '|' + termId;
    _facts(st, true);
    var rows = _rows[key] || [];
    var kept = /** @type {Record<string, string>} */ ({});
    rows.forEach(function (r) {
      if (r.edited && r.step && !kept[r.step]) kept[r.step] = r.text;
    });
    var d = CommentBank.draft(_bankContext(pageState._activeCourse, st, _facts(st)), {
      seed: _lastSeed[key] || CommentBank.seedFor(st.id + '|' + termId) + (_generated[st.id] || 1),
      comments: _classmateComments(pageState._activeCourse, st.id, termId),
      exclude: lastTermIds(pageState._activeCourse, st.id, termId),
      kept: kept,
      order: /** @type {any} */ (
        _ordered[key]
          ? rows
              .map(function (r) {
                return r.step;
              })
              .filter(Boolean)
          : undefined
      ),
    });
    if (!d.text) return;
    _lastDraft[key] = d;
    _lastSeed[key] = d.seed;
    _adoptDraft(key, d);
    var text = composeRows(_rows[key]);
    upsertTermRating(
      pageState._activeCourse,
      st.id,
      termId,
      _withName(pageState._activeCourse, st.id, termId, { narrative: text }),
    );
    _syncLast(key, _rows[key], text);
  }

  /* The text in a line's box. */
  function _lineValue(/** @type {string} */ which) {
    var el = /** @type {HTMLTextAreaElement | null} */ (document.getElementById('tq-line-' + which));
    return el ? String(el.value || '').trim() : '';
  }

  function _redrawLines(/** @type {string | null | undefined} */ focusId) {
    var st = _current();
    if (st) _facts(st, true);
    rerender();
    _fitMenus();
    var el = focusId && document.getElementById(focusId);
    if (el) el.focus();
  }

  /* The class lines' controls: data-action="tqLine" with data-do. */
  /**
   * @param {string} what
   * @param {QnControl} [el]
   */
  function tqLine(what, el) {
    var st = _current();
    if (!st) return;
    tqSaveCurrentIfNeeded();
    var termId = getTermId();
    var cs = CommentBank.classSettings(pageState._activeCourse);
    // The lines as the comment had them, before a save changes one.
    var before = /^save|^pick/.test(what) ? _bankContext(pageState._activeCourse, st, _facts(st, true)) : null;
    switch (what) {
      case 'supportMenu':
        pageState._supportMenu = !pageState._supportMenu;
        pageState._langMenu = false;
        if (pageState._lineEdit === 'own') pageState._lineEdit = null;
        _redrawLines(pageState._supportMenu ? null : 'tq-support-btn');
        _focusMenu();
        return;
      case 'pickSupport': {
        var picks = Object.assign({}, cs.supportFor);
        picks[termId] = Object.assign({}, picks[termId] || {});
        picks[termId][st.id] = el && el.dataset.line ? String(el.dataset.line) : null;
        _saveSettings({ supportFor: picks });
        pageState._supportMenu = false;
        _afterLine(/** @type {any} */ (before), 'supportLine', false);
        _redrawLines(null);
        _focusSel('#tq-support-btn');
        return;
      }
      case 'writeOwn':
        pageState._lineEdit = 'own';
        _redrawLines('tq-line-own');
        return;
      case 'langMenu':
        pageState._langMenu = !pageState._langMenu;
        pageState._supportMenu = false;
        if (pageState._lineEdit === 'ownLang') pageState._lineEdit = null;
        _redrawLines(pageState._langMenu ? null : 'tq-lang-btn');
        _focusSel('#tq-lang-menu .qn-menu-item.on, #tq-lang-menu .qn-menu-item, #tq-lang-menu input');
        return;
      case 'pickLang': {
        var goalPicks = Object.assign({}, cs.languageGoalsFor);
        goalPicks[termId] = Object.assign({}, goalPicks[termId] || {});
        var lineId = el && el.dataset.line ? String(el.dataset.line) : null;
        goalPicks[termId][st.id] = lineId === 'none' ? null : lineId;
        _saveSettings({ languageGoalsFor: goalPicks });
        pageState._langMenu = false;
        _afterLine(/** @type {any} */ (before), 'languageGoalLine', false);
        _redrawLines(null);
        _focusSel('#tq-lang-btn');
        return;
      }
      case 'writeOwnLang':
        pageState._lineEdit = 'ownLang';
        _redrawLines('tq-line-own-lang');
        return;
      case 'saveOwnLang': {
        var langText = _lineValue('own-lang');
        if (!langText) return;
        var langId = 'own-' + Date.now().toString(36);
        _saveSettings({
          languageGoalsOwn: cs.languageGoalsOwn.concat([{ id: langId, text: langText }]),
          languageGoalsChosen: cs.languageGoalsChosen.concat([langId]),
        });
        pageState._lineEdit = null;
        _afterLine(/** @type {any} */ (before), 'languageGoalLine', false);
        _redrawLines(null);
        _focusSel('#tq-lang-menu .qn-menu-add');
        return;
      }
      case 'saveOwn': {
        var text = _lineValue('own');
        if (!text) return;
        var id = 'own-' + Date.now().toString(36);
        _saveSettings({
          supportOwn: cs.supportOwn.concat([{ id: id, text: text }]),
          supportChosen: cs.supportChosen.concat([id]),
        });
        pageState._lineEdit = null;
        _afterLine(/** @type {any} */ (before), 'supportLine', false);
        _redrawLines(null);
        _focusSel('#tq-support-menu .qn-menu-add');
        return;
      }
      case 'editClosing':
        pageState._lineEdit = 'closing';
        pageState._supportMenu = false;
        pageState._langMenu = false;
        _redrawLines('tq-line-closing');
        return;
      case 'saveClosing':
        _saveSettings({ closing: _lineValue('closing') });
        pageState._lineEdit = null;
        _afterLine(/** @type {any} */ (before), 'closingLine', true);
        _redrawLines(null);
        _focusSel('#tq-closing-btn');
        return;
      case 'editLate':
        pageState._lineEdit = 'late';
        pageState._supportMenu = false;
        pageState._langMenu = false;
        _redrawLines('tq-line-late');
        return;
      case 'saveLate': {
        var late = _lineValue('late');
        if (
          late !==
          String((COURSES[pageState._activeCourse] && COURSES[pageState._activeCourse].lateWorkPolicy) || '').trim()
        )
          updateCourse(pageState._activeCourse, { lateWorkPolicy: late || null });
        pageState._lineEdit = null;
        _afterLine(/** @type {any} */ (before), 'lateLine', true);
        _redrawLines(null);
        _focusSel('#tq-late-btn');
        return;
      }
      case 'cancel': {
        var was = pageState._lineEdit;
        pageState._lineEdit = null;
        _redrawLines(null);
        _focusSel(
          was === 'own'
            ? '#tq-support-menu .qn-menu-add'
            : was === 'ownLang'
              ? '#tq-lang-menu .qn-menu-add'
              : was === 'closing'
                ? '#tq-closing-btn'
                : null,
        );
        return;
      }
    }
  }

  /* After a save: the line as it was against the line now, in the comment
     on screen (and, for a class-wide line, the others not yet approved). */
  function _afterLine(/** @type {QnCtx | null} */ before, /** @type {string} */ slot, /** @type {boolean} */ everyone) {
    var st = _current();
    if (!st || !before) return;
    var after = _bankContext(pageState._activeCourse, st, _facts(st, true));
    if (before[slot] === after[slot]) return;
    // A line the comment had none of goes in where its part falls, the
    // rest of the comment as it is (Nov 3 sweep: a support line picked
    // for one student showed only after Generate rewrote everything).
    if (!before[slot] && after[slot] && !everyone && _putLine(st, LINE_STEP[slot], after[slot])) return;
    _swapLine(before[slot], after[slot], everyone);
  }

  /* The step a student's own class line fills: the support line, used
     exactly as typed. */
  var LINE_STEP = /** @type {Record<string, string>} */ ({ supportLine: 'support' });

  /* A class line put into the student's comment, which had none, at the
     place its step falls (on the IE path, Support before Meeting). Only a
     comment with sentences that is not approved; true when it went in. */
  function _putLine(/** @type {FvStudent} */ st, /** @type {string | undefined} */ step, /** @type {string} */ text) {
    if (!step || !_stepDef(step)) return false;
    var r = getStudentTermRating(pageState._activeCourse, st.id, getTermId()) || {};
    if (r.approvedAt) return false;
    var key = _rowKey(st);
    var rows = _rowsFor(st, _facts(st));
    if (!rows.length) return false;
    if (
      rows.some(function (x) {
        return x.step === step || x.text === text;
      })
    )
      return false;
    // Before the first row of a later step (For the Family, Closing), else
    // last; on the IE path before Meeting or Closing.
    var ie = step === 'support' && CommentBank.reportPath(/** @type {any} */ (_facts(st))) === 'ie';
    var si = _stepAt(step);
    var at = rows.findIndex(function (x) {
      return ie ? x.step === 'ieMeeting' || x.step === 'closer' : !!x.step && _stepAt(x.step) > si;
    });
    if (at < 0) at = rows.length;
    _rows[key] = insertRow(rows, _classRow(step, text), at);
    _writeRows(st);
    return true;
  }

  /* A checkbox in the support list changed. */
  function tqLineChange(/** @type {HTMLInputElement | null} */ el) {
    if (!el || !el.dataset) return;
    var langId = el.dataset.tqLang;
    if (langId) {
      var stu = _current();
      if (!stu) return;
      tqSaveCurrentIfNeeded();
      var was = _bankContext(pageState._activeCourse, stu, _facts(stu, true));
      var langChosen = CommentBank.classSettings(pageState._activeCourse).languageGoalsChosen.filter(
        function (/** @type {string} */ x) {
          return x !== langId;
        },
      );
      if (el.checked) langChosen.push(langId);
      _saveSettings({ languageGoalsChosen: langChosen });
      _afterLine(/** @type {any} */ (was), 'languageGoalLine', false);
      _redrawLines(null);
      _focusSel('#tq-lang-menu [data-tq-lang="' + langId + '"]');
      return;
    }
    var id = el.dataset.tqSupport;
    if (!id) return;
    var st = _current();
    if (!st) return;
    tqSaveCurrentIfNeeded();
    var before = _bankContext(pageState._activeCourse, st, _facts(st, true));
    var chosen = CommentBank.classSettings(pageState._activeCourse).supportChosen.filter(
      function (/** @type {string} */ x) {
        return x !== id;
      },
    );
    if (el.checked) chosen.push(id);
    _saveSettings({ supportChosen: chosen });
    _afterLine(/** @type {any} */ (before), 'supportLine', false);
    _redrawLines(null);
    _focusSel('#tq-support-menu [data-tq-support="' + id + '"]');
  }

  function _focusSel(/** @type {string | null | undefined} */ sel) {
    var el = sel && /** @type {HTMLElement | null} */ (document.querySelector(sel));
    if (el) el.focus();
  }
  /* The first of some selectors that finds anything, in their order. */
  function _focusAny(/** @type {string[]} */ sels) {
    var sel = sels.find(function (x) {
      return !!document.querySelector(x);
    });
    if (sel) _focusSel(sel);
  }
  function _focusMenu() {
    _focusSel('#tq-support-menu .qn-menu-item.on, #tq-support-menu .qn-menu-item, #tq-support-menu input');
  }

  /* Whether a popover or a line's box is open. */
  function linesOpen() {
    return (
      pageState._supportMenu ||
      pageState._langMenu ||
      !!pageState._lineEdit ||
      !!pageState._own ||
      ReportWc.ways() != null
    );
  }
  /* A click outside an open menu closes it; a box being
     edited stays until Cancel, Save for Class or Escape. */
  function clickOutside(/** @type {Element | null} */ target) {
    if (!target || !target.closest) return;
    var redraw = false;
    if (pageState._supportMenu && !target.closest('#tq-support-menu, #tq-support-btn')) {
      pageState._supportMenu = false;
      if (pageState._lineEdit === 'own') pageState._lineEdit = null;
      redraw = true;
    }
    if (pageState._langMenu && !target.closest('#tq-lang-menu, #tq-lang-btn')) {
      pageState._langMenu = false;
      if (pageState._lineEdit === 'ownLang') pageState._lineEdit = null;
      redraw = true;
    }
    if (redraw) _redrawLines(null);
  }
  /* Escape: the open menu or the box being edited closes. */
  function closeLines() {
    if (!linesOpen()) return false;
    if (pageState._own) {
      _ownCancel();
      return true;
    }
    if (ReportWc.closeWays()) return true;
    var menu = pageState._supportMenu || pageState._langMenu;
    var langWas = pageState._langMenu;
    var was = pageState._lineEdit;
    pageState._supportMenu = false;
    pageState._langMenu = false;
    pageState._lineEdit = null;
    _redrawLines(null);
    _focusSel(
      menu
        ? langWas
          ? '#tq-lang-btn'
          : '#tq-support-btn'
        : was === 'closing'
          ? '#tq-closing-btn'
          : was === 'late'
            ? '#tq-late-btn'
            : null,
    );
    return true;
  }
  /* Return in a line's box saves it. */
  function _saveFromKey(/** @type {string} */ which) {
    tqLine(which === 'own' ? 'saveOwn' : which === 'closing' ? 'saveClosing' : 'saveLate');
  }

  /* ── The drawer (Questionnaire glance plan, steps 3 and 5) ───
     One drawer over the left column, edge to edge, with its own scroll:
     every skill (kind 'skills') or every observation (kind 'obs'). The
     Teacher Comment stays in view beside it. Opening and closing redraw
     only the drawer, so the page under it does not move. */
  var DRAWER_ID = 'tq-drawer';
  pageState._drawer = null; // null | { kind: 'obs' | 'skills', filter, q, expanded: { obId: true } }
  pageState._drawerFrom = null; // the control that opened it, for the focus on close

  function drawerOpen() {
    return !!pageState._drawer;
  }

  /* The skills in groups by curriculum folder (Questioning and Predicting,
     …) in report order, [{ label, items }]; a class without folders has
     one group. */
  function skillGroups(/** @type {string} */ cid, /** @type {QnComp[] | undefined} */ comps) {
    var names = /** @type {Record<string, string>} */ ({});
    (typeof getCompetencyGroups === 'function' ? getCompetencyGroups(cid) || [] : []).forEach(
      function (/** @type {{ id: string, name: string }} */ g) {
        names[g.id] = g.name;
      },
    );
    var secs = /** @type {Record<string, { groupId: string }>} */ ({});
    /** @type {any} */ (ReportBlocks.reportSections(cid)).forEach(
      function (/** @type {{ id: string, groupId: string }} */ s) {
        secs[s.id] = s;
      },
    );
    var foldered = (comps || []).some(function (c) {
      return secs[c.id] && names[secs[c.id].groupId];
    });
    var groups = /** @type {{ label: string, items: QnComp[] }[]} */ ([]);
    (comps || []).forEach(function (c) {
      var g = secs[c.id] && names[secs[c.id].groupId];
      var label = foldered ? g || 'Other Skills' : 'All Skills';
      var last = groups[groups.length - 1];
      if (!last || last.label !== label) groups.push((last = { label: label, items: [] }));
      last.items.push(c);
    });
    return groups;
  }

  // html-safe: folder and competency names, figures, changes and words esc()'d; counts are numbers
  function _skillsDrawerHtml(/** @type {string} */ cid, /** @type {FvStudent} */ student, /** @type {QnFacts} */ f) {
    var first = student.firstName || displayNameFirst(student);
    var comps = glanceRows(f).comps;
    var sub = _plural(comps.length, 'skill', 'skills') + ' · so far this year';
    if (f.lastReport) sub += ' · change since the ' + f.lastReport.label + ' report';
    var groups = skillGroups(cid, comps)
      .map(function (g) {
        var rows = g.items
          .map(function (c) {
            var change = glanceChange(cid, f, c);
            return `<div class="qn-skill">
              <span class="qn-skill-name">${esc(c.name)}<span class="qno-skill-fig">${esc(formatLevel(cid, c.level) + ' · ' + _pieces(c))}</span></span>
              ${change ? `<span class="qno-skill-change">${esc(change)}</span>` : ''}
              <span class="qn-level" data-level="${_levelStep(c.level)}">${esc(f.levelText(c.level))}</span>
            </div>`;
          })
          .join('');
        return `<div class="qno-group">
          <div class="obs-feed-date-label qno-month"><span>${esc(g.label)}</span><span class="obs-feed-date-count">${_plural(g.items.length, 'skill', 'skills')}</span></div>
          <div class="qno-skill-card">${rows}</div>
        </div>`;
      })
      .join('');
    return `<div class="qno-panel" id="${DRAWER_ID}" data-kind="skills" role="dialog" aria-labelledby="tq-drawer-title">
      <div class="qno-panel-head">
        <div class="qno-panel-titles">
          <span class="qno-panel-title" id="tq-drawer-title">${esc(first)}’s Skills</span>
          <span class="qn-sub">${esc(sub)}</span>
        </div>
        <button type="button" class="qno-close" data-action="tqCloseDrawer" title="Close (Esc)" aria-label="Close skills">✕</button>
      </div>
      <div class="qno-panel-list qno-skill-list">${groups || '<div class="qno-empty">No scores so far this year.</div>'}</div>
    </div>`;
  }

  /* The Observations drawer (step 5): every observation so far this year
     under month headings that stay in view, newest first, with the strip
     as a type filter and a search box. Filtering hides rows in place
     (_syncObsList), so the search box keeps its focus. _obsIndex holds the
     drawn rows and what each one is searched by. */
  pageState._obsIndex = null; // { list: [{ ob, day, month, hay }], endsOn }

  /* What a row is searched by: its text, tags, linked work, context and type. */
  function _obsHay(/** @type {FvObservation} */ ob, /** @type {unknown} */ ctx) {
    var p = ObsCard.parts(ob, /** @type {any} */ (ctx));
    var type =
      ob.sentiment && /** @type {Record<string, { label: string }>} */ (OBS_SENTIMENTS)[ob.sentiment]
        ? /** @type {Record<string, { label: string }>} */ (OBS_SENTIMENTS)[ob.sentiment].label
        : '';
    return [ob.text || '', p.assessment, p.context, type]
      .concat(
        (ob.dims || []).map(function (t) {
          return resolveTag(t).label;
        }),
      )
      .join(' ')
      .toLowerCase();
  }

  /* Which rows the type and the search show, where the report's line goes
     (before the newest one shown dated on or before the report's last day),
     and the counts. */
  function _obsView() {
    var d = pageState._drawer || {};
    var q = String(d.q || '')
      .trim()
      .toLowerCase();
    var shown = /** @type {Record<string, boolean>} */ ({});
    var n = 0;
    var cp = /** @type {string | null} */ (null);
    var months = /** @type {Record<string, number>} */ ({});
    (pageState._obsIndex ? pageState._obsIndex.list : []).forEach(function (/** @type {QnObsRow} */ x) {
      var ok = (!d.filter || d.filter === 'all' || x.ob.sentiment === d.filter) && (!q || x.hay.indexOf(q) >= 0);
      if (!ok) return;
      shown[x.ob.id] = true;
      n++;
      months[x.month] = (months[x.month] || 0) + 1;
      if (!cp && pageState._obsIndex.endsOn && x.day <= pageState._obsIndex.endsOn) cp = x.ob.id;
    });
    return {
      shown: shown,
      n: n,
      total: pageState._obsIndex ? pageState._obsIndex.list.length : 0,
      months: months,
      cp: cp,
      filtering: (d.filter && d.filter !== 'all') || !!q,
    };
  }
  function _obsCount(/** @type {number} */ n) {
    return _plural(n, 'observation', 'observations');
  }
  function _showingText(/** @type {QnObsView} */ v) {
    return v.filtering ? 'Showing ' + v.n + ' of ' + v.total : '';
  }

  var SEARCH_SVG =
    '<svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="8"></circle><line x1="21" y1="21" x2="16.65" y2="16.65"></line></svg>';

  // html-safe: cards from ObsCard.html (escapes every value); names, month labels, the report's line and the search text esc()'d; counts are numbers
  function _obsDrawerHtml(/** @type {string} */ cid, /** @type {FvStudent} */ student, /** @type {QnFacts} */ f) {
    var first = student.firstName || displayNameFirst(student);
    var ctx = ObsCard.context(cid);
    var list = studentObs(cid, student.id);
    pageState._obsIndex = {
      endsOn: f.lastReport ? f.lastReport.endsOn : '',
      list: list.map(function (/** @type {FvObservation} */ ob) {
        var day = ObsCard.obDay(ob);
        return { ob: ob, day: day, month: String(day).slice(0, 7), hay: _obsHay(ob, ctx) };
      }),
    };
    var v = _obsView();
    var cpLine = f.lastReport
      ? f.lastReport.label +
        ' report · ' +
        parseLocalDate(f.lastReport.endsOn).toLocaleDateString('en-CA', { month: 'short', day: 'numeric' })
      : '';
    var groups = /** @type {{ month: string, items: QnObsRow[] }[]} */ ([]);
    pageState._obsIndex.list.forEach(function (/** @type {QnObsRow} */ x) {
      var g = groups[groups.length - 1];
      if (!g || g.month !== x.month) groups.push((g = { month: x.month, items: [] }));
      g.items.push(x);
    });
    var body = groups
      .map(function (g) {
        var label = parseLocalDate(g.month + '-01').toLocaleDateString('en-CA', { month: 'long', year: 'numeric' });
        var count = v.months[g.month] || 0;
        var rows = g.items
          .map(function (x) {
            var id = x.ob.id;
            var open = !!pageState._drawer.expanded[id];
            return `<div class="qno-item" data-obid="${esc(id)}" data-day="${esc(x.day)}"${v.shown[id] ? '' : ' hidden'}>${
              v.cp === id ? `<div class="qno-checkpoint"><span>${esc(cpLine)}</span></div>` : ''
            }${ObsCard.html(x.ob, ctx, {
              showStudent: false,
              when: 'day',
              readOnly: true,
              action: null,
              className: open ? 'qno-open' : 'qno-clamp',
            })}</div>`;
          })
          .join('');
        return `<div class="qno-group" data-month="${esc(g.month)}"${count ? '' : ' hidden'}>
          <div class="obs-feed-date-label qno-month"><span>${esc(label)}</span><span class="obs-feed-date-count">${_obsCount(count)}</span></div>
          ${rows}
        </div>`;
      })
      .join('');
    // With nothing shown before it, the report's line waits hidden, to be
    // moved in place when a filter shows a row it goes before.
    if (cpLine && !v.cp) body += `<div class="qno-checkpoint" hidden><span>${esc(cpLine)}</span></div>`;
    return `<div class="qno-panel" id="${DRAWER_ID}" data-kind="obs" role="dialog" aria-labelledby="tq-drawer-title">
      <div class="qno-panel-head">
        <div class="qno-panel-titles">
          <span class="qno-panel-title" id="tq-drawer-title">${esc(first)}’s Observations</span>
          <span class="qn-sub">${list.length} so far this year · newest first</span>
        </div>
        <button type="button" class="qno-close" data-action="tqCloseDrawer" title="Close (Esc)" aria-label="Close observations">✕</button>
      </div>
      <div class="qno-strip qno-strip-panel" role="group" aria-label="Show one type">${_obsStripHtml(obsCounts(list), pageState._drawer.filter || 'all')}</div>
      <div class="qno-search">
        <div class="obs-search-wrap"><span class="obs-search-icon">${SEARCH_SVG}</span><input class="obs-search-input" id="tq-obs-search" type="text" placeholder="Search text, tags or work" aria-label="Search ${esc(first)}’s observations" value="${esc(pageState._drawer.q || '')}" autocomplete="off"></div>
        <span class="qno-showing" id="tq-obs-showing">${esc(_showingText(v))}</span>
      </div>
      <div class="qno-panel-list" id="tq-obs-list">
        ${body}
        <div class="qno-empty qno-nomatch"${v.n ? ' hidden' : ''}>No observations match. <button type="button" class="qn-card-link" data-action="tqObsShowAll">Show All</button></div>
      </div>
    </div>`;
  }

  /* The type and the search applied to the drawn rows, in place. */
  function _syncObsList() {
    var root = document.getElementById(DRAWER_ID);
    if (!root || !pageState._drawer || pageState._drawer.kind !== 'obs' || !root.querySelectorAll) return;
    var v = _obsView();
    root.querySelectorAll('.qno-seg').forEach(function (b) {
      var on = b.getAttribute('data-filter') === (pageState._drawer.filter || 'all');
      b.classList.toggle('on', on);
      b.setAttribute('aria-pressed', String(on));
    });
    var cp = /** @type {HTMLElement | null} */ (root.querySelector('.qno-checkpoint'));
    /** @type {NodeListOf<HTMLElement>} */ (root.querySelectorAll('.qno-item')).forEach(function (item) {
      var id = /** @type {string} */ (item.getAttribute('data-obid'));
      item.hidden = !v.shown[id];
      if (cp && v.cp === id) item.insertBefore(cp, item.firstChild);
    });
    if (cp) cp.hidden = !v.cp;
    /** @type {NodeListOf<HTMLElement>} */ (root.querySelectorAll('.qno-group')).forEach(function (g) {
      var n = v.months[/** @type {string} */ (g.getAttribute('data-month'))] || 0;
      g.hidden = !n;
      var c = g.querySelector('.obs-feed-date-count');
      if (c) c.textContent = _obsCount(n);
    });
    var showing = document.getElementById('tq-obs-showing');
    if (showing) showing.textContent = _showingText(v);
    var none = /** @type {HTMLElement | null} */ (root.querySelector('.qno-nomatch'));
    if (none) none.hidden = v.n > 0;
    _measureObs();
  }

  /* Show More on a row whose text runs past four lines, Show Less on an
     opened one that would; nothing on a row that fits. Measured after the
     rows are drawn or shown. */
  function _measureObs() {
    var root = document.getElementById(DRAWER_ID);
    if (!root || !root.querySelectorAll || !pageState._drawer || pageState._drawer.kind !== 'obs') return;
    root.querySelectorAll('.qno-item:not([hidden]) .obs-card').forEach(function (card) {
      var text = card.querySelector('.obs-card-text');
      if (!text) return;
      var open = card.classList.contains('qno-open');
      if (open) card.classList.add('qno-clamp');
      var long = text.scrollHeight > text.clientHeight + 1;
      if (open) card.classList.remove('qno-clamp');
      var btn = /** @type {HTMLButtonElement | null} */ (card.querySelector('.qno-more'));
      if (!long) {
        if (btn) btn.remove();
        return;
      }
      if (!btn) {
        btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'qn-card-link qno-more';
        btn.setAttribute('data-action', 'tqObsMore');
        btn.setAttribute('data-obid', /** @type {string} */ (card.getAttribute('data-obid')));
        text.insertAdjacentElement('afterend', btn);
      }
      btn.textContent = open ? 'Show Less' : 'Show More';
      btn.setAttribute('aria-expanded', String(open));
    });
  }

  /* A drawn row's card, by its observation's id. */
  function _obRow(/** @type {string} */ obid) {
    var root = document.getElementById(DRAWER_ID);
    var id = String(obid || '').replace(/["\\]/g, '\\$&');
    return root && root.querySelector ? root.querySelector('.qno-item[data-obid="' + id + '"]') : null;
  }
  /* Brings a row into view under its month heading. */
  function _scrollToOb(/** @type {string} */ obid) {
    var list = /** @type {HTMLElement} */ (document.getElementById('tq-obs-list'));
    var el = _obRow(obid);
    if (!el || !el.getBoundingClientRect) return;
    list.scrollTop += el.getBoundingClientRect().top - list.getBoundingClientRect().top - 90;
  }

  // html-safe: the drawer's own builders, which escape every value
  function _drawerHtml(/** @type {string} */ cid, /** @type {FvStudent} */ student, /** @type {QnFacts} */ f) {
    if (!pageState._drawer) return '';
    return pageState._drawer.kind === 'obs' ? _obsDrawerHtml(cid, student, f) : _skillsDrawerHtml(cid, student, f);
  }

  /* Draws the drawer in place, or takes it away, and fits it to the left
     column. */
  /**
   * @param {string} [focusSel]
   */
  function _redrawDrawer(focusSel) {
    var out = document.getElementById('report-output');
    var el = document.getElementById(DRAWER_ID);
    var st = _current();
    if (!pageState._drawer || !st || !out) {
      if (el) el.remove();
      return;
    }
    if (!el) {
      el = document.createElement('div');
      out.appendChild(el);
    }
    el.outerHTML = _drawerHtml(pageState._activeCourse, st, _facts(st));
    _fitDrawer();
    _measureObs();
    var target = /** @type {HTMLElement | null} */ (
      focusSel ? document.querySelector('#' + DRAWER_ID + ' ' + focusSel) : null
    );
    if (target && target.focus) target.focus();
  }

  /* The drawer stops where the left column ends, however wide the student
     list leaves it; stacked columns (1280 px and under) take the width. */
  function _fitDrawer() {
    var el = document.getElementById(DRAWER_ID);
    var out = document.getElementById('report-output');
    var left = document.querySelector('.wc-left');
    var right = document.querySelector('.wc-right');
    if (!el || !out || !left || !right || !el.getBoundingClientRect) return;
    var l = left.getBoundingClientRect();
    var r = right.getBoundingClientRect();
    if (r.left <= l.right) {
      el.style.right = '';
      return;
    }
    el.style.right = Math.max(0, Math.round(out.getBoundingClientRect().right - l.right)) + 'px';
  }

  function _openDrawer(/** @type {Record<string, unknown>} */ state, /** @type {Element | null | undefined} */ from) {
    pageState._drawerFrom = from || (document.activeElement !== document.body ? document.activeElement : null);
    pageState._drawer = Object.assign({ kind: 'skills', filter: 'all', q: '', expanded: {} }, state);
    _redrawDrawer('.qno-close');
  }
  function tqOpenSkills(/** @type {Element | null | undefined} */ from) {
    _openDrawer({ kind: 'skills' }, from);
  }
  /* The card's strip or View All: the drawer on that type. */
  function tqOpenObs(/** @type {string | undefined} */ filter, /** @type {Element | null | undefined} */ from) {
    _openDrawer({ kind: 'obs', filter: filter || 'all' }, from);
  }
  /* One of the card's observations: the drawer at that row, opened in full. */
  function tqOpenObsAt(/** @type {string} */ obid, /** @type {Element | null | undefined} */ from) {
    var expanded = /** @type {Record<string, boolean>} */ ({});
    expanded[obid] = true;
    pageState._drawerFrom = from || null;
    pageState._drawer = { kind: 'obs', filter: 'all', q: '', expanded: expanded };
    _redrawDrawer();
    _scrollToOb(obid);
    var row = _obRow(obid);
    var card = /** @type {HTMLElement | null} */ (row && row.querySelector('.obs-card'));
    if (card && card.focus) card.focus({ preventScroll: true });
  }
  /* The drawer's strip: one type, or All. */
  function tqObsFilter(/** @type {string | undefined} */ filter) {
    if (!pageState._drawer || pageState._drawer.kind !== 'obs') return;
    pageState._drawer.filter = filter || 'all';
    _syncObsList();
  }
  /* Typing in the drawer's search box. */
  function tqObsSearch(/** @type {string | undefined} */ q) {
    if (!pageState._drawer || pageState._drawer.kind !== 'obs') return;
    pageState._drawer.q = String(q || '');
    _syncObsList();
  }
  /* "No observations match. Show All". */
  function tqObsShowAll() {
    if (!pageState._drawer || pageState._drawer.kind !== 'obs') return;
    pageState._drawer.filter = 'all';
    pageState._drawer.q = '';
    var box = /** @type {HTMLTextAreaElement | null} */ (document.getElementById('tq-obs-search'));
    if (box) box.value = '';
    _syncObsList();
  }
  /* Show More / Show Less on a row. */
  function tqObsMore(/** @type {string} */ obid) {
    if (!pageState._drawer || pageState._drawer.kind !== 'obs') return;
    var open = !pageState._drawer.expanded[obid];
    if (open) pageState._drawer.expanded[obid] = true;
    else delete pageState._drawer.expanded[obid];
    var row = _obRow(obid);
    var card = /** @type {HTMLElement | null} */ (row && row.querySelector('.obs-card'));
    if (!card) return;
    card.classList.toggle('qno-open', open);
    card.classList.toggle('qno-clamp', !open);
    _measureObs();
  }
  if (typeof window.addEventListener === 'function')
    window.addEventListener('resize', function () {
      if (pageState._drawer) _fitDrawer();
    });
  function tqCloseDrawer() {
    if (!pageState._drawer) return;
    pageState._drawer = null;
    _redrawDrawer();
    var from = /** @type {HTMLElement | null} */ (pageState._drawerFrom);
    pageState._drawerFrom = null;
    if (from && from.isConnected && from.focus) from.focus();
  }

  /* ── The page ────────────────────────────────────────────── */

  /* A new student, report or class on screen: nothing left open from the
     one before follows (the Write Your Own box, a menu, a gap's menu, the
     calendar, an IE choice waiting for its date, Browse Sentences and the
     gap it inserts at). */
  pageState._screen = null;
  function _enterScreen(/** @type {string} */ cid, /** @type {FvStudent} */ student) {
    var key = cid + '|' + student.id + '|' + getTermId();
    if (pageState._screen === key) return;
    pageState._screen = key;
    pageState._drawer = null;
    pageState._own = null;
    pageState._cal = null;
    pageState._iePending = null;
    pageState._supportMenu = false;
    pageState._langMenu = false;
    if (pageState._lineEdit === 'own' || pageState._lineEdit === 'ownLang') pageState._lineEdit = null;
    if (pageState._browse) _closeBrowse(true);
  }

  // html-safe: student id is our own; every card it joins is checked and escaped
  function renderTermQuestionnaire(/** @type {string} */ cid) {
    var students = getTqStudents();
    if (students.length === 0) return '<div class="empty-state"><div class="empty-state-title">No students</div></div>';
    if (pageState.tqStudentIndex >= students.length) pageState.tqStudentIndex = 0;
    var student = students[pageState.tqStudentIndex];
    _enterScreen(cid, student);
    var f = _facts(student, true);
    // The pronouns may have changed (Edit Student) since the rows were drawn.
    _syncPronouns(cid, student, f);
    // Marks may have changed since the page was last drawn.
    pageState._shared = null;
    pageState._staleCache = {};
    pageState._claimCache = {};
    return ReportWc.render(cid, student, f) + _drawerHtml(cid, student, f);
  }

  /* After the page is drawn: the roster, the box's height, and drag and
     drop on the Sentences card. */
  function afterRender() {
    syncRoster();
    _fitBox();
    _fitDrawer();
    _measureObs();
    syncApprove();
    _wireSliders();
    _wireSelAdd();
    ReportWc.after();
    // The teacher's own sentences in the bank (plan PR 10), and the
    // suggestions again after Later.
    if (window.PersonalBank) {
      PersonalBank.load();
      PersonalBank.whenRead(pageState._activeCourse, getTermId(), () => _offerBank(false));
    }
  }

  /* ⌘ Return approves and moves on; ⌘⇧C copies; ↑ ↓ change the student
     outside a text field (the sidebar handles them while it has the
     focus); ⌥↑ ⌥↓ move a sentence of the card; Escape closes the sheet. */
  function handleKey(/** @type {KeyboardEvent} */ e) {
    // The grader opened from At a Glance keeps its own keys.
    if (window.PageAssignments && PageAssignments.graderOpen && PageAssignments.graderOpen()) return;
    var t = /** @type {HTMLElement} */ (e.target);
    // "Suggested for Your Bank" keeps the keys while it is open.
    if (window.PersonalBank && PersonalBank.isOpen()) {
      if (e.key === 'Escape') PersonalBank.close('later');
      return;
    }
    // Return or Space on one of the Observations card's rows opens it.
    if (
      (e.key === 'Enter' || e.key === ' ') &&
      t &&
      t.closest &&
      t.closest('.qn-obs .obs-card[data-action="tqOpenObsAt"]')
    ) {
      e.preventDefault();
      tqOpenObsAt(/** @type {string} */ (t.getAttribute('data-obid')), t);
      return;
    }
    if (e.key === 'Escape') {
      // The drawer closes first, then a sheet.
      if (pageState._drawer) tqCloseDrawer();
      else if (document.getElementById(BOTH_ID)) tqCloseBoth();
      else if (document.getElementById(INFO_ID)) tqCloseInfo();
      else if (browseOpen()) {
        if (!closeLines()) _closeBrowse();
      } else if (pageState._cal) tqCloseDeadline();
      else closeLines();
      return;
    }
    // Tab and Shift-Tab stay inside the ⓘ sheet while it is open.
    if (e.key === 'Tab' && document.getElementById(INFO_ID)) {
      _trapTab(e, /** @type {HTMLElement} */ (document.getElementById(INFO_ID)));
      return;
    }
    // And inside Browse Sentences, a modal sheet too (step 4 group 3 #64).
    if (e.key === 'Tab' && browseOpen()) {
      _trapTab(e, /** @type {HTMLElement} */ (document.getElementById(BROWSE_ID)));
      return;
    }
    if (document.getElementById(INFO_ID) || document.getElementById(BOTH_ID)) return;
    // Return in the box for a sentence of the teacher's own saves it.
    if (e.key === 'Enter' && !e.metaKey && !e.ctrlKey && t && t.id === 'tq-own-input') {
      e.preventDefault();
      _ownSave();
      return;
    }
    if (browseOpen()) {
      // ↑ ↓ on the sheet's bottom edge make the list shorter or taller.
      if ((e.key === 'ArrowUp' || e.key === 'ArrowDown') && t && t.id === 'tq-browse-handle') {
        e.preventDefault();
        var list = document.getElementById('tq-browse-list');
        var h = (list && parseFloat(list.style.maxHeight)) || sheetHeight();
        _setHeight(h + (e.key === 'ArrowDown' ? 24 : -24), true);
      }
      return;
    }
    // Return in a class line's box saves it.
    var lineBox =
      /** @type {string} */ (
        e.target &&
          /** @type {HTMLElement} */ (e.target).dataset &&
          /** @type {HTMLElement} */ (e.target).dataset.tqLineInput
      ) || '';
    if (e.key === 'Enter' && !e.metaKey && !e.ctrlKey && lineBox) {
      e.preventDefault();
      _saveFromKey(lineBox);
      return;
    }
    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
      e.preventDefault();
      // An earlier report's tab is read only: ⌘ Return does nothing there.
      if (pageState._commentTab === 'this') tqApproveNext();
      return;
    }
    if ((e.metaKey || e.ctrlKey) && e.shiftKey && (e.key === 'c' || e.key === 'C')) {
      e.preventDefault();
      tqCopyNarrative();
      return;
    }
    // On a Work Habits slider its keys step, set and clear the rating;
    // none of them changes the student.
    if (t && t.classList && t.classList.contains('qn-hs') && !e.altKey && !e.metaKey && !e.ctrlKey) {
      if (_sliderKey(t, e) || /^(Arrow(Up|Down|Left|Right)|Home|End)$/.test(e.key)) return;
    }
    // In a menu the arrow keys move between its items; they never change
    // the student (Nov 3 sweep: Down in Other Wording opened the next one).
    if (
      t &&
      t.closest &&
      !e.altKey &&
      !e.metaKey &&
      !e.ctrlKey &&
      /^(Arrow(Up|Down|Left|Right)|Home|End)$/.test(e.key)
    ) {
      var menu = t.closest('[role="menu"]');
      if (menu && !t.closest('input[type="text"], textarea')) {
        if (/^(Arrow(Up|Down)|Home|End)$/.test(e.key)) {
          e.preventDefault();
          _arrowMenu(menu, t, e.key);
        }
        return;
      }
    }
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    // Arrow keys in the open calendar stay there (and with the focus lost
    // to the page while it is open): they never move to another student,
    // which would drop an IE waiting for its date.
    if (pageState._cal && (!t || t === document.body || (t.closest && t.closest('#tq-cal')))) {
      if (e.stopPropagation) e.stopPropagation();
      return;
    }
    if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
    if (t && (t.closest('input, textarea, select, [contenteditable="true"]') || t.closest('#gb-sidebar'))) return;
    e.preventDefault();
    if (e.key === 'ArrowDown') tqNextStudent();
    else tqPrevStudent();
  }

  /* The next item of a menu for an arrow key, Home or End, wrapping. */
  function _arrowMenu(/** @type {Element} */ menu, /** @type {Element} */ t, /** @type {string} */ key) {
    var items = Array.prototype.slice
      .call(menu.querySelectorAll('button, input:not([type="hidden"])'))
      .filter(function (x) {
        return !x.disabled && !x.hidden;
      });
    if (!items.length) return;
    var at = items.indexOf(t.closest('button, input') || t);
    var next =
      key === 'Home'
        ? 0
        : key === 'End'
          ? items.length - 1
          : (at + (key === 'ArrowUp' ? -1 : 1) + items.length) % items.length;
    if (at < 0) next = key === 'ArrowUp' || key === 'End' ? items.length - 1 : 0;
    items[next].focus();
  }
  /* ── Write Comments (teacher/report-wc*.js) ──────────────────
     The page's modules are handed the few things of this file they work
     with: the rows of the comment and how they are saved, checked and
     undone, and the pieces of the old screen that stay (the class lines'
     menus, the Required rows, the stale card, the basis switch). */
  var _wcHost = ReportWcHost.make({
    cid: function () {
      return pageState._activeCourse;
    },
    termId: getTermId,
    current: _current,
    facts: _facts,
    box: _box,
    fitBox: _fitBox,
    rowsFor: _rowsFor,
    ctx: _bankContext,
    picks: _picksFor,
    usage: _usage,
    lastTermIds: lastTermIds,
    alternatives: alternatives,
    rowFromSentence: rowFromSentence,
    insertRow: insertRow,
    typedRow: typedRow,
    classRow: _classRow,
    isBest: _isBestRow,
    isRequired: _isRequired,
    justAdded: _justAdded,
    markAdded: _markAdded,
    closeNext: _closeNext,
    addClose: _addClose,
    pieceMark: function (/** @type {QnFacts} */ f, /** @type {QnWork} */ w) {
      return _pieceMark(pageState._activeCourse, f, w);
    },
    pieces: _pieces,
    glanceChange: glanceChange,
    glanceRows: glanceRows,
    habitValue: _savedRating,
    voiceRows: voiceRows,
    wordsAnswers: wordsAnswers,
    wordsSentence: wordsSentence,
    wordsRow: wordsRow,
    studentObs: studentObs,
    missingAndLate: missingAndLate,
    PARTS: PARTS,
    fitCount: _fitCount,
    sentencesOf: sentencesOf,
    headerGrade: headerGrade,
    first: _first,
    own: function () {
      return pageState._own;
    },
    ownBoxHtml: _ownBoxHtml,
    pronounNote: pronounNote,
    pronounCheckFor: _pronounCheckFor,
    claimChanges: claimChanges,
    claimHtml: _claimHtml,
    setRows: function (
      /** @type {FvStudent} */ st,
      /** @type {QnRow[]} */ rows,
      /** @type {boolean | undefined} */ ordered,
    ) {
      var key = _rowKey(st);
      _rows[key] = rows;
      if (ordered) _ordered[key] = true;
    },
    saveNow: tqSaveCurrentIfNeeded,
    saveNarrative: tqSaveNarrative,
    writeRows: _writeRows,
    snapshot: _snapshot,
    undoToast: _undoToast,
    restore: _restore,
    repick: _repick,
    bankById: _bankById,
    applyEdit: _applyEdit,
    alignNow: function (/** @type {boolean | undefined} */ strict) {
      clearTimeout(/** @type {number | undefined} */ (pageState._alignTimer));
      pageState._strictAlign = !!strict;
      _alignNow();
      pageState._strictAlign = false;
    },
    openBrowse: _openBrowse,
    courseName: _courseName,
    habitsOf: _habitsOf,
    supportMenu: function () {
      return pageState._supportMenu;
    },
    langMenu: function () {
      return pageState._langMenu;
    },
    lineEdit: function () {
      return pageState._lineEdit;
    },
    supportMenuHtml: _supportMenuHtml,
    langMenuHtml: _langMenuHtml,
    previewSteps: _previewSteps,
    meetingRowAt: meetingRowAt,
    requiredRowHtml: _requiredRowHtml,
    attendanceNoteHtml: _attendanceNoteHtml,
    earlierReports: _earlierReports,
    commentTab: function () {
      return pageState._commentTab;
    },
    reportLabel: _reportLabel,
    shownText: _shownText,
    staleFor: staleFor,
    staleHtml: _staleHtml,
    shortDay: _shortDay,
    plainComment: plainComment,
    pronounNoticeHtml: _pronounNoticeHtml,
    basisHtml: _basisHtml,
    warnHtml: _warnHtml,
    noDraftHtml: _noDraftHtml,
    emptyHtml: _emptyHtml,
    countHtml: _countHtml,
    copyIcon: COPY_ICON,
    habitKept: _habitKept,
    habitNoteText: habitNoteText,
    scoreKey: _scoreSetKey,
    sharedStepHtml: _sharedStepHtml,
    keepHabitNote: _keepHabitNote,
    setNeedsLook: function (/** @type {boolean} */ on) {
      pageState._notReadyOnly = !!on;
      syncRoster();
    },
  });
  ReportWc.configure(_wcHost);
  ReportWcLook.configure({
    cid: function () {
      return pageState._activeCourse;
    },
    termId: getTermId,
    students: getTqStudents,
    plainComment: plainComment,
    namesOf: _namesOf,
    firstName: _first,
    today: _today,
    flagged: _flagged,
    scoreKey: _scoreSetKey,
    syncRoster: syncRoster,
  });

  /* ── Namespace ──────────────────────────────────────────── */
  return {
    configure: configure,
    getTqStudents: getTqStudents,
    tqPrevStudent: tqPrevStudent,
    tqNextStudent: tqNextStudent,
    tqApproveNext: tqApproveNext,
    tqSaveCurrentIfNeeded: tqSaveCurrentIfNeeded,
    tqSaveNarrative: tqSaveNarrative,
    tqNarrativeInput: tqNarrativeInput,
    tqCopyNarrative: tqCopyNarrative,
    tqCommentTab: tqCommentTab,
    tqRosterFilter: tqRosterFilter,
    tqGenerate: tqGenerate,
    tqRate: tqRate,
    tqOpenInfo: tqOpenInfo,
    tqCloseInfo: tqCloseInfo,
    tqEditStudent: tqEditStudent,
    tqSetAttendance: tqSetAttendance,
    noMarkedWork: noMarkedWork,
    attendanceValue: attendanceValue,
    tqAddReportNote: tqAddReportNote,
    tqOpenGrader: tqOpenGrader,
    missingAndLate: missingAndLate,
    tqSelectStudent: tqSelectStudent,
    tqSetBasis: tqSetBasis,
    tqOpenDeadline: tqOpenDeadline,
    tqCloseDeadline: tqCloseDeadline,
    deadlineOpen: function () {
      return !!pageState._cal;
    },
    iePending: function () {
      return !!pageState._iePending;
    },
    tqDeadlineMonth: tqDeadlineMonth,
    tqPickDeadline: tqPickDeadline,
    deadlineAt: deadlineAt,
    meetingRowAt: meetingRowAt,
    shownText: _shownText,
    deadlineSentence: _deadlineSentence,
    tqLine: tqLine,
    tqLineChange: tqLineChange,
    tqSentences: tqSentences,
    tqStale: tqStale,
    tqClaim: tqClaim,
    claimChanges: claimChanges,
    staleFor: staleFor,
    staleNote: ReportWcComment.staleNote,
    metaFor: metaFor,
    lastTermIds: lastTermIds,
    browseOpen: browseOpen,
    ownOpen: function () {
      return !!pageState._own;
    },
    PARTS: PARTS,
    partOf: partOf,
    rowLabel: rowLabel,
    habitNoteText: habitNoteText,
    sentencesOf: sentencesOf,
    rowsFromDraft: rowsFromDraft,
    rowFromSentence: rowFromSentence,
    alignRows: alignRows,
    isTyped: isTyped,
    typedRow: typedRow,
    keepTyped: keepTyped,
    teacherText: teacherText,
    gradeClaimWrong: gradeClaimWrong,
    insertRow: insertRow,
    insertChoices: insertChoices,
    wordsAnswers: wordsAnswers,
    wordsSentence: wordsSentence,
    markWords: markWords,
    gapPart: _gapPart,
    recoverRows: recoverRows,
    composeRows: composeRows,
    pronounsChanged: pronounsChanged,
    pronounSet: pronounSet,
    writtenWith: writtenWith,
    pronounNote: pronounNote,
    pronounCheck: pronounCheck,
    pronounWordsNotIn: pronounWordsNotIn,
    pronounChanges: pronounChanges,
    units: _units,
    moveRow: moveRow,
    dropRow: dropRow,
    resetOrder: resetOrder,
    alternatives: alternatives,
    useSentence: useSentence,
    browseList: browseList,
    browseCases: browseCases,
    browseCase: browseCase,
    browseOwn: browseOwn,
    rowSource: rowSource,
    sheetHeight: sheetHeight,
    linesOpen: linesOpen,
    clickOutside: clickOutside,
    closeLines: closeLines,
    approveBlockers: approveBlockers,
    syncApprove: syncApprove,
    nearTwin: nearTwin,
    tqShowBoth: tqShowBoth,
    tqCloseBoth: tqCloseBoth,
    bothOpen: function () {
      return !!document.getElementById(BOTH_ID);
    },
    schoolYear: schoolYear,
    basisChoices: basisChoices,
    renderTermQuestionnaire: renderTermQuestionnaire,
    afterRender: afterRender,
    studentObs: studentObs,
    obsCounts: obsCounts,
    tqOpenSkills: tqOpenSkills,
    tqOpenObs: tqOpenObs,
    tqOpenObsAt: tqOpenObsAt,
    tqObsFilter: tqObsFilter,
    tqObsSearch: tqObsSearch,
    tqObsShowAll: tqObsShowAll,
    tqObsMore: tqObsMore,
    tqCloseDrawer: tqCloseDrawer,
    drawerOpen: drawerOpen,
    skillGroups: skillGroups,
    fitBox: _fitBox,
    syncRoster: syncRoster,
    restoreRoster: restoreRoster,
    handleKey: handleKey,
    plainComment: plainComment,
    headerGrade: headerGrade,
    bestPiece: bestPiece,
    notHandedIn: notHandedIn,
    skillTags: skillTags,
    glanceRows: glanceRows,
    glanceChange: glanceChange,
    voiceRows: voiceRows,
    SCREEN_SOURCES: SCREEN_SOURCES,
    get tqStudentIndex() {
      return pageState.tqStudentIndex;
    },
    set tqStudentIndex(v) {
      pageState.tqStudentIndex = v;
      pageState._tqSid = null;
    },
    get tqNarrativeDirty() {
      return pageState.tqNarrativeDirty;
    },
    set tqNarrativeDirty(v) {
      pageState.tqNarrativeDirty = v;
    },
  };
})();

window.ReportQuestionnaire = ReportQuestionnaire; // bridge until the classic files that read it import it
