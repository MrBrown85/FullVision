// @ts-check
/* shared/scan-label-look.js — the looking half of the sticker reader
 * (docs/plans/add-work-for-class-plan.md, B4): one page's pixels in, the
 * sticker on it out. Moved here unchanged from shared/scan-label-read.js so
 * the same code runs in both places a page is read:
 *   - shared/scan-label-worker.js, a background worker, so the page stays
 *     live while a scan is read;
 *   - the page itself (ScanLabelRead.read), when no worker can be made.
 * Nothing here touches the page or the network: it is window.ScanLabelLook
 * on a page and self.ScanLabelLook in a worker.
 *
 *   ScanLabelLook.pixels(picture) → Promise of { width, height, data }
 *     a Blob, { blob }, raw pixels (RGBA), or anything a canvas can draw.
 *     Rejects when it is not a picture.
 *   ScanLabelLook.look(jsQR, px, pause) → Promise of { code, upsideDown, turn } or null
 *     px is never painted over. `pause`, when given, is awaited before each
 *     jsQR look (the page's own read gives way between looks); it changes
 *     nothing about what is found, and throwing from it stops the read.
 *   ScanLabelLook.stickerCode(text), turnOf(location), MAX_LOOKS, TILES, SMALL
 *
 * What a read does is described in shared/scan-label-read.js. */
