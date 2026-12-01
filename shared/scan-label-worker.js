// @ts-check
/* The sticker worker (shared/scan-label-read.js starts it the first time a
   page is read, docs/plans/add-work-for-class-plan.md, B4). It runs the same
   look as the page would (shared/scan-label-look.js, jsQR), off the page's
   own thread, so a teacher can type names while a scan's stickers are read.

   Messages in:   { id, blob }                 a page as a picture file, made into pixels here
                  { id, px: { width, height, data } }  a page's pixels (RGBA)
   Messages out:  { id, got }                  the read: { code, upsideDown, turn } or null
                  { id, needPixels: true }     this browser cannot make that file into pixels
                                               in a worker: the page does it and sends px
                  { id, failed: true }         the look itself threw: the page reads it instead
   Pages are read one at a time, in the order they came, each answered with its own id. */
(function () {
  /** @type {any} */
  var scope = self;
  scope.importScripts('/vendor/jsqr/jsQR.js', '/shared/scan-label-look.js');
  var Look = scope.ScanLabelLook;
  var jsQR = scope.jsQR;
  /** @type {Promise<any>} */
  var lane = Promise.resolve();

  /** @param {any} m */
  async function slwPixels(m) {
    if (m.px) return m.px;
    if (typeof OffscreenCanvas !== 'function' || typeof createImageBitmap !== 'function') return null;
    try {
      return await Look.pixels(m.blob);
    } catch (e) {
      return null; // the page tries, as it would have before: a picture it cannot read either is no sticker
    }
  }

  /** @param {any} m */
  async function slwRead(m) {
    var px = await slwPixels(m);
    if (!px) return scope.postMessage({ id: m.id, needPixels: true });
    try {
      scope.postMessage({ id: m.id, got: await Look.look(jsQR, px, null) });
    } catch (e) {
      scope.postMessage({ id: m.id, failed: true });
    }
  }

  scope.onmessage = function (/** @type {MessageEvent} */ e) {
    var m = e.data || {};
    lane = lane.then(function () {
      return slwRead(m);
    });
  };
})();
