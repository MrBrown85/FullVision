// The help articles for the new web app's Help panel (features/help/), from the same Markdown and the same build as the
// help site. They come as names and words, not HTML: React draws them, and only the tags it knows
// (features/help/web/Article.tsx). They are a part of the app that loads when Help is first opened, so they open with no
// internet too. The pictures and the videos' posters are copied beside the app; a video itself plays from the videos'
// own site, the one other site the app's policy lets a video come from.
import { cpSync } from 'node:fs';
import { resolve } from 'node:path';
import { parseHTML } from 'linkedom';
import { articleBody, indexEntries, readArticles, videoAddress } from './build-help.mjs';

const NAME = 'virtual:help-articles';
const TEXT = 3;

const partOf = node =>
  node.nodeType === TEXT
    ? node.data
    : {
        tag: node.localName,
        attributes: Object.fromEntries([...node.attributes].map(({ name, value }) => [name, value])),
        parts: partsOf(node),
      };
const partsOf = node => [...node.childNodes].map(partOf);

/** An article's HTML as the parts it is made of. @param {string} html */
const partsIn = html => partsOf(parseHTML(`<html><body>${html}</body></html>`).document.body);

function articles() {
  const all = readArticles();
  const bySlug = Object.fromEntries(all.map(article => [article.slug, article]));
  return indexEntries(all).map((entry, i) => ({
    ...entry,
    videoAt: entry.video && videoAddress(entry.video),
    parts: partsIn(articleBody(all[i], bySlug, { fragment: true })),
  }));
}

export const helpArticles = {
  name: 'fv-help-articles',
  /** @param {string} id */
  resolveId: id => (id === NAME ? '\0' + NAME : undefined),
  /** @param {string} id */
  load: id => (id === '\0' + NAME ? `export default ${JSON.stringify(articles())}` : undefined),
};

/** @param {string} root @param {string} folder */
export function copyHelpMedia(root, folder) {
  for (const media of ['help/img', 'help/video'])
    cpSync(resolve(root, media), resolve(folder, media), { recursive: true });
}
