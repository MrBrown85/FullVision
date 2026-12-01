// @ts-check
/* grade-audio-moments.js — where a recording's comments show on the phone's grading card (slice A8; artboard 61):
   a pin on the wave for each, and under each criterion, beside its name, the moments marked for it ("2:14").
   The criteria are the ones the card already draws (the rubric's criteria, or the competencies), read from the
   card, so the Competencies | Rubric choice under ⋯ and the card's own order are followed with no second list.
   Every name and time goes through MComponents.esc. A moment is a real button: it opens that comment to edit. */
window.MGradeAudioMoments = (function () {
  'use strict';

  var M = window.MGradeAudioModel;

  var BUBBLE =
    '<svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>';

  /** @param {string} s */
  function esc(s) {
    return window.MComponents.esc(s);
  }

  /** The id a criterion's group saves its comments under: a rubric criterion's id, or the competency's. @param {any} group */
  function idOf(group) {
    var c = group.getAttribute('data-critid');
    if (c) return c;
    var t = group.querySelector('[data-tid]');
    return t ? t.getAttribute('data-tid') || '' : '';
  }

  /** The card's criterion groups. @param {any} box */
  function groupsOf(box) {
    var card = box.closest('.m-swiper-card');
    return card ? Array.from(card.querySelectorAll('.m-crit-group, .m-score-group')) : [];
  }

  /** The criteria the card scores, in its order: [{ id, name, group }]. @param {any} box */
  function criteriaOn(box) {
    /** @type {{id:string,name:string,group:any}[]} */
    var out = [];
    groupsOf(box).forEach(function (/** @type {any} */ g) {
      var id = idOf(g);
      var nameEl = g.querySelector('.m-crit-name');
      var seen = out.some(function (c) {
        return c.id === id;
      });
      if (id && nameEl && !seen) out.push({ id: id, name: String(nameEl.textContent || '').trim(), group: g });
    });
    return out;
  }

  /** Pins on the wave, one button each, placed by time. @param {{id:string,at:number,crit:string|null}[]} comments @param {number} total @param {Record<string,string>} names */
  function pinsHtml(comments, total, names) {
    return comments
      .map(function (c) {
        return (
          '<button type="button" class="m-ra-pin" data-mga="pin" data-id="' +
          esc(c.id) +
          '" style="left:' +
          M.percent(c.at, total).toFixed(2) +
          '%" aria-label="' +
          esc(M.pinLabel(c, names)) +
          '">' +
          BUBBLE +
          '</button>'
        );
      })
      .join('');
  }

  /** The moments under each criterion's name, drawn again from the comments. @param {any} box @param {any[]} comments */
  function paintChips(box, comments) {
    var by = M.byCriterion(comments);
    groupsOf(box).forEach(function (/** @type {any} */ g) {
      var old = g.querySelector('.m-ra-moments');
      if (old) old.remove();
      var list = by[idOf(g)] || [];
      var head = g.querySelector('.m-crit-head');
      if (!list.length || !head) return;
      var wrap = document.createElement('span');
      wrap.className = 'm-ra-moments';
      // html-safe: times are ours; the criterion's name goes through esc
      wrap.innerHTML = list
        .map(function (/** @type {any} */ c) {
          var name = String((g.querySelector('.m-crit-name') || {}).textContent || '').trim();
          return (
            '<button type="button" class="m-ra-moment" data-mga="moment" data-id="' +
            esc(c.id) +
            '" aria-label="' +
            esc('Comment at ' + window.RecordingModel.fmt(c.at) + ', ' + name) +
            '">' +
            esc(window.RecordingModel.fmt(c.at)) +
            '</button>'
          );
        })
        .join('');
      head.after(wrap); // a row of its own: the name and the − + and comment buttons already fill the head
    });
  }

  return { criteriaOn: criteriaOn, pinsHtml: pinsHtml, paintChips: paintChips };
})();
