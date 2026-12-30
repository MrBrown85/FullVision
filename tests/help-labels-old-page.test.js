/** Tests of the old computer app (teacher/), from tests/help-labels.test.js. They go with it. */
import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync } from 'fs';
import { resolve, dirname, join } from 'path';
import { fileURLToPath } from 'url';
import { readArticles } from '../scripts/build-help.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');

const isCode = f => /\.(js|ts)$/.test(f) && !f.endsWith('.d.ts');

function sourceFiles() {
  const files = [];
  const add = (dir, test) =>
    readdirSync(join(root, dir))
      .filter(test)
      .forEach(f => files.push(join(root, dir, f)));
  add('teacher', f => isCode(f) || f.endsWith('.html'));
  add('teacher-mobile', f => isCode(f) || f === 'index.html');
  add('shared', f => isCode(f));
  files.push(join(root, 'login.html'));
  return files;
}

// The app writes labels inside JS strings and HTML, so undo the escapes a
// label can carry there before matching.
function unescape(text) {
  return text
    .replace(/\\u([0-9a-fA-F]{4})/g, (_, h) => String.fromCharCode(parseInt(h, 16)))
    .replace(/\\(['"`])/g, '$1')
    .replace(/&amp;/g, '&')
    .replace(/&#39;|&#x27;|&rsquo;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&nbsp;/g, ' ');
}

const source = sourceFiles()
  .map(f => unescape(readFileSync(f, 'utf-8')))
  .join('\n');
const articles = readArticles();
const reEsc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const onScreen = label =>
  new RegExp('(^|[>\'"`]\\s*)' + reEsc(String(label)) + '(\\s*[<\'"`:…▾›]|\\s*$)', 'm').test(source);

describe('help articles quote real labels', () => {
  for (const a of articles) {
    it(`${a.slug}: every label is in the app`, () => {
      const missing = a.labels.filter(label => !onScreen(label));
      expect(missing, `Labels in help/articles/${a.slug}.md not found in the app`).toEqual([]);
    });
  }
});
