// The house colours, type sizes, corners, spacing and motion in Swift, made from shared/tokens.css, so the Mac app and the
// web take them from one place (docs/design.md). tests/made-swift.test.js fails when the file is out of date.
//
//   node scripts/tokens-swift.mjs     writes ios/TeacherDesk/Sources/TeacherDesk/Look/Look+Made.swift
//
// A Mac's screen is Retina, so the darker page of a standard-resolution screen is left out. So is what Swift has another
// way: layers and fonts.
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(import.meta.dirname, '..');
export const MADE = 'ios/TeacherDesk/Sources/TeacherDesk/Look/Look+Made.swift';
const DARK = '@media (prefers-color-scheme: dark)';

/** `--text-2xs` is a size and `--text-2` a colour, so what a token is comes from its value. */
const swiftName = token => token.replace(/-(.)/g, (_, letter) => letter.toUpperCase());

function tokensIn(css) {
  const all = css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/--([\w-]+):\s*([^;]+);/g);
  return new Map([...all].map(([, name, value]) => [name, value.trim()]));
}

/** '#fff', '#1d1d1f' or 'rgba(0, 0, 0, 0.12)' as Swift's red, green, blue and strength, or null. */
function colour(value) {
  const hex = /^#([\da-f]{3}|[\da-f]{6})$/i.exec(value)?.[1];
  if (hex) return `0x${(hex.length === 3 ? hex.replace(/./g, '$&$&') : hex).toUpperCase()}, 1`;
  const parts = /^rgba\((\d+), (\d+), (\d+), ([\d.]+)\)$/.exec(value);
  if (!parts) return null;
  const digits = parts.slice(1, 4).map(n => Number(n).toString(16).padStart(2, '0'));
  return `0x${digits.join('').toUpperCase()}, ${parts[4]}`;
}

/** A size in points, or a time in seconds. */
function measure(value) {
  const [, number, unit] = /^([\d.]+)(px|rem|ms|s)$/.exec(value) ?? [];
  if (unit === 'px' || unit === 'rem') return ['CGFloat', Number(number) * (unit === 'rem' ? 16 : 1)];
  return unit ? ['Double', Number(number) / (unit === 'ms' ? 1000 : 1)] : null;
}

/** 'cubic-bezier(0.25, 0.1, 0.25, 1)' as the curve of an animation that takes `seconds`. */
const curve = value => /^cubic-bezier\(([\d., ]+)\)$/.exec(value)?.[1];

/** '0 4px 12px rgba(0, 0, 0, 0.08), 0 2px 4px …' as each shadow's fall, blur and strength. SwiftUI's blur is half of it. */
function shadow(day, night) {
  const partsOf = value =>
    value.split(/,(?![^(]*\))/).map(one => /^0 (\d+)(?:px)? (\d+)px rgba\(0, 0, 0, ([\d.]+)\)$/.exec(one.trim()));
  const [light, dark] = [partsOf(day), partsOf(night)];
  if ([...light, ...dark].includes(null) || light.length !== dark.length) return null;
  return light
    .map(([, down, blur, strength], at) => `.init(down: ${down}, blur: ${blur / 2}, ${strength}, dark: ${dark[at][3]})`)
    .join(', ');
}

/** The whole file. */
export function lookSwift(css = readFileSync(resolve(ROOT, 'shared/tokens.css'), 'utf8')) {
  const light = tokensIn(css.slice(css.indexOf(':root'), css.indexOf('@media')));
  const dark = tokensIn(css.slice(css.indexOf(DARK)));
  /** `var(--bg)` is the value --bg has at night. */
  const own = value => {
    const other = /^var\(--([\w-]+)\)$/.exec(value)?.[1];
    return other ? own(dark.get(other) ?? light.get(other) ?? '') : value;
  };
  const lines = [...light].flatMap(([name, value]) => {
    const day = colour(value);
    const night = colour(own(dark.get(name) ?? value));
    if (day && night) return `  static let ${swiftName(name)} = colour(${day}, dark: ${night})`;
    if (curve(value)) {
      const bends = `.timingCurve(${curve(value)}, duration: seconds)`;
      return `  static func ${swiftName(name)}(_ seconds: Double) -> Animation { ${bends} }`;
    }
    const falls = name.startsWith('shadow') && shadow(value, dark.get(name) ?? value);
    if (falls) return `  static let ${swiftName(name)}: [Shade] = [${falls}]`;
    const size = measure(value);
    return size ? `  static let ${swiftName(name)}: ${size[0]} = ${size[1]}` : [];
  });
  return [
    '// Made from shared/tokens.css by scripts/tokens-swift.mjs. Never edit it: change the tokens, then run the script.',
    '// swift-format-ignore-file',
    'import SwiftUI',
    '',
    'extension Look {',
    ...lines,
    '}',
    '',
  ].join('\n');
}

if (process.argv[1] === fileURLToPath(import.meta.url)) writeFileSync(resolve(ROOT, MADE), lookSwift());
