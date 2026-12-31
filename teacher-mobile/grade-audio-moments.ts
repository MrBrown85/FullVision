// @ts-check
/* grade-audio-moments.js — where a recording's comments show on the phone's grading card (slice A8; artboard 61):
   a pin on the wave for each, and under each criterion, beside its name, the moments marked for it ("2:14").
   The criteria are the ones the card already draws (the rubric's criteria, or the competencies), read from the
   card, so the Competencies | Rubric choice under ⋯ and the card's own order are followed with no second list.
   Every name and time goes through MComponents.esc. A moment is a real button: it opens that comment to edit. */
import { esc } from '../shared/html.ts';
import { RecordingModel } from '../shared/recording-model.ts';

export const MGradeAudioMoments = (function () {
  'use strict';

  const M = window.MGradeAudioModel;

  /** The id a criterion's group saves its comments under: a rubric criterion's id, or the competency's.*/
  function idOf(group: Element) {
    const c = group.getAttribute('data-critid');
    if (c) return c;
    const t = group.querySelector('[data-tid]');
    return t ? t.getAttribute('data-tid') || '' : '';
  }

  /** The card's criterion groups.*/
  function groupsOf(box: Element): HTMLElement[] {
    const card = box.closest('.m-swiper-card');
    return card ? Array.from(card.querySelectorAll<HTMLElement>('.m-crit-group, .m-score-group')) : [];
  }

  /** The criteria the card scores, in its order: [{ id, name, group }].*/
  function criteriaOn(box: Element) {
    const out: { id: string; name: string; group: HTMLElement }[] = [];
    groupsOf(box).forEach(function (g) {
      const id = idOf(g);
      const nameEl = g.querySelector('.m-crit-name');
      const seen = out.some(function (c) {
        return c.id === id;
      });
      if (id && nameEl && !seen) out.push({ id: id, name: String(nameEl.textContent || '').trim(), group: g });
    });
    return out;
  }

  /**
   * The wave's pins: AudioWave draws each as a button, named by its time and criterion.
   **/
  function pinList(
    comments: { id: string; at: number; crit: string | null }[],
    total: number,
    names: Record<string, string>,
  ) {
    return comments.map(function (c) {
      return { id: c.id, at: total > 0 ? c.at / total : 0, label: '', name: M.pinLabel(c, names) };
    });
  }

  /**
   * The moments under each criterion's name, drawn again from the comments.
   **/
  function paintChips(box: Element, comments: RecComment[]) {
    const by = M.byCriterion(comments);
    groupsOf(box).forEach(function (g) {
      const old = g.querySelector('.m-ra-moments');
      if (old) old.remove();
      const list = by[idOf(g)] || [];
      const head = g.querySelector('.m-crit-head');
      if (!list.length || !head) return;
      const wrap = document.createElement('span');
      wrap.className = 'm-ra-moments';
      // html-safe: times are ours; the criterion's name goes through esc
      wrap.innerHTML = list
        .map(function (c) {
          const name = String((g.querySelector('.m-crit-name') || {}).textContent || '').trim();
          return (
            '<button type="button" class="m-ra-moment" data-mga="moment" data-id="' +
            esc(c.id) +
            '" aria-label="' +
            esc('Comment at ' + RecordingModel.fmt(c.at) + ', ' + name) +
            '">' +
            esc(RecordingModel.fmt(c.at)) +
            '</button>'
          );
        })
        .join('');
      head.after(wrap); // a row of its own: the name and the − + and comment buttons already fill the head
    });
  }

  return { criteriaOn: criteriaOn, pinList: pinList, paintChips: paintChips };
})();

window.MGradeAudioMoments = MGradeAudioMoments; // bridge until the classic files that read it import it
