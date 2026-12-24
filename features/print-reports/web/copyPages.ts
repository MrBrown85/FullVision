// A student's printed pages as one piece of HTML, with the styles they wear, so a copy looks the same whatever changes in
// the app after it.
import { OWN_LOOKS } from '../../../data-api/reportCopies.ts';
import cards from './Cards.module.css';
import parts from './Parts.module.css';
import sheets from './Sheets.module.css';

/** The built names change with each release. A copy's own don't, so pages that say the same are the same. */
const NAMES = new Map(
  Object.entries({ parts, cards, sheets }).flatMap(([file, names]) =>
    Object.entries(names).map(([name, built]) => [built, `rp-${file}-${name}`] as const),
  ),
);
const named = (text: string) =>
  text.replace(/\.([\w-]+)/g, (all, built: string) => (NAMES.has(built) ? `.${NAMES.get(built) ?? ''}` : all));

/** What every element starts from, as app/base.css has it. It gives way to anything else. */
const START = `:where([${OWN_LOOKS}]) :where(*) { box-sizing: border-box; margin: 0; padding: 0; }`;

interface Rule {
  readonly names: readonly string[];
  readonly text: string;
}

let rules: readonly Rule[] | null = null;

function rulesIn(list: CSSRuleList): readonly Rule[] {
  return [...list].flatMap((rule): readonly Rule[] => {
    if (rule instanceof CSSMediaRule) {
      const within = `@media ${rule.media.mediaText}`;
      return rulesIn(rule.cssRules).map(({ names, text }) => ({ names, text: `${within} { ${text} }` }));
    }
    if (!(rule instanceof CSSStyleRule)) return [];
    const used = [...rule.selectorText.matchAll(/\.([\w-]+)/g)].flatMap(([, built]) => NAMES.get(built ?? '') ?? []);
    return used.length ? [{ names: used, text: named(rule.cssText) }] : [];
  });
}

/** The sheets' own rules, as the page has them now. */
const sheetRules = (): readonly Rule[] =>
  (rules ??= [...document.styleSheets].flatMap(sheet => rulesIn(sheet.cssRules)));

/** Every side in `drawn`, in order. */
export function copyPages(drawn: ParentNode): string {
  const pages = [...drawn.querySelectorAll('article[data-paper]')].map(page => {
    const copy = document.createElement('div');
    copy.append(page.cloneNode(true));
    return copy;
  });
  const used = new Set<string>();
  for (const at of pages.flatMap(page => [...page.querySelectorAll('[class]')])) {
    const names = [...at.classList].flatMap(built => NAMES.get(built) ?? []);
    for (const name of names) used.add(name);
    if (names.length) at.setAttribute('class', names.join(' '));
    else at.removeAttribute('class');
  }
  const looks = sheetRules().filter(({ names }) => names.some(name => used.has(name)));
  const style = [START, ...looks.map(({ text }) => text)].join('\n').replaceAll('<', '');
  // `data-print-date`: today's app leaves the words after it out of what it compares (teacher/report-issues.ts, hash).
  return `<div ${OWN_LOOKS}><style data-print-date>${style}</style>${pages.map(page => page.innerHTML).join('')}</div>`;
}

/** One of a copy's writing lines, in today's app. */
const line = () => {
  const at = document.createElement('div');
  at.className = 'report-line';
  return at;
};

/** Copies kept before Nov 25, 2026 have empty boxes where their writing lines were: the lines were a background, and most
 * didn't print. They are put in, as today's app does (teacher/report-sheets.ts, ruleOldCopy). */
export function ruleOldCopy(copy: ParentNode): void {
  for (const box of copy.querySelectorAll<HTMLElement>('.report-write-lines:empty'))
    box.append(...Array.from({ length: Math.max(1, Math.round((parseFloat(box.style.height) || 78) / 26)) }, line));
  for (const box of copy.querySelectorAll('.report-ruled:empty')) {
    const layer = document.createElement('div');
    layer.className = 'report-ruled-lines';
    layer.append(...Array.from({ length: 64 }, line));
    box.append(layer);
  }
}
