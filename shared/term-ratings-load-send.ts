// @ts-check
/* term-ratings-load-send.js — a class load sends up each term rating this device has and the server does not
   (docs/plans/device-only-to-server-plan.md, A2). Moved out of _applyBundleTermRatings (shared/data-class-bundle.js)
   as it was, with a count added (shared/device-only-count.js), so slice 12 can delete it whole. */
import { noteDeviceOnlyLoad } from './device-only-count.ts';

/**
 * @param local this device's ratings, the server's merged in
 * @param onServer 'sid|term-N' for each rating the server sent
 */
export function _sendTermRatingsServerLacks(
  local: Record<string, Record<string, Record<string, unknown>>>,
  onServer: Record<string, boolean>,
) {
  Object.keys(local).forEach(function (sid) {
    if (!_isUuid(sid)) return;
    Object.keys(local[sid] || {}).forEach(function (termId) {
      if (onServer[sid + '|' + termId]) return;
      var t = _termNumber(termId);
      var payload = _termRatingPatch(local[sid][termId]);
      var hasContent = Object.keys(payload).some(function (k) {
        var v = payload[k];
        if (Array.isArray(v)) return v.length > 0;
        if (v && typeof v === 'object') return Object.keys(v).length > 0;
        return !!v;
      });
      if (t >= 1 && t <= 6 && hasContent) {
        // The rating's own date goes with it, so it cannot beat a newer change on the server.
        window.v2.saveTermRating(sid, t, payload, { madeAt: local[sid][termId].modified as string | null | undefined });
        noteDeviceOnlyLoad('A2');
      }
    });
  });
}

// The bridge: tests that run a file's text read it as a global.
Object.assign(window, { _sendTermRatingsServerLacks });
