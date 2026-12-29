// @ts-check
/* tab-observe.ts: the Observe tab, its sheet for writing or changing an observation, and a student's one-tap starters.
   What it reads is in observe-notes.ts, and the follow-ups are observe-follow-ups.ts. */

import { readAssessments } from '../data-api/assessments.ts';
import { rowKeyOf } from '../data-api/changes.ts';
import type { ClassObservation } from '../data-api/classObservations.ts';
import type { Copy } from '../data-api/deletedObservation.ts';
import {
  deleteForGood,
  deleteObservation as takeAway,
  readDeletedObservation,
  undoDelete,
} from '../data-api/deletedObservation.ts';
import type { AssessmentId, RowId, StarterId, StudentId, TagId } from '../data-api/ids.ts';
import {
  assessmentIdNow,
  observationIdNow,
  studentIdNow,
  toAssessmentId,
  toObservationId,
  toRowId,
  toStudentId,
  toTagId,
} from '../data-api/ids.ts';
import type { NewStarter, ObservationContext, ObservationType } from '../data-api/observations.ts';
import { addStarter, changeObservation, readMap, readTags, toTag } from '../data-api/observations.ts';
import { openClassId } from '../data-api/open.ts';
import type { Student } from '../data-api/students.ts';
import { setFlagged } from '../data-api/students.ts';
import { changeable, noticeOf } from '../features/observations/model/edit.ts';
import type { NoteCard } from '../features/observations/model/feed.ts';
import { CONTEXTS, typeName, TYPES } from '../features/observations/model/kinds.ts';
import { readPhoneStarters } from '../features/observations/model/phoneBox.ts';
import { parsed } from '../features/observations/model/shorthand.ts';
import { askWithFollowUps, followUpPanel, followUpStrip, startFollowUps } from './observe-follow-ups.ts';
import {
  addOne,
  classOf,
  findNote,
  notSaved,
  privateLabel,
  readNotes,
  studentsOf,
  whenWords,
} from './observe-notes.ts';

/** A sentence starter in a student's menu, or in Sweep. */
export interface QuickStarter {
  /** Its row's own name, which stays when the server names a new one. */
  key: string;
  /** Null for one of the six suggested to a teacher with none. */
  id: StarterId | null;
  text: string;
  sentiment: ObservationType | null;
  context: ObservationContext | null;
  dims: readonly TagId[];
}

export type ObserveSwipe = { card: HTMLElement; x: number; y: number; dx: number; on: boolean };

