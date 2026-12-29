// Reads values out of the web's stylesheets as they are at a commit: what one rule says, with the tokens worked out.
import { fileAt } from './place.mjs';

const bare = css => css.replace(/\/\*[\s\S]*?\*\//g, '');

/** The tokens as a light Retina screen has them: the first block of shared/tokens.css, with the fonts' and the frame's. */
export function tokensAt(commit) {
  const all = new Map();
  for (const file of ['shared/fonts.css', 'app/base.css', 'shared/tokens.css']) {
    const css = bare(fileAt(commit, file)).split('@media')[0];
    for (const [, name, value] of css.matchAll(/--([\w-]+):\s*([^;]+);/g)) all.set(name, value.trim());
  }
  return all;
}

/** `var(--space-3)` as '12px', and rem as px. */
export function worked(value, tokens) {
  let now = value;
  for (let turn = 0; turn < 6 && now.includes('var('); turn++)
    now = now.replace(/var\(--([\w-]+)(?:,\s*([^()]+))?\)/g, (_, name, other) => tokens.get(name) ?? other ?? '?');
  now = now.replace(/([\d.]+)rem/g, (_, n) => `${Number(n) * 16}px`);
  const sum = /^calc\(([\d.]+)px ([-+]) ([\d.]+)px\)$/.exec(now);
  return sum ? `${Number(sum[1]) + (sum[2] === '+' ? 1 : -1) * Number(sum[3])}px` : now;
}

/** What `selector` in `file` says of `property`, '' when it says nothing. Only rules outside a media query count. */
export function ruleAt(commit, file, selector, property, tokens) {
  const css = bare(fileAt(commit, file));
  let [depth, start, found] = [0, 0, ''];
  for (let at = 0; at < css.length; at++) {
    if (css[at] === '{') {
      if (depth === 0) {
        const heads = css
          .slice(start, at)
          .split(',')
          .map(each => each.trim());
        const body = css.slice(at + 1, css.indexOf('}', at));
        const said = new RegExp(`(?:^|[;{\\s])${property}:\\s*([^;]+)`).exec(body)?.[1];
        if (heads.includes(selector) && said) found = said.trim();
      }
      depth++;
    } else if (css[at] === '}' && --depth === 0) start = at + 1;
    else if (css[at] === ';' && depth === 0) start = at + 1;
  }
  return worked(found.replace(/\s+/g, ' '), tokens);
}
