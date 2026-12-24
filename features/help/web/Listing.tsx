import type { ReactNode } from 'react';
import hidden from '../../../ui/Hidden.module.css';
import { Icon } from '../../../ui/Icon.tsx';
import type { Article } from '../model/articles.ts';
import { forPage, found, foundWords, gettingStarted } from '../model/articles.ts';
import css from './Listing.module.css';

/** The page the teacher is on. */
export interface Page {
  readonly path: string;
  readonly name: string;
}

interface Props {
  readonly articles: readonly Article[];
  readonly search: string;
  readonly page: Page;
  readonly todayAt: (path: string, asks?: Readonly<Record<string, string>>) => string;
  readonly onArticle: (slug: string) => void;
  readonly onShortcuts: () => void;
  readonly onReport: () => void;
}

/** What Help opens on: the articles for the page, then Getting Started, or those a search finds. */
export function Listing(props: Props) {
  const { articles, search, page, onArticle } = props;
  const hits = search ? found(articles, search) : null;
  return (
    <>
      <p role="status" className={hits?.length === 0 ? css['none'] : hidden['heard']}>
        {hits && foundWords(hits.length)}
      </p>
      {hits ? (
        <Section title="Search Results" articles={hits} onArticle={onArticle} />
      ) : (
        <>
          <Section title={page.name} articles={forPage(articles, page.path)} onArticle={onArticle} />
          <Section title="Getting Started" articles={gettingStarted(articles)} onArticle={onArticle} />
          <Foot {...props} />
        </>
      )}
    </>
  );
}

function Section(props: Pick<Props, 'articles' | 'onArticle'> & { readonly title: string }) {
  if (!props.articles.length) return null;
  return (
    <section>
      <h3 className={css['title']}>{props.title}</h3>
      <ul className={css['card']}>
        {props.articles.map(({ slug, title, video }) => (
          <li key={slug}>
            <button type="button" className={css['row']} onClick={() => props.onArticle(slug)}>
              <span className={css['name']}>{title}</span>
              {video && <span className={css['chip']}>Video</span>}
              <Icon name="next" />
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Foot({ todayAt, onArticle, onShortcuts, onReport }: Props) {
  return (
    <footer className={css['foot']}>
      <div className={css['cells']}>
        <button type="button" onClick={() => onArticle('glossary')}>
          Glossary
        </button>
        <button type="button" aria-keyshortcuts="?" onClick={onShortcuts}>
          Keyboard Shortcuts
        </button>
        <button type="button" onClick={() => onArticle('whats-new')}>
          What’s New
        </button>
        <button type="button" onClick={onReport}>
          Report a Problem
        </button>
      </div>
      <SiteLink href={todayAt('/help')}>All Help Articles</SiteLink>
    </footer>
  );
}

/** Out to the help site, in a tab of its own. */
export const SiteLink = (props: { readonly href: string; readonly children: ReactNode }) => (
  <a href={props.href} target="_blank" rel="noopener" className={css['site']}>
    {props.children}
  </a>
);
