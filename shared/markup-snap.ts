/* markup-snap.ts — the highlighter settles onto the line of writing it was drawn over (Colin, Dec 19).
 *
 * A teacher drags the highlighter roughly along a line of a photographed page; when the stroke is let go, it is
 * straightened onto that line: as tall as the writing, from the first word the stroke touched to the last. The page
 * is never read as text. The ink on it is found instead (dark against the paper around it), so it works on
 * handwriting, on any page however it was handed in, and in Demo Mode, with nothing on the server.
 *
 * A stroke that is not along one line (a circle, a slant across two lines, a mark over a drawing) stays as drawn;
 * so does any stroke while the page's picture cannot be read yet. Undo takes a snapped stroke back like any other.
 *
 *   MarkupSnap.warm(img)            start reading the page's ink, for the stroke to come
 *   MarkupSnap.settle(line, img)    the stroke snapped to its line, when there is one (changes line in place)
 *   MarkupSnap.inkOf(pixels, w, h)  the ink in an RGBA picture (for tests)
 *   MarkupSnap.snap(points, ink)    the snapped points and width, or null (for tests)
 */

/** Where a page has ink: 1 for ink, 0 for paper, w × h. */
export type MkInk = { w: number; h: number; dark: Uint8Array };

export const MarkupSnap = (function () {
  'use strict';

  // The page is read at this long side: enough for a line of writing, quick to read.
  var SIDE = 900;
  // Ink is this much darker than the paper around it (0 to 255).
  var CONTRAST = 45;
  var TILE = 24;

  var kept = new Map<string, MkInk | null>();
  var reading = new Map<string, Promise<void>>();

  /** Ink in an RGBA picture: darker than the average of its own patch of page, so shade and a dim corner are paper. */
  function inkOf(px: Uint8ClampedArray | Uint8Array, w: number, h: number): MkInk {
    var grey = new Float32Array(w * h);
    for (var i = 0; i < w * h; i++) grey[i] = 0.299 * px[i * 4] + 0.587 * px[i * 4 + 1] + 0.114 * px[i * 4 + 2];
    var tw = Math.ceil(w / TILE);
    var th = Math.ceil(h / TILE);
    var mean = new Float32Array(tw * th);
    for (var ty = 0; ty < th; ty++)
      for (var tx = 0; tx < tw; tx++) {
        var sum = 0;
        var n = 0;
        for (var y = ty * TILE; y < Math.min(h, (ty + 1) * TILE); y++)
          for (var x = tx * TILE; x < Math.min(w, (tx + 1) * TILE); x++) {
            sum += grey[y * w + x];
            n++;
          }
        mean[ty * tw + tx] = n ? sum / n : 255;
      }
    var dark = new Uint8Array(w * h);
    for (var yy = 0; yy < h; yy++)
      for (var xx = 0; xx < w; xx++) {
        // The paper: the lightest of this patch and its neighbours, so a patch full of writing still finds its paper.
        var ctx = Math.floor(xx / TILE);
        var cty = Math.floor(yy / TILE);
        var paper = 0;
        for (var dy = -1; dy <= 1; dy++)
          for (var dx = -1; dx <= 1; dx++) {
            var nx = ctx + dx;
            var ny = cty + dy;
            if (nx >= 0 && ny >= 0 && nx < tw && ny < th) paper = Math.max(paper, mean[ny * tw + nx]);
          }
        dark[yy * w + xx] = grey[yy * w + xx] < paper - CONTRAST ? 1 : 0;
      }
    return { w: w, h: h, dark: dark };
  }

  /** The ink seen along a (the stroke's direction) and across c: a page turned on its side is read crosswise. */
  type View = { along: number; across: number; at: (a: number, c: number) => number };
  function view(ink: MkInk, sideways: boolean): View {
    return sideways
      ? { along: ink.h, across: ink.w, at: (a, c) => ink.dark[a * ink.w + c] }
      : { along: ink.w, across: ink.h, at: (a, c) => ink.dark[c * ink.w + a] };
  }

  /** Runs of true in a list of flags, a gap shorter than `bridge` joined. */
  function runs(flags: boolean[], bridge: number): number[][] {
    var out: number[][] = [];
    var start = -1;
    var last = -1;
    flags.forEach(function (on, i) {
      if (!on) return;
      if (start < 0 || i - last > bridge) {
        if (start >= 0) out.push([start, last]);
        start = i;
      }
      last = i;
    });
    if (start >= 0) out.push([start, last]);
    return out;
  }

  /** The stroke's points (fractions of the page) settled on the line of writing under it, or null to keep it. */
  function snap(points: number[][], ink: MkInk): { points: number[][]; width: number } | null {
    if (!points || points.length < 2 || !ink || !ink.w || !ink.h) return null;
    var xs = points.map(p => p[0] * ink.w);
    var ys = points.map(p => p[1] * ink.h);
    var spanX = Math.max(...xs) - Math.min(...xs);
    var spanY = Math.max(...ys) - Math.min(...ys);
    var sideways = spanY > spanX;
    var v = view(ink, sideways);
    var as = sideways ? ys : xs;
    var cs = sideways ? xs : ys;
    var a0 = Math.max(0, Math.floor(Math.min(...as)));
    var a1 = Math.min(v.along - 1, Math.ceil(Math.max(...as)));
    var len = a1 - a0;
    var drift = Math.max(...cs) - Math.min(...cs);
    var unit = sideways ? ink.h : ink.w; // the page's width, as the stroke's width is counted
    // A swipe, not a dab, and along one line: no more slant than a line's height or a fifth of its length.
    if (len < 0.03 * unit || drift > Math.max(0.05 * unit, 0.2 * len)) return null;
    var mid = cs.reduce((s, c) => s + c, 0) / cs.length;

    // The rows across the stroke with ink under it, and the line among them nearest the stroke.
    var reach = Math.round(0.045 * unit);
    var c0 = Math.max(0, Math.round(mid - reach));
    var c1 = Math.min(v.across - 1, Math.round(mid + reach));
    var least = Math.max(2, 0.02 * len);
    var rows: boolean[] = [];
    for (var c = c0; c <= c1; c++) {
      var n = 0;
      for (var a = a0; a <= a1; a++) n += v.at(a, c);
      rows.push(n >= least);
    }
    var lines = runs(rows, Math.max(1, Math.round(0.004 * unit))).map(r => [r[0] + c0, r[1] + c0]);
    var near = (r: number[]) => (mid >= r[0] && mid <= r[1] ? 0 : Math.min(Math.abs(mid - r[0]), Math.abs(mid - r[1])));
    var line = lines
      .filter(r => r[1] - r[0] >= 0.006 * unit && r[1] - r[0] <= 0.08 * unit)
      .sort((p, q) => near(p) - near(q))[0];
    if (!line) return null;
    var tall = line[1] - line[0] + 1;

    // The words on that line: ink a little beyond each end of the stroke, split where the gap is a space.
    var beyond = Math.round(0.2 * unit);
    var b0 = Math.max(0, a0 - beyond);
    var b1 = Math.min(v.along - 1, a1 + beyond);
    var cols: boolean[] = [];
    for (var a2 = b0; a2 <= b1; a2++) {
      var any = false;
      for (var c2 = line[0]; c2 <= line[1] && !any; c2++) any = v.at(a2, c2) === 1;
      cols.push(any);
    }
    // Letters sit a sliver apart and words a space apart: about an eighth of the line's height splits them.
    var words = runs(cols, Math.max(2, Math.round(0.13 * tall)))
      .map(r => [r[0] + b0, r[1] + b0])
      .filter(r => r[1] >= a0 && r[0] <= a1);
    if (!words.length) return null;

    // Each end sits on the middle of its own word's ink, so a line on a tilted photo is followed, not cut across.
    var reachOf = (word: number[]) => {
      var lo = Infinity;
      var hi = -Infinity;
      for (var c3 = line[0]; c3 <= line[1]; c3++)
        for (var a3 = word[0]; a3 <= word[1]; a3++)
          if (v.at(a3, c3)) {
            lo = Math.min(lo, c3);
            hi = Math.max(hi, c3);
            break;
          }
      return [lo, hi];
    };
    var first = reachOf(words[0]);
    var last = reachOf(words[words.length - 1]);
    var high = Math.max(first[1] - first[0], last[1] - last[0]) + 1;
    var pad = 0.2 * high;
    var thick = Math.min(0.06 * unit, Math.max(0.012 * unit, high * 1.3));
    // A round end reaches half the width past its point, so the points sit half a width in.
    var from = words[0][0] - pad + thick / 2;
    var to = words[words.length - 1][1] + pad - thick / 2;
    var c4 = (first[0] + first[1]) / 2;
    var c5 = (last[0] + last[1]) / 2;
    if (to < from) {
      from = to = (from + to) / 2;
      c4 = c5 = (c4 + c5) / 2;
    }
    var r4 = (n: number) => Math.round(n * 10000) / 10000;
    var place = (a: number, across: number) =>
      sideways ? [r4(across / ink.w), r4(a / ink.h)] : [r4(a / ink.w), r4(across / ink.h)];
    return { points: [place(from, c4), place(to, c5)], width: r4(thick / unit) };
  }

  function _key(img: HTMLImageElement | null) {
    return img ? img.currentSrc || img.getAttribute('src') || '' : '';
  }

  function _pixels(source: CanvasImageSource, w: number, h: number) {
    var scale = Math.min(1, SIDE / Math.max(w, h));
    var cw = Math.max(1, Math.round(w * scale));
    var ch = Math.max(1, Math.round(h * scale));
    var canvas = document.createElement('canvas');
    canvas.width = cw;
    canvas.height = ch;
    var g = canvas.getContext('2d', { willReadFrequently: true });
    if (!g) return null;
    g.drawImage(source, 0, 0, cw, ch);
    return inkOf(g.getImageData(0, 0, cw, ch).data, cw, ch);
  }

  async function _read(src: string, img: HTMLImageElement) {
    try {
      // A picture from this site, or one already in memory, reads straight off the page.
      kept.set(src, _pixels(img, img.naturalWidth, img.naturalHeight));
    } catch (e) {
      // A storage link the browser will not let the page read: a copy of the picture, fetched for its pixels.
      try {
        var blob = await (await fetch(src)).blob();
        var bitmap = await createImageBitmap(blob);
        kept.set(src, _pixels(bitmap, bitmap.width, bitmap.height));
        bitmap.close();
      } catch (e2) {
        kept.set(src, null);
      }
    }
    reading.delete(src);
  }

  /** Start reading the page's ink, so the stroke can snap the moment it is let go. */
  function warm(img: HTMLImageElement | null) {
    var src = _key(img);
    if (!img || !src || kept.has(src) || reading.has(src) || !img.complete || !img.naturalWidth) return;
    if (kept.size > 12) kept.delete(kept.keys().next().value as string);
    reading.set(src, _read(src, img));
  }

  /** The stroke snapped onto its line, in place, when it is a highlight and the page's ink is read. True when it moved. */
  function settle(line: { type?: string; points?: number[][]; width?: number }, img: HTMLImageElement | null) {
    if (!line || line.type !== 'highlight' || !line.points) return false;
    var ink = kept.get(_key(img));
    if (!ink) {
      warm(img);
      return false;
    }
    var got = snap(line.points, ink);
    if (!got) return false;
    line.points = got.points;
    line.width = got.width;
    return true;
  }

  return { warm: warm, settle: settle, inkOf: inkOf, snap: snap };
})();
