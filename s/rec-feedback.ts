// @ts-check
/* rec-feedback.js — a returned recording in Your Feedback (artboard 32): the "Listen to Recording" card
   and, beside each criterion's level, its ▶ moment (docs/plans/audio-submissions-plan.md, slice A4).
   Behind the build flag `recordings`; with it off every call answers '' and nothing is touched.

   s/page-view.js asks `RecFeedback.listenHtml(piece)` where Your Feedback draws its first card. The
   moments are added after the page is drawn (the page's own rows, found by the criterion's name), so
   Your Result stays the page's own level display and calc.js's words. A criterion's moment is the
   teacher's level-click mark on it (a comment whose id starts mk- with no text), else its first comment.
   A press on a moment opens Listen to Recording (s/rec-feedback-play.js) and plays from there. */
import { esc } from '../shared/html.ts';

import type { StudentPageState } from './student.ts';
export const RecFeedback = (function () {
  'use strict';
  let S: StudentPageState | null = null;
  let fbs: Record<
    string,
    { gen: number; criteria: RecCriterion[]; split: { comments: RecComment[]; marks: RecComment[] } }
  > = {};
  const asking: Record<string, boolean> = {};
  const HEADPHONES =
    '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 18v-6a9 9 0 0 1 18 0v6"></path><path d="M21 19a2 2 0 0 1-2 2h-1v-6h3z"></path><path d="M3 19a2 2 0 0 0 2 2h1v-6H3z"></path></svg>';

  function on() {
    return !!(window.RecCard && window.RecCardModel && window.BuildFlags.on('recordings'));
  }

  /** The recording of a piece that came back, or null.*/
  function recOf(aid: string) {
    const rec = window.RecCard.store.recs[aid];
    return rec && (rec.status === 'returned' || rec.status === 'revise') ? rec : null;
  }

  /** The teacher's comments and the criteria for a piece; asks for them once per read of the recordings.*/
  function feedbackOf(aid: string) {
    const gen = window.RecCard.gen();
    const had = fbs[aid];
    if ((!had || had.gen !== gen) && !asking[aid]) {
      asking[aid] = true;
      window.RecData.feedback(aid).then(
        function (fb: { comments: RecComment[]; criteria: RecCriterion[] }) {
          fbs[aid] = { gen: gen, criteria: fb.criteria || [], split: window.RecCardModel.split(fb.comments) };
          asking[aid] = false;
          window.RecCard.repaint();
        },
        function () {
          asking[aid] = false;
        },
      );
    }
    return had || null;
  }

  /** The Listen to Recording card, first on Your Feedback (artboard 32).*/
  function listenHtml(p: SvPiece) {
    if (!on() || !p) return '';
    window.RecCard.warm();
    const rec = recOf(p.id);
    if (!rec) return '';
    const f = feedbackOf(p.id);
    const M = window.RecordingModel;
    const U = window.RecUi;
    const bits = [U.plural(rec.parts.length, 'Part', 'Parts'), M.fmt(M.total(rec.parts))];
    if (f) bits.push(window.RecCardModel.countWords(f.split.comments.length));
    return (
      '<button type="button" class="sp-rcf-card" data-act="rc-listen" data-piece="' +
      esc(p.id) +
      '">' +
      HEADPHONES +
      '<span class="sp-rcf-words"><span class="sp-rcf-h">Listen to Recording</span><span class="sp-rcf-s">' +
      esc(bits.join(' · ')) +
      '</span></span>' +
      U.icon('chevron', 16, 2.2) +
      '</button>'
    );
  }

  /**
   * The ▶ button beside a level.
   **/
  function momentHtml(at: number, name: string) {
    const t = window.RecordingModel.fmt(at);
    return (
      '<button type="button" class="sp-rcf-moment" data-act="rc-moment" data-at="' +
      Math.round(at) +
      '" aria-label="' +
      esc('Hear ' + name + ' at ' + t) +
      '">' +
      window.RecUi.play(10) +
      esc(t) +
      '</button>'
    );
  }

  /** Puts a ▶ moment before the level of each criterion that has one, in the rows the page drew.*/
  function decorate(root: Element) {
    const aid = S && S.feedback;
    const f = aid && recOf(aid) ? feedbackOf(aid) : null;
    if (!f || S!.screen !== 'assignments') return;
    const found = f;
    const rows = root.querySelectorAll('.sp-fb-row, .sp-fb-criterion');
    rows.forEach(function (row) {
      const nameEl = row.querySelector('.sp-fb-row-name, .sp-fb-crit-name');
      const chip = row.querySelector('.sp-level');
      const name = nameEl ? String(nameEl.textContent || '').trim() : '';
      const crit = found.criteria.filter(c => String(c.name).trim() === name)[0];
      const at = crit ? window.RecCardModel.momentOf(crit.id, found.split) : null;
      if (at === null || !chip || row.querySelector('.sp-rcf-moment')) return;
      // html-safe: momentHtml escapes the label and the time; the number is a rounded millisecond count.
      chip.insertAdjacentHTML('beforebegin', momentHtml(at, name));
    });
  }

  /**
   * A press.
   **/
  function click(act: string, el: Element) {
    if (!S || S.screen !== 'assignments' || !on()) return;
    const aid = S.feedback || '';
    if (act === 'rc-listen') return window.RecHear.open(aid, null);
    if (act === 'rc-moment') return window.RecHear.open(aid, Number(el.getAttribute('data-at')) || 0);
  }

  StudentPage.addScreens({
    file: 'rec-feedback',
    render: {},
    click: click,
    drawn: function (root: Element) {
      if (on()) decorate(root);
    },
    share: function (state) {
      if (S && state !== S) fbs = {};
      S = state;
    },
  });

  return { listenHtml: listenHtml, feedbackOf: feedbackOf, recOf: recOf };
})();

window.RecFeedback = RecFeedback; // bridge until the classic files that read it import it
