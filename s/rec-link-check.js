// @ts-check
/* rec-link-check.js — is what a student pasted a link we can take
   (docs/plans/audio-submissions-plan.md, slice A3, "Paste a Link")? Pure: no
   page. Only https links; anything else gets a plain sentence that says what
   to do. check(text) gives { ok, url } or { ok: false, why, say }. */
export const RecLinkCheck = (function () {
  'use strict';
  var LONGEST = 2000;
  var SAY = {
    empty: 'Paste the link to your recording first.',
    bad: 'That does not look like a link. Copy the whole link, including the https:// at the start, and paste it here.',
    space: 'That link has a space in it. Copy the whole link again.',
    http: 'This link starts with http://. We only take links that start with https://. Check it, or upload the file instead.',
    scheme: 'We only take links that start with https://. Check the link, or upload the file instead.',
    long: 'That link is too long. Share the file again to get a shorter link, or upload the file instead.',
  };

  /** @param {string} text @returns {{ ok: true, url: string } | { ok: false, why: string, say: string }} */
  function check(text) {
    var t = String(text == null ? '' : text).trim();
    /** @param {'empty' | 'bad' | 'space' | 'http' | 'scheme' | 'long'} why */
    var no = why => ({ ok: /** @type {false} */ (false), why: why, say: SAY[why] });
    if (!t) return no('empty');
    if (/\s/.test(t)) return no('space');
    if (t.length > LONGEST) return no('long');
    /** @type {URL} */
    var u;
    try {
      u = new URL(t);
    } catch (e) {
      return no('bad');
    }
    if (u.protocol === 'http:') return no('http');
    if (u.protocol !== 'https:')
      return no(/^[a-z][a-z0-9+.-]*:/i.test(t) && !/^[^/]*\.[^/]*:\d/.test(t) ? 'scheme' : 'bad');
    if (u.username || u.password || u.hostname.indexOf('.') < 1) return no('bad');
    return { ok: true, url: t };
  }

  return { check: check, SAY: SAY };
})();

window.RecLinkCheck = RecLinkCheck; // bridge until the classic files that read it import it
