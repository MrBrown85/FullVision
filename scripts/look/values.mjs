// The named values of the two apps, one beside the other, read from the code at two commits. No pictures.
import { ruleAt, tokensAt, worked } from './css.mjs';
import { fileAt, linesAt } from './place.mjs';
import { SAME, swiftFile } from './same.mjs';

const MADE = 'Look/Look+Made.swift';
const SWIFT = swiftFile('');
const WEIGHTS = { regular: '400', medium: '500', semibold: '600', bold: '700', heavy: '800' };
const swiftName = token => token.replace(/-(.)/g, (_, letter) => letter.toUpperCase());
const number = value => /^-?[\d.]+/.exec(value)?.[0];

/** A Swift value as CSS would say it: Look.textXl as '18px', .bold as '700'. */
function said(value, look) {
  if (WEIGHTS[value]) return WEIGHTS[value];
  if (value.startsWith('Look.')) return look.get(value.slice(5)) ?? value;
  return /^[\d.]+$/.test(value) ? `${value}px` : value;
}

/** Look+Made.swift as { textXl: '18px', bg: '#f5f5f7' }. */
function lookAt(commit) {
  const look = new Map();
  for (const line of fileAt(commit, SWIFT + MADE).split('\n')) {
    const size = /static let (\w+): (CGFloat|Double) = ([\d.]+)/.exec(line);
    if (size) look.set(size[1], size[2] === 'CGFloat' ? `${Number(size[3])}px` : `${Number(size[3]) * 1000}ms`);
    const colour = /static let (\w+) = colour\(0x(\w{6}), ([\d.]+)/.exec(line);
    if (colour) look.set(colour[1], `#${colour[2].toLowerCase()}${colour[3] === '1' ? '' : ` at ${colour[3]}`}`);
  }
  return look;
}

/** A token's value said the way `lookAt` says the Mac's. */
function plain(value) {
  const hex = /^#([\da-f]{3}|[\da-f]{6})$/i.exec(value)?.[1];
  if (hex) return `#${(hex.length === 3 ? hex.replace(/./g, '$&$&') : hex).toLowerCase()}`;
  const parts = /^rgba\((\d+), (\d+), (\d+), ([\d.]+)\)$/.exec(value);
  if (parts)
    return `#${parts
      .slice(1, 4)
      .map(n => Number(n).toString(16).padStart(2, '0'))
      .join('')} at ${parts[4]}`;
  const time = /^([\d.]+)(ms|s)$/.exec(value);
  return time ? `${Number(time[1]) * (time[2] === 's' ? 1000 : 1)}ms` : value;
}

/** Every token of the web's, and the Mac's of the same name. */
export function tokenRows(web, mac) {
  const [tokens, look] = [tokensAt(web), lookAt(mac)];
  const all = linesAt(mac, 'Look\\.[a-zA-Z0-9]+', `${SWIFT}*.swift`).flatMap(({ text }) =>
    [...text.matchAll(/Look\.(\w+)/g)].map(([, name]) => name),
  );
  const uses = new Map();
  for (const name of all) uses.set(name, (uses.get(name) ?? 0) + 1);
  return [...tokens].map(([name, value]) => {
    const own = plain(worked(value, tokens));
    const there = look.get(swiftName(name));
    const is = there === undefined ? 'not on the Mac' : there === own ? 'same' : 'differs';
    return { name: `--${name}`, web: own, mac: there ?? '', is, uses: uses.get(swiftName(name)) ?? 0 };
  });
}

/** How far apart two values are, as a share of the web's: 1 when they are not both numbers. */
const apart = (one, other) => {
  const [a, b] = [number(one), number(other)];
  if (!a || !b || /\s/.test(one.trim()) !== /\s/.test(other.trim())) return 1;
  return Math.abs(Number(a) - Number(b)) / Math.max(Number(a), 1);
};

/** The same thing in both apps (same.mjs). */
export function sameRows(web, mac) {
  const [tokens, look] = [tokensAt(web), lookAt(mac)];
  return SAME.map(({ what, web: from, mac: to, apple, like, less, unit }) => {
    let own;
    if (typeof from === 'string') {
      const [file, pattern] = [from.slice(0, from.indexOf(':')), from.slice(from.indexOf(':') + 1)];
      own = `${new RegExp(pattern).exec(fileAt(web, file))?.[1] ?? 'not found'}${unit}`;
    } else own = ruleAt(web, ...from, tokens) || 'not found';
    const place = typeof from === 'string' ? from.split(':')[0] : `${from[0]} ${from[1]}`;
    if (apple) {
      const uses =
        linesAt(mac, like, `${SWIFT}*.swift`).length - (less ? linesAt(mac, less, `${SWIFT}*.swift`).length : 0);
      return { what, web: own, mac: apple, by: 'Apple’s control', place, at: '', uses, isSame: own === apple };
    }
    const text = fileAt(mac, swiftFile(to[0]));
    const found = to[1].exec(text);
    const there = found ? (unit ? found[1] + unit : said(found[1], look)) : 'not found';
    const by = found?.[1].startsWith('Look.') ? 'the web’s token' : 'by hand';
    const at = `${to[0]}${found ? `:${text.slice(0, found.index).split('\n').length}` : ''}`;
    return { what, web: own, mac: there, by, place, at, uses: 1, isSame: own === there };
  })
    .map(row => ({ ...row, apart: row.isSame ? 0 : apart(row.web, row.mac) }))
    .sort((a, b) => Number(a.isSame) - Number(b.isSame) || b.uses * b.apart - a.uses * a.apart);
}

const HOUSE = { easeOut: 'cubic-bezier(0, 0, 0.58, 1)', easeInOut: 'cubic-bezier(0.42, 0, 0.58, 1)' };

/** Every animation on the Mac, with its time and curve against the web's own. */
export function motionRows(web, mac) {
  const [tokens, look] = [tokensAt(web), lookAt(mac)];
  const curves = ['ease-out', 'motion-ease', 'motion-ease-in'].map(name => tokens.get(name));
  const times = new Map(
    [...tokens].filter(([name]) => /^(motion-(fast|base|panel)|duration-)/.test(name)).map(([n, v]) => [plain(v), n]),
  );
  const written = linesAt(
    web,
    '[0-9](ms|s) |[0-9](ms|s);|ease-out|cubic-bezier|duration: [0-9]',
    'app',
    'features',
    'ui',
  )
    .filter(({ file }) => /\.(css|tsx?)$/.test(file) && !file.includes('/tests/'))
    .map(({ text }) => text);
  const isWritten = time => {
    const ms = Number.parseFloat(time);
    return written.some(text => new RegExp(`(^|[^\\d.])(${ms}ms|${String(ms / 1000)}s|duration: ${ms}\\b)`).test(text));
  };
  return linesAt(
    mac,
    '\\.(easeOut|easeInOut|easeIn|linear|spring|timingCurve|smooth|snappy|default)',
    `${SWIFT}*.swift`,
  )
    .filter(
      ({ text }) =>
        /\.(easeOut|easeInOut|easeIn|linear|spring|timingCurve|default)\b/.test(text) &&
        /duration:|spring|: \.default/.test(text) &&
        !text.startsWith('//'),
    )
    .map(({ file, line, text }) => {
      const kind = /\.(easeOut|easeInOut|easeIn|linear|spring|timingCurve|default)\b/.exec(text)[1];
      const words = /duration: (?:isStill \? 0 : )?([\w.]+)/.exec(text)?.[1] ?? '';
      const time = words.startsWith('Look.')
        ? (look.get(words.slice(5)) ?? words)
        : words
          ? plain(`${words}s`)
          : 'Apple’s own';
      const own = /timingCurve\(([\d., ]+), duration/.exec(text)?.[1];
      const curve = own ? `cubic-bezier(${own})` : (HOUSE[kind] ?? kind);
      const faults = [];
      // The web's messages rise with CSS's own ease-out, over --duration-normal. SwiftUI's .easeOut is that curve.
      const isMessage = kind === 'easeOut' && time === plain(tokens.get('duration-normal'));
      if (!isMessage && !curves.includes(curve) && !written.some(text => text.includes(curve))) faults.push('curve');
      if (!times.has(time) && !isWritten(time)) faults.push('time');
      else if (times.has(time) && !words.startsWith('Look.')) faults.push('time written by hand');
      return { at: `${file.replace(SWIFT, '')}:${line}`, text, time, curve, faults };
    })
    .sort((a, b) => b.faults.length - a.faults.length || a.at.localeCompare(b.at));
}

const KINDS = [
  ['Type size', '\\.system\\(size: [0-9.]+', /\.system\(size: ([\d.]+)/g, 'font-size: [0-9.]+px', /^text-/],
  ['Corner', 'cornerRadius: [0-9.]+', /cornerRadius: ([\d.]+)/g, 'border-radius: [0-9.]+px', /^radius/],
  ['Gap', 'spacing: [0-9.]+', /spacing: ([\d.]+)/g, '(^|[^-])gap: [0-9.]+px', /^space-/],
  [
    'Room inside',
    '\\.padding\\([^)]*[0-9]',
    /\.padding\((?:[^()]*, )?([\d.]+)\)/g,
    'padding[a-z-]*: [^;]*[0-9]+px',
    /^space-/,
  ],
];

/** Sizes written as plain numbers in Swift, by value, with how often the web writes that number for the same kind of
    thing. A number neither the tokens nor the web's own stylesheets have is the Mac's alone. */
export function handRows(web, mac) {
  const tokens = tokensAt(web);
  return KINDS.flatMap(([kind, find, each, css, named]) => {
    const found = new Map();
    for (const { file, text } of linesAt(mac, find, `${SWIFT}*.swift`))
      for (const [, value] of text.matchAll(each)) {
        const row = found.get(value) ?? { count: 0, files: new Set() };
        row.count++;
        row.files.add(file.replace(SWIFT, ''));
        found.set(value, row);
      }
    const written = linesAt(web, css, 'app/*.css', 'features/*.css', 'ui/*.css').map(({ text }) => text);
    const token = value =>
      [...tokens].find(([name, own]) => named.test(name) && worked(own, tokens) === `${Number(value)}px`)?.[0];
    return [...found]
      .filter(([value]) => Number(value) !== 0)
      .map(([value, { count, files }]) => {
        const web = written.filter(text => new RegExp(`(^|[^\\d.])${value.replace('.', '\\.')}px`).test(text)).length;
        const name = token(value);
        const is = name ? 'has a token' : web ? 'the web writes it too' : 'the Mac’s alone';
        return { kind, value: `${value}px`, count, web, is, token: name ? `--${name}` : '', files: [...files] };
      });
  }).sort((a, b) => Number(b.is === 'the Mac’s alone') - Number(a.is === 'the Mac’s alone') || b.count - a.count);
}

const FOLDERS = [
  ['New Assessment', 'new-assessment', 'NewAssessment'],
  ['Assignments', 'assignments', 'Assignments'],
  ['Grader', 'grader', 'Grader'],
  ['Gradebook', 'gradebook', 'Gradebook'],
  ['Class Results', 'class-results', 'ClassResults'],
  ['Dashboard', 'dashboard', 'Dashboard'],
  ['Quizzes', 'quizzes', 'Quizzes'],
  ['Student', 'student', 'Student'],
  ['Observations', 'observations', 'Observations'],
  ['Bulletins', 'bulletins', 'Bulletins'],
  ['Class Settings', 'class-settings', 'ClassSettings'],
  ['Write Comments', 'reporting', 'Reporting'],
  ['Print Reports', 'print-reports', 'PrintReports'],
  ['Add Work', 'add-work', 'AddWork'],
  ['Shared parts', 'ui', 'Parts'],
];

/** How many things move or answer the pointer, page by page. */
export function movingRows(web, mac) {
  const count = (commit, pattern, ...paths) => linesAt(commit, pattern, ...paths).length;
  return FOLDERS.map(([page, folder, swift]) => {
    const own = folder === 'ui' ? 'ui' : `features/${folder}`;
    const there = `${SWIFT}${swift}`;
    return {
      page,
      webMoves:
        count(web, '^ *(transition|animation): [^n]|^ *(transition|animation):$', `${own}/*.css`) +
        count(web, '\\.animate\\(|useGlide\\(|glide', `${own}/*.ts`, `${own}/*.tsx`),
      macMoves: count(mac, 'withAnimation|\\.animation\\(|\\.transition\\(|phaseAnimator', `${there}/*.swift`),
      webHovers: count(web, ':hover', `${own}/*.css`),
      macHovers: count(mac, '\\.onHover', `${there}/*.swift`),
    };
  }).sort((a, b) => b.webMoves - b.macMoves - (a.webMoves - a.macMoves));
}
