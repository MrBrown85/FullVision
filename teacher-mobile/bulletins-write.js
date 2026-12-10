// @ts-check
/* bulletins-write.js — the markup of the phone's Write a Bulletin sheet (teacher-mobile/tab-bulletins.js reads its
   fields, handles its taps and puts this in the sheet), moved here from tab-bulletins.js's _drawWrite when Edit came
   (Dec 9 2026), so neither file grows past its size limit.

   One sheet, two uses: a new bulletin (Write a Bulletin: Announcement or Reminder, Add a File, Post) and a sent one
   (Edit Bulletin: no kind and no files to change, as on the desktop, and Save; teacher-mobile/bulletins-edit.js). */
/** @type {any} */ (window).MBulletinsWrite = (function () {
  'use strict';
  /** @type {any} */
  const W = window;
  const MAX_WORDS = 2000;
  /** @type {(s: string) => string} */
  const esc = W.MComponents.esc;

  /** @param {any} d @param {string} kind @param {string} label */
  function seg(d, kind, label) {
    const onNow = d.kind === kind;
    return (
      '<button type="button" class="m-seg-btn' +
      (onNow ? ' m-seg-active' : '') +
      '" aria-pressed="' +
      (onNow ? 'true' : 'false') +
      '" data-m-bulletin="kind" data-kind="' +
      kind +
      '">' +
      label +
      '</button>'
    );
  }

  /** Cancel, the title, and for a new bulletin the ones not posted and the kind. @param {any} o */
  function head(o) {
    return (
      '<div class="m-bulletin-sheet-head"><button type="button" class="m-bulletin-head-btn" data-m-bulletin="close">Cancel</button>' +
      '<h2 class="m-bulletin-sheet-title" id="m-bulletin-write-title">' +
      (o.eb ? 'Edit Bulletin' : 'Write a Bulletin') +
      '</h2><span class="m-bulletin-head-gap"></span></div>' +
      // An edit keeps its kind and its files (edit_bulletin changes neither), as the desktop's does.
      (o.eb
        ? ''
        : o.returned +
          '<div class="m-segmented m-bulletin-kinds" role="group" aria-label="Kind of bulletin">' +
          seg(o.d, 'announcement', 'Announcement') +
          seg(o.d, 'reminder', 'Reminder') +
          '</div>')
    );
  }

  /** A reminder's Stays Pinned Until and Linked To. @param {any} o */
  function reminderRows(o) {
    const d = o.d;
    if (d.kind !== 'reminder') return '';
    return (
      // An edit changes the date only while the reminder is pinned, as on the desktop.
      (o.eb && !o.eb.pinned
        ? ''
        : '<label class="m-bulletin-row" for="m-bulletin-until"><span>Stays Pinned Until</span>' +
          '<input type="date" id="m-bulletin-until" min="' +
          esc(o.today) +
          '" value="' +
          esc(d.until) +
          '"></label>') +
      '<label class="m-bulletin-row m-bulletin-row-pick" for="m-bulletin-linked"><span>Linked To</span>' +
      '<select id="m-bulletin-linked"><option value="">None</option>' +
      o.assessments
        .map(function (/** @type {any} */ a) {
          return (
            '<option value="' +
            esc(a.id) +
            '"' +
            (a.id === d.assessmentId ? ' selected' : '') +
            '>' +
            esc(a.title || 'Untitled') +
            '</option>'
          );
        })
        .join('') +
      '</select></label>'
    );
  }

  /** @param {any} d */
  function linkRows(d) {
    if (!d.linkOn) return '';
    return (
      '<label class="m-sheet-label m-bulletin-label" for="m-bulletin-link-url">Link</label>' +
      '<input type="url" class="m-bulletin-input" id="m-bulletin-link-url" inputmode="url" autocomplete="off" placeholder="https://" value="' +
      esc(d.linkUrl) +
      '">' +
      '<label class="m-sheet-label m-bulletin-label" for="m-bulletin-link-name">Link Name</label>' +
      '<input type="text" class="m-bulletin-input" id="m-bulletin-link-name" maxlength="200" placeholder="Optional" value="' +
      esc(d.linkTitle) +
      '">'
    );
  }

  /** The new bulletin's files, each with Remove; a sent one's, with nothing to remove. @param {any} o */
  function files(o) {
    if (o.eb) return W.MBulletinsEdit.filesHtml(o.eb);
    return o.d.files
      .map(function (/** @type {any} */ f, /** @type {number} */ i) {
        return (
          '<div class="m-bulletin-file-row"><span>' +
          esc(
            (f.kind === 'pdf' ? 'PDF · ' : 'Photo · ') +
              f.title +
              ' · ' +
              f.pages.length +
              (f.pages.length === 1 ? ' Page' : ' Pages'),
          ) +
          '</span><button type="button" class="m-bulletin-text-btn" data-m-bulletin="drop-file" data-i="' +
          i +
          '">Remove</button></div>'
        );
      })
      .join('');
  }

  /** Add a Link (until there is one) and, for a new bulletin, Add a File. @param {any} o */
  function adds(o) {
    const link = o.d.linkOn
      ? ''
      : '<button type="button" class="m-bulletin-btn" data-m-bulletin="add-link">Add a Link</button>';
    const file = o.eb
      ? ''
      : '<label class="m-bulletin-btn" tabindex="0">Add a File' +
        '<input type="file" class="m-bulletin-file-input" accept="image/*,application/pdf"' +
        (o.d.busy ? ' disabled' : '') +
        '></label>';
    return link || file ? '<div class="m-bulletin-two">' + link + file + '</div>' : '';
  }

  /** Let Students React, the sheet's sentence, then Post or Save. @param {any} o */
  function foot(o) {
    const d = o.d;
    return (
      '<label class="m-bulletin-switch" for="m-bulletin-react"><span>Let Students React</span>' +
      '<input type="checkbox" role="switch" id="m-bulletin-react"' +
      (d.reactions ? ' checked' : '') +
      '></label>' +
      '<p class="m-bulletin-msg" role="status">' +
      esc(d.msg) +
      '</p>' +
      '<button type="button" class="m-btn-primary m-bulletin-post" data-m-bulletin="' +
      (o.eb ? 'save' : 'post') +
      '"' +
      (d.busy ? ' disabled' : '') +
      '>' +
      (o.eb ? 'Save' : 'Post') +
      '</button>'
    );
  }

  /**
   * The whole sheet. html-safe: the words, titles, dates and messages go through esc; `returned` is
   * tab-bulletins.js's own escaped markup; the rest is fixed markup.
   * @param {{ d: any, eb: any, returned: string, today: string, assessments: any[] }} o
   *   the draft, the bulletin being edited (or null), the ones not posted, the class's date, the assessments offered
   */
  function html(o) {
    return (
      head(o) +
      '<label class="m-sheet-label m-bulletin-label" for="m-bulletin-words">Words</label>' +
      '<textarea class="m-sheet-textarea" id="m-bulletin-words" rows="3" maxlength="' +
      MAX_WORDS +
      '">' +
      esc(o.d.body) +
      '</textarea>' +
      reminderRows(o) +
      linkRows(o.d) +
      files(o) +
      adds(o) +
      foot(o)
    );
  }

  return { html: html };
})();
