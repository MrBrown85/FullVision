// @ts-check
/* team-view.js — Work Together on the student's page: the HTML (artboards 69, 59, 60 and 70). Pure: state in, a
   string out; every word that is not ours goes through esc. s/team.js wires it to the page. Behind the build flag
   workTogether. */
import { esc } from '../shared/html.js';

export const TeamView = (function () {
  'use strict';

  var M = /** @type {any} */ (window).TeamModel;

  /** @param {string} paths @param {number} size @param {number} [width] */
  function icon(paths, size, width) {
    return (
      '<svg viewBox="0 0 24 24" width="' +
      size +
      '" height="' +
      size +
      '" fill="none" stroke="currentColor" stroke-width="' +
      (width || 2) +
      '" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' +
      paths +
      '</svg>'
    );
  }
  var PEOPLE =
    '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><path d="M16 4.5a3.5 3.5 0 0 1 0 7"/><path d="M18 14a6.5 6.5 0 0 1 3.5 6"/>';
  var PLUS = '<path d="M12 5v14M5 12h14"/>';
  var LOCK = '<rect x="3" y="11" width="18" height="10" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>';
  var CLOSE = '<path d="M18 6L6 18M6 6l12 12"/>';
  var LEAVE = '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="M16 17l5-5-5-5"/><path d="M21 12H9"/>';
  var MIC = '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0"/><path d="M12 18v3"/>';
  var CLOCK = '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>';
  var BACK = '<path d="M15 5l-7 7 7 7"/>';

  /** One person's round badge, in their colour. @param {{ id: string }[]} members @param {string} id @param {string} text @param {string | null} me @param {string} cls */
  function face(members, id, text, me, cls) {
    var RM = /** @type {any} */ (window).RecordingModel;
    var c = RM ? RM.colour(members, id, me) : { solid: '#0066cc' };
    return (
      '<span class="sp-tm-face ' +
      cls +
      '" style="background:' +
      esc(c.solid) +
      '" aria-hidden="true">' +
      esc(text) +
      '</span>'
    );
  }

  /** The block on Send Your Work (69), or the one line that opens the group the student is in. @param {TeamState} st @param {string} aid @param {string} msg */
  function blockHtml(st, aid, msg) {
    var inGroup = st.state === 'asking' || st.state === 'ok';
    return (
      '<section class="sp-tm-block" aria-labelledby="sp-tm-block-t"><div class="sp-tm-block-head"><span class="sp-tm-block-icon" aria-hidden="true">' +
      icon(PEOPLE, 20) +
      '</span><div class="sp-tm-words"><h2 class="sp-tm-h" id="sp-tm-block-t">Work Together</h2>' +
      (st.needsOk && !inGroup ? '<p class="sp-tm-line">Your teacher says OK first.</p>' : '') +
      '</div></div>' +
      (st.state === 'no' ? '<p class="sp-tm-line sp-tm-refused" role="status">' + esc(M.REFUSED) + '</p>' : '') +
      (inGroup ? openHtml(st, aid) : startJoinHtml(aid)) +
      (msg ? '<p class="sp-tm-msg" role="alert">' + esc(msg) + '</p>' : '') +
      '</section>'
    );
  }

  /** Your Group · KTVM · 3 People: the way back into the group the student is in. @param {TeamState} st @param {string} aid */
  function openHtml(st, aid) {
    var n = st.members.length;
    return (
      '<button type="button" class="sp-tm-wide" data-act="team-open" data-piece="' +
      esc(aid) +
      '"><span class="sp-tm-faces">' +
      st.members
        .slice(0, 3)
        .map(function (m) {
          return face(st.members, m.id, m.isMe ? 'You' : m.initials, myId(st), 'sp-tm-face-s');
        })
        .join('') +
      '</span><span class="sp-tm-words"><span class="sp-tm-wide-t">Your Group</span><span class="sp-tm-wide-s">' +
      esc((st.code || '') + ' · ' + n + (n === 1 ? ' Person' : ' People')) +
      '</span></span></button>'
    );
  }

  /** @param {TeamState} st */
  function myId(st) {
    var me = st.members.filter(function (m) {
      return m.isMe;
    })[0];
    return me ? me.id : null;
  }

  /** @param {string} aid */
  function startJoinHtml(aid) {
    var at = ' data-piece="' + esc(aid) + '"';
    return (
      '<div class="sp-tm-pair"><button type="button" class="sp-tm-line-btn" data-act="team-start"' +
      at +
      '>' +
      icon(PLUS, 16, 2.4) +
      'Start a Group</button><button type="button" class="sp-tm-line-btn" data-act="team-join-open"' +
      at +
      '>' +
      icon(LOCK, 16) +
      'Join With a Code</button></div>'
    );
  }

  /** The screen's header: back, "Work Together", the piece. @param {string} title */
  function headHtml(title) {
    return (
      '<header class="sp-send-head"><button type="button" class="sp-head-icon" data-act="team-back" aria-label="Back">' +
      icon(BACK, 22, 2.2) +
      '</button><div class="sp-tm-words"><h1 class="sp-send-title" id="sp-tm-title" tabindex="-1">Work Together</h1>' +
      (title ? '<p class="sp-send-piece">' + esc(title) + '</p>' : '') +
      '</div></header>'
    );
  }

  /** Four boxes. `text` is a code to show; `typing` makes them the ones a student types into (60). @param {string} text @param {boolean} typing */
  function boxesHtml(text, typing) {
    var label = text.split('').join(' ');
    return (
      '<div class="sp-tm-boxes' +
      (typing ? ' sp-tm-boxes-typing' : '') +
      '"' +
      (typing ? '' : ' role="img" aria-label="Code ' + esc(label) + '"') +
      '>' +
      M.boxes(text)
        .map(function (/** @type {{ ch: string, active: boolean }} */ b) {
          return (
            '<span class="sp-tm-box' +
            (typing && b.active ? ' sp-tm-box-on' : '') +
            '" aria-hidden="true">' +
            esc(b.ch) +
            (typing && b.active ? '<span class="sp-tm-caret"></span>' : '') +
            '</span>'
          );
        })
        .join('') +
      '</div>'
    );
  }

  /** The code card (59, 70). @param {TeamState} st @param {boolean} small */
  function codeCardHtml(st, small) {
    return (
      '<section class="sp-tm-card sp-tm-code' +
      (small ? ' sp-tm-code-small' : '') +
      '"><h2 class="sp-tm-h">Your Group&rsquo;s Code</h2>' +
      boxesHtml(st.code || '', false) +
      '<p class="sp-tm-center">' +
      (small
        ? 'Tell your group this code. They tap Join With a Code.'
        : 'Tell your group this code. They tap Join With a Code on this assignment.') +
      '</p></section>'
    );
  }

  /** In Your Group, one row a person, Remove on everyone but you. @param {TeamState} st */
  function peopleHtml(st) {
    var me = myId(st);
    var rows = M.rows(st);
    return (
      '<section class="sp-tm-card sp-tm-people" aria-label="In your group"><h2 class="sp-tm-h sp-tm-h-s">' +
      esc(M.heading(st)) +
      '</h2><ul class="sp-tm-list">' +
      rows
        .map(function (/** @type {TeamRow} */ r) {
          return (
            '<li class="sp-tm-person">' +
            face(st.members, r.id, r.badge, me, '') +
            '<span class="sp-tm-who"><span class="sp-tm-name">' +
            esc(r.name) +
            '</span><span class="sp-tm-when">' +
            esc(r.when) +
            '</span></span>' +
            (r.canRemove
              ? '<button type="button" class="sp-tm-remove" data-act="team-remove" data-member="' +
                esc(r.id) +
                '" aria-label="Remove ' +
                esc(r.name) +
                ' from the group">' +
                icon(CLOSE, 12, 2.6) +
                'Remove</button>'
              : '') +
            '</li>'
          );
        })
        .join('') +
      '</ul></section>'
    );
  }

  /** The foot: the primary button and Leave the Group. @param {string} aid @param {boolean} rec */
  function footHtml(aid, rec) {
    return (
      '<div class="sp-send-foot sp-tm-foot">' +
      (rec
        ? '<button type="button" class="sp-btn sp-btn-primary sp-tm-primary" data-act="rec-start" data-piece="' +
          esc(aid) +
          '">' +
          icon(MIC, 18) +
          esc(M.primaryLabel(true)) +
          '</button>'
        : '<button type="button" class="sp-btn sp-btn-primary sp-tm-primary" data-act="team-add">' +
          icon(PLUS, 18) +
          esc(M.primaryLabel(false)) +
          '</button>') +
      '<button type="button" class="sp-btn sp-btn-line sp-tm-leave" data-act="team-leave">' +
      icon(LEAVE, 18) +
      'Leave the Group</button></div>'
    );
  }

  /** Waiting for Your Teacher's OK (70): the amber status, You Can Start Now. @param {TeamState} st */
  function waitingHtml(st) {
    return (
      '<p class="sp-tm-status" role="status">' +
      icon(CLOCK, 16, 2.2) +
      'Waiting for Your Teacher&rsquo;s OK</p>' +
      codeCardHtml(st, true) +
      peopleHtml(st) +
      '<section class="sp-tm-card sp-tm-now"><h2 class="sp-tm-h">You Can Start Now</h2><p>Anything you add is shared with your group. If your teacher says no, each of you keeps a copy as your own work.</p></section>'
    );
  }

  /** The screen of the group the student is in: 59, 70, or the group the teacher said No to. @param {{ aid: string, title: string, st: TeamState, msg: string, rec: boolean }} T */
  function groupHtml(T) {
    var lay = M.layout(T.st);
    if (lay === 'refused') {
      return (
        headHtml(T.title) +
        '<section class="sp-tm-card sp-tm-now"><h2 class="sp-tm-h">Your Teacher Said No</h2><p role="status">' +
        esc(M.REFUSED) +
        '</p></section><div class="sp-send-foot sp-tm-foot"><button type="button" class="sp-btn sp-btn-primary sp-tm-primary" data-act="team-back">Back to Send Your Work</button></div>'
      );
    }
    return (
      headHtml(T.title) +
      (lay === 'waiting' ? waitingHtml(T.st) : codeCardHtml(T.st, false) + peopleHtml(T.st)) +
      (T.msg ? '<p class="sp-tm-msg" role="alert">' + esc(T.msg) + '</p>' : '') +
      footHtml(T.aid, T.rec)
    );
  }

  /** Join With a Code (60). @param {{ title: string, code: string, msg: string, parts: number, busy: boolean }} T */
  function joinHtml(T) {
    var full = M.complete(T.code);
    return (
      headHtml(T.title) +
      '<section class="sp-tm-card sp-tm-code"><label class="sp-tm-h" for="sp-tm-code">Type Your Group&rsquo;s Code</label><form class="sp-tm-typing" data-form="team-join" novalidate>' +
      boxesHtml(T.code, true) +
      '<input id="sp-tm-code" class="sp-tm-input" type="text" value="' +
      esc(T.code) +
      '" maxlength="40" autocomplete="off" autocapitalize="characters" autocorrect="off" spellcheck="false" enterkeyhint="go" data-tm-input="1"></form></section>' +
      (T.msg ? '<p class="sp-tm-msg" role="alert">' + esc(T.msg) + '</p>' : '') +
      (T.parts
        ? '<section class="sp-tm-card"><h2 class="sp-tm-h">' +
          esc(M.partsTitle(T.parts)) +
          '</h2><p>It goes with you into the group. Your groupmates hear it as soon as you join.</p></section>'
        : '') +
      '<button type="button" class="sp-tm-text-btn" data-act="team-start">' +
      icon(PLUS, 18, 2.4) +
      'Start a Group Instead</button><div class="sp-send-foot sp-tm-foot"><button type="button" class="sp-btn sp-btn-primary sp-tm-primary" data-act="team-join" id="sp-tm-join"' +
      (full && !T.busy ? '' : ' disabled') +
      '>' +
      icon(PEOPLE, 18) +
      'Join the Group</button></div>'
    );
  }

  return {
    blockHtml: blockHtml,
    groupHtml: groupHtml,
    joinHtml: joinHtml,
  };
})();

window.TeamView = TeamView; // bridge until the classic files that read it import it
