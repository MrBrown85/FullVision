// @ts-check
/* assign-form-card.js: the Student Work card's rows and its "<First Name> Sees" buttons on New Assessment and Edit
   Assessment (docs/plans/student-work-card-plan.md, slice F1; board "Student Work on the Assessment Form", Main).

   At rest one row, "Do Students Send You Their Work?" No / Yes. On Yes: What Can They Send? (five ticks: Photos,
   Files, Text Editor, Recording, Link; the last one on cannot be turned off), Maximum Length under a recording, Can
   Students Send It Late? with its Assignment Close Date, and Can Students Read Your Feedback?. One answer column; a
   line icon before each top question; follow-ups indented; a hairline between groups only.

   The answers are pageState._formWork (teacher/assign-form-work.js), seeded by teacher/assign-form-rec.js. A press
   comes here first (press); this file never saves. Text reaches the HTML only through esc. */
import { esc } from '../shared/html.js';

export const AssignFormCard = (function () {
  'use strict';
  var win = /** @type {any} */ (window);

  var SVG =
    '<svg aria-hidden="true" focusable="false" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">';
  var TICK =
    '<span class="af-sw-box" aria-hidden="true"><svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2.5 6.2l2.4 2.4 4.6-5"></path></svg></span>';
  /** @type {Record<string, string>} */
  var ICON = {
    send: '<path d="M14.5 1.5L7 9"></path><path d="M14.5 1.5l-4.5 13-3-5.5-5.5-3z"></path>',
    photos:
      '<rect x="1.5" y="2.5" width="13" height="11" rx="1.5"></rect><circle cx="5.5" cy="6.5" r="1.25"></circle><path d="M14.5 10.5l-3.5-3.5-6.5 6.5"></path>',
    files:
      '<path d="M9.5 1.5H4a1 1 0 0 0-1 1v11a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1V5z"></path><path d="M9.5 1.5V5H13"></path><path d="M5.5 8.5h5M5.5 11h3.5"></path>',
    writing: '<path d="M11.5 1.5l3 3L5 14H2v-3L11.5 1.5z"></path>',
    recording:
      '<rect x="6" y="1.5" width="4" height="8" rx="2"></rect><path d="M3.5 7.5a4.5 4.5 0 0 0 9 0"></path><path d="M8 12v2.5"></path>',
    link: '<path d="M6.8 9.2a2.8 2.8 0 0 0 4 0l2.4-2.4a2.8 2.8 0 0 0-4-4l-.9.9"></path><path d="M9.2 6.8a2.8 2.8 0 0 0-4 0l-2.4 2.4a2.8 2.8 0 0 0 4 4l.9-.9"></path>',
    late: '<circle cx="8" cy="8" r="6"></circle><path d="M8 4.5V8l2.5 1.5"></path>',
    see: '<path d="M1.5 8S4 3.5 8 3.5 14.5 8 14.5 8 12 12.5 8 12.5 1.5 8 1.5 8z"></path><circle cx="8" cy="8" r="2"></circle>',
    people:
      '<circle cx="6" cy="5.5" r="2.5"></circle><path d="M1.5 13.5a4.5 4.5 0 0 1 9 0"></path><path d="M10.5 3.2a2.5 2.5 0 0 1 0 4.6"></path><path d="M12 9.6a4.5 4.5 0 0 1 2.5 3.9"></path>',
  };
  var KINDS = [
    ['photos', 'Photos'],
    ['files', 'Files'],
    ['writing', 'Text Editor'],
    ['recording', 'Recording'],
    ['link', 'Link'],
  ];
  // Where a length starts when the teacher first asks for one (the board's 8).
  var START_MINUTES = 8;

  /** @param {string} name */
  function icon(name) {
    return SVG + ICON[name] + '</svg>';
  }

  /** Can Photos, Text Editor and a Link alone be kept? (teacher/assign-form-rec.js) */
  function kindsLive() {
    return win.AssignFormRec.kindsLive();
  }

  /** What the piece takes, as the form stands. Recording and Link only where the recording rows are on.
      @param {any} w @returns {Record<string, boolean>} */
  function kinds(w) {
    var rec = 'takes_recording' in w;
    var live = kindsLive();
    return {
      photos: w.takes_photos !== false,
      files: w.students_send === 'photos_files',
      writing: w.takes_writing !== false,
      recording: rec && w.takes_recording === true,
      link: rec && w.takes_link === true && (live || w.takes_recording === true),
    };
  }

  /** @param {any} k */
  function countOn(k) {
    return Object.keys(k).filter(function (n) {
      return k[n];
    }).length;
  }

  /** Can this tick be pressed now? @param {string} name @param {any} w */
  function pressable(name, w) {
    var k = kinds(w);
    if (k[name] && countOn(k) === 1) return false;
    if (kindsLive()) return true;
    if (name === 'photos' || name === 'writing') return false;
    return name !== 'link' || k.recording;
  }

  /* ── The rows ──────────────────────────────────────────────────────────── */

  /** No first, then Yes. @param {string} field @param {string} labelId @param {string[][]} choices @param {string} on */
  function segHtml(field, labelId, choices, on) {
    return (
      '<div class="seg af-sw-seg" role="radiogroup" aria-labelledby="' +
      labelId +
      '">' +
      choices
        .map(function (c) {
          var is = c[0] === on;
          return (
            '<button type="button" class="seg-btn' +
            (is ? ' active' : '') +
            '" role="radio" aria-checked="' +
            is +
            '" data-action="setFormWork" data-field="' +
            field +
            '" data-value="' +
            c[0] +
            '">' +
            esc(c[1]) +
            '</button>'
          );
        })
        .join('') +
      '</div>'
    );
  }

  /** One row: the question (with its icon on a top row), then the answer.
      @param {string} id @param {string} question @param {string} answer @param {{ icon?: string, sub?: boolean, tall?: boolean, label?: string }} o */
  function rowHtml(id, question, answer, o) {
    var q = o.label
      ? '<label class="af-sw-q" for="' + o.label + '">' + esc(question) + '</label>'
      : '<span class="af-sw-q" id="' + id + '">' + esc(question) + '</span>';
    return (
      '<div class="af-sw-row' +
      (o.sub ? ' is-sub' : '') +
      (o.tall ? ' is-tall' : '') +
      '"><span class="af-sw-ask">' +
      (o.icon ? icon(o.icon) : '') +
      q +
      '</span><div class="af-sw-answer">' +
      answer +
      '</div></div>'
    );
  }

  /** @param {any} w */
  function kindsHtml(w) {
    var k = kinds(w);
    var shown = KINDS.filter(function (c) {
      return (c[0] !== 'recording' && c[0] !== 'link') || 'takes_recording' in w;
    });
    return (
      '<div class="af-sw-kinds" role="group" aria-labelledby="af-sw-q-kinds">' +
      shown
        .map(function (c) {
          var on = !!k[c[0]];
          var locked = !pressable(c[0], w);
          return (
            '<button type="button" class="af-sw-kind' +
            (on ? ' is-on' : '') +
            '" role="checkbox" aria-checked="' +
            on +
            '"' +
            (locked ? ' aria-disabled="true"' : '') +
            ' data-action="setFormWork" data-field="kind" data-value="' +
            c[0] +
            '">' +
            icon(c[0]) +
            '<span class="af-sw-kind-name">' +
            esc(c[1]) +
            '</span>' +
            TICK +
            '</button>'
          );
        })
        .join('') +
      '</div>'
    );
  }

  /* Maximum Length: No Limit until a number is set, then N Min; In All / Each Student for a pair or a group. */
  /** @param {any} w @param {string} collab */
  function lengthHtml(w, collab) {
    var n = w.recording_minutes;
    var step =
      '<div class="af-sw-step">' +
      '<button type="button" class="af-sw-step-btn" aria-label="One Minute Less" data-action="setFormWork" data-field="rec_len" data-value="down"' +
      (n == null ? ' disabled' : '') +
      '>−</button>' +
      '<input type="text" inputmode="numeric" class="af-sw-step-val' +
      (n == null ? ' is-any' : '') +
      '" id="af-rec-minutes" data-sw-num="minutes" value="' +
      esc(n == null ? 'No Limit' : n + ' Min') +
      '">' +
      '<button type="button" class="af-sw-step-btn" aria-label="One Minute More" data-action="setFormWork" data-field="rec_len" data-value="up">+</button>' +
      '</div>';
    var per =
      collab !== 'individual' && n != null
        ? segHtml(
            'rec_per',
            'af-rec-minutes',
            [
              ['all', 'In All'],
              ['each', 'Each Student'],
            ],
            w.recording_minutes_per === 'each' ? 'each' : 'all',
          )
        : '';
    return rowHtml('af-sw-q-len', 'Maximum Length', step + per, { sub: true, label: 'af-rec-minutes' });
  }

  /* Can Students Send It Late?: No is stop; Yes is keep (box empty) or until (a day). Until End of Term shows as Yes. */
  /** @param {any} w @param {string} due @param {string} cid */
  function lateHtml(w, due, cid) {
    var yes = w.after_due !== 'stop';
    var rows = [
      rowHtml(
        'af-sw-q-late',
        'Can Students Send It Late?',
        segHtml(
          'late',
          'af-sw-q-late',
          [
            ['no', 'No'],
            ['yes', 'Yes'],
          ],
          yes ? 'yes' : 'no',
        ),
        { icon: 'late' },
      ),
    ];
    if (yes) {
      var bad = earlyDay(w, due); // first: it takes a refused day the due date now allows
      var term = w.after_due === 'term' && typeof termLastDay === 'function' ? termLastDay(cid, due) : '';
      var day = w.after_due === 'until' ? w.accept_until || '' : term;
      var isTerm = !bad && !!term && w.after_due === 'term'; // still Until End of Term: the box says so
      rows.push(
        rowHtml(
          'af-sw-q-until',
          'Assignment Close Date (optional)',
          '<div class="af-sw-field"><div class="af-sw-date-line"><input type="date" class="af-sw-date" id="af-accept-until" data-action-change="setFormWorkUntil" min="' +
            esc(due) +
            '" value="' +
            esc(bad || day) +
            '"' +
            (bad ? ' aria-invalid="true" aria-describedby="af-accept-until-hint"' : '') +
            (isTerm ? ' aria-describedby="af-accept-until-term"' : '') +
            '>' +
            (isTerm ? '<span class="af-sw-term-tag" id="af-accept-until-term">End of Term</span>' : '') +
            '</div>' +
            (bad
              ? '<p class="af-category-hint" id="af-accept-until-hint">Choose the due date or a later day.</p>'
              : '') +
            '</div>',
          { sub: true, label: 'af-accept-until' },
        ),
      );
    }
    return groupHtml(rows, 'af-sw-q-late');
  }

  /** @param {string[]} rows @param {string} labelId */
  function groupHtml(rows, labelId) {
    return '<div class="af-sw-group" role="group" aria-labelledby="' + labelId + '">' + rows.join('') + '</div>';
  }

  /**
   * The card's list. `o.due` the form's due date ('' for none), `o.collab` Individual / Pair / Group, `o.markup`
   * whether the feedback row is offered (Demo Mode, or a class the server keeps rows for).
   * @param {any} w @param {{ due: string, collab: string, markup: boolean, cid?: string }} o
   */
  function listHtml(w, o) {
    var sending = w.students_send !== 'nothing';
    var first = [
      rowHtml(
        'af-sw-q-send',
        'Do Students Send You Their Work?',
        segHtml(
          'students_send',
          'af-sw-q-send',
          [
            ['nothing', 'No'],
            ['yes', 'Yes'],
          ],
          sending ? 'yes' : 'nothing',
        ),
        { icon: 'send' },
      ),
    ];
    if (!sending) return '<div class="af-sw-list">' + groupHtml(first, 'af-sw-q-send') + '</div>';
    first.push(rowHtml('af-sw-q-kinds', 'What Can They Send?', kindsHtml(w), { sub: true, tall: true }));
    if (kinds(w).recording) first.push(lengthHtml(w, o.collab));
    var groups = [groupHtml(first, 'af-sw-q-send')];
    if (o.due) groups.push(lateHtml(w, o.due, o.cid || ''));
    if (o.markup) {
      var see = segHtml(
        'students_see_markup',
        'af-sw-q-see',
        [
          ['no', 'No'],
          ['yes', 'Yes'],
        ],
        w.students_see_markup ? 'yes' : 'no',
      );
      groups.push(
        groupHtml([rowHtml('af-sw-q-see', 'Can Students Read Your Feedback?', see, { icon: 'see' })], 'af-sw-q-see'),
      );
    }
    return '<div class="af-sw-list">' + groups.join('') + '</div>';
  }

  /* ── Presses ───────────────────────────────────────────────────────────── */

  /** @param {string} name @param {any} w */
  function toggle(name, w) {
    if (!pressable(name, w)) return;
    var on = !kinds(w)[name];
    if (name === 'photos') w.takes_photos = on;
    else if (name === 'writing') w.takes_writing = on;
    else if (name === 'files') w.students_send = on ? 'photos_files' : 'photos';
    else if (name === 'recording') {
      w.takes_recording = on;
      // Today's data keeps a link only with a recording.
      if (!on && !kindsLive()) w.takes_link = false;
    } else if (name === 'link') w.takes_link = on;
  }

  /** @param {any} w @param {number | null} n */
  function setMinutes(w, n) {
    w.recording_minutes = n;
    w.rec_target = n == null ? 'none' : w.recording_minutes_per === 'each' ? 'each' : 'all';
  }

  /**
   * A press on the card. True when it was one of this file's (the caller draws the card again).
   * @param {string} field @param {string} value @param {any} w
   */
  function press(field, value, w) {
    if (field === 'students_send' && value === 'yes') {
      if (w.students_send === 'nothing') w.students_send = w._sendWas || 'photos_files';
    } else if (field === 'students_send' && value === 'nothing') {
      if (w.students_send !== 'nothing') w._sendWas = w.students_send;
      return false; // No changes the first row only: the ticks are kept for Yes again (the plan's Data section)
    } else if (field === 'kind') toggle(value, w);
    else if (field === 'rec_len') {
      var n = w.recording_minutes;
      if (value === 'up') setMinutes(w, n == null ? START_MINUTES : Math.min(600, n + 1));
      else setMinutes(w, n == null || n <= 1 ? null : n - 1);
    } else if (field === 'rec_typed') {
      var t = parseInt(value.replace(/\D/g, '').slice(0, 3), 10);
      setMinutes(w, isFinite(t) && t >= 1 ? Math.min(600, t) : null);
    } else if (field === 'rec_per' && (value === 'all' || value === 'each')) {
      w.recording_minutes_per = value;
      setMinutes(w, w.recording_minutes);
    } else if (field === 'late' && value === 'no') {
      w._untilBad = '';
      if (w.after_due !== 'stop') w._lateWas = { after_due: w.after_due, accept_until: w.accept_until };
      w.after_due = 'stop';
    } else if (field === 'late' && value === 'yes') {
      if (w.after_due === 'stop') Object.assign(w, w._lateWas || { after_due: 'keep', accept_until: null });
    } else return false;
    return true;
  }

  /** The Close Date as typed: a day is Until it, empty is Keep, a day before the due date is refused. @param {any} w @param {string} v @param {string} due */
  function closeDate(w, v, due) {
    w._untilBad = '';
    if (/^\d{4}-\d{2}-\d{2}$/.test(v) && due && v < due) w._untilBad = v;
    else if (/^\d{4}-\d{2}-\d{2}$/.test(v)) {
      w.after_due = 'until';
      w.accept_until = v;
    } else if (!v) {
      w.after_due = 'keep';
      w.accept_until = null;
    } else return false;
    return true;
  }

  /** A close date before the due date: one typed (the answer keeps what it held, the box shows the day and says why),
     or a set one the due date has since moved past. The server would quietly make either "stays open"; the form says
     so first and will not save until it is changed; a refused day is taken as typed once the due date allows it.
     '' when there is none. @param {any} w @param {string} due */
  function earlyDay(w, due) {
    if (!due || w.students_send === 'nothing' || w.after_due === 'stop') return '';
    if (w._untilBad && w._untilBad >= due) closeDate(w, w._untilBad, due);
    if (w._untilBad) return w._untilBad;
    return w.after_due === 'until' && w.accept_until && w.accept_until < due ? w.accept_until : '';
  }

  /** Before a save: true (and the keyboard on the box) while the close date is before the due date. @param {any} w */
  function holdSave(w) {
    var due = /** @type {any} */ (document.getElementById('af-due') || {}).value || '';
    if (!w || !document.getElementById('af-accept-until') || !earlyDay(w, due)) return false;
    /** @type {any} */ (document.getElementById('af-accept-until')).focus();
    return true;
  }

  /* The length typed into the stepper: digits are minutes, nothing (or 0) is No Limit. */
  document.addEventListener('change', function (e) {
    var el = /** @type {any} */ (e.target);
    if (!el || !el.matches || !el.matches('[data-sw-num="minutes"]')) return;
    win.AssignFormWork._setFormWork('rec_typed', String(el.value));
  });

  return {
    listHtml: listHtml,
    press: press,
    closeDate: closeDate,
    holdSave: holdSave,
    kinds: kinds,
  };
})();

window.AssignFormCard = AssignFormCard; // bridge until the classic files that read it import it
