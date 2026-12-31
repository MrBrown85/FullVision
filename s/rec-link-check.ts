// @ts-check
/* rec-link-check.js — is what a student pasted a link we can take
   (docs/plans/audio-submissions-plan.md, slice A3, "Add Link")? Pure: no
   page. Only https links; anything else gets a plain sentence that says what
   to do. check(text) gives { ok, url } or { ok: false, why, say }. */
export const RecLinkCheck = (function () {
  'use strict';
  const LONGEST = 2000;
  const SAY = {
    empty: 'Paste the link to the recording first.',
    bad: 'This is not a valid link. Copy the whole link, including https://, and paste it here.',
    space: 'This link contains a space. Copy the whole link again.',
    http: 'This link starts with http://. Only links that start with https:// are accepted. Check the link, or upload the file instead.',
    scheme: 'Only links that start with https:// are accepted. Check the link, or upload the file instead.',
    long: 'This link is too long. Share the file again to get a shorter link, or upload the file instead.',
  };

  function check(text: string): { ok: true; url: string } | { ok: false; why: string; say: string } {
    const t = String(text == null ? '' : text).trim();
    const no = (why: 'empty' | 'bad' | 'space' | 'http' | 'scheme' | 'long') => ({
      ok: false as false,
      why: why,
      say: SAY[why],
    });
    if (!t) return no('empty');
    if (/\s/.test(t)) return no('space');
    if (t.length > LONGEST) return no('long');
    let u: URL;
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
