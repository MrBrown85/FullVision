// Which articles the Help panel lists (docs/plans/settings-parity.md, G2 and G3).
import { expect, test } from 'vitest';
import type { Article } from '../model/articles.ts';
import { forPage, found, foundWords, gettingStarted } from '../model/articles.ts';

const article = (title: string, section: string, pages: string[], summary = ''): Article => ({
  slug: title.toLowerCase().replaceAll(' ', '-'),
  title,
  section,
  summary,
  pages,
  video: null,
  parts: [],
});
const ALL = [
  article('Add Your Students', 'Getting Started', ['/dashboard'], 'Import a class list.'),
  article('Print Grades', 'Gradebook', ['/gradebook'], 'Print the class list of grades.'),
  article('Glossary', 'Reference', []),
];
const titles = (list: readonly Article[]) => list.map(({ title }) => title);

test('a page has its own articles, and Getting Started is listed once', () => {
  expect(titles(forPage(ALL, '/gradebook'))).toEqual(['Print Grades']);
  expect(forPage(ALL, '/dashboard')).toEqual([]);
  expect(titles(gettingStarted(ALL))).toEqual(['Add Your Students']);
});

test('a search wants every word, in the title or the summary', () => {
  expect(titles(found(ALL, 'class LIST'))).toEqual(['Add Your Students', 'Print Grades']);
  expect(titles(found(ALL, 'print  class'))).toEqual(['Print Grades']);
  expect(found(ALL, 'print students')).toEqual([]);
  expect([0, 1, 2].map(foundWords)).toEqual(['No articles match the search.', '1 article found.', '2 articles found.']);
});
