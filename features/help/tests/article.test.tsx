// An article is drawn from the tags and addresses it may use, and nothing else of it reaches the page.
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, test } from 'vitest';
import type { Part } from '../model/articles.ts';
import { Parts } from '../web/Article.tsx';

const ways = {
  slugs: new Set(['print-grades']),
  onArticle: () => {},
  onVideo: () => {},
  onPicture: () => {},
  todayAt: (path: string) => 'https://today.test' + path,
};
const part = (tag: string, attributes: Record<string, string>, ...parts: Part[]): Part => ({ tag, attributes, parts });
const drawn = (...parts: Part[]) =>
  renderToStaticMarkup(<Parts parts={parts} ways={ways} />).replace(/ class="[^"]*"/g, '');

test('keeps words, lists, pictures and links', () => {
  expect(drawn(part('p', {}, '5 < 6 ', part('strong', {}, 'Save')))).toBe('<p>5 &lt; 6 <strong>Save</strong></p>');
  expect(drawn(part('ol', { start: '3' }, part('li', {}, 'Third')))).toBe('<ol start="3"><li>Third</li></ol>');
  expect(drawn(part('img', { src: '/help/img/a.jpg', alt: 'A' }))).toContain('src="/help/img/a.jpg" alt="A"');
  for (const [href, to] of [
    ['/help/print-grades', 'https://today.test/help/print-grades'],
    ['/privacy.html', 'https://today.test/privacy.html'],
    ['https://www2.gov.bc.ca/', 'https://www2.gov.bc.ca/'],
  ] as const)
    expect(drawn(part('a', { href }, 'Go'))).toBe(`<a href="${to}" target="_blank" rel="noopener">Go</a>`);
});

test('drops what could run, with all that is in it', () => {
  for (const tag of ['script', 'iframe', 'svg', 'form', 'style', 'object', 'constructor'])
    expect(drawn(part(tag, { src: 'https://x.test' }, part('p', {}, 'x'))), tag).toBe('');
  for (const src of ['https://x.test/a.jpg', 'javascript:run()', 'data:image/svg+xml,x'])
    expect(drawn(part('img', { src })), src).toBe('');
  expect(drawn(part('p', { onclick: 'run()', style: 'color:red', id: 'root' }, 'Hi'))).toBe('<p>Hi</p>');
  for (const href of ['javascript:run()', ' JavaScript:run()', 'data:text/html,x'])
    expect(drawn(part('a', { href, onclick: 'run()' }, 'Bad')), href).not.toMatch(/href|onclick/);
});
