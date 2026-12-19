/**
 * The highlighter settles onto the line of writing it was drawn over (shared/markup-snap.ts; Colin, Dec 19).
 * A page is drawn here as pixels: paper, a shaded corner, and lines of "words".
 */
import { describe, expect, it } from 'vitest';
import { MarkupSnap } from '../shared/markup-snap.ts';

/** A page w × h: light paper, darker towards the right (a shadow), and dark words where `words` says. */
function page(w, h, words) {
  const px = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const paper = 235 - Math.round((60 * x) / w);
      const ink = words.some(([x0, x1, y0, y1]) => x >= x0 && x <= x1 && y >= y0 && y <= y1);
      const v = ink ? paper - 120 : paper;
      px.set([v, v, v, 255], (y * w + x) * 4);
    }
  return MarkupSnap.inkOf(px, w, h);
}

// Two lines of three words on a 600 × 800 page. Line one: y 200–216; line two: y 260–276.
const W = 600;
const H = 800;
const words = [
  [100, 160, 200, 216],
  [175, 250, 200, 216],
  [265, 330, 200, 216],
  [100, 150, 260, 276],
  [165, 240, 260, 276],
  [255, 330, 260, 276],
];
const ink = page(W, H, words);
const at = (x, y) => [x / W, y / H];

describe('MarkupSnap', () => {
  it('finds ink against its own paper, shade and all', () => {
    expect(ink.dark[208 * W + 120]).toBe(1);
    expect(ink.dark[100 * W + 500]).toBe(0);
    expect(ink.dark[208 * W + 500]).toBe(0);
  });

  it('settles a wobbly stroke onto the line under it, from the first word it touched to the last', () => {
    const got = MarkupSnap.snap([at(190, 214), at(220, 205), at(280, 219), at(300, 210)], ink);
    expect(got).not.toBeNull();
    const [[x0, y0], [x1, y1]] = got.points;
    // Through the middle of line one.
    expect(y0 * H).toBeCloseTo(208, 0);
    expect(y1 * H).toBeCloseTo(208, 0);
    // From the start of the second word to the end of the third, the round ends reaching them.
    const half = (got.width * W) / 2;
    expect(x0 * W - half).toBeGreaterThan(165);
    expect(x0 * W - half).toBeLessThan(176);
    expect(x1 * W + half).toBeGreaterThan(330);
    expect(x1 * W + half).toBeLessThan(340);
    // As tall as the writing, give or take.
    expect(got.width * W).toBeGreaterThan(16);
    expect(got.width * W).toBeLessThan(26);
  });

  it('follows a line that slopes, as on a photo taken at a slant', () => {
    // Three words, each 6 pixels lower than the one before.
    const slope = page(W, H, [
      [100, 160, 400, 416],
      [175, 250, 406, 422],
      [265, 330, 412, 428],
    ]);
    const got = MarkupSnap.snap([at(110, 410), at(320, 418)], slope);
    expect(got.points[0][1] * H).toBeCloseTo(408, 0);
    expect(got.points[1][1] * H).toBeCloseTo(420, 0);
  });

  it('picks the nearer line when the stroke is drawn between them', () => {
    const got = MarkupSnap.snap([at(110, 250), at(320, 252)], ink);
    expect(got.points[0][1] * H).toBeCloseTo(268, 0);
  });

  it('reads a page turned on its side crosswise', () => {
    // The same page turned: what ran along x runs along y.
    const turned = page(
      H,
      W,
      words.map(([x0, x1, y0, y1]) => [y0, y1, x0, x1]),
    );
    const got = MarkupSnap.snap(
      [
        [205 / H, 190 / W],
        [212 / H, 300 / W],
      ],
      turned,
    );
    expect(got.points[0][0] * H).toBeCloseTo(208, 0);
    expect(got.points[1][0] * H).toBeCloseTo(208, 0);
  });

  it('keeps a stroke as drawn when it is not along one line of writing', () => {
    // A slant across both lines.
    expect(MarkupSnap.snap([at(100, 190), at(330, 290)], ink)).toBeNull();
    // A dab.
    expect(MarkupSnap.snap([at(120, 208), at(125, 209)], ink)).toBeNull();
    // Over blank paper.
    expect(MarkupSnap.snap([at(100, 500), at(330, 502)], ink)).toBeNull();
  });

  it('changes nothing but a highlight, and nothing before the page is read', () => {
    const pen = { type: 'pen', points: [at(190, 214), at(300, 210)], width: 0.004 };
    expect(MarkupSnap.settle(pen, null)).toBe(false);
    const hi = { type: 'highlight', points: [at(190, 214), at(300, 210)], width: 0.03 };
    expect(MarkupSnap.settle(hi, null)).toBe(false);
    expect(hi.points).toEqual([at(190, 214), at(300, 210)]);
  });
});
