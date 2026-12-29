// @ts-check
/* bulletins-write.js — the markup of the phone's Write a Bulletin sheet (teacher-mobile/tab-bulletins.js reads its
   fields, handles its taps and puts this in the sheet), moved here from tab-bulletins.js's _drawWrite when Edit came
   (Dec 9 2026), so neither file grows past its size limit.

   One sheet, two uses: a new bulletin (Write a Bulletin: Announcement or Reminder, Add a File, Post) and a sent one
   (Edit Bulletin: its kind and files change too, and Save; teacher-mobile/bulletins-edit.js). */
import type { NewBulletinFile } from '../data-api/bulletinFiles.ts';
import type { BulletinWords, LinkableWork } from '../data-api/bulletinPosts.ts';
import type { BulletinFileId } from '../data-api/ids.ts';
import { toAssessmentId } from '../data-api/ids.ts';
import type { PhoneBulletin } from './bulletins-model.ts';

/** Write a Bulletin's words and choices while its sheet is open (tab-bulletins.ts builds it, bulletins-edit.ts fills one from a sent bulletin). */
export interface BulletinDraft {
  kind: string;
  body: string;
  until: string;
  assessmentId: string;
  linkOn: boolean;
  linkUrl: string;
  linkTitle: string;
  reactions: boolean;
  files: NewBulletinFile[];
  msg: string;
  busy: boolean;
  editId?: string;
  removed?: BulletinFileId[];
}

/** A draft as it is saved. */
export function asWords(d: BulletinDraft): BulletinWords {
  return {
    kind: d.kind === 'reminder' ? 'reminder' : 'announcement',
    text: d.body,
    hasLink: d.linkOn,
    link: d.linkUrl,
    linkName: d.linkTitle,
    until: d.until,
    workId: d.assessmentId ? toAssessmentId(d.assessmentId) : null,
    reactionsOn: d.reactions,
  };
}

/** What the sheet is drawn from: the draft, the bulletin being edited (or null), the ones not posted, the class's date, the assessments offered. */
export interface BulletinSheetInput {
  d: BulletinDraft;
  eb: PhoneBulletin | null;
  returned: string;
  today: string;
  assessments: readonly LinkableWork[];
}

export const MBulletinsWrite = (function () {
  'use strict';
  const W = window;
  const MAX_WORDS = 2000;
  const esc: (s: string) => string = W.MComponents.esc;

  function seg(d: BulletinDraft, kind: string, label: string) {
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

  /** Cancel, the title, and for a new bulletin the ones not posted and the kind.*/
  function head(o: BulletinSheetInput) {
    return (
      '<div class="m-bulletin-sheet-head"><button type="button" class="m-bulletin-head-btn" data-m-bulletin="close">Cancel</button>' +
      '<h2 class="m-bulletin-sheet-title" id="m-bulletin-write-title">' +
      (o.eb ? 'Edit Bulletin' : 'Write a Bulletin') +
      '</h2><span class="m-bulletin-head-gap"></span></div>' +
      (o.eb ? '' : o.returned) +
      // An edit changes the kind too (shared/data-bulletin-files.js).
      '<div class="m-segmented m-bulletin-kinds" role="group" aria-label="Kind of bulletin">' +
      seg(o.d, 'announcement', 'Announcement') +
      seg(o.d, 'reminder', 'Reminder') +
      '</div>'
    );
  }

  /** A reminder's Stays Pinned Until and Linked To.*/
  function reminderRows(o: BulletinSheetInput) {
    const d = o.d;
    if (d.kind !== 'reminder') return '';
    return (
      // An edit dates a reminder still pinned, or one that becomes a reminder now, as on the desktop.
      (o.eb && o.eb.kind === 'reminder' && !o.eb.pinned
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
        .map(function (a) {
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

  function linkRows(d: BulletinDraft) {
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

  /** A sent bulletin's own files, then the new ones, each with Remove.*/
  function files(o: BulletinSheetInput) {
    return (o.eb ? W.MBulletinsEdit.filesHtml(o.eb, o.d.removed) : '') + newFiles(o.d);
  }

  function newFiles(d: BulletinDraft) {
    return d.files
      .map(function (f, i) {
        return (
          '<div class="m-bulletin-file-row"><span>' +
          esc(
            (f.kind === 'pdf' ? 'PDF · ' : 'Photo · ') +
              f.name +
              ' · ' +
              f.pages +
              (f.pages === 1 ? ' Page' : ' Pages'),
          ) +
          '</span><button type="button" class="m-bulletin-text-btn" data-m-bulletin="drop-file" data-i="' +
          i +
          '">Remove</button></div>'
        );
      })
      .join('');
  }

  /** Add a Link (until there is one) and Add a File.*/
  function adds(o: BulletinSheetInput) {
    const link = o.d.linkOn
      ? ''
      : '<button type="button" class="m-bulletin-btn" data-m-bulletin="add-link">Add a Link</button>';
    const file =
      '<label class="m-bulletin-btn" tabindex="0">Add a File' +
      '<input type="file" class="m-bulletin-file-input" accept="image/*,application/pdf"' +
      (o.d.busy ? ' disabled' : '') +
      '></label>';
    return '<div class="m-bulletin-two">' + link + file + '</div>';
  }

  /** Let Students React, the sheet's sentence, then Post or Save.*/
  function foot(o: BulletinSheetInput) {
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
   * @param o
   *   the draft, the bulletin being edited (or null), the ones not posted, the class's date, the assessments offered
   */
  function html(o: BulletinSheetInput) {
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

window.MBulletinsWrite = MBulletinsWrite; // bridge until the classic files that read it import it