/** @type {any} */ (typeof window !== 'undefined' ? window : self).ScanLabelLook = (function () {
  'use strict';

  var STICKER_RE = /^FVS([23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{12})$/;
  var MAX_LOOKS = 4; // pictures looked at per page: the first, and after each code that was not a sticker
  var TILES = 3; // the page is looked at whole, then in TILES × TILES overlapping parts
  var SMALL = 4; // then in SMALL × SMALL smaller parts, drawn twice as big
  var BLANK_GROW = 0.25; // a code that is not a sticker is blanked this much beyond its corners

  /* ── The picture as pixels ── */

  /** @param {number} w @param {number} h */
  function _canvas(w, h) {
    if (typeof OffscreenCanvas === 'function') return new OffscreenCanvas(w, h);
    var el = document.createElement('canvas');
    el.width = w;
    el.height = h;
    return el;
  }
  /** @param {any} source @param {number} w @param {number} h */
  function _drawn(source, w, h) {
    var c = _canvas(w, h);
    var ctx = /** @type {any} */ (c.getContext('2d', { willReadFrequently: true }));
    ctx.drawImage(source, 0, 0, w, h);
    var img = ctx.getImageData(0, 0, w, h);
    return { width: w, height: h, data: img.data };
  }
  /** @param {any} picture @returns {Promise<{ width: number, height: number, data: Uint8ClampedArray }>} */
  async function pixels(picture) {
    if (!picture) throw new Error('nothing to read');
    if (picture.data && picture.width > 0 && picture.height > 0) return picture;
    var blob = typeof Blob !== 'undefined' && picture instanceof Blob ? picture : picture.blob;
    if (typeof Blob !== 'undefined' && blob instanceof Blob) {
      var bitmap = await createImageBitmap(blob);
      try {
        return _drawn(bitmap, bitmap.width, bitmap.height);
      } finally {
        if (typeof bitmap.close === 'function') bitmap.close();
      }
    }
    var w = picture.naturalWidth || picture.width;
    var h = picture.naturalHeight || picture.height;
    if (w > 0 && h > 0) return _drawn(picture, w, h);
    throw new Error('nothing to read');
  }

  /* ── Where a code is, and which way up ── */

  /* 0, 90, 180 or 270: how far the code is turned clockwise, from its top
     edge (top-left corner to top-right corner) as the picture shows it. */
  /** @param {any} loc */
  function turnOf(loc) {
    if (!loc || !loc.topLeftCorner || !loc.topRightCorner) return 0;
    var dx = loc.topRightCorner.x - loc.topLeftCorner.x;
    var dy = loc.topRightCorner.y - loc.topLeftCorner.y;
    var deg = (Math.atan2(dy, dx) * 180) / Math.PI; // y grows downward: 90 is turned clockwise
    return (((Math.round(deg / 90) * 90) % 360) + 360) % 360;
  }

  /* The corners of a found code, grown a little, and the box around them. */
  /** @param {{ width: number, height: number }} px @param {any} loc */
  function _grownBox(px, loc) {
    var pts = [loc.topLeftCorner, loc.topRightCorner, loc.bottomRightCorner, loc.bottomLeftCorner];
    var cx = 0;
    var cy = 0;
    pts.forEach(function (p) {
      cx += p.x / 4;
      cy += p.y / 4;
    });
    var grown = pts.map(function (p) {
      return { x: cx + (p.x - cx) * (1 + BLANK_GROW), y: cy + (p.y - cy) * (1 + BLANK_GROW) };
    });
    var xs = grown.map(function (p) {
      return p.x;
    });
    var ys = grown.map(function (p) {
      return p.y;
    });
    return {
      grown: grown,
      x0: Math.max(0, Math.floor(Math.min.apply(null, xs))),
      x1: Math.min(px.width - 1, Math.ceil(Math.max.apply(null, xs))),
      y0: Math.max(0, Math.floor(Math.min.apply(null, ys))),
      y1: Math.min(px.height - 1, Math.ceil(Math.max.apply(null, ys))),
    };
  }

  /* Paint a found code white, a little beyond its corners, so the next look finds another. */
  /** @param {{ width: number, height: number, data: Uint8ClampedArray }} px @param {any} loc */
  function _blank(px, loc) {
    var box = _grownBox(px, loc);
    var grown = box.grown;
    /** @param {number} x @param {number} y */
    function inside(x, y) {
      var sign = 0;
      for (var i = 0; i < 4; i++) {
        var a = grown[i];
        var b = grown[(i + 1) % 4];
        var cross = (b.x - a.x) * (y - a.y) - (b.y - a.y) * (x - a.x);
        if (cross === 0) continue;
        var s = cross > 0 ? 1 : -1;
        if (sign && s !== sign) return false;
        sign = s;
      }
      return true;
    }
    for (var y = box.y0; y <= box.y1; y++) {
      for (var x = box.x0; x <= box.x1; x++) {
        if (!inside(x + 0.5, y + 0.5)) continue;
        var i = (y * px.width + x) * 4;
        px.data[i] = px.data[i + 1] = px.data[i + 2] = 255;
      }
    }
  }

  /* A sticker's code from a QR read, or '' when it is not one. */
  /** @param {unknown} text */
  function stickerCode(text) {
    var m = typeof text === 'string' ? STICKER_RE.exec(text) : null;
    return m ? m[1] : '';
  }

  /* The parts of the picture looked at, in order: the whole page; then
     TILES × TILES overlapping parts each half its width and height; then
     SMALL × SMALL overlapping parts each a third of its width and height,
     drawn twice as big. jsQR finds one code per look and can find none when
     a page holds two (a handout's QR and a sticker), so a part with only one
     in it is looked at too. A sticker's squares are only three or four
     pixels wide on a page of about 2000 pixels, and jsQR misses some at
     that size; drawn twice as big it finds more of them (the read trial,
     scripts/sticker-read-trial.mjs). */
  /** @param {number} w @param {number} h */
  function _regions(w, h) {
    var out = [{ x: 0, y: 0, w: w, h: h, s: 1 }];
    /** @param {number} n @param {number} part @param {number} scale */
    function grid(n, part, scale) {
      var tw = Math.ceil(w / part);
      var th = Math.ceil(h / part);
      for (var j = 0; j < n; j++) {
        for (var i = 0; i < n; i++) {
          out.push({
            x: Math.round((i * (w - tw)) / (n - 1)),
            y: Math.round((j * (h - th)) / (n - 1)),
            w: tw,
            h: th,
            s: scale,
          });
        }
      }
    }
    grid(TILES, 2, 1);
    grid(SMALL, 3, 2);
    return out;
  }
  /* A part of the picture in grey, as jsQR reads it. */
  /** @param {{ width: number, data: Uint8ClampedArray }} px @param {{ x: number, y: number, w: number, h: number }} r */
  function _grey(px, r) {
    var src = px.data;
    var pw = px.width;
    var grey = new Float32Array(r.w * r.h);
    for (var y = 0; y < r.h; y++) {
      for (var x = 0; x < r.w; x++) {
        var i = ((r.y + y) * pw + r.x + x) * 4;
        grey[y * r.w + x] = 0.299 * src[i] + 0.587 * src[i + 1] + 0.114 * src[i + 2];
      }
    }
    return grey;
  }
  /* A part of the picture drawn r.s times as big, smoothly (in grey, which is all jsQR reads). */
  /** @param {{ width: number, height: number, data: Uint8ClampedArray }} px @param {{ x: number, y: number, w: number, h: number, s: number }} r */
  function _enlarged(px, r) {
    var W = r.w * r.s;
    var H = r.h * r.s;
    var grey = _grey(px, r);
    var out = new Uint8ClampedArray(W * H * 4);
    for (var Y = 0; Y < H; Y++) {
      var sy = Math.min(r.h - 1, Math.max(0, (Y + 0.5) / r.s - 0.5));
      var y0 = Math.floor(sy);
      var y1 = Math.min(r.h - 1, y0 + 1);
      var fy = sy - y0;
      for (var X = 0; X < W; X++) {
        var sx = Math.min(r.w - 1, Math.max(0, (X + 0.5) / r.s - 0.5));
        var x0 = Math.floor(sx);
        var x1 = Math.min(r.w - 1, x0 + 1);
        var fx = sx - x0;
        var top = grey[y0 * r.w + x0] * (1 - fx) + grey[y0 * r.w + x1] * fx;
        var bottom = grey[y1 * r.w + x0] * (1 - fx) + grey[y1 * r.w + x1] * fx;
        var o = (Y * W + X) * 4;
        out[o] = out[o + 1] = out[o + 2] = top * (1 - fy) + bottom * fy;
        out[o + 3] = 255;
      }
    }
    return { width: W, height: H, data: out };
  }
  /** @param {{ width: number, height: number, data: Uint8ClampedArray }} px @param {{ x: number, y: number, w: number, h: number, s: number }} r */
  function _crop(px, r) {
    if (r.s !== 1) return _enlarged(px, r);
    if (r.x === 0 && r.y === 0 && r.w === px.width && r.h === px.height) return px;
    var data = new Uint8ClampedArray(r.w * r.h * 4);
    for (var y = 0; y < r.h; y++) {
      var from = ((r.y + y) * px.width + r.x) * 4;
      data.set(px.data.subarray(from, from + r.w * 4), y * r.w * 4);
    }
    return { width: r.w, height: r.h, data: data };
  }
  /* A found code no wider than a third of the part it was found in: a real
     code on a page, not one made of two codes' corner squares. */
  /** @param {any} loc @param {{ width: number, height: number }} part */
  function _plausible(loc, part) {
    var most = Math.min(part.width, part.height) / 3;
    var a = loc.topLeftCorner;
    var b = loc.topRightCorner;
    var c = loc.bottomLeftCorner;
    var top = Math.hypot(b.x - a.x, b.y - a.y);
    var left = Math.hypot(c.x - a.x, c.y - a.y);
    return top <= most && left <= most && top >= left / 2 && left >= top / 2;
  }
  /* A code's corners in a part, as places on the whole picture. */
  /** @param {any} loc @param {{ x: number, y: number, s: number }} r */
  function _moved(loc, r) {
    /** @type {any} */
    var out = {};
    ['topLeftCorner', 'topRightCorner', 'bottomRightCorner', 'bottomLeftCorner'].forEach(function (k) {
      out[k] = { x: loc[k].x / r.s + r.x, y: loc[k].y / r.s + r.y };
    });
    return out;
  }

  /* The first sticker found, part by part in order, other than `seen`; the
     parts after the part it is found in are never looked at. A code that is
     not a sticker, or the sticker `seen` found again, is blanked (on a copy)
     and that part looked at again. */
  /** @param {any} jsQR @param {{ px: any, own: () => void }} pic @param {(() => any) | null | undefined} pause @param {string} [seen] */
  async function _first(jsQR, pic, pause, seen) {
    var regions = _regions(pic.px.width, pic.px.height);
    for (var g = 0; g < regions.length; g++) {
      var r = regions[g];
      for (var look = 0; look < MAX_LOOKS; look++) {
        var part = _crop(pic.px, r);
        if (pause) await pause();
        var got = jsQR(part.data, part.width, part.height, { inversionAttempts: 'dontInvert' });
        if (!got || !got.location) break;
        var loc = _moved(got.location, r);
        var code = stickerCode(got.data);
        if (code && code !== seen) return { code: code, location: loc };
        // jsQR can make one "code" out of the corner squares of two (a handout's and a
        // sticker's), and answers it with no text. Blanking that would paint over the
        // sticker: the next part is looked at instead.
        if (!code && (!got.data || !_plausible(got.location, part))) break;
        pic.own();
        _blank(pic.px, loc);
      }
    }
    return null;
  }

  /** @param {any} jsQR @param {{ width: number, height: number, data: Uint8ClampedArray }} px @param {(() => any) | null} [pause] */
  async function look(jsQR, px, pause) {
    var copied = false;
    var pic = {
      px: px,
      own: function () {
        // Never paint over the caller's own pixels.
        if (!copied) {
          pic.px = { width: pic.px.width, height: pic.px.height, data: new Uint8ClampedArray(pic.px.data) };
          copied = true;
        }
      },
    };
    var found = await _first(jsQR, pic, pause);
    if (!found) return null;
    // A second, different sticker anywhere on the page names no one: with the first
    // blanked out, the page is looked at again, part by part, as for the first. The
    // same sticker found again (in a part that overlaps, or stuck on twice) is one
    // sticker; a code that is not a sticker is not a second sticker.
    pic.own();
    _blank(pic.px, found.location);
    if (await _first(jsQR, pic, pause, found.code)) return null;
    var turn = turnOf(found.location);
    return { code: found.code, upsideDown: turn === 180, turn: turn };
  }

  return {
    pixels: pixels,
    look: look,
    stickerCode: stickerCode,
    turnOf: turnOf,
    MAX_LOOKS: MAX_LOOKS,
    TILES: TILES,
    SMALL: SMALL,
  };
})();
