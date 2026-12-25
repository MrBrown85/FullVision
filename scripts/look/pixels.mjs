// The colour a control is filled with, read from a picture the same way for both apps, as what the web calls it.
import { readFileSync } from 'node:fs';
import { PNG } from 'pngjs';

const line = v => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const curve = v => (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055);
const WIDE = [
  [1.2249, -0.2247, 0],
  [-0.042, 1.0419, 0],
  [-0.0197, -0.0786, 1.0979],
];

/** A Mac's picture is in its screen's own wide colours (Display P3), so its numbers aren't the web's until they are turned. */
const toWeb = rgb => {
  const lit = rgb.map(v => line(v / 255));
  return WIDE.map(row => {
    const v = row.reduce((sum, share, at) => sum + share * lit[at], 0);
    return Math.round(Math.min(1, Math.max(0, curve(Math.min(1, Math.max(0, v))))) * 255);
  });
};

export function pictureAt(file) {
  const bytes = readFileSync(file);
  const isWide = bytes.subarray(0, 4000).includes('iCCP');
  return { ...PNG.sync.read(bytes), isWide };
}

/** The commonest colour inside a box given in points, for a picture `scale` dots to a point. */
export function fillIn(picture, { x, y, w, h }, scale) {
  const counts = new Map();
  const [left, top] = [Math.max(0, Math.round(x * scale)), Math.max(0, Math.round(y * scale))];
  const right = Math.min(picture.width, Math.round((x + w) * scale));
  const bottom = Math.min(picture.height, Math.round((y + h) * scale));
  for (let row = top; row < bottom; row += 2)
    for (let column = left; column < right; column += 2) {
      const at = (row * picture.width + column) * 4;
      const key = (picture.data[at] << 16) | (picture.data[at + 1] << 8) | picture.data[at + 2];
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
  if (!counts.size) return null;
  const [key] = [...counts].reduce((most, each) => (each[1] > most[1] ? each : most));
  const rgb = [(key >> 16) & 255, (key >> 8) & 255, key & 255];
  return picture.isWide ? toWeb(rgb) : rgb;
}

export const far = (one, other) => Math.max(...one.map((v, at) => Math.abs(v - other[at])));
export const hex = rgb => `#${rgb.map(v => v.toString(16).padStart(2, '0')).join('')}`;
