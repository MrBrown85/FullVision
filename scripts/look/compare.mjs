// What differs by number between one state's two files of measurements (web/<id>.json and the Mac's of the same picture).
import { fillIn, far, hex } from './pixels.mjs';

/** Roles that do the same job: one app's tab is another's button. */
const KIN = {
  button: 'press',
  link: 'press',
  tab: 'press',
  radio: 'press',
  menuitem: 'press',
  menu: 'field',
  field: 'field',
  checkbox: 'tick',
  switch: 'tick',
  heading: 'words',
  text: 'words',
};
const MOST = { height: 3, width: 10, gap: 3, colour: 6 };
const key = name =>
  name
    .toLowerCase()
    .replace(/[▾›→+…*]/g, '')
    .replace(/\s+/g, ' ')
    .trim();

/** By kin and name, the first of each. */
function named(parts) {
  const all = new Map();
  for (const part of parts) {
    const at = `${KIN[part.role]} ${key(part.name)}`;
    if (KIN[part.role] && key(part.name) && !all.has(at)) all.set(at, part);
  }
  return all;
}

/** The next one to the right on the same line. */
function beside(part, all) {
  const middle = part.y + part.h / 2;
  return [...all.entries()]
    .filter(([, other]) => other !== part && other.x >= part.x + part.w - 1)
    .filter(([, other]) => Math.abs(other.y + other.h / 2 - middle) < 6)
    .sort(([, a], [, b]) => a.x - b.x)[0];
}

/** @returns {{ what: string, web: string, mac: string, by: number }[]} the largest difference first. */
export function compare(web, mac, webPicture, macPicture) {
  const [here, there] = [named(web.parts), named(mac.parts)];
  const found = [];
  // `plain` is the same for someone who doesn't read code.
  const say = (kind, what, one, other, by, plain = '') =>
    found.push({ kind, what, web: String(one), mac: String(other), by, plain });
  const scales = [webPicture.width / web.width, macPicture.width / mac.width];
  for (const [at, part] of here) {
    const other = there.get(at);
    const what = `${part.name} (${part.role})`;
    if (!other) {
      if (!part.isFrame && part.isSeen && part.role !== 'heading')
        say('missing', what, 'there', 'not there by this name', 40);
      continue;
    }
    if (Math.abs(part.h - other.h) > MOST.height && part.role !== 'heading')
      say(
        'height',
        `${what}, height`,
        `${part.h}px`,
        `${other.h}px`,
        Math.abs(part.h - other.h),
        `“${part.name}” is ${part.h} high in the React app and ${other.h} on the Mac.`,
      );
    if (Math.abs(part.w - other.w) > MOST.width && part.role !== 'heading')
      say(
        'width',
        `${what}, width`,
        `${part.w}px`,
        `${other.w}px`,
        Math.abs(part.w - other.w) / 4,
        `“${part.name}” is ${part.w} wide in the React app and ${other.w} on the Mac.`,
      );
    if (other.size && Math.abs(part.size - other.size) >= 1)
      say(
        'size',
        `${what}, size of its words`,
        `${part.size}px`,
        `${other.size}px`,
        Math.abs(part.size - other.size) * 8,
      );
    if (other.weight && part.weight !== other.weight)
      say(
        'weight',
        `${what}, weight of its words`,
        part.weight,
        other.weight,
        Math.abs(part.weight - other.weight) / 10,
      );
    if (part.isSeen && KIN[part.role] !== 'words') {
      const fills = [fillIn(webPicture, part, scales[0]), fillIn(macPicture, other, scales[1])];
      if (fills[0] && fills[1] && far(...fills) > MOST.colour)
        say(
          'colour',
          `${what}, its fill`,
          hex(fills[0]),
          hex(fills[1]),
          Math.min(40, far(...fills) / 2),
          `“${part.name}” is ${hex(fills[0])} in the React app and ${hex(fills[1])} on the Mac.`,
        );
    }
    const [next, nextThere] = [beside(part, here), beside(other, there)];
    if (next && nextThere && next[0] === nextThere[0]) {
      const gaps = [next[1].x - part.x - part.w, nextThere[1].x - other.x - other.w].map(n => Math.round(n * 10) / 10);
      if (Math.abs(gaps[0] - gaps[1]) > MOST.gap && gaps[0] < 60)
        say(
          'gap',
          `${part.name} to ${next[1].name}, the gap`,
          `${gaps[0]}px`,
          `${gaps[1]}px`,
          Math.abs(gaps[0] - gaps[1]),
          `The space between “${part.name}” and “${next[1].name}” is ${gaps[0]} in the React app and ${gaps[1]} on the Mac.`,
        );
    }
  }
  for (const [at, other] of there)
    if (!here.has(at) && KIN[other.role] !== 'words')
      say('extra', `${other.name} (${other.role})`, 'not there by this name', 'there', 40);
  return found.sort((a, b) => b.by - a.by);
}
