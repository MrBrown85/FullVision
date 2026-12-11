// @ts-check
/* rec-group-who.js — Who's Speaking in This Part? (artboard 56; slice G4s).
   A group often records around one phone, so anyone in the group can tick
   everyone who talks in a part and talk time stays fair. The sheet opens from a
   part's sheet; each tick is saved at once through RecData.updatePart(aid, id,
   { speakers }), one after another, and the screen is not drawn again under the
   student's finger. The recorder is always ticked. Done closes the sheet and
   reads the recording again. Pure drawing apart from the saves. */
import { esc } from '../shared/html.js';

export const RecGroupWho = (function () {
  'use strict';
  var U = window.RecUi;
  var G = window.RecGroupModel;
  const M = U.M;

  /** One person: their circle, their name, a real checkbox over the round box. @param {any} rec @param {any} p @param {string} id */
  function personRow(rec, p, id) {
    var on = G.speakersOf(p).indexOf(id) >= 0;
    var recorder = id === p.by;
    var name = G.fullName(rec, id);
    return (
      '<li class="sp-rec-who-li"><label class="sp-rec-who-row">' +
      window.RecGroup.face(rec, id).replace('class="sp-rec-face"', 'class="sp-rec-face sp-rec-face-lg"') +
      '<span class="sp-rec-who-words"><span class="sp-rec-who-name">' +
      esc(name) +
      '</span>' +
      (recorder ? '<span class="sp-rec-who-note">Recorded It</span>' : '') +
      '</span>' +
      '<input type="checkbox" class="sp-rec-who-in" data-act="rec-group-speaks" data-who="' +
      esc(id) +
      '" aria-label="' +
      esc(name + ' speaks in this part') +
      '"' +
      (on ? ' checked' : '') +
      (recorder ? ' disabled' : '') +
      '><span class="sp-rec-who-box" aria-hidden="true">' +
      U.icon('check', 14, 3) +
      '</span></label></li>'
    );
  }

  /** The sheet for part p, which is number i + 1. @param {any} R @param {any} p @param {number} i */
  function html(R, p, i) {
    var rec = R.rec;
    var name = M().label(p, i + 1);
    var order = R.whoOrder && R.whoOrder.length ? R.whoOrder : G.whoOrder(rec, p);
    var who = p.by === rec.me ? 'You recorded' : G.firstName(rec, p.by) + ' recorded';
    return (
      '<div class="sp-rec-sheet-wrap"><div class="sp-rec-backdrop" data-act="rec-group-who-done"></div>' +
      '<div class="sp-rec-sheet sp-rec-who" role="dialog" aria-modal="true" aria-labelledby="sp-rec-who-title">' +
      '<span class="sp-rec-grab" aria-hidden="true"></span><div class="sp-rec-who-head"><div class="sp-rec-who-words">' +
      '<h2 class="sp-rec-sheet-name" id="sp-rec-who-title" tabindex="-1">Who’s Speaking?</h2>' +
      '<span class="sp-rec-row-line">' +
      esc('Part ' + (i + 1) + ' · ' + name + ' · ' + M().fmt(M().partMs(p))) +
      '</span></div>' +
      U.btn('primary', 'rec-group-who-done', 'check', 'Done', ' style="min-height:44px;width:auto;padding:0 16px"') +
      '</div>' +
      (R.msg ? '<p class="sp-send-msg sp-msg" role="alert">' + esc(R.msg) + '</p>' : '') +
      '<p class="sp-rec-who-help">' +
      esc(who + ' this part. Tick everyone who talks in it.') +
      '</p><ul class="sp-rec-who-list">' +
      order
        .filter((/** @type {string} */ id) => G.fullName(rec, id) !== 'Someone')
        .map((/** @type {string} */ id) => personRow(rec, p, id))
        .join('') +
      '</ul></div></div>'
    );
  }

  /** Opens the sheet from the part's own sheet. @param {any} R */
  function open(R) {
    var p = R.rec.parts.filter((/** @type {any} */ x) => x.id === R.sheet)[0];
    if (!p) return;
    R.sheetAsk = 'who';
    R.whoOrder = G.whoOrder(R.rec, p);
    window.RecStudent.paint('#sp-rec-who-title');
  }

  /** A box ticked or cleared: saved at once, in order, and kept on the screen as it is. @param {any} R @param {Element} el */
  function speaks(R, el) {
    var sheet = el.closest('.sp-rec-who');
    var p = R.rec.parts.filter((/** @type {any} */ x) => x.id === R.sheet)[0];
    if (!sheet || !p) return;
    /** @type {string[]} */
    var ids = [];
    sheet.querySelectorAll('.sp-rec-who-in').forEach(function (/** @type {any} */ b) {
      if (b.checked) ids.push(b.getAttribute('data-who'));
    });
    var before = p.speakers;
    p.speakers = ids;
    R.msg = '';
    R.whoSave = (R.whoSave || Promise.resolve())
      .then(() => window.RecData.updatePart(R.aid, p.id, { speakers: ids }))
      .then(null, function () {
        p.speakers = before;
        R.msg = 'That did not save. Try again.';
        window.RecStudent.paint();
      });
  }

  /** Done: closes the sheet, then reads the recording again once every save is in. @param {any} R */
  function done(R) {
    var wait = R.whoSave || Promise.resolve();
    R.whoOrder = null;
    window.RecActions.closeSheet(R);
    wait.then(() => window.RecStudent.reload(R));
  }

  /** @param {any} R @param {string} act @param {Element} el */
  function press(R, act, el) {
    if (act === 'rec-group-who') return open(R);
    if (act === 'rec-group-speaks') return speaks(R, el);
    if (act === 'rec-group-who-done') return done(R);
  }

  return { html: html, press: press };
})();

window.RecGroupWho = RecGroupWho; // bridge until the classic files that read it import it
