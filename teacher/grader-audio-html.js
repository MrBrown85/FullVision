// @ts-check
/* grader-audio-html.js — the markup for grading a recording (A5; boards 44, 34, 17). Strings only: the
   controller (teacher/grader-audio.js) puts them in the work pane and fills what changes while it plays
   (time, the playing part, the comments list), so the pane's markup stays the same between redraws and the
   player under it is never torn down.

   Every word that came from a person or a file goes through esc; icons and labels are fixed. */
import { esc } from '../shared/html.js';

export const GraderAudioHtml = (function () {
  'use strict';

  /** @param {string} d @param {number} [size] */
  function graIcon(d, size) {
    return (
      '<svg width="' +
      (size || 16) +
      '" height="' +
      (size || 16) +
      '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
      d +
      '</svg>'
    );
  }
  var I = {
    play: '<path d="M7 4.5v15l13-7.5z" fill="currentColor"/>',
    pause: '<path d="M9 5v14"/><path d="M15 5v14"/>',
    back: '<path d="M3 12a9 9 0 1 0 3-6.7"/><path d="M3 4v5h5"/>',
    fwd: '<path d="M21 12a9 9 0 1 1-3-6.7"/><path d="M21 4v5h-5"/>',
    comment: '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>',
    loop: '<path d="M17 2l4 4-4 4"/><path d="M3 11V9a3 3 0 0 1 3-3h15"/><path d="M7 22l-4-4 4-4"/><path d="M21 13v2a3 3 0 0 1-3 3H3"/>',
    keys: '<path d="M9.1 9a3 3 0 0 1 5.8 1c0 2-3 3-3 3"/><path d="M12 17h.01"/>',
    link: '<path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7"/><path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7"/>',
    again: '<path d="M3 12a9 9 0 1 0 3-6.7"/><path d="M3 4v5h5"/>',
    mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0"/><path d="M12 18v3"/>',
    edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>',
    trash: '<path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M19 6l-1 14H6L5 6"/>',
    none: '<circle cx="12" cy="12" r="9"/><path d="M5.6 5.6l12.8 12.8"/>',
  };

  /** The speed, Skip Silence, Voice Boost and the keys, in the floating bar (32 high controls).
      @param {{ rate:number, skip:boolean, boost:boolean }} s */
  function graToolbarHtml(s) {
    var speeds = [1, 1.5, 2]
      .map(function (r) {
        return (
          '<button type="button" class="seg-btn" data-gra="rate" data-rate="' +
          r +
          '" aria-pressed="' +
          (s.rate === r) +
          '">' +
          r +
          '×</button>'
        );
      })
      .join('');
    return (
      '<div class="seg" role="group" aria-label="Playback Speed">' +
      speeds +
      '</div>' +
      _switch('skip', 'Skip Silence', s.skip) +
      _switch('boost', 'Voice Boost', s.boost) +
      '<button type="button" class="grader-bar-btn" data-gra="keys" aria-haspopup="dialog" aria-expanded="false" aria-label="Keyboard Keys" title="Keyboard Keys (?)">' +
      graIcon(I.keys) +
      '</button>'
    );
  }

  /** @param {string} what @param {string} words @param {boolean} on */
  function _switch(what, words, on) {
    return (
      '<button type="button" class="gra-switch" role="switch" data-gra="' +
      what +
      '" aria-checked="' +
      !!on +
      '"><span>' +
      words +
      '</span><span class="gra-switch-ui" aria-hidden="true"></span></button>'
    );
  }

  /** The keys popover, from GraderAudioKeymap.LIST. */
  function graKeysHtml() {
    var rows = window.GraderAudioKeymap.LIST.map(function (/** @type {any} */ r) {
      var keys = r.keys
        .map(function (/** @type {string} */ k) {
          return '<kbd>' + esc(k) + '</kbd>';
        })
        .join('+');
      var more = (r.and || [])
        .map(function (/** @type {string} */ k) {
          return '<kbd>' + esc(k) + '</kbd>';
        })
        .join('');
      return '<li><span class="gra-keys-k">' + keys + (more ? ' ' + more : '') + '</span>' + esc(r.does) + '</li>';
    }).join('');
    return '<ul class="gra-keys-list">' + rows + '</ul>';
  }

  /** Talk time, one dot per person: "Priya Kaur · 4:52". @param {{ name:string, solid:string, time:string }[]} people */
  function graTalkHtml(people) {
    if (people.length < 2) return '';
    return (
      '<div class="gra-talk">' +
      people
        .map(function (p) {
          return (
            '<span class="gra-talk-one"><span class="gra-dot" style="background:' +
            esc(p.solid) +
            '"></span>' +
            esc(p.name) +
            ' · ' +
            esc(p.time) +
            '</span>'
          );
        })
        .join('') +
      '</div>'
    );
  }

  /** The part strip: each part as wide as its share, in its person's wash.
      @param {{ id:string, n:number, label:string, time:string, who:string, soft:string, flex:number, note?:string, state?:string }[]} rows */
  function graStripHtml(rows) {
    return (
      '<div class="gra-strip" role="group" aria-label="Parts">' +
      rows
        .map(function (row) {
          return (
            '<button type="button" class="gra-part' +
            (row.state ? ' is-' + row.state : '') +
            '" data-gra="part" data-part="' +
            esc(row.id) +
            '" data-state="' +
            esc(row.state || '') +
            '" style="flex:' +
            Math.max(1, Math.round(row.flex * 1000)) +
            ';background:' +
            esc(row.soft) +
            '"><span class="gra-part-name">' +
            esc(
              (row.label === 'Part ' + row.n ? row.label : row.n + ' · ' + row.label) +
                (row.time ? ' · ' + row.time : '') +
                (row.note ? ' · ' + row.note : ''),
            ) +
            '</span><span class="gra-part-who">' +
            esc(row.who) +
            '</span></button>'
          );
        })
        .join('') +
      '</div>'
    );
  }

  /** The transport: back 10, play, forward 10, the time, and Comment at. */
  function graTransportHtml() {
    return (
      '<div class="gra-transport">' +
      '<button type="button" class="gra-round" data-gra="back" aria-label="Back 10 Seconds" title="Back 10 Seconds (,)">' +
      graIcon(I.back, 18) +
      '</button>' +
      '<button type="button" class="gra-round gra-play" data-gra="play" aria-label="Play" title="Play (Space)">' +
      graIcon(I.play, 22) +
      '</button>' +
      '<button type="button" class="gra-round" data-gra="forward" aria-label="Forward 10 Seconds" title="Forward 10 Seconds (.)">' +
      graIcon(I.fwd, 18) +
      '</button>' +
      '<span class="gra-time" aria-live="off"><span data-gra-now>0:00</span> / <span data-gra-total>0:00</span></span>' +
      '<span class="gra-resumed" data-gra-resumed hidden></span>' +
      '<span class="gra-grow"></span>' +
      '<button type="button" class="gra-loop" data-gra="loop-off" aria-pressed="true" hidden>' +
      graIcon(I.loop) +
      'Loop On</button>' +
      '<button type="button" class="gra-comment-btn" data-gra="comment" title="Comment Here (C)">' +
      graIcon(I.comment) +
      '<span data-gra-comment-label>Comment at 0:00</span></button>' +
      '<div class="gra-picker" data-gra-picker role="menu" aria-label="Tag a Criterion" hidden></div>' +
      '</div>'
    );
  }

  /** The picker's rows: the criteria, then No Criterion; the last used lit.
      @param {string} at @param {{ id:string, name:string }[]} crits @param {string|null} last */
  function graPickerHtml(at, crits, last) {
    var rows = crits
      .map(function (c) {
        return (
          '<button type="button" role="menuitem" class="gra-pick' +
          (c.id === last ? ' is-last' : '') +
          '" data-gra="pick" data-crit="' +
          esc(c.id) +
          '">' +
          esc(c.name) +
          '</button>'
        );
      })
      .join('');
    return (
      '<span class="gra-pick-head">' +
      esc('Comment at ' + at + ' · Tag a Criterion') +
      '</span>' +
      rows +
      '<button type="button" role="menuitem" class="gra-pick gra-pick-none" data-gra="pick" data-crit="">' +
      graIcon(I.none, 14) +
      'No Criterion</button>'
    );
  }

  /** The banner for a part added after grading began. @param {string} words @param {string} partId */
  function graBannerHtml(words, partId) {
    return (
      '<div class="gra-banner" role="status"><span>' +
      esc(words) +
      '</span><button type="button" class="gra-banner-btn" data-gra="part-play" data-part="' +
      esc(partId) +
      '">' +
      graIcon(I.play, 12) +
      esc('Play ' + words.split(' was added')[0]) +
      '</button></div>'
    );
  }

  /** One comment row: the time pin, the criterion chip, the words, Edit and Delete. `state` is where an earlier
      comment now falls ("In Part 2, Redone"); `ro` makes the row read-only (the first time's view).
      @param {{ id:string, time:string, crit:string, text:string, mark:boolean, state?:string, ro?:boolean }} c */
  function graCommentHtml(c) {
    return (
      '<div class="gra-row" data-comment="' +
      esc(c.id) +
      '"><button type="button" class="gra-pin" data-gra="seek" data-comment="' +
      esc(c.id) +
      '" aria-label="' +
      esc('Play from ' + c.time) +
      '">' +
      esc(c.time) +
      '</button>' +
      (c.crit ? '<span class="gra-chip">' + esc(c.crit) + '</span>' : '') +
      '<label class="gra-sr" for="gra-t-' +
      esc(c.id) +
      '">' +
      esc('Comment at ' + c.time) +
      '</label><textarea id="gra-t-' +
      esc(c.id) +
      '" class="gra-text" rows="1" data-gra-text="' +
      esc(c.id) +
      '"' +
      (c.ro ? ' readonly' : '') +
      ' placeholder="' +
      esc('Your comment at ' + c.time) +
      '">' +
      esc(c.text) +
      '</textarea>' +
      (c.state
        ? '<span class="gra-state' + (/Redone/.test(c.state) ? ' is-redone' : '') + '">' + esc(c.state) + '</span>'
        : '') +
      (c.ro
        ? ''
        : '<button type="button" class="gra-del" data-gra="delete" data-comment="' +
          esc(c.id) +
          '" aria-label="' +
          esc('Delete the comment at ' + c.time) +
          '" title="Delete">' +
          graIcon(I.trash, 14) +
          '</button>') +
      '</div>'
    );
  }

  return {
    graIcon: graIcon,
    I: I,
    graToolbarHtml: graToolbarHtml,
    graKeysHtml: graKeysHtml,
    graTalkHtml: graTalkHtml,
    graStripHtml: graStripHtml,
    graTransportHtml: graTransportHtml,
    graPickerHtml: graPickerHtml,
    graBannerHtml: graBannerHtml,
    graCommentHtml: graCommentHtml,
  };
})();

window.GraderAudioHtml = GraderAudioHtml; // bridge until the classic files that read it import it
