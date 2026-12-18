// @ts-check
/* grader-audio-link.js — a recording sent as a link (A5; board 53). The link card (Open in a New Tab), comments
   "At" a typed time with a criterion (there is no sound here to play from), and "Want the Recording Here?" with
   Ask for the File, which opens today's Return for Revision with that request filled in. Comments are the same
   RecComments, saved through the same RecordingData.saveComments. */
import { esc } from '../shared/html.ts';
import type { CommentSaver } from './grader-audio-model.ts';

/** The link card open in the grader: its comments, and where they are drawn. */
interface LinkState extends CommentSaver {
  key: string;
  crits: FvCriterion[];
  total: number;
  root: HTMLElement;
}
export const GraderAudioLink = (function () {
  'use strict';
  var G = window.GraderAudio;
  var M = window.GraderAudioModel;
  var H = window.GraderAudioHtml;
  var RM = window.RecordingModel;
  var L: LinkState | null = null;
  var ASK = 'Please send your recording as an audio file, not a link, so I can play it and comment at the moment.';

  function graHostOf(url: string) {
    try {
      return new URL(url).host.replace(/^www\./, '');
    } catch (e) {
      return url;
    }
  }

  function graSentText(at: string) {
    var d = new Date(at);
    if (isNaN(d.getTime())) return '';
    var time = d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }).replace(' ', ' ').toLowerCase();
    return 'Sent ' + d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) + ', ' + time;
  }

  /**
   * The link's card.
   **/
  function graPaneHtml(cid: string, a: FvAssessment, st: FvStudent, rec: Recording) {
    var url = String(rec.link!.url || '');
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
      esc((rec.link!.at ? graSentText(rec.link!.at) + ' · ' : '') + url) +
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

  /** At, a criterion, the words, Add.*/
  function graAddHtml(crits: { id: string; name: string }[]) {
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

  function mount(pane: HTMLElement, cid: string, a: FvAssessment, st: FvStudent) {
    var root = pane.querySelector('.gra-link') as HTMLElement | null;
    if (!root) return false;
    var key = root.dataset.key || '';
    if (!L || L.key !== key) {
      flush();
      L = {
        key: key,
        cid: cid,
        aid: a.id,
        sid: st.id,
        crits: G.critsOf(cid, a),
        total: 0,
        saveTimer: 0,
        dirty: false,
      } as LinkState;
      L.comments = window.RecordingData.comments(cid, a.id, st.id) || [];
    }
    L.root = root;
    paintList();
    var work = pane.closest('.grader-work');
    if (work && !(work as Element & { _graLink?: boolean })._graLink) {
      (work as Element & { _graLink?: boolean })._graLink = true;
      work.addEventListener('click', onClick);
      work.addEventListener('input', onInput);
    }
    return true;
  }

  function flush() {
    if (L) window.GraderAudioComments.flush(L);
  }

  function paintList() {
    var box = L!.root.querySelector<HTMLElement>('[data-gra-list]')!;
    var ids = L!.comments.map((c: RecComment) => c.id).join('|');
    if (box.contains(document.activeElement) && box.dataset.ids === ids) return;
    box.dataset.ids = ids;
    // html-safe: GraderAudioHtml.graCommentHtml escapes every word
    box.innerHTML = L!.comments
      .map((c: RecComment) => {
        var crit = L!.crits.find((x: FvCriterion) => x.id === c.crit);
        return H.graCommentHtml({
          id: c.id,
          time: RM.fmt(c.at),
          crit: crit ? (crit.name as string) : '',
          text: c.text || '',
          mark: false,
        });
      })
      .join('');
  }

  function onClick(e: Event) {
    var t = e.target as HTMLElement;
    var b = t && t.closest && t.closest<HTMLElement>('[data-gra-link], [data-gra="delete"]');
    if (!L || !L.root.isConnected || !b) return;
    if (b.dataset.graLink === 'add') add();
    else if (b.dataset.graLink === 'ask') ask();
    else if (b.dataset.gra === 'delete') {
      L.comments = M.remove(L.comments, b.dataset.comment!);
      window.GraderAudioComments.schedule(L);
      paintList();
    }
  }

  function add() {
    var at = M.parseClock(L!.root.querySelector<HTMLInputElement>('[data-gra-at]')!.value);
    var bad = L!.root.querySelector<HTMLElement>('[data-gra-bad]')!;
    bad.hidden = at != null;
    if (at == null) return;
    var text = L!.root.querySelector<HTMLTextAreaElement>('[data-gra-add-text]')!;
    var sel = L!.root.querySelector<HTMLSelectElement>('[data-gra-crit]');
    L!.comments = M.add(L!.comments, { at: at, crit: sel && sel.value ? sel.value : null, text: text.value });
    text.value = '';
    window.GraderAudioComments.schedule(L!);
    paintList();
  }

  function onInput(e: Event) {
    var t = e.target as HTMLInputElement;
    if (!L || !L!.root.isConnected || !t.dataset || !t.dataset.graText) return;
    L!.comments = M.edit(L!.comments, t.dataset.graText, { text: t.value });
    window.GraderAudioComments.schedule(L!);
  }

  /** Ask for the File: today's Return for Revision opens with the request already written. */
  function ask() {
    var open = document.querySelector('#grader-overlay [data-grader="revision-open"]');
    if (!open) return;
    (open as HTMLElement).click();
    var fix = document.querySelector('#grader-overlay .grader-sheet-fix') as HTMLTextAreaElement | null;
    if (fix && !fix.value) fix.value = ASK;
  }

  return { graPaneHtml: graPaneHtml, mount: mount, flush: flush };
})();

window.GraderAudioLink = GraderAudioLink; // bridge until the classic files that read it import it
