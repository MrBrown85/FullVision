// @ts-check
/* m-observe.js — Feature 2: Observations Notepad */

import { ObsCapture } from '../shared/obs-capture.ts';
import { ObsFollowUps } from '../shared/obs-follow-ups.ts';
import { resolveObservationId, updateQuickOb } from '../shared/data-observations.ts';

export type ObserveSwipe = { card: HTMLElement; x: number; y: number; dx: number; on: boolean };

export const MObserve = (function () {
  'use strict';

  var MC = window.MComponents;
  var _activeFilter = 'all'; // 'all', student id, sentiment, or dimension

  /* Deleted observations stay in the data layer until their Undo toast
     times out; until then the feed hides them. obId → timer. */
  var _pendingDeletes: Record<string, number> = {};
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
  function typePill(sentiment: string | null | undefined) {
    var s = (OBS_SENTIMENTS as Record<string, { label: string }>)[sentiment as string];
    if (!s) return '';
    return '<span class="m-obs-type-pill" data-sentiment="' + sentiment + '">' + MC.esc(s.label) + '</span>';
  }
  /* The card's type: a solid word block in a fixed width so names line
     up. An untyped note is an empty outline. */
  function typeBlock(sentiment: string | null | undefined) {
    var s = (OBS_SENTIMENTS as Record<string, { label: string }>)[sentiment as string];
    if (!s) return '<span class="m-obs-type m-obs-type-none" aria-hidden="true"></span>';
    return '<span class="m-obs-type" data-sentiment="' + sentiment + '">' + MC.esc(s.label) + '</span>';
  }
  function tagChips(dims: string[] | null | undefined) {
    return (dims || [])
      .map(function (dim) {
        var label =
          typeof resolveTag === 'function' ? resolveTag(dim).label : (OBS_LABELS as Record<string, string>)[dim] || dim;
        return (
          '<span class="m-obs-tag-chip"><span class="m-obs-tag-dot" style="background:' +
          obsTagColor(dim) +
          '"></span>' +
          MC.esc(label) +
          '</span>'
        );
      })
      .join('');
  }

  /* "Today", "Yesterday", the weekday within the week, else "Fri, Oct 16", as the Bulletins tab words a day. */
  function dayLabel(ymd: string) {
    return window.MBulletinsModel.dayLabel(ymd + 'T12:00:00');
  }

  /* One observation card, as the desktop feed draws it (shared/obs-card.js):
     type block, name, the note, and a meta line of context, linked
     assessment or competency, tags, and "Quoted in Report N". The whole
     card opens the edit sheet; the name filters the feed to that student.
     opts: showStudent (default true), when ('date': the card says its day, as
           on a profile; the feed's day headings say it there),
           editable (default true: tap opens the sheet, swipe deletes). */
  // html-safe: every text value goes through MC.esc; ids, OBS_SENTIMENTS labels and obsTagColor's constant colours are ours; obsPrivateLabelHtml and linkPillsHtml escape their own text.
  function cardHtml(
    cid: string,
    ob: FvObservation,
    ctx: ObserveCardContext,
    opts?: { showStudent?: boolean; when?: string; editable?: boolean },
  ) {
    opts = opts || {};
    var p = ObsCard.parts(ob, ctx as OcContext);
    var st = ctx.studentsById[ob.studentId as string];
    var editable = opts.editable !== false;
    var when = opts.when === 'date' ? ObsCard.cardWhen(ob) : '';
    var tags = tagChips(ob.dims);
    var meta =
      obsPrivateLabelHtml(ob) +
      (p.context ? '<span class="m-obs-context">' + MC.esc(p.context) + '</span>' : '') +
      (p.assessment ? '<span class="m-obs-assessment">' + MC.esc(p.assessment) + '</span>' : '') +
      ObsCapture.linkPillsHtml(cid, ob, 'm-obs-link') +
      (tags ? '<span class="m-obs-tags">' + tags + '</span>' : '') +
      (p.quoted ? '<span class="m-obs-quoted">' + MC.esc(p.quoted) + '</span>' : '');
    var ids = ' data-obid="' + ob.id + '" data-sid="' + ob.studentId + '"';
    return (
      '<div class="m-obs-card"' +
      (editable ? ' data-action="m-obs-edit"' : '') +
      ' data-sentiment="' +
      MC.esc(ob.sentiment) +
      '"' +
      ids +
      '><div class="m-obs-main"><div class="m-obs-header">' +
      typeBlock(ob.sentiment) +
      (opts.showStudent === false
        ? ''
        : '<button type="button" class="m-obs-student-name" data-action="m-obs-filter" data-filter="student:' +
          ob.studentId +
          '">' +
          MC.esc(st ? displayName(st) : 'Unknown') +
          '</button>') +
      (p.withText ? '<span class="m-obs-with">' + MC.esc(p.withText) + '</span>' : '') +
      (when ? '<span class="m-obs-time">' + MC.esc(when) + '</span>' : '') +
      '</div><div class="m-obs-text">' +
      MC.esc(ob.text) +
      '</div>' +
      (meta ? '<div class="m-obs-meta">' + meta + '</div>' : '') +
      (editable ? ObsFollowUps.cardHtml(cid, ob) : '') +
      '</div>' +
      (editable
        ? '<button type="button" class="m-obs-chev" data-action="m-obs-edit"' +
          ids +
          ' aria-label="Edit observation">\u203a</button>'
        : '') +
      '</div>'
    );
  }

  /* One student's own cards, the newest first, for their page: without the name, saying their day. One waiting on its
     Undo is left out. */
  function studentCards(cid: string, sid: string): { id: string; html: string }[] {
    var ctx = ObsCard.context(cid, { hidden: _pendingDeletes }) as ObserveCardContext;
    return getStudentQuickObs(cid, sid)
      .filter(function (ob) {
        return !isPending(ob.id);
      })
      .map(function (ob) {
        var full = Object.assign({ studentId: sid }, ob);
        return { id: ob.id, html: cardHtml(cid, full, ctx, { showStudent: false, when: 'date' }) };
      });
  }

  /* ── Observation Feed Screen ────────────────────────────────── */
  function renderFeed(cid: string) {
    var nav = MC.tabBar(cid, { id: 'obs-feed' });

    // The sweep, then each student's face in alphabetical order (a teacher
    // finds a face by where it is, so the row never reorders itself).
    var students = sortStudents(getStudents(cid).slice(), 'alpha') as FvStudent[];
    var faces =
      '<div class="m-obs-faces">' +
      '<button type="button" class="m-obs-face m-obs-face-sweep" data-action="m-sweep-start">' +
      '<span class="m-obs-face-dot">' +
      SWEEP_ICON +
      '</span>Sweep</button>';
    students.forEach(function (st) {
      faces +=
        '<button type="button" class="m-obs-face" data-action="m-obs-quick-menu" data-sid="' +
        st.id +
        '"><span class="m-obs-face-dot" style="background:' +
        MC.avatarColor(st.id) +
        '">' +
        MC.esc(MC.avatarInitials(st)) +
        '</span>' +
        MC.esc(st.preferred || st.firstName || displayName(st)) +
        '</button>';
    });
    faces += '</div>';

    // One track of five: All and the four types.
    var track =
      '<div class="m-segmented m-obs-track" role="group" aria-label="Show">' +
      '<button type="button" class="m-seg-btn m-seg-active" aria-pressed="true" data-action="m-obs-filter" data-filter="all">All</button>';
    Object.keys(OBS_SENTIMENTS).forEach(function (key) {
      track +=
        '<button type="button" class="m-seg-btn" aria-pressed="false" data-action="m-obs-filter" data-filter="sentiment:' +
        key +
        '">' +
        MC.esc((OBS_SENTIMENTS as Record<string, { label: string }>)[key].label) +
        '</button>';
    });
    track += '</div>';

    // The cards grouped by day, the newest first page of them
    _feedShown = FEED_PAGE;
    var cardHTML = _renderObsCards(cid, getAllQuickObs(cid), 'all');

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
  function _feedList(allObs: FvObservation[], filter: string) {
    var filtered = allObs.filter(function (ob) {
      return !_pendingDeletes[ob.id];
    });

    if (filter && filter !== 'all') {
      if (filter.indexOf('student:') === 0) {
        var sid = filter.substring(8);
        filtered = filtered.filter(function (ob) {
          return ob.studentId === sid;
        });
      } else if (filter.indexOf('sentiment:') === 0) {
        var sent = filter.substring(10);
        filtered = filtered.filter(function (ob) {
          return ob.sentiment === sent;
        });
      } else if (filter.indexOf('dim:') === 0) {
        var dim = filter.substring(4);
        filtered = filtered.filter(function (ob) {
          return ob.dims && ob.dims.indexOf(dim) >= 0;
        });
      }
    }

    // Sort newest first
    filtered.sort(function (a, b) {
      return new Date(b.created).getTime() - new Date(a.created).getTime();
    });
    return filtered;
  }

  // The cards from `from` up to `to`, each day's header once (a page that
  // starts mid-day goes on under the day already shown).
  // html-safe: fixed markup, the escaped day label, and cardHtml (checked above).
  function _feedCardsHtml(cid: string, list: FvObservation[], from: number, to: number) {
    var ctx = ObsCard.context(cid, { hidden: _pendingDeletes }) as ObserveCardContext;
    var html = '';
    var lastGroup = from > 0 ? dayLabel(ObsCard.obDay(list[from - 1])) : '';
    list.slice(from, to).forEach(function (ob) {
      var group = dayLabel(ObsCard.obDay(ob));
      if (group !== lastGroup) {
        html += '<h2 class="m-obs-day">' + MC.esc(group) + '</h2>';
        lastGroup = group;
      }
      html += cardHtml(cid, ob, ctx);
    });
    return html;
  }

  // html-safe: fixed words and numbers.
  function _feedMoreHtml(shown: number, total: number) {
    if (shown >= total) return '';
    return '<div class="m-obs-more-wrap"><button type="button" class="m-obs-more">Show More</button></div>';
  }

  // html-safe: the empty state is fixed markup; the rest is _feedCardsHtml and _feedMoreHtml.
  function _renderObsCards(cid: string, allObs: FvObservation[], filter: string) {
    var list = _feedList(allObs, filter);
    if (!list.length) {
      return '<div class="m-empty"><div class="m-empty-title">No observations</div><div class="m-empty-subtitle">Tap + to record one</div></div>';
    }
    var shown = Math.min(_feedShown, list.length);
    return _feedCardsHtml(cid, list, 0, shown) + _feedMoreHtml(shown, list.length);
  }

  /* Show More: the next page of cards goes under the ones drawn; nothing
     above them is drawn again. */
  function showMore(cid: string) {
    var container = document.getElementById('m-obs-cards');
    if (!container) return;
    var list = _feedList(getAllQuickObs(cid), _activeFilter);
    var from = Math.min(_feedShown, list.length);
    _feedShown = from + FEED_PAGE;
    var to = Math.min(_feedShown, list.length);
    var more = container.querySelector('.m-obs-more-wrap');
    if (more) more.remove();
    // html-safe: _feedCardsHtml and _feedMoreHtml are checked above.
    container.insertAdjacentHTML('beforeend', _feedCardsHtml(cid, list, from, to) + _feedMoreHtml(to, list.length));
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
    var allObs = getAllQuickObs(cid);
    var container = document.getElementById('m-obs-cards');
    if (container) {
      container.innerHTML = _renderObsCards(cid, allObs, filter);
    }
  }

  /* ── The observation sheet (D3) ───────────────────────────────
     One form on the phone, for a new observation and for an edit. An iOS
     form sheet: Cancel / name / Save in the top bar, the types as tabs in a
     folder band, the note box, settings-style rows that open pickers
     (Student and the links for a new note; Context), tags as chips with
     "+ Add Tag", and Delete Observation last when editing. The pickers
     replace the form inside the same sheet. */
  function shortName(st: FvStudent | null | undefined) {
    if (!st) return 'Student';
    var first = st.preferred || st.firstName || displayName(st);
    return st.lastName ? first + ' ' + st.lastName.charAt(0) + '.' : first;
  }

  function _quotedNoticeHtml(label: string | null) {
    if (!label) return '';
    var lead = label === 'Quoted' ? 'Quoted in a report.' : label + '.';
    return (
      '<div class="obs-notice" role="note"><b>' +
      MC.esc(lead) +
      '</b> Changes here show in ' +
      (/Reports /.test(label) ? 'those reports.' : 'that report.') +
      '</div>'
    );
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

  // html-safe: _rowHtml escapes the value; id, kind and key are our constants; obsPrivateLabelHtml is constant markup.
  function _contextRowHtml() {
    // An observation from a reflection keeps its context for good
    // (updateQuickOb refuses to change it): a fixed row, no picker.
    if (_contextFixed()) {
      return (
        '<div class="m-edit-row m-form-row m-edit-row-fixed" id="m-obs-ctx-row">' +
        '<span class="m-edit-row-k">Context</span><span class="m-edit-row-v">' +
        obsPrivateLabelHtml({ context: _selectedContext }) +
        '</span></div>'
      );
    }
    var c = _selectedContext && (OBS_CONTEXTS as Record<string, { label: string }>)[_selectedContext];
    return _rowHtml('m-obs-ctx-row', 'context', 'Context', c ? _title(c.label) : '');
  }

  function _studentRowValue() {
    var cid = getActiveCourse();
    var students = getStudents(cid) as FvStudent[];
    var names = _selectedStudents.map(function (sid) {
      return shortName(
        students.find(function (s) {
          return s.id === sid;
        }),
      );
    });
    if (!names.length) return '';
    if (names.length <= 2) return names.join(', ');
    return names.length + ' students';
  }

  function _assessmentTitle(cid: string, aid: string | null) {
    var a = ((getAssignedAssessments(cid) || []) as FvAssessment[]).find(function (x) {
      return x.id === aid;
    });
    return a ? a.title || 'Assessment' : '';
  }

  /* The rows only a new note has: Student first; Assessment and Competency last (they were + Link on the strip).
     No Level (Colin, Dec 6 2026). */
  function _studentRowHtml() {
    return _rowHtml('m-obs-stu-row', 'students', 'Student', _studentRowValue());
  }
  function _linkRowsHtml(cid: string) {
    var h =
      _rowHtml('m-obs-asm-row', 'assessment', 'Assessment', _assessmentTitle(cid, _selectedAssessment)) +
      _rowHtml(
        'm-obs-comp-row',
        'competency',
        'Competency',
        _selectedCompetency ? ObsCapture.competencyLabel(cid, _selectedCompetency) || 'Competency' : '',
      );
    return '<div id="m-obs-link-rows">' + h + '</div>';
  }

  function _refreshRows() {
    var cid = getActiveCourse();
    var map: Record<string, () => string> = {
      'm-obs-ctx-row': _contextRowHtml,
      'm-obs-stu-row': _studentRowHtml,
      'm-obs-link-rows': function () {
        return _linkRowsHtml(cid);
      },
    };
    Object.keys(map).forEach(function (id) {
      var el = document.getElementById(id);
      // html-safe: map holds _contextRowHtml, _studentRowHtml and _linkRowsHtml, all _rowHtml rows that escape their value.
      if (el) el.outerHTML = map[id]();
    });
    var title = document.querySelector('#m-obs-edit .m-edit-form .m-edit-title');
    if (title && !_editingObId) title.textContent = _newTitle();
    _updateSubmitState();
  }

  function _newTitle() {
    if (_selectedStudents.length !== 1) return 'New Observation';
    var st = (getStudents(getActiveCourse()) as FvStudent[]).find(function (s) {
      return s.id === _selectedStudents[0];
    });
    return shortName(st);
  }

  function _tagLabel(t: string) {
    return typeof resolveTag === 'function' ? resolveTag(t).label : (OBS_LABELS as Record<string, string>)[t] || t;
  }

  // html-safe: tag keys and labels go through MC.esc; obsTagColor returns only constant colours.
  function _tagChipsHtml() {
    return (
      _selectedDims
        .map(function (t) {
          return (
            '<span class="obs-tag-chip m-edit-tag"><span class="dim-dot" style="background:' +
            obsTagColor(t) +
            '"></span>' +
            MC.esc(_tagLabel(t)) +
            '<button type="button" class="obs-tag-chip-x" data-action="m-obs-dim" data-val="' +
            MC.esc(t) +
            '" aria-label="Remove ' +
            MC.esc(_tagLabel(t)) +
            '">&times;</button></span>'
          );
        })
        .join('') +
      '<button type="button" class="obs-add m-edit-tag" data-action="m-obs-picker" data-kind="tags">+ Add Tag</button>'
    );
  }

  /* ob is null for a new observation. */
  function _editSheetHtml(
    cid: string,
    ob: FvObservation | null,
    st: FvStudent | null | undefined,
    quoted: string | null,
  ) {
    var isNew = !ob;
    return (
      '<div class="m-obs-edit" id="m-obs-edit">' +
      '<div class="m-edit-form"><div class="m-edit-top">' +
      '<button type="button" class="m-edit-cancel" data-action="m-obs-edit-cancel">Cancel</button>' +
      '<div class="m-edit-title">' +
      MC.esc(isNew ? _newTitle() : shortName(st)) +
      '</div><span class="m-edit-top-sp" aria-hidden="true"></span></div>' +
      ObsCard.typeBandHtml({
        value: _selectedSentiment,
        tabAttrs: function (k: string) {
          return 'data-action="m-obs-sentiment" data-val="' + k + '"';
        },
      }) +
      '<div class="m-edit-body">' +
      (isNew ? _studentRowHtml() : _quotedNoticeHtml(quoted)) +
      '<textarea class="m-sheet-textarea m-edit-text" id="m-obs-text" aria-label="Observation" placeholder="What did you notice?" rows="3">' +
      MC.esc(isNew ? _newDraft : (ob as FvObservation).text || '') +
      '</textarea>' +
      _contextRowHtml() +
      '<div class="m-sheet-label m-edit-label" id="m-obs-tags-label">Tags</div>' +
      '<div class="m-edit-tags" id="m-obs-edit-tags" role="group" aria-labelledby="m-obs-tags-label">' +
      _tagChipsHtml() +
      '</div>' +
      (isNew ? '' : ObsFollowUps.panelHtml(cid, ob as FvObservation)) +
      (isNew
        ? '<label class="m-edit-switch m-form-row"><span class="m-edit-row-k">Also Save as Starter</span>' +
          '<input type="checkbox" role="switch" id="m-obs-save-starter"></label>' +
          _linkRowsHtml(cid)
        : '<button type="button" class="m-obs-sheet-delete" data-action="m-obs-delete" data-obid="' +
          (ob as FvObservation).id +
          '" data-sid="' +
          (ob as FvObservation).studentId +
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

  function _pickerRowsHtml(kind: string, cid: string) {
    var rows = '';
    if (kind === 'context') {
      Object.keys(OBS_CONTEXTS).forEach(function (k) {
        rows += _pickRow(
          kind,
          k,
          _title((OBS_CONTEXTS as Record<string, { label: string }>)[k].label),
          _selectedContext === k,
        );
      });
      rows += _pickRow(kind, '', 'None', !_selectedContext, { none: true });
    } else if (kind === 'tags') {
      ObsCapture.tagMenuItems(cid).forEach(function (item: ObsCapTagMenuItem) {
        if (item.type === 'section') rows += '<div class="m-pick-section">' + MC.esc(_title(item.label)) + '</div>';
        else rows += _pickRow(kind, item.key, item.label, _selectedDims.indexOf(item.key) >= 0, { dot: item.color });
      });
    } else if (kind === 'students') {
      rows +=
        '<input type="search" class="m-pick-search" data-pick-search placeholder="Search students" aria-label="Search students">';
      (sortStudents(getStudents(cid).slice(), 'alpha') as FvStudent[]).forEach(function (st) {
        var name = displayName(st);
        rows += _pickRow(kind, st.id, name, _selectedStudents.indexOf(st.id) >= 0, { search: name });
      });
    } else if (kind === 'assessment') {
      rows +=
        '<input type="search" class="m-pick-search" data-pick-search placeholder="Search assessments" aria-label="Search assessments">';
      ((getAssignedAssessments(cid) || []) as FvAssessment[]).forEach(function (a) {
        var title = a.title || 'Untitled';
        var date = a.date ? parseLocalDate(a.date).toLocaleDateString('en-CA', { month: 'short', day: 'numeric' }) : '';
        rows += _pickRow(kind, a.id, title, _selectedAssessment === a.id, { search: title, meta: date });
      });
      rows += _pickRow(kind, '', 'None', !_selectedAssessment, { none: true });
    } else if (kind === 'competency') {
      rows +=
        '<input type="search" class="m-pick-search" data-pick-search placeholder="Search competencies" aria-label="Search competencies">';
      ObsCapture.competencyItems(cid).forEach(function (
        c: ObsCapCompetencyMenuItem,
        i: number,
        all: { label?: string; type?: string }[],
      ) {
        var next = all[i + 1] || {};
        // A heading over one competency of the same name only says it twice.
        var twice = next.label === c.label && !(all[i + 2] && all[i + 2].type !== 'section');
        if (c.type !== 'section')
          rows += _pickRow(kind, c.id, c.label, _selectedCompetency === c.id, { search: c.label });
        else if (!twice) rows += '<div class="m-pick-section">' + MC.esc(c.label) + '</div>';
      });
      rows += _pickRow(kind, '', 'None', !_selectedCompetency, { none: true });
    }
    return rows;
  }

  /* A picker inside the sheet, in place of the form. */
  function openPicker(kind: string) {
    if (kind === 'context' && _contextFixed()) return;
    var form = document.querySelector('#m-obs-edit .m-edit-form') as HTMLElement | null;
    var pick = document.getElementById('m-obs-edit-picker') as HTMLElement | null;
    if (!form || !pick) return;
    var cid = getActiveCourse();
    pick.setAttribute('data-kind', kind);
    // html-safe: PICKER_TITLE is a constant map; _pickerRowsHtml's rows (_pickRow) escape every value and label; dots are obsTagColor constants.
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
      _pickerRowsHtml(kind, cid) +
      '</div>';
    form.hidden = true;
    pick.hidden = false;
    var first = pick.querySelector('[aria-checked="true"]') || pick.querySelector('.m-pick-row');
    if (first) (first as HTMLElement).focus();
  }

  /* Editing an observation from a reflection: its context stays. */
  function _contextFixed() {
    return !!_editingObId && isReflectionObservation({ context: _selectedContext });
  }

  /* A tap in a picker: one-choice pickers close, the others tick. */
  function pick(kind: string, val: string, btn: HTMLElement | null | undefined) {
    if (kind === 'context') {
      if (!_contextFixed()) _selectedContext = val || null;
    } else if (kind === 'assessment') _selectedAssessment = val || null;
    else if (kind === 'competency') {
      if (_selectedCompetency !== (val || null)) _selectedLevel = null;
      _selectedCompetency = val || null;
    } else if (kind === 'tags') toggleDim(val);
    else if (kind === 'students') {
      var i = _selectedStudents.indexOf(val);
      if (i >= 0) _selectedStudents.splice(i, 1);
      else _selectedStudents.push(val);
    }
    if (PICKER_MULTI[kind]) {
      var on = kind === 'tags' ? _selectedDims.indexOf(val) >= 0 : _selectedStudents.indexOf(val) >= 0;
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
    // presetSid: one student's id, or a list of them (the students who have not seen a bulletin).
    _selectedStudents = Array.isArray(presetSid) ? presetSid.slice() : presetSid ? [presetSid] : [];
    MC.presentSheet(_editSheetHtml(cid, null, null, null), {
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
    var obs = getStudentQuickObs(cid, sid);
    var ob = obs.find(function (o) {
      return o.id === obId;
    });
    if (!ob) {
      MC.showToast('Observation not found');
      return;
    }

    _editingObId = obId;
    _editingSid = sid;
    _selectedStudents = [sid];
    _selectedSentiment = ob.sentiment || null;
    _selectedContext = ob.context || null;
    _selectedDims = (ob.dims || []).slice();

    var full = Object.assign({ studentId: sid }, ob);
    var student = (getStudents(cid) as FvStudent[]).find(function (s) {
      return s.id === sid;
    });
    var quoted = ObsCard.parts(full, ObsCard.context(cid)).quoted;
    MC.presentSheet(_editSheetHtml(cid, full, student, quoted), { onClose: resetSheetState });
    _focusWords();
  }

  /* ── Sheet state management ─────────────────────────────────── */
  var _selectedStudents: string[] = [];
  var _selectedSentiment: string | null = null;
  var _selectedContext: string | null = null;
  var _selectedDims: string[] = [];
  var _selectedAssessment: string | null = null;
  var _selectedCompetency: string | null = null;
  var _selectedLevel: number | null = null;
  var _saved = false;

  var _editingObId: string | null = null; // non-null = edit mode
  var _editingSid: string | null = null;

  function resetSheetState() {
    _selectedStudents = [];
    _selectedSentiment = null;
    _selectedContext = null;
    _selectedDims = [];
    _selectedAssessment = null;
    _selectedCompetency = null;
    _selectedLevel = null;
    _saved = false;
    _editingObId = null;
    _editingSid = null;
  }

  function toggleStudentPicker() {
    var wrap = document.getElementById('m-obs-student-list-wrap');
    if (wrap) wrap.style.display = wrap.style.display === 'none' ? '' : 'none';
  }

  function selectStudent(sid: string) {
    var idx = _selectedStudents.indexOf(sid);
    if (idx >= 0) {
      _selectedStudents.splice(idx, 1);
    } else {
      _selectedStudents.push(sid);
    }
    _updateStudentPicker();
    _updateSubmitState();
  }

  function filterStudentPicker(query: string) {
    var items = document.querySelectorAll('#m-obs-student-options .m-picker-item');
    var q = (query || '').toLowerCase();
    (items as NodeListOf<HTMLElement>).forEach(function (item) {
      var name = (item.textContent as string).toLowerCase();
      item.style.display = name.indexOf(q) >= 0 ? '' : 'none';
    });
  }

  function _updateStudentPicker() {
    var picker = document.getElementById('m-obs-student-picker');
    if (!picker) return;
    var cid = getActiveCourse();
    var students = getStudents(cid) as FvStudent[];
    if (!_selectedStudents.length) {
      picker.innerHTML = '<span class="m-student-picker-placeholder">Select student...</span>';
    } else {
      // html-safe: names go through MC.esc; sid is a student id.
      picker.innerHTML = _selectedStudents
        .map(function (sid) {
          var st = students.find(function (s) {
            return s.id === sid;
          });
          return (
            '<span class="m-student-chip">' +
            MC.esc(st ? displayName(st) : sid) +
            ' <span class="m-student-chip-remove" data-action="m-obs-remove-student" data-sid="' +
            sid +
            '">✕</span></span>'
          );
        })
        .join('');
    }
    // Update checkmarks
    document.querySelectorAll('#m-obs-student-options .m-picker-item').forEach(function (item) {
      var sid = item.getAttribute('data-sid') as string;
      var selected = _selectedStudents.indexOf(sid) >= 0;
      item.classList.toggle('m-picker-selected', selected);
      (item.querySelector('.m-picker-check') as HTMLElement).textContent = selected ? '✓' : '';
    });
  }

  function setSentiment(val: string) {
    _selectedSentiment = _selectedSentiment === val ? null : val;
    var sheet = document.getElementById('m-obs-edit') as HTMLElement | null;
    if (sheet) ObsCard.syncTypeBand(sheet, _selectedSentiment);
  }

  function setContext(val: string) {
    if (_contextFixed()) return;
    _selectedContext = _selectedContext === val ? null : val;
    var row = document.getElementById('m-obs-ctx-row');
    if (row) row.outerHTML = _contextRowHtml();
  }

  function toggleDim(val: string) {
    var idx = _selectedDims.indexOf(val);
    if (idx >= 0) _selectedDims.splice(idx, 1);
    else _selectedDims.push(val);
    _refreshEditTags();
  }

  function _updateSubmitState() {
    var btn = document.getElementById('m-obs-submit') as HTMLButtonElement | null;
    var text = document.getElementById('m-obs-text') as HTMLTextAreaElement | null;
    if (btn) {
      btn.disabled = !_selectedStudents.length || !(text && text.value.trim());
      if (text && !_editingObId) _newDraft = text.value;
    }
  }

  function saveObservation(cid: string) {
    var text = ((document.getElementById('m-obs-text') || {}) as { value?: string }).value || '';
    var isEdit = _editingObId && _editingSid;
    if (!isEdit) {
      // @name, #tag and !type work here as they do on the strip.
      var parsed = ObsCapture._helpers.parseShorthand(text, {
        students: ObsCapture._helpers.studentList(cid),
        tags: ObsCapture.tagMenuItems(cid),
      });
      parsed.studentIds.forEach(function (id: string) {
        if (_selectedStudents.indexOf(id) < 0) _selectedStudents.push(id);
      });
      parsed.dims.forEach(function (k: string) {
        if (_selectedDims.indexOf(k) < 0) _selectedDims.push(k);
      });
      if (parsed.sentiment) _selectedSentiment = parsed.sentiment;
      text = parsed.text;
    }
    if (!text.trim()) return;

    // P7.1: gate the success toast on the underlying persistence result so
    // a silent LS-quota failure can't pretend the observation was saved.
    var allOk = true;
    var sids = _selectedStudents.slice();
    var sentiment = _selectedSentiment;
    if (isEdit) {
      var okU = updateQuickOb(cid, _editingSid, _editingObId, {
        text: text.trim(),
        dims: _selectedDims,
        sentiment: _selectedSentiment,
        context: _selectedContext,
      });
      if (okU === false) allOk = false;
    } else {
      if (!sids.length) return;
      var ac = _selectedAssessment
        ? { assessmentId: _selectedAssessment, assessmentTitle: _assessmentTitle(cid, _selectedAssessment) }
        : null;
      var link = _selectedCompetency ? { competencyId: _selectedCompetency, level: _selectedLevel } : null;
      // "Also Save as Starter": the starter is saved first, so this
      // observation counts as written from it.
      var starterId: string | null = null;
      var saveStarter = document.getElementById('m-obs-save-starter') as HTMLInputElement | null;
      if (saveStarter && saveStarter.checked && typeof addObservationTemplate === 'function') {
        var tpl = addObservationTemplate(null, {
          text: text.trim(),
          sentiment: _selectedSentiment,
          context: _selectedContext,
          dims: _selectedDims.slice(),
        });
        if (tpl) starterId = tpl.id;
      }
      sids.forEach(function (sid) {
        var okA = addQuickOb(
          cid,
          sid,
          text.trim(),
          _selectedDims.slice(),
          _selectedSentiment,
          _selectedContext,
          ac ? Object.assign({}, ac) : null,
          link,
          starterId,
        );
        if (okA === false) allOk = false;
      });
    }

    MC.haptic();
    if (!allOk) {
      MC.showToast("Couldn't save — local storage full. Try again after freeing space.");
      return;
    }
    _saved = true;
    if (!isEdit) _newDraft = '';
    _refreshFeed(cid, !isEdit);
    // A new concern offers to flag the students who aren't flagged yet.
    var toFlag =
      !isEdit && sentiment === 'concern' && typeof isStudentFlagged === 'function'
        ? sids.filter(function (sid) {
            return !isStudentFlagged(cid, sid);
          })
        : [];
    if (toFlag.length) {
      _showFlagOffer(cid, toFlag);
      return;
    }
    MC.dismissSheet();
    resetSheetState();
    MC.showToast(isEdit ? 'Observation updated' : 'Observation saved');
  }

  function _showFlagOffer(cid: string, sids: string[]) {
    var pickEl = document.getElementById('m-obs-edit-picker') as HTMLElement | null;
    var form = document.querySelector('#m-obs-edit .m-edit-form') as HTMLElement | null;
    if (!pickEl || !form) return;
    var students = getStudents(cid) as FvStudent[];
    // html-safe: names go through MC.esc; sid is a student id.
    pickEl.innerHTML =
      '<div class="m-edit-top"><span class="m-edit-top-sp"></span><div class="m-edit-title">Concern Added</div>' +
      '<button type="button" class="m-edit-save" data-action="m-obs-flag-done">Done</button></div>' +
      '<div class="m-flag-offer"><p>Flag the student so the concern stays in view?</p>' +
      sids
        .map(function (sid) {
          var st = students.find(function (s) {
            return s.id === sid;
          });
          return (
            '<button type="button" class="m-flag-btn" data-action="m-obs-flag" data-sid="' +
            sid +
            '">Flag ' +
            MC.esc(st ? st.preferred || st.firstName || displayName(st) : 'Student') +
            '</button>'
          );
        })
        .join('') +
      '<button type="button" class="m-flag-not-now" data-action="m-obs-flag-done">Not Now</button></div>';
    form.hidden = true;
    pickEl.hidden = false;
  }

  function flagFromSheet(cid: string, sid: string, btn: HTMLElement | null | undefined) {
    if (typeof isStudentFlagged === 'function' && !isStudentFlagged(cid, sid) && typeof toggleFlag === 'function') {
      toggleFlag(cid, sid);
    }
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

  function deleteObservation(cid: string, sid: string, obId: string) {
    deleteQuickOb(cid, sid, obId);
    _refreshFeed(cid, false);
  }

  /* One tap hides the card and offers Undo for six seconds; the delete
     reaches the data layer when that time is up. */
  function holdDelete(cid: string, sid: string | null, obId: string | null, asked?: boolean) {
    if (!obId || !sid || _pendingDeletes[obId]) return;
    // One with follow-ups asks first; a swiped card goes back meanwhile.
    if (!asked && getObservationFollowUps(cid, obId).length) {
      _refreshFeed(cid, false);
      return ObsFollowUps.confirmDelete(cid, obId, function () {
        holdDelete(cid, sid, obId, true);
      });
    }
    MC.haptic();
    _pendingDeletes[obId] = setTimeout(function () {
      delete _pendingDeletes[obId];
      deleteObservation(cid, sid, obId);
    }, UNDO_MS);
    _refreshFeed(cid, false);
    MC.showToast('Observation deleted', {
      duration: UNDO_MS,
      onUndo: function () {
        if (!_pendingDeletes[obId]) return;
        clearTimeout(_pendingDeletes[obId]);
        delete _pendingDeletes[obId];
        _refreshFeed(cid, false);
      },
    });
  }

  /* ── Quick-post starters ───────────────────────────────────── */
  /* The teacher's sentence starters, most used first (edited on My
     Sentence Starters on a computer, or added with "Also Save as Starter").
     A teacher with none gets the six suggestions, which work the same way
     but are never saved as their own.
     → { items: [{ key, text, sentiment, context, dims }], suggested } */
  function quickStarters() {
    var own = (typeof getObservationTemplatesByUse === 'function' ? getObservationTemplatesByUse() : []).filter(
      function (t) {
        return t && t.text;
      },
    );
    if (own.length) {
      return {
        suggested: false,
        items: own.map(function (t) {
          return { key: t.id, text: t.text, sentiment: t.sentiment, context: t.context, dims: t.dims || [] };
        }),
      };
    }
    var six = typeof OBS_STARTER_SUGGESTIONS !== 'undefined' ? OBS_STARTER_SUGGESTIONS : [];
    return {
      suggested: true,
      items: six.map(function (t, i) {
        return { key: 'suggested-' + i, text: t.text, sentiment: t.sentiment, context: t.context, dims: t.dims || [] };
      }),
    };
  }

  function _findQuickStarter(cid: string, key: string) {
    var items = quickStarters().items;
    var want = typeof resolveObservationTemplateId === 'function' ? resolveObservationTemplateId(cid, key) : key;
    return items.find(function (t) {
      return t.key === key || t.key === want;
    });
  }

  /* Tap a student: their name, then one-tap starter rows with the type
     block in the feed's 74 px column, and "Write Your Own…" last, which
     opens the observation sheet for that student. */
  function presentQuickMenu(cid: string, sid: string) {
    var students = getStudents(cid) as FvStudent[];
    var st = students.find(function (s) {
      return s.id === sid;
    });
    if (!st) return;

    var html =
      '<div class="m-quick-top">' +
      '<div class="m-quick-title" id="m-quick-title">' +
      MC.esc(displayName(st)) +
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
    var tmpl = _findQuickStarter(cid, templateKey);
    if (!tmpl) return;

    try {
      var fromStarter = /^suggested-/.test(tmpl.key) ? null : tmpl.key;
      addQuickOb(
        cid,
        sid,
        tmpl.text,
        (tmpl.dims || []).slice(),
        tmpl.sentiment || null,
        tmpl.context || null,
        null,
        null,
        fromStarter,
      );
    } catch (e) {
      MC.dismissSheet();
      MC.showToast('Failed to save \u2014 try again');
      return;
    }
    var mine = getQuickObs(cid)[sid] || [];
    var postedId = mine.length ? mine[mine.length - 1].id : null;
    MC.haptic();
    MC.dismissSheet();
    _refreshFeed(cid, true);
    // A misfired tap can be taken back.
    MC.showToast('Observation added', {
      duration: UNDO_MS,
      onUndo: function () {
        if (!postedId) return;
        deleteQuickOb(cid, sid, resolveObservationId(cid, postedId));
        _refreshFeed(cid, false);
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
        holdDelete(getActiveCourse(), sid, obId);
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
        showMore(getActiveCourse());
    });
  }

  function _refreshFeed(cid: string, highlightFirst: boolean) {
    var allObs = getAllQuickObs(cid);
    var container = document.getElementById('m-obs-cards');
    if (container) {
      container.innerHTML = _renderObsCards(cid, allObs, _activeFilter);
      if (highlightFirst) {
        var first = container.querySelector('.m-obs-card');
        if (first) first.classList.add('m-post-new');
      }
    }
    // A student's page lists the same cards.
    if (window.MStudentDetail && MStudentDetail.refreshEvidence) MStudentDetail.refreshEvidence(cid);
  }

  function isPending(obId: string) {
    return !!_pendingDeletes[obId];
  }

  return {
    renderFeed: renderFeed,
    isPending: isPending,
    applyFilter: applyFilter,
    showMore: showMore,
    presentNewObsSheet: presentNewObsSheet,
    resetSheetState: resetSheetState,
    toggleStudentPicker: toggleStudentPicker,
    selectStudent: selectStudent,
    filterStudentPicker: filterStudentPicker,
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