export const MObserve = (function () {
  'use strict';

  var MC = window.MComponents;
  var _activeFilter = 'all'; // 'all', student id, sentiment, or dimension

  /* How long a deleted observation's toast offers Undo. No read has it meanwhile (data-api/deletedObservation.ts). */
  var UNDO_MS = 6000;

  /* The feed draws the newest FEED_PAGE observations, and FEED_PAGE more on
     each Show More: a class's whole year of notes is never drawn at once.
     A visit or a filter starts again at FEED_PAGE; a save, an edit or a
     delete keeps what is shown, so a card below the first page stays. */
  var FEED_PAGE = 30;
  var _feedShown = FEED_PAGE;

  var SWEEP_ICON =
    '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="9" cy="8.5" r="3.2"/><path d="M3.5 19c.5-3.3 2.8-5 5.5-5s5 1.7 5.5 5"/><circle cx="17" cy="9.5" r="2.5"/><path d="M16 14.2c2.6-.3 4.2 1.3 4.6 4.3"/></svg>';

  /* Type, context and tags render as text; tags keep their colour dot. */
  function typePill(type: ObservationType | null) {
    if (!type) return '';
    return '<span class="m-obs-type-pill" data-sentiment="' + type + '">' + MC.esc(typeName(type)) + '</span>';
  }
  /* The card's type: a solid word block in a fixed width so names line
     up. An untyped note is an empty outline. */
  function typeBlock(type: ObservationType | null) {
    if (!type) return '<span class="m-obs-type m-obs-type-none" aria-hidden="true"></span>';
    return '<span class="m-obs-type" data-sentiment="' + type + '">' + MC.esc(typeName(type)) + '</span>';
  }
  function tagChips(dims: readonly TagId[]) {
    return dims
      .map(function (dim) {
        var tag = toTag(dim);
        return (
          '<span class="m-obs-tag-chip"><span class="m-obs-tag-dot" style="background:' +
          tag.colour +
          '"></span>' +
          MC.esc(tag.name) +
          '</span>'
        );
      })
      .join('');
  }

  /* "Today", "Yesterday", the weekday within the week, else "Fri, Oct 16", as the Bulletins tab words a day. */
  function dayLabel(note: ClassObservation) {
    return window.MBulletinsModel.dayLabel(note.written);
  }

  // html-safe: the words go through MC.esc; the class is ours.
  function _said(cls: string, words: string) {
    return words ? '<span class="' + cls + '">' + MC.esc(words) + '</span>' : '';
  }

  // html-safe: privateLabel, _said and tagChips escape their own text.
  function _metaHtml(note: ClassObservation, card: NoteCard) {
    var tags = tagChips(note.tags.map(({ id }) => id));
    return (
      privateLabel(note) +
      _said('m-obs-context', card.context) +
      _said('m-obs-assessment', card.work) +
      (card.competency
        ? '<span class="m-obs-link obsc-pill-competency" title="Linked competency">' +
          MC.esc(card.competency) +
          '</span>'
        : '') +
      (tags ? '<span class="m-obs-tags">' + tags + '</span>' : '') +
      _said('m-obs-quoted', card.quoted)
    );
  }

  /* One observation card: type block, name, the note, and a meta line of
     context, linked assessment or competency, tags, and "Quoted in Report N".
     The whole card opens the edit sheet; the name filters the feed to that student.
     opts: showStudent (default true), when ('date': the card says its day, as
           on a profile; the feed's day headings say it there),
           editable (default true: tap opens the sheet, swipe deletes). */
  // html-safe: every text value goes through MC.esc; ids, type names and tag colours are ours; privateLabel and followUpStrip escape their own text.
  function drawCard(
    note: ClassObservation,
    card: NoteCard,
    opts: { showStudent?: boolean; when?: string; editable?: boolean } = {},
  ) {
    var editable = opts.editable !== false;
    var meta = _metaHtml(note, card);
    var ids = ' data-obid="' + note.id + '" data-sid="' + note.studentId + '"';
    var name =
      '<button type="button" class="m-obs-student-name" data-action="m-obs-filter" data-filter="student:' +
      note.studentId +
      '">' +
      MC.esc(card.name || 'Unknown') +
      '</button>';
    return (
      '<div class="m-obs-card"' +
      (editable ? ' data-action="m-obs-edit"' : '') +
      ' data-sentiment="' +
      (note.type || '') +
      '"' +
      ids +
      '><div class="m-obs-main"><div class="m-obs-header">' +
      typeBlock(note.type) +
      (opts.showStudent === false ? '' : name) +
      _said('m-obs-with', card.others) +
      _said('m-obs-time', opts.when === 'date' ? whenWords(note) : '') +
      '</div><div class="m-obs-text">' +
      MC.esc(note.text) +
      '</div>' +
      (meta ? '<div class="m-obs-meta">' + meta + '</div>' : '') +
      (editable ? followUpStrip(card) : '') +
      '</div>' +
      (editable
        ? '<button type="button" class="m-obs-chev" data-action="m-obs-edit"' +
          ids +
          ' aria-label="Edit observation">\u203a</button>'
        : '') +
      '</div>'
    );
  }

  /* The card of an observation the caller has. The student's page asks this until it asks studentCards (ticket 03). */
  function cardHtml(
    cid: string,
    ob: { id: string; studentId?: string },
    _ctx: unknown,
    opts?: { showStudent?: boolean; when?: string; editable?: boolean },
  ) {
    var read = readNotes(cid);
    var note = findNote(read, ob.studentId as string, ob.id);
    return note ? drawCard(note, read.toCard(note), opts) : '';
  }

  /* One student's own cards, the newest first, for their page: without the name, saying their day. One waiting on its
     Undo is left out. */
  function studentCards(cid: string, sid: string): { id: string; html: string }[] {
    var read = readNotes(cid);
    return read.notes
      .filter(function (note) {
        return note.studentId === sid;
      })
      .map(function (note) {
        return { id: note.id, html: drawCard(note, read.toCard(note), { showStudent: false, when: 'date' }) };
      });
  }

  /* ── Observation Feed Screen ────────────────────────────────── */
  function renderFeed(cid: string) {
    var nav = MC.tabBar(cid, { id: 'obs-feed' });

    // The sweep, then each student's face in alphabetical order (a teacher
    // finds a face by where it is, so the row never reorders itself).
    var faces =
      '<div class="m-obs-faces">' +
      '<button type="button" class="m-obs-face m-obs-face-sweep" data-action="m-sweep-start">' +
      '<span class="m-obs-face-dot">' +
      SWEEP_ICON +
      '</span>Sweep</button>';
    studentsOf(cid).forEach(function (st) {
      faces +=
        '<button type="button" class="m-obs-face" data-action="m-obs-quick-menu" data-sid="' +
        st.id +
        '"><span class="m-obs-face-dot" style="background:' +
        MC.avatarColor(st.id) +
        '">' +
        MC.esc(st.initials) +
        '</span>' +
        MC.esc(callName(st)) +
        '</button>';
    });
    faces += '</div>';

    // One track of five: All and the four types.
    var track =
      '<div class="m-segmented m-obs-track" role="group" aria-label="Show">' +
      '<button type="button" class="m-seg-btn m-seg-active" aria-pressed="true" data-action="m-obs-filter" data-filter="all">All</button>';
    TYPES.forEach(function (type) {
      track +=
        '<button type="button" class="m-seg-btn" aria-pressed="false" data-action="m-obs-filter" data-filter="sentiment:' +
        type.id +
        '">' +
        MC.esc(type.name) +
        '</button>';
    });
    track += '</div>';

    // The cards grouped by day, the newest first page of them
    _feedShown = FEED_PAGE;
    var cardHTML = _renderObsCards(cid, 'all');

    var fab =
      '<button class="m-fab" data-action="m-obs-new" aria-label="New observation">' + MC.ICONS.plus + '</button>';

    return (
      '<div class="m-screen" id="m-screen-obs-feed">' +
      nav +
      '<div class="m-screen-content" id="m-obs-feed-content">' +
      faces +
      track +
      '<div id="m-obs-cards">' +
      cardHTML +
      '</div>' +
      '<div class="m-obs-feed-end"></div>' +
      '</div>' +
      fab +
      '</div>'
    );
  }

  // The feed's observations under a filter, newest first.
  function _feedList(notes: readonly ClassObservation[], filter: string) {
    var at = filter.indexOf(':');
    var value = filter.substring(at + 1);
    return notes.filter(function (note) {
      if (filter.startsWith('student:')) return note.studentId === studentIdNow(toStudentId(value));
      if (filter.startsWith('sentiment:')) return note.type === value;
      if (filter.startsWith('dim:')) return note.tags.some(({ id }) => id === value);
      return true;
    });
  }

  // The cards from `from` up to `to`, each day's header once (a page that
  // starts mid-day goes on under the day already shown).
  // html-safe: fixed markup, the escaped day label, and drawCard (checked above).
  function _feedCardsHtml(
    list: readonly ClassObservation[],
    toCard: (note: ClassObservation) => NoteCard,
    from: number,
  ) {
    var html = '';
    var lastGroup = from > 0 ? dayLabel(list[from - 1]) : '';
    list.slice(from, _feedShown).forEach(function (note) {
      var group = dayLabel(note);
      if (group !== lastGroup) {
        html += '<h2 class="m-obs-day">' + MC.esc(group) + '</h2>';
        lastGroup = group;
      }
      html += drawCard(note, toCard(note));
    });
    return html;
  }

  // html-safe: fixed words and numbers.
  function _feedMoreHtml(shown: number, total: number) {
    if (shown >= total) return '';
    return '<div class="m-obs-more-wrap"><button type="button" class="m-obs-more">Show More</button></div>';
  }

  // html-safe: the empty state is fixed markup; the rest is _feedCardsHtml and _feedMoreHtml.
  function _renderObsCards(cid: string, filter: string) {
    var read = readNotes(cid);
    var list = _feedList(read.notes, filter);
    if (!list.length) {
      return '<div class="m-empty"><div class="m-empty-title">No observations</div><div class="m-empty-subtitle">Tap + to record one</div></div>';
    }
    return _feedCardsHtml(list, read.toCard, 0) + _feedMoreHtml(_feedShown, list.length);
  }

  /* Show More: the next page of cards goes under the ones drawn; nothing
     above them is drawn again. */
  function showMore(cid: string) {
    var container = document.getElementById('m-obs-cards');
    if (!container) return;
    var read = readNotes(cid);
    var list = _feedList(read.notes, _activeFilter);
    var from = Math.min(_feedShown, list.length);
    _feedShown = from + FEED_PAGE;
    var more = container.querySelector('.m-obs-more-wrap');
    if (more) more.remove();
    // html-safe: _feedCardsHtml and _feedMoreHtml are checked above.
    container.insertAdjacentHTML(
      'beforeend',
      _feedCardsHtml(list, read.toCard, from) + _feedMoreHtml(_feedShown, list.length),
    );
  }

  /* ── Apply filter ───────────────────────────────────────────── */
  function applyFilter(cid: string, filter: string) {
    _activeFilter = filter;
    _feedShown = FEED_PAGE;
    // Update pill active states
    document.querySelectorAll('.m-obs-track .m-seg-btn').forEach(function (btn) {
      var on = btn.getAttribute('data-filter') === filter;
      btn.classList.toggle('m-seg-active', on);
      btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    // Re-render cards
    var container = document.getElementById('m-obs-cards');
    if (container) {
      container.innerHTML = _renderObsCards(cid, filter);
    }
  }

  /* ── The observation sheet (D3) ───────────────────────────────
     One form on the phone, for a new observation and for an edit. An iOS
     form sheet: Cancel / name / Save in the top bar, the types as tabs in a
     folder band, the note box, settings-style rows that open pickers
     (Student and the links for a new note; Context), tags as chips with
     "+ Add Tag", and Delete Observation last when editing. The pickers
     replace the form inside the same sheet. */
  /* What the teacher calls them: "Amara". */
  function callName(st: Student) {
    return st.shortName || st.name;
  }
  function shortName(st: Student | null | undefined) {
    if (!st) return 'Student';
    return st.lastName ? callName(st) + ' ' + st.lastName.charAt(0) + '.' : callName(st);
  }

  function _studentNow(id: StudentId) {
    return studentsOf(_sheetCid).find(function (st) {
      return st.id === studentIdNow(id);
    });
  }

  function _quotedNoticeHtml(quoted: string) {
    var notice = noticeOf(quoted);
    if (!notice) return '';
    return (
      '<div class="obs-notice" role="note"><b>' +
      MC.esc(notice[0]) +
      '</b> ' +
      MC.esc(notice.slice(1).join(' ')) +
      '</div>'
    );
  }

  /* The four types as tabs in a folder band, the chosen one filled. */
  // html-safe: the types' ids and names are constants.
  function _typeBandHtml() {
    var tabs = TYPES.map(function (type) {
      var on = _selectedSentiment === type.id;
      return (
        '<button type="button" class="obs-band-tab' +
        (on ? ' on' : '') +
        '" data-sentiment="' +
        type.id +
        '" aria-pressed="' +
        on +
        '" data-action="m-obs-sentiment" data-val="' +
        type.id +
        '">' +
        type.name +
        '</button>'
      );
    });
    return '<div class="obs-band" role="group" aria-label="Type">' + tabs.join('') + '</div>';
  }

  /* A settings-style row: "Context · Independent ›". */
  function _rowHtml(id: string, kind: string, key: string, value: string) {
    return (
      '<button type="button" class="m-edit-row m-form-row m-form-pick" id="' +
      id +
      '" data-action="m-obs-picker" data-kind="' +
      kind +
      '">' +
      '<span class="m-edit-row-k">' +
      key +
      '</span><span class="m-edit-row-v' +
      (value ? '' : ' empty') +
      '">' +
      MC.esc(value || 'None') +
      '</span></button>'
    );
  }

  // html-safe: _rowHtml escapes the value; id, kind and key are our constants; privateLabel is constant markup.
  function _contextRowHtml() {
    // An observation from a reflection keeps its context for good
    // (changeObservation refuses to change it): a fixed row, no picker.
    if (_contextFixed()) {
      return (
        '<div class="m-edit-row m-form-row m-edit-row-fixed" id="m-obs-ctx-row">' +
        '<span class="m-edit-row-k">Context</span><span class="m-edit-row-v">' +
        privateLabel({ type: null, isFromReflection: true }) +
        '</span></div>'
      );
    }
    var context = CONTEXTS.find(({ id }) => id === _selectedContext);
    return _rowHtml('m-obs-ctx-row', 'context', 'Context', context ? _title(context.name) : '');
  }

  function _studentRowValue() {
    var names = _selectedStudents.map(function (sid) {
      return shortName(_studentNow(sid));
    });
    return names.length <= 2 ? names.join(', ') : names.length + ' students';
  }

  function _assessmentTitle() {
    var classId = classOf(_sheetCid);
    var chosen = _selectedAssessment && assessmentIdNow(_selectedAssessment);
    var piece = classId ? readAssessments(classId).find(({ id }) => id === chosen) : null;
    return piece ? piece.title || 'Assessment' : '';
  }

  function _competencyName() {
    var classId = classOf(_sheetCid);
    if (!classId || !_selectedCompetency) return '';
    var lines = readMap(classId).flatMap(section => section.lines);
    return lines.find(({ id }) => id === _selectedCompetency)?.name || 'Competency';
  }

  /* The rows only a new note has: Student first; Assessment and Competency last (they were + Link on the strip).
     No Level (Colin, Dec 6 2026). */
  function _studentRowHtml() {
    return _rowHtml('m-obs-stu-row', 'students', 'Student', _studentRowValue());
  }
  function _linkRowsHtml() {
    return (
      '<div id="m-obs-link-rows">' +
      _rowHtml('m-obs-asm-row', 'assessment', 'Assessment', _assessmentTitle()) +
      _rowHtml('m-obs-comp-row', 'competency', 'Competency', _competencyName()) +
      '</div>'
    );
  }

  function _refreshRows() {
    var map: Record<string, () => string> = {
      'm-obs-ctx-row': _contextRowHtml,
      'm-obs-stu-row': _studentRowHtml,
      'm-obs-link-rows': _linkRowsHtml,
    };
    Object.keys(map).forEach(function (id) {
      var el = document.getElementById(id);
      // html-safe: map holds _contextRowHtml, _studentRowHtml and _linkRowsHtml, all _rowHtml rows that escape their value.
      if (el) el.outerHTML = map[id]();
    });
    var title = document.querySelector('#m-obs-edit .m-edit-form .m-edit-title');
    if (title && !_editing) title.textContent = _newTitle();
    _updateSubmitState();
  }

  function _newTitle() {
    if (_selectedStudents.length !== 1) return 'New Observation';
    return shortName(_studentNow(_selectedStudents[0]));
  }

  // html-safe: tag keys and names go through MC.esc; a tag's colour is a constant.
  function _tagChipsHtml() {
    return (
      _selectedDims
        .map(function (key) {
          var tag = toTag(key);
          return (
            '<span class="obs-tag-chip m-edit-tag"><span class="dim-dot" style="background:' +
            tag.colour +
            '"></span>' +
            MC.esc(tag.name) +
            '<button type="button" class="obs-tag-chip-x" data-action="m-obs-dim" data-val="' +
            MC.esc(key) +
            '" aria-label="Remove ' +
            MC.esc(tag.name) +
            '">&times;</button></span>'
          );
        })
        .join('') +
      '<button type="button" class="obs-add m-edit-tag" data-action="m-obs-picker" data-kind="tags">+ Add Tag</button>'
    );
  }

  /* No note for a new observation. */
  function _editSheetHtml(note?: ClassObservation, card?: NoteCard) {
    var isNew = !note || !card;
    return (
      '<div class="m-obs-edit" id="m-obs-edit">' +
      '<div class="m-edit-form"><div class="m-edit-top">' +
      '<button type="button" class="m-edit-cancel" data-action="m-obs-edit-cancel">Cancel</button>' +
      '<div class="m-edit-title">' +
      MC.esc(note ? shortName(_studentNow(note.studentId)) : _newTitle()) +
      '</div><span class="m-edit-top-sp" aria-hidden="true"></span></div>' +
      _typeBandHtml() +
      '<div class="m-edit-body">' +
      (card ? _quotedNoticeHtml(card.quoted) : _studentRowHtml()) +
      '<textarea class="m-sheet-textarea m-edit-text" id="m-obs-text" aria-label="Observation" placeholder="What did you notice?" rows="3">' +
      MC.esc(note ? note.text : _newDraft) +
      '</textarea>' +
      _contextRowHtml() +
      '<div class="m-sheet-label m-edit-label" id="m-obs-tags-label">Tags</div>' +
      '<div class="m-edit-tags" id="m-obs-edit-tags" role="group" aria-labelledby="m-obs-tags-label">' +
      _tagChipsHtml() +
      '</div>' +
      (card ? followUpPanel(card) : '') +
      (!note
        ? '<label class="m-edit-switch m-form-row"><span class="m-edit-row-k">Also Save as Starter</span>' +
          '<input type="checkbox" role="switch" id="m-obs-save-starter"></label>' +
          _linkRowsHtml()
        : '<button type="button" class="m-obs-sheet-delete" data-action="m-obs-delete" data-obid="' +
          note.id +
          '" data-sid="' +
          note.studentId +
          '">Delete Observation</button>') +
      '<button type="button" class="m-btn-primary m-edit-primary" id="m-obs-submit" data-action="m-obs-save"' +
      (isNew ? ' disabled>Add' : '>Save') +
      '</button>' +
      '</div></div>' +
      '<div class="m-edit-picker" id="m-obs-edit-picker" hidden></div>' +
      '</div>'
    );
  }

  /* A picker inside the sheet: Context (one choice, None last) or Tags
     (several, in the tag menu's sections). */
  var PICKER_TITLE: Record<string, string> = {
    context: 'Context',
    tags: 'Tags',
    students: 'Students',
    assessment: 'Assessment',
    competency: 'Competency',
  };
  /* Several can be picked in these; the others close on a tap. */
  var PICKER_MULTI: Record<string, boolean> = { tags: true, students: true };

  var _title = (s: string) =>
    String(s).replace(/(^|\s)(?!(?:and|of|to|the|a|in|for|on|with)\b)([a-z])/g, (m, sp, ch) => sp + ch.toUpperCase());

  function _pickRow(
    kind: string,
    value: string,
    label: string,
    on: boolean,
    o?: { none?: boolean; search?: string; dot?: string; meta?: string },
  ) {
    o = o || {};
    return (
      '<button type="button" class="m-pick-row' +
      (o.none ? ' m-pick-none' : '') +
      '" role="' +
      (PICKER_MULTI[kind] ? 'menuitemcheckbox' : 'menuitemradio') +
      '" aria-checked="' +
      on +
      '" data-action="m-obs-pick" data-kind="' +
      kind +
      '" data-val="' +
      MC.esc(value) +
      '"' +
      (o.search ? ' data-search="' + MC.esc(o.search.toLowerCase()) + '"' : '') +
      '><span>' +
      (o.dot ? '<span class="dim-dot" style="background:' + o.dot + '"></span>' : '') +
      MC.esc(label) +
      '</span>' +
      (o.meta ? '<span class="m-pick-meta">' + MC.esc(o.meta) + '</span>' : '') +
      '<span class="m-pick-check" aria-hidden="true">' +
      (on ? '\u2713' : '') +
      '</span></button>'
    );
  }

  function _searchHtml(words: string) {
    return (
      '<input type="search" class="m-pick-search" data-pick-search placeholder="' +
      words +
      '" aria-label="' +
      words +
      '">'
    );
  }

  /* Each picker's rows. A teacher with no class yet has none to pick from. */
  var PICKER_ROWS: Record<string, () => string> = {
    context: function () {
      var rows = CONTEXTS.map(({ id, name }) => _pickRow('context', id, _title(name), _selectedContext === id));
      return rows.join('') + _pickRow('context', '', 'None', !_selectedContext, { none: true });
    },
    tags: function () {
      var classId = classOf(_sheetCid);
      var rows = (classId ? readTags(classId) : []).flatMap(({ name, tags }) => [
        '<div class="m-pick-section">' + MC.esc(_title(name)) + '</div>',
        ...tags.map(tag => _pickRow('tags', tag.id, tag.name, _selectedDims.includes(tag.id), { dot: tag.colour })),
      ]);
      return rows.join('');
    },
    students: function () {
      var picked = _selectedStudents.map(studentIdNow);
      var rows = studentsOf(_sheetCid).map(({ id, name }) =>
        _pickRow('students', id, name, picked.includes(id), { search: name }),
      );
      return _searchHtml('Search students') + rows.join('');
    },
    assessment: function () {
      var classId = classOf(_sheetCid);
      var rows = (classId ? readAssessments(classId) : []).map(function ({ id, title, assigned }) {
        var name = title || 'Untitled';
        var day = { month: 'short', day: 'numeric' } as const;
        var meta = assigned ? new Date(assigned + 'T12:00:00').toLocaleDateString('en-CA', day) : '';
        return _pickRow('assessment', id, name, _selectedAssessment === id, { search: name, meta: meta });
      });
      return (
        _searchHtml('Search assessments') +
        rows.join('') +
        _pickRow('assessment', '', 'None', !_selectedAssessment, { none: true })
      );
    },
    competency: function () {
      var classId = classOf(_sheetCid);
      var rows = (classId ? readMap(classId) : []).flatMap(({ name, lines }) => [
        // A heading over one competency of the same name only says it twice.
        lines.length === 1 && lines[0].name === name ? '' : '<div class="m-pick-section">' + MC.esc(name) + '</div>',
        ...lines.map(line =>
          _pickRow('competency', line.id, line.name, _selectedCompetency === line.id, { search: line.name }),
        ),
      ]);
      return (
        _searchHtml('Search competencies') +
        rows.join('') +
        _pickRow('competency', '', 'None', !_selectedCompetency, { none: true })
      );
    },
  };

  /* A picker inside the sheet, in place of the form. */
  function openPicker(kind: string) {
    if (kind === 'context' && _contextFixed()) return;
    var form = document.querySelector('#m-obs-edit .m-edit-form') as HTMLElement | null;
    var pick = document.getElementById('m-obs-edit-picker') as HTMLElement | null;
    if (!form || !pick) return;
    pick.setAttribute('data-kind', kind);
    // html-safe: PICKER_TITLE is a constant map; PICKER_ROWS' rows (_pickRow) escape every value and label; dots are constants.
    pick.innerHTML =
      '<div class="m-edit-top">' +
      '<button type="button" class="m-edit-cancel" data-action="m-obs-picker-back">\u2039 Back</button>' +
      '<div class="m-edit-title">' +
      PICKER_TITLE[kind] +
      '</div>' +
      (PICKER_MULTI[kind]
        ? '<button type="button" class="m-edit-save" data-action="m-obs-picker-back">Done</button>'
        : '<span class="m-edit-top-sp"></span>') +
      '</div><div class="m-pick-list" role="menu" aria-label="' +
      PICKER_TITLE[kind] +
      '">' +
      PICKER_ROWS[kind]() +
      '</div>';
    form.hidden = true;
    pick.hidden = false;
    var first = pick.querySelector('[aria-checked="true"]') || pick.querySelector('.m-pick-row');
    if (first) (first as HTMLElement).focus();
  }

  /* Editing an observation from a reflection: its context stays. */
  function _contextFixed() {
    return _isFromReflection;
  }

  /* A tap in a picker: one-choice pickers close, the others tick. */
  function pick(kind: string, val: string, btn: HTMLElement | null | undefined) {
    if (kind === 'context') {
      if (!_contextFixed()) _selectedContext = _contextNamed(val);
    } else if (kind === 'assessment') _selectedAssessment = val ? toAssessmentId(val) : null;
    else if (kind === 'competency') _selectedCompetency = val ? toRowId(val) : null;
    else if (kind === 'tags') toggleDim(val);
    else if (kind === 'students') selectStudent(val);
    if (PICKER_MULTI[kind]) {
      var on = (kind === 'tags' ? _selectedDims : _selectedStudents).some(id => id === val);
      if (btn) {
        btn.setAttribute('aria-checked', String(on));
        var chk = btn.querySelector('.m-pick-check');
        if (chk) chk.textContent = on ? '\u2713' : '';
      }
      return;
    }
    closePicker();
  }

  function filterPicker(q: string) {
    q = String(q || '').toLowerCase();
    (document.querySelectorAll('#m-obs-edit-picker .m-pick-row[data-search]') as NodeListOf<HTMLElement>).forEach(
      function (row) {
        row.style.display = (row.getAttribute('data-search') as string).indexOf(q) >= 0 ? '' : 'none';
      },
    );
    // A section heading shows only while a row under it does.
    (document.querySelectorAll('#m-obs-edit-picker .m-pick-section') as NodeListOf<HTMLElement>).forEach(
      function (head) {
        var shown = false;
        for (
          var el = head.nextElementSibling as HTMLElement | null;
          el && !el.classList.contains('m-pick-section');
          el = el.nextElementSibling as HTMLElement | null
        ) {
          if (el.hasAttribute('data-search') && el.style.display !== 'none') shown = true;
        }
        head.style.display = shown ? '' : 'none';
      },
    );
  }

  function closePicker() {
    var form = document.querySelector('#m-obs-edit .m-edit-form') as HTMLElement | null;
    var pick = document.getElementById('m-obs-edit-picker') as HTMLElement | null;
    if (!form || !pick) return;
    pick.hidden = true;
    pick.innerHTML = '';
    form.hidden = false;
    _refreshRows();
    _refreshEditTags();
  }

  function _refreshEditTags() {
    var tags = document.getElementById('m-obs-edit-tags');
    if (tags) tags.innerHTML = _tagChipsHtml();
  }

  /* A new observation: the same sheet, with a Student row and the links.
     The + button opens it empty; "Write Your Own…" opens it for one
     student. Unsent text waits for next time. */
  var _newDraft = '';
  function presentNewObsSheet(cid: string, presetSid?: string | string[] | null | undefined) {
    resetSheetState();
    _sheetCid = cid;
    // presetSid: one student's id, or a list of them (the students who have not seen a bulletin).
    _selectedStudents = [presetSid || []].flat().map(toStudentId);
    MC.presentSheet(_editSheetHtml(), {
      onClose: function () {
        var ta = document.getElementById('m-obs-text') as HTMLTextAreaElement | null;
        if (ta && !_saved) _newDraft = ta.value;
        resetSheetState();
      },
    });
    _updateSubmitState();
    _focusWords();
  }

  // The words box takes the cursor inside the tap, as the sheet rises: 400 ms later iOS moved the sheet a second time.
  function _focusWords() {
    var ta = document.getElementById('m-obs-text');
    if (ta && ta.focus) ta.focus({ preventScroll: true });
  }

  /* ── Edit Observation Sheet ──────────────────────────────────── */
  function presentEditObsSheet(cid: string, sid: string, obId: string) {
    var read = readNotes(cid);
    var note = findNote(read, sid, obId);
    if (!note) {
      MC.showToast('Observation not found');
      return;
    }

    var words = changeable(note);
    _sheetCid = cid;
    _editing = note;
    _selectedStudents = [note.studentId];
    _selectedSentiment = words.type;
    _selectedContext = words.context;
    _isFromReflection = note.isFromReflection;
    _selectedDims = words.tagIds.slice();
    MC.presentSheet(_editSheetHtml(note, read.toCard(note)), { onClose: resetSheetState });
    _focusWords();
  }

  /* ── Sheet state management ─────────────────────────────────── */
  var _sheetCid: string | null = null; // the class the sheet was opened on
  var _editing: ClassObservation | null = null; // the observation being changed; null for a new one
  var _selectedStudents: StudentId[] = [];
  var _selectedSentiment: ObservationType | null = null;
  var _selectedContext: ObservationContext | null = null;
  var _isFromReflection = false;
  var _selectedDims: TagId[] = [];
  var _selectedAssessment: AssessmentId | null = null;
  var _selectedCompetency: RowId | null = null;
  var _saved = false;

  function resetSheetState() {
    _editing = null;
    _selectedStudents = [];
    _selectedSentiment = null;
    _selectedContext = null;
    _isFromReflection = false;
    _selectedDims = [];
    _selectedAssessment = null;
    _selectedCompetency = null;
    _saved = false;
  }

  function _contextNamed(val: string) {
    return CONTEXTS.find(({ id }) => id === val)?.id ?? null;
  }

  function selectStudent(sid: string) {
    var id = toStudentId(sid);
    var rest = _selectedStudents.filter(each => studentIdNow(each) !== id);
    _selectedStudents = rest.length < _selectedStudents.length ? rest : rest.concat(id);
    _updateSubmitState();
  }

  function setSentiment(val: string) {
    _selectedSentiment = _selectedSentiment === val ? null : (TYPES.find(({ id }) => id === val)?.id ?? null);
    document.querySelectorAll('#m-obs-edit .obs-band-tab').forEach(function (tab) {
      var on = tab.getAttribute('data-sentiment') === _selectedSentiment;
      tab.classList.toggle('on', on);
      tab.setAttribute('aria-pressed', String(on));
    });
  }

  function setContext(val: string) {
    if (_contextFixed()) return;
    _selectedContext = _selectedContext === val ? null : _contextNamed(val);
    var row = document.getElementById('m-obs-ctx-row');
    if (row) row.outerHTML = _contextRowHtml();
  }

  function toggleDim(val: string) {
    var id = toTagId(val);
    _selectedDims = _selectedDims.includes(id) ? _selectedDims.filter(each => each !== id) : _selectedDims.concat(id);
    _refreshEditTags();
  }

  function _updateSubmitState() {
    var btn = document.getElementById('m-obs-submit') as HTMLButtonElement | null;
    var text = document.getElementById('m-obs-text') as HTMLTextAreaElement | null;
    if (btn) {
      btn.disabled = !_selectedStudents.length || !(text && text.value.trim());
      if (text && !_editing) _newDraft = text.value;
    }
  }

  function saveObservation(cid: string) {
    var text = ((document.getElementById('m-obs-text') || {}) as { value?: string }).value || '';
    if (_editing) _saveChange(cid, _editing, text);
    else _saveNew(cid, text);
  }

  function _saveChange(cid: string, note: ClassObservation, text: string) {
    var classId = classOf(cid);
    if (!classId || !text.trim()) return;
    var words = { text: text, type: _selectedSentiment, context: _selectedContext, tagIds: _selectedDims };
    var said = changeObservation(classId, studentIdNow(note.studentId), observationIdNow(note.id), words);
    MC.haptic();
    if (said !== 'changed') {
      MC.showToast(notSaved('no room'));
      return;
    }
    _saveDone(cid, 'Observation updated');
  }

  /* The words without @name, #tag and !type, which pick here as they do on the computer. */
  function _withoutShorthand(cid: string, text: string) {
    var classId = classOf(cid);
    var tags = classId ? readTags(classId).flatMap(group => group.tags) : [];
    var said = parsed(text, tags, studentsOf(cid));
    _selectedStudents = [...new Set([..._selectedStudents.map(studentIdNow), ...said.students.map(({ id }) => id)])];
    _selectedDims = [...new Set([..._selectedDims, ...said.tags.map(({ id }) => id)])];
    _selectedSentiment = said.type ?? _selectedSentiment;
    // The phone closes up a space before any stop, before a number too (" .5"). The shared rule leaves that one.
    return said.text.replace(/[ \t]+([.,;:!?])/g, '$1');
  }

  /* The words as a starter, first, so this observation counts as written from it. Null when it isn't asked for. */
  function _keepStarter(words: NewStarter) {
    var box = document.getElementById('m-obs-save-starter') as HTMLInputElement | null;
    return box && box.checked ? addStarter(words) : null;
  }

  function _saveNew(cid: string, typed: string) {
    var classId = classOf(cid);
    var text = _withoutShorthand(cid, typed);
    if (!classId || !text || !_selectedStudents.length) return;
    var words = { text: text, type: _selectedSentiment, context: _selectedContext, tagIds: _selectedDims };
    var assessmentId = _selectedAssessment && assessmentIdNow(_selectedAssessment);
    var more = { assessmentId: assessmentId, mapLineId: _selectedCompetency, starterId: _keepStarter(words) };
    var sids = _selectedStudents;
    var said = sids.map(sid => addOne(classId!, sid, { ...words, ...more }).added);

    MC.haptic();
    if (said.some(each => each !== 'added')) {
      // Only the ones it wasn't added for are tried again.
      _selectedStudents = sids.filter((_, i) => said[i] !== 'added');
      _refreshRows();
      MC.showToast(notSaved(said.includes('no room') ? 'no room' : 'failed'));
      return;
    }
    _newDraft = '';
    // A new concern offers to flag the students who aren't flagged yet.
    var toFlag =
      words.type === 'concern'
        ? sids.flatMap(sid => studentsOf(cid).filter(({ id, flagged }) => id === sid && !flagged))
        : [];
    if (!toFlag.length) {
      _saveDone(cid, 'Observation saved');
      return;
    }
    _saved = true;
    _refreshFeed(cid, true);
    _showFlagOffer(toFlag);
  }

  function _saveDone(cid: string, words: string) {
    _refreshFeed(cid, !_editing);
    MC.dismissSheet();
    resetSheetState();
    MC.showToast(words);
  }

  function _showFlagOffer(students: Student[]) {
    var pickEl = document.getElementById('m-obs-edit-picker') as HTMLElement | null;
    var form = document.querySelector('#m-obs-edit .m-edit-form') as HTMLElement | null;
    if (!pickEl || !form) return;
    // html-safe: names go through MC.esc; the ids are students' ids.
    pickEl.innerHTML =
      '<div class="m-edit-top"><span class="m-edit-top-sp"></span><div class="m-edit-title">Concern Added</div>' +
      '<button type="button" class="m-edit-save" data-action="m-obs-flag-done">Done</button></div>' +
      '<div class="m-flag-offer"><p>Flag the student so the concern stays in view?</p>' +
      students
        .map(function (st) {
          return (
            '<button type="button" class="m-flag-btn" data-action="m-obs-flag" data-sid="' +
            st.id +
            '">Flag ' +
            MC.esc(callName(st)) +
            '</button>'
          );
        })
        .join('') +
      '<button type="button" class="m-flag-not-now" data-action="m-obs-flag-done">Not Now</button></div>';
    form.hidden = true;
    pickEl.hidden = false;
  }

  function flagFromSheet(cid: string, sid: string, btn: HTMLElement | null | undefined) {
    var classId = classOf(cid);
    if (classId) setFlagged(classId, studentIdNow(toStudentId(sid)), true);
    if (btn) (btn.parentNode as Node).removeChild(btn);
    if (!document.querySelector('#m-obs-edit-picker .m-flag-btn')) {
      MC.dismissSheet();
      MC.showToast('Observation saved and student flagged');
    }
  }

  function flagDone() {
    MC.dismissSheet();
    MC.showToast('Observation saved');
  }

  /* The phone deletes a note kept as one for several students for all of them, and says nothing of the others. */
  function _copyOf(cid: string, sid: string, obId: string): Copy | null {
    var classId = classOf(cid);
    var note = findNote(readNotes(cid), sid, obId);
    return classId && note && { classId: classId, studentId: note.studentId, id: note.id, isForAll: true };
  }

  /* At once and for good: the Undo of one just posted. */
  function deleteObservation(cid: string, sid: string, obId: string) {
    var copy = _copyOf(cid, sid, obId);
    if (copy) takeAway(copy);
    if (copy && readDeletedObservation() === copy) deleteForGood();
    _refreshFeed(cid, false);
  }

  /* One tap hides the card and offers Undo for six seconds. */
  function holdDelete(cid: string, sid: string | null, obId: string | null) {
    var note = sid && obId ? findNote(readNotes(cid), sid, obId) : null;
    if (!note) return _refreshFeed(cid, false);
    // One with follow-ups asks first; a swiped card goes back meanwhile.
    if (note.followUps.length) _refreshFeed(cid, false);
    askWithFollowUps(note, function () {
      _hold(cid, sid as string, obId as string);
    });
  }

  function _hold(cid: string, sid: string, obId: string) {
    var copy = _copyOf(cid, sid, obId);
    if (copy) takeAway(copy);
    var isWaiting = function () {
      return copy !== null && readDeletedObservation() === copy;
    };
    MC.haptic();
    _refreshFeed(cid, false);
    if (!isWaiting()) return;
    setTimeout(function () {
      if (isWaiting()) deleteForGood();
    }, UNDO_MS);
    MC.showToast('Observation deleted', {
      duration: UNDO_MS,
      onUndo: function () {
        if (!isWaiting()) return;
        undoDelete();
        _refreshFeed(cid, false);
      },
    });
  }

  /* ── Quick-post starters ───────────────────────────────────── */
  /* The teacher's sentence starters, most used first (edited on My
     Sentence Starters on a computer, or added with "Also Save as Starter").
     A teacher with none gets the six suggestions, which work the same way
     but are never saved as their own.
     → { items: QuickStarter[], suggested } */
  function quickStarters() {
    var { areSuggested, starters } = readPhoneStarters(null);
    var items = starters.map(function ({ starter }, i): QuickStarter {
      return {
        key: areSuggested ? 'suggested-' + i : rowKeyOf(starter.id),
        id: areSuggested ? null : starter.id,
        text: starter.text,
        sentiment: starter.type,
        context: starter.context,
        dims: starter.tags.map(({ id }) => id),
      };
    });
    return { suggested: areSuggested, items: items };
  }

  /* Tap a student: their name, then one-tap starter rows with the type
     block in the feed's 74 px column, and "Write Your Own…" last, which
     opens the observation sheet for that student. */
  function presentQuickMenu(cid: string, sid: string) {
    var st = studentsOf(cid).find(function (each) {
      return each.id === studentIdNow(toStudentId(sid));
    });
    if (!st) return;

    var html =
      '<div class="m-quick-top">' +
      '<div class="m-quick-title" id="m-quick-title">' +
      MC.esc(st.name) +
      '</div><button type="button" class="m-edit-cancel m-quick-cancel" data-action="m-sheet-cancel">Cancel</button></div>' +
      '<div class="m-quick-rows" role="list" aria-labelledby="m-quick-title">';

    html += // Write Your Own first, then the one-tap starters (Colin, Dec 6 2026)
      '<button class="m-quick-row m-quick-own" data-action="m-obs-quick-compose" data-sid="' +
      sid +
      '"><span class="m-quick-row-text">Write Your Own\u2026</span><span class="m-quick-row-car" aria-hidden="true">\u203a</span></button>';
    var starters = quickStarters();
    starters.items.forEach(function (tmpl) {
      html +=
        '<button class="m-quick-row" data-action="m-obs-quick-post" data-sid="' +
        sid +
        '" data-template="' +
        MC.esc(tmpl.key) +
        '">' +
        typeBlock(tmpl.sentiment) +
        '<span class="m-quick-row-text">' +
        MC.esc(tmpl.text) +
        // One tap posts it: the row says Post, not a › that opens something.
        '</span><span class="m-quick-row-post" aria-hidden="true">Post</span></button>';
    });
    html += '</div>';
    if (starters.suggested) {
      html +=
        '<div class="m-quick-note">To keep one of your own, turn on Also Save as Starter when you write it.</div>';
    }

    MC.presentSheet(html, { half: true });
  }

  function quickPost(cid: string, sid: string, templateKey: string) {
    var classId = classOf(cid);
    var starter = quickStarters().items.find(function (each) {
      return each.key === templateKey;
    });
    if (!classId || !starter) return;
    var { added, id } = addOne(classId, toStudentId(sid), {
      text: starter.text,
      type: starter.sentiment,
      context: starter.context,
      tagIds: starter.dims,
      starterId: starter.id,
    });
    MC.dismissSheet();
    if (added !== 'added' && added !== 'no room') {
      MC.showToast(notSaved(added));
      return;
    }
    MC.haptic();
    _refreshFeed(cid, true);
    // A misfired tap can be taken back.
    MC.showToast('Observation added', {
      duration: UNDO_MS,
      onUndo: function () {
        if (id) deleteObservation(cid, sid, id);
      },
    });
  }

  /* Swipe a card left to delete it (with the same Undo toast). A short
     swipe springs back. */
  var _swipe: ObserveSwipe | null = null;
  var _swipeEndedAt = 0;
  function _swipeStart(e: TouchEvent) {
    var card = ((e.target as HTMLElement).closest &&
      (e.target as HTMLElement).closest('#m-obs-cards .m-obs-card[data-action]')) as HTMLElement | null;
    if (!card || e.touches.length !== 1) return;
    _swipe = { card: card, x: e.touches[0].clientX, y: e.touches[0].clientY, dx: 0, on: false };
  }
  function _swipeMove(e: TouchEvent) {
    if (!_swipe) return;
    var dx = e.touches[0].clientX - _swipe.x;
    var dy = e.touches[0].clientY - _swipe.y;
    if (!_swipe.on) {
      if (Math.abs(dx) < 10 && Math.abs(dy) < 10) return;
      if (Math.abs(dy) > Math.abs(dx) || dx > 0) {
        _swipe = null;
        return;
      }
      _swipe.on = true;
      _swipe.card.classList.add('m-obs-swiping');
    }
    _swipe.dx = Math.min(0, dx);
    _swipe.card.style.transform = 'translateX(' + _swipe.dx + 'px)';
  }
  function _swipeEnd() {
    if (!_swipe) return;
    var sw = _swipe;
    _swipe = null;
    if (!sw.on) return;
    _swipeEndedAt = Date.now();
    sw.card.classList.remove('m-obs-swiping');
    if (-sw.dx > sw.card.offsetWidth * 0.35) {
      sw.card.style.transform = 'translateX(-110%)';
      var sid = sw.card.getAttribute('data-sid');
      var obId = sw.card.getAttribute('data-obid');
      setTimeout(function () {
        holdDelete(openClassId() || '', sid, obId);
      }, 150);
    } else {
      sw.card.style.transform = '';
    }
  }
  // The tap that ends a swipe must not also open the card.
  function _swipeClick(e: MouseEvent) {
    if (
      Date.now() - _swipeEndedAt < 400 &&
      (e.target as HTMLElement).closest &&
      (e.target as HTMLElement).closest('#m-obs-cards')
    ) {
      e.stopPropagation();
      e.preventDefault();
    }
  }
  if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
    document.addEventListener('touchstart', _swipeStart, { passive: true });
    document.addEventListener('touchmove', _swipeMove, { passive: true });
    document.addEventListener('touchend', _swipeEnd);
    document.addEventListener('touchcancel', _swipeEnd);
    document.addEventListener('click', _swipeClick, true);
    document.addEventListener('click', function (e) {
      if ((e.target as HTMLElement).closest && (e.target as HTMLElement).closest('#m-obs-cards .m-obs-more'))
        showMore(openClassId() || '');
    });
  }

  function _refreshFeed(cid: string, highlightFirst: boolean) {
    var container = document.getElementById('m-obs-cards');
    if (container) {
      container.innerHTML = _renderObsCards(cid, _activeFilter);
      if (highlightFirst) {
        var first = container.querySelector('.m-obs-card');
        if (first) first.classList.add('m-post-new');
      }
    }
    // A student's page lists the same cards.
    if (window.MStudentDetail && MStudentDetail.refreshEvidence) MStudentDetail.refreshEvidence(cid);
  }

  /* Deleted, and waiting on its Undo. */
  function isPending(obId: string) {
    var waiting = readDeletedObservation();
    return !!waiting && observationIdNow(waiting.id) === observationIdNow(toObservationId(obId));
  }

  /* The old student picker, which nothing draws. shell.ts still hears its presses. */
  function noPicker(_query?: string) {}

  startFollowUps({ open: presentEditObsSheet, forget: resetSheetState });

  return {
    renderFeed: renderFeed,
    isPending: isPending,
    applyFilter: applyFilter,
    showMore: showMore,
    presentNewObsSheet: presentNewObsSheet,
    resetSheetState: resetSheetState,
    toggleStudentPicker: noPicker,
    selectStudent: selectStudent,
    filterStudentPicker: noPicker,
    setSentiment: setSentiment,
    setContext: setContext,
    toggleDim: toggleDim,
    updateSubmitState: _updateSubmitState,
    saveObservation: saveObservation,
    deleteObservation: deleteObservation,
    holdDelete: holdDelete,
    presentEditObsSheet: presentEditObsSheet,
    openPicker: openPicker,
    closePicker: closePicker,
    pick: pick,
    filterPicker: filterPicker,
    flagFromSheet: flagFromSheet,
    flagDone: flagDone,
    presentQuickMenu: presentQuickMenu,
    quickPost: quickPost,
    quickStarters: quickStarters,
    typePill: typePill,
    tagChips: tagChips,
    cardHtml: cardHtml,
    studentCards: studentCards,
    refreshFeed: function (cid: string) {
      _refreshFeed(cid, false);
    },
  };
})();

window.MObserve = MObserve; // bridge until the classic files that read it import it
