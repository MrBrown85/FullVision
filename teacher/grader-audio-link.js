// @ts-check
/* grader-audio-link.js — a recording sent as a link (A5; board 53). The link card (Open in a New Tab), comments
   "At" a typed time with a criterion (there is no sound here to play from), and "Want the Recording Here?" with
   Ask for the File, which opens today's Return for Revision with that request filled in. Comments are the same
   RecComments, saved through the same RecordingData.saveComments. */
import { esc } from '../shared/html.js';

export const GraderAudioLink = (function () {
  'use strict';
  var G = window.GraderAudio;
  var M = window.GraderAudioModel;
  var H = window.GraderAudioHtml;
  var RM = window.RecordingModel;
  /** @type {any} */ var L = null;
  var ASK = 'Please send your recording as an audio file, not a link, so I can play it and comment at the moment.';

  /** @param {string} url */
  function graHostOf(url) {
    try {
      return new URL(url).host.replace(/^www\./, '');
    } catch (e) {
      return url;
    }
  }

  /** @param {string} at */
  function graSentText(at) {
    var d = new Date(at);
    if (isNaN(d.getTime())) return '';
    var time = d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }).replace(' ', ' ').toLowerCase();
    return 'Sent ' + d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) + ', ' + time;
  }

  /** The link's card. @param {string} cid @param {any} a @param {any} st @param {any} rec */
  function graPaneHtml(cid, a, st, rec) {
    var url = String(rec.link.url || '');
    var safe = /^https?:\/\//i.test(url);
    var crits = G.critsOf(cid, a);
    return (
      '<div class="gra gra-link" data-key="' +
      esc([cid, a.id, st.id].join('|')) +
      '"><div class="gra-card"><div class="gra-link-head"><span class="gra-cover" aria-hidden="true">' +
      H.graIcon(H.I.link, 28) +
      '</span><div class="gra-link-name"><span class="gra-link-title">' +
      esc(graHostOf(url)) +
      '</span><span class="gra-link-sub">' +
      esc((rec.link.at ? graSentText(rec.link.at) + ' · ' : '') + url) +
      '</span></div>' +
      (safe
        ? '<a class="gra-open" href="' +
          esc(url) +
          '" target="_blank" rel="noopener noreferrer">' +
          H.graIcon(H.I.link, 16) +
          'Open in a New Tab</a>'
        : '') +
      '</div><section class="gra-comments" aria-label="Comments at a Time"><h3 class="gra-h">Comments at a Time</h3>' +
      graAddHtml(crits) +
      '<div data-gra-list></div></section>' +
      '<div class="gra-ask"><div class="gra-ask-words"><span class="gra-ask-h">Want the Recording Here?</span>' +
      '<span>With the file you get Skip Silence, a transcript and comments students tap to hear.</span></div>' +
      '<button type="button" class="gra-ask-btn" data-gra-link="ask">' +
      H.graIcon(H.I.mic, 16) +
      'Ask for the File</button></div></div></div>'
    );
  }

  /** At, a criterion, the words, Add. @param {{ id:string, name:string }[]} crits */
  function graAddHtml(crits) {
    return (
      '<div class="gra-add"><label class="gra-add-l" for="gra-at">At</label>' +
      '<input id="gra-at" class="gra-at" value="0:00" inputmode="numeric" autocomplete="off" data-gra-at>' +
      (crits.length
        ? '<select class="gra-crit-sel" aria-label="Criterion" data-gra-crit><option value="">No Criterion</option>' +
          crits.map(c => '<option value="' + esc(c.id) + '">' + esc(c.name) + '</option>').join('') +
          '</select>'
        : '') +
      '<label class="gra-sr" for="gra-add-text">Comment</label>' +
      '<textarea id="gra-add-text" class="gra-text" rows="1" placeholder="Your comment" data-gra-add-text></textarea>' +
      '<button type="button" class="gra-add-btn" data-gra-link="add">' +
      H.graIcon(H.I.comment, 14) +
      'Add</button></div><p class="gra-bad" role="alert" data-gra-bad hidden>Type a time like 2:14.</p>'
    );
  }

  /** @param {HTMLElement} pane @param {string} cid @param {any} a @param {any} st */
  function mount(pane, cid, a, st) {
    var root = /** @type {HTMLElement | null} */ (pane.querySelector('.gra-link'));
    if (!root) return false;
    var key = root.dataset.key || '';
    if (!L || L.key !== key) {
      flush();
      L = { key: key, cid: cid, aid: a.id, sid: st.id, crits: G.critsOf(cid, a), total: 0, saveTimer: 0, dirty: false };
      L.comments = window.RecordingData.comments(cid, a.id, st.id) || [];
    }
    L.root = root;
    paintList();
    var work = pane.closest('.grader-work');
    if (work && !(/** @type {any} */ (work)._graLink)) {
      /** @type {any} */ (work)._graLink = true;
      work.addEventListener('click', onClick);
      work.addEventListener('input', onInput);
    }
    return true;
  }

  function flush() {
    if (L) window.GraderAudioComments.flush(L);
  }

  function paintList() {
    var box = L.root.querySelector('[data-gra-list]');
    var ids = L.comments.map((/** @type {any} */ c) => c.id).join('|');
    if (box.contains(document.activeElement) && box.dataset.ids === ids) return;
    box.dataset.ids = ids;
    // html-safe: GraderAudioHtml.graCommentHtml escapes every word
    box.innerHTML = L.comments
      .map((/** @type {any} */ c) => {
        var crit = L.crits.find((/** @type {any} */ x) => x.id === c.crit);
        return H.graCommentHtml({
          id: c.id,
          time: RM.fmt(c.at),
          crit: crit ? crit.name : '',
          text: c.text || '',
          mark: false,
        });
      })
      .join('');
  }

  /** @param {Event} e */
  function onClick(e) {
    var t = /** @type {any} */ (e.target);
    var b = t && t.closest && t.closest('[data-gra-link], [data-gra="delete"]');
    if (!L || !L.root.isConnected || !b) return;
    if (b.dataset.graLink === 'add') add();
    else if (b.dataset.graLink === 'ask') ask();
    else if (b.dataset.gra === 'delete') {
      L.comments = M.remove(L.comments, b.dataset.comment);
      window.GraderAudioComments.schedule(L);
      paintList();
    }
  }

  function add() {
    var at = M.parseClock(L.root.querySelector('[data-gra-at]').value);
    var bad = L.root.querySelector('[data-gra-bad]');
    bad.hidden = at != null;
    if (at == null) return;
    var text = L.root.querySelector('[data-gra-add-text]');
    var sel = L.root.querySelector('[data-gra-crit]');
    L.comments = M.add(L.comments, { at: at, crit: sel && sel.value ? sel.value : null, text: text.value });
    text.value = '';
    window.GraderAudioComments.schedule(L);
    paintList();
  }

  /** @param {Event} e */
  function onInput(e) {
    var t = /** @type {any} */ (e.target);
    if (!L || !L.root.isConnected || !t.dataset || !t.dataset.graText) return;
    L.comments = M.edit(L.comments, t.dataset.graText, { text: t.value });
    window.GraderAudioComments.schedule(L);
  }

  /** Ask for the File: today's Return for Revision opens with the request already written. */
  function ask() {
    var open = document.querySelector('#grader-overlay [data-grader="revision-open"]');
    if (!open) return;
    /** @type {HTMLElement} */ (open).click();
    var fix = /** @type {HTMLTextAreaElement | null} */ (document.querySelector('#grader-overlay .grader-sheet-fix'));
    if (fix && !fix.value) fix.value = ASK;
  }

  return { graPaneHtml: graPaneHtml, mount: mount, flush: flush };
})();

window.GraderAudioLink = GraderAudioLink; // bridge until the classic files that read it import it
