import type { MouseEvent, ReactNode } from 'react';
import { createElement } from 'react';
import type { Part } from '../model/articles.ts';
import css from './Article.module.css';

/** What an article leads to. */
export interface Ways {
  readonly slugs: ReadonlySet<string>;
  readonly onArticle: (slug: string) => void;
  readonly onVideo: () => void;
  /** An address in today's FullVision, where the help site is. */
  readonly todayAt: (path: string) => string;
}

type Drawn = 'p' | 'h4' | 'h5' | 'ul' | 'li' | 'strong' | 'em' | 'figure' | 'figcaption' | 'div' | 'span';

/** The tags an article may use, and what each is drawn as: its headings go under the panel's own. Any other is left out
    with all that is in it, and so is every attribute not read below. */
const TAGS: ReadonlyMap<string, Drawn> = new Map([
  ['p', 'p'],
  ['h2', 'h4'],
  ['h3', 'h5'],
  ['ul', 'ul'],
  ['li', 'li'],
  ['strong', 'strong'],
  ['em', 'em'],
  ['figure', 'figure'],
  ['figcaption', 'figcaption'],
  ['div', 'div'],
  ['span', 'span'],
]);

/** An article's parts, drawn by React: none of it goes into the page as HTML. */
export const Parts = ({ parts, ways }: { readonly parts: readonly Part[]; readonly ways: Ways }) =>
  // An article never changes while it is open, so a part's place names it.
  parts.map((part, i) => (typeof part === 'string' ? part : <Tag key={i} {...part} ways={ways} />));

function Tag({ tag, attributes, parts, ways }: Exclude<Part, string> & { readonly ways: Ways }) {
  const { class: look = '', href = '', src = '', alt = '', start = '1' } = attributes;
  const inside = <Parts parts={parts} ways={ways} />;
  const play = (event: MouseEvent<HTMLElement>) => {
    // Safari gives a button no focus for a click, and closing the video gives it back to what had it.
    event.currentTarget.focus();
    ways.onVideo();
  };
  if (tag === 'a' && look === 'help-video')
    return (
      <button type="button" className={css['video']} onClick={play}>
        {inside}
      </button>
    );
  if (tag === 'a')
    return (
      <Link href={href} ways={ways}>
        {inside}
      </Link>
    );
  if (tag === 'img') return src.startsWith('/help/') && <img src={src} alt={alt} loading="lazy" />;
  if (tag === 'ol') return <ol start={Number(start)}>{inside}</ol>;
  const drawnAs = TAGS.get(tag);
  return drawnAs && createElement(drawnAs, { className: css[look] }, inside);
}

/** Another article opens in the panel, and with ⌘ or Ctrl in the help site, as any other link does. */
function Link(props: { readonly href: string; readonly ways: Ways; readonly children: ReactNode }) {
  const { href, ways } = props;
  const slug = /^\/help\/([\w-]+)$/.exec(href)?.[1] ?? '';
  const open = (event: MouseEvent) => {
    if (!ways.slugs.has(slug) || event.metaKey || event.ctrlKey || event.shiftKey) return;
    event.preventDefault();
    ways.onArticle(slug);
  };
  return (
    <a href={addressOf(href, ways.todayAt)} target="_blank" rel="noopener" onClick={open}>
      {props.children}
    </a>
  );
}

/** A page of today's FullVision, a website or an email. Nothing else is an address: not javascript:. */
function addressOf(href: string, todayAt: Ways['todayAt']): string | undefined {
  if (href.startsWith('/')) return todayAt(href);
  return /^(https?|mailto):/.test(href) ? href : undefined;
}
