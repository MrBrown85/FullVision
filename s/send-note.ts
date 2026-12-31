// @ts-check
/* Check and Send's own parts (s/send.js): the Note for Your Teacher, See the
   Assignment, and the draft kept when the student goes Back.

   The note. Students write a
   paragraph or two there (Kant and the News, Nov 26 2026: notes of 400 to
   900 characters in what was a three-line box). The box starts at six lines
   and grows with the writing, so the whole note is in view; the count shows
   once 200 characters are left, so the limit (1,000, the database's
   submission_note_check) never stops a student without warning; and writing
   at the end of a long note keeps the last line above the pinned Send
   button, which the browser's own scroll to the caret does not allow for.

   View Assignment opens in place, over the photos: the teacher's
   instructions, the handouts and links, and the rubric's criteria with
   each level, so a student checks the work against them without leaving
   (Philosophy 12, Nov 26 2026: Back used to lose the photos and the note).

   The draft. Back keeps the photos and the note of a send not yet started,
   one for each piece, in this tab's memory only: Hand In Work on that piece
   opens them again. A sign-out (Log Out, another card, another class) lets
   them go with the rest of the student's sends (s/send.js, share). */
import { esc } from '../shared/html.ts';

export const SendNote = (function () {
  'use strict';
  const WARN = 200;

  function left(note: string, max: number) {
    const n = max - String(note || '').length;
    if (n > WARN) return '';
    return n <= 0 ? 'The note is full.' : n + (n === 1 ? ' character' : ' characters') + ' left.';
  }

  function html(note: string, max: number) {
    return (
      '<label class="sp-send-note-label" for="sp-send-note">Note for Your Teacher</label>' +
      '<textarea id="sp-send-note" class="sp-send-note" maxlength="' +
      max +
      '" rows="6" aria-describedby="sp-send-count">' +
      esc(note) +
      '</textarea><p class="sp-send-count" id="sp-send-count" aria-live="polite">' +
      esc(left(note, max)) +
      '</p>'
    );
  }

  /** The note as typed, cut to max; the box grown and the count and scroll kept up.
   **/
  function input(el: HTMLTextAreaElement, max: number) {
    const note = String(el.value || '').slice(0, max);
    const wrap = el.parentNode;
    const page = window.StudentPage;
    if (page && page.grow) page.grow(el);
    const count = wrap && (wrap as Element).querySelector('#sp-send-count');
    if (count) count.textContent = left(note, max);
    const foot = wrap && (wrap as Element).querySelector('.sp-send-foot');
    if (!foot || el.selectionEnd < el.value.length || !window.scrollBy) return note;
    const over =
      (count && count.textContent ? count : el).getBoundingClientRect().bottom + 12 - foot.getBoundingClientRect().top;
    if (over > 0) window.scrollBy(0, over);
    return note;
  }

  const PLAN_ARROW =
    '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M5 12h14M13 6l6 6-6 6"/></svg>';
  /** Your Plan From Last Time and Did You Do It? (S10-F2), above the note. Moved here from s/send.js.
   **/
  function planAsk(send: StudentSendJob, p: SvPiece, FOLLOWED: Record<string, string>) {
    if (!p.plan || !p.plan.text) return '';
    return (
      '<section class="sp-send-plan" aria-labelledby="sp-send-plan-title"><h2 class="sp-plan-title" id="sp-send-plan-title">' +
      PLAN_ARROW +
      'Your Plan From Last Time</h2><p class="sp-plan-words">' +
      esc(p.plan.text) +
      '</p><h3 class="sp-send-plan-ask" id="sp-send-plan-ask">Did You Do It?</h3><div class="sp-choices" role="radiogroup" aria-label="Did you follow your plan?">' +
      Object.keys(FOLLOWED)
        .map(function (k) {
          const on = send.followed === k;
          return (
            // Yes green when chosen, as the board; Partly and Not This Time blue.
            '<button type="button" class="sp-choice' +
            (k === 'yes' ? ' sp-choice-green' : '') +
            '" role="radio" aria-checked="' +
            on +
            '" tabindex="' +
            (on || (!send.followed && k === 'yes') ? '0' : '-1') +
            '" data-act="send-followed" data-value="' +
            k +
            '">' +
            esc(FOLLOWED[k]) +
            '</button>'
          );
        })
        .join('') +
      '</div></section>'
    );
  }

  /** The button, and the assignment under it when open.
   * @param p the piece*/
  function about(p: SvPiece, open: boolean) {
    const view = window.StudentPageView;
    const rubric = window.StudentRubric;
    const body =
      (p.description ? '<p class="sp-piece-about">' + esc(p.description) + '</p>' : '') +
      // A handout opens from the Assignments list only: send.js keeps the draft first (send-handout).
      (view && view.resourcesHtml
        ? view.resourcesHtml(p, false).replace(/data-act="handout"/g, 'data-act="send-handout"')
        : '') +
      (p.rubric && rubric ? '<div class="sp-send-about-rubric">' + rubric.cards(p) + '</div>' : '');
    if (!body) return '';
    return (
      '<button type="button" class="sp-btn sp-btn-tint sp-send-about-btn" data-act="send-about" aria-expanded="' +
      open +
      '" aria-controls="sp-send-about">' +
      (open ? 'Hide Assignment' : 'View Assignment') +
      '</button>' +
      (open
        ? '<section class="sp-view sp-send-about" id="sp-send-about" aria-label="The Assignment">' + body + '</section>'
        : '')
    );
  }

  /** Back to Assignments, under Handed In: a list icon, then the words (the Handed In board). */
  function listHtml() {
    return (
      '<button type="button" class="sp-btn sp-btn-primary sp-btn-big sp-send-back-list" data-act="send-done">' +
      '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true" focusable="false"><path d="M4 6h16M4 12h16M4 18h10"/></svg>' +
      'Back to Assignments</button>'
    );
  }

  let drafts: Record<string, StudentSendJob> = {};
  /** Back from Check and Send: a send not started, with something in it, is kept for its piece.
   **/
  function keep(send: StudentSendJob) {
    const key = send.student + ':' + send.id + ':' + !!send.replace;
    if (send.step === 'check' && !send.busy && (send.pages.length || send.note)) drafts[key] = send;
    else delete drafts[key];
  }
  /** The draft for this student's piece, if one is kept, taken off the list.
   **/
  function kept(student: string, id: string, replace: boolean) {
    const key = student + ':' + id + ':' + !!replace;
    const send = drafts[key];
    delete drafts[key];
    return send && send.step === 'check' ? send : null;
  }

  /** Presses Check and Send leaves to this file; true when handled.
   *@param S the page's state */
  function press(act: string, el: HTMLElement, S: StudentPageState) {
    if (act === 'card-done' || act === 'class-open' || act === 'card-add') drafts = {};
    // Back from a handout opened here: Check and Hand In again, where the student was (Colin, Dec 5 2026:
    // "i back out, and it takes me out to this other screen and i have to find where i was again").
    const from = S.handoutFrom;
    if (from && act === 'handout-close') {
      S.handoutFrom = null;
      kept(from.send.student, from.send.id, from.send.replace);
      S.send = from.send;
      S.screen = 'send';
      S.handout = '';
      S.handoutMenu = false;
      S.handoutPiece = '';
      S.handoutPage = 0;
      const SP = window.StudentPage;
      SP.paint('[data-act="send-handout"][data-resource="' + String(from.resource).replace(/["\\]/g, '') + '"]');
      if (typeof window.scrollTo === 'function') window.scrollTo(0, from.y);
      return true;
    }
    if (from && !/^handout/.test(act)) S.handoutFrom = null;
    if (S.screen !== 'send' || !S.send) return false;
    if (act === 'send-about') {
      S.send.about = !S.send.about;
      window.StudentPage.paint('[data-act="send-about"]');
      return true;
    }
    if (act !== 'send-handout') return false;
    // A handout under View Assignment: the draft kept, then the handout opened as from its card,
    // before any redraw, so the page's own press (s/app.js, s/handouts.js) opens it. Its Back comes here again (above).
    keep(S.send);
    S.handoutFrom = {
      send: S.send,
      resource: el.getAttribute('data-resource') || '',
      y: typeof window.scrollY === 'number' ? window.scrollY : 0,
    };
    S.send = null;
    S.screen = 'assignments';
    el.setAttribute('data-act', 'handout');
    el.click();
    return true;
  }

  return {
    press: press,
    html: html,
    input: input,
    planAsk: planAsk,
    about: about,
    listHtml: listHtml,
    keep: keep,
    kept: kept,
    clear: function () {
      drafts = {};
    },
  };
})();

window.SendNote = SendNote; // bridge until the classic files that read it import it
