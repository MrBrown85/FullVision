// The house colours, type sizes, corners, spacing and motion in Swift, made from shared/tokens.css, so the Mac app and the
// web take them from one place (docs/design.md). tests/made-swift.test.js fails when the file is out of date.
//
//   node scripts/tokens-swift.mjs     writes ios/TeacherDesk/Sources/TeacherDesk/Look/Look+Made.swift
//
// A Mac's screen is Retina, so the darker page of a standard-resolution screen is left out. So is what Swift has another
// way: layers and fonts. The height of a control is the app's own (app/base.css).
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(import.meta.dirname, '..');
export const MADE = 'ios/TeacherDesk/Sources/TeacherDesk/Look/Look+Made.swift';
const APP_ONLY = ['control-h'];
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

/** 'cubic-bezier(0.2, 0.7, 0.2, 1)' as an animation of any length. */
function curve(value) {
  const points = /^cubic-bezier\((.+)\)$/.exec(value)?.[1];
  return points && `(_ seconds: Double) -> Animation { .timingCurve(${points}, duration: seconds) }`;
}

/** '0 1px 3px rgba(0, 0, 0, 0.08), …' as the shadows it is made of, by day and by night, or null. */
function shadow(day, night, byDay, own) {
  const layers = (value, named) =>
    value.split(/,\s*(?![^(]*\))/).map(layer => {
      const [, sizes, ink] = /^((?:-?[\d.]+(?:px)?\s+){3,4})(\S.*)$/.exec(layer.trim()) ?? [];
      return sizes && { sizes: sizes.trim().split(/\s+/).map(Number.parseFloat), ink: colour(named(ink)) };
    });
  const [light, dark] = [layers(day, byDay), layers(night, own)];
  if (![...light, ...dark].every(layer => layer?.ink)) return null;
  const made = light.map(({ sizes: [, y, blur, spread = 0], ink }, at) => {
    return `Shade(colour(${ink}, dark: ${dark[at].ink}), y: ${y}, blur: ${blur}, spread: ${spread})`;
  });
  return `[${made.join(', ')}]`;
}

/** The whole file. */
export function lookSwift(
  css = readFileSync(resolve(ROOT, 'shared/tokens.css'), 'utf8'),
  app = readFileSync(resolve(ROOT, 'app/base.css'), 'utf8'),
) {
  const light = tokensIn(css.slice(css.indexOf(':root'), css.indexOf('@media')));
  for (const [name, value] of tokensIn(app)) if (APP_ONLY.includes(name)) light.set(name, value);
  const dark = tokensIn(css.slice(css.indexOf(DARK)));
  /** `var(--bg)` is the value --bg has at night. */
  const own = value => {
    const other = /^var\(--([\w-]+)\)$/.exec(value)?.[1];
    return other ? own(dark.get(other) ?? light.get(other) ?? '') : value;
  };
  const byDay = value => {
    const other = /^var\(--([\w-]+)\)$/.exec(value)?.[1];
    return other ? byDay(light.get(other) ?? '') : value;
  };
  const lines = [...light].flatMap(([name, value]) => {
    const day = colour(byDay(value));
    const night = colour(own(dark.get(name) ?? value));
    if (day && night) return `  static let ${swiftName(name)} = colour(${day}, dark: ${night})`;
    if (curve(value)) return `  static func ${swiftName(name)}${curve(value)}`;
    const shades = name.startsWith('shadow-') && shadow(value, dark.get(name) ?? value, byDay, own);
    if (shades) return `  static let ${swiftName(name)} = ${shades}`;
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
