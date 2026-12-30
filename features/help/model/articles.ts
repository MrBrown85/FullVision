// The help articles, and which of them the Help panel lists.

/** A piece of an article: words, or a tag with what is in it. */
export type Part =
  | string
  | { readonly tag: string; readonly attributes: Readonly<Record<string, string>>; readonly parts: readonly Part[] };

/** As scripts/new-app-help.mjs builds them. */
export interface Article {
  readonly slug: string;
  /** Slugs it had, or articles it took in. */
  readonly aliases?: readonly string[];
  readonly title: string;
  readonly section: string;
  readonly summary: string;
  /** The addresses of the pages it helps with. */
  readonly pages: readonly string[];
  /** Its video's file. */
  readonly video: string | null;
  /** Where that video plays from: the videos' own site. */
  readonly videoAt?: string | null;
  readonly parts: readonly Part[];
}

/** An article by its slug, or one it had: a tab left open on Help keeps the old one. */
export const articleAt = (articles: readonly Article[], at: string): Article | undefined =>
  articles.find(({ slug, aliases }) => slug === at || aliases?.includes(at));

const FIRST = 'Getting Started';

/** The articles for one page. Getting Started has a list of its own. */
export const forPage = (articles: readonly Article[], path: string): readonly Article[] =>
  articles.filter(({ section, pages }) => section !== FIRST && pages.includes(path));

export const gettingStarted = (articles: readonly Article[]): readonly Article[] =>
  articles.filter(({ section }) => section === FIRST);

/** The articles with every word typed in their title or summary. */
export function found(articles: readonly Article[], typed: string): readonly Article[] {
  const words = typed.toLowerCase().split(/\s+/);
  return articles.filter(({ title, summary }) => {
    const text = `${title} ${summary}`.toLowerCase();
    return words.every(word => text.includes(word));
  });
}

/** What a screen reader says of a search. */
export function foundWords(count: number): string {
  if (!count) return 'No articles match the search.';
  return count === 1 ? '1 article found.' : `${count} articles found.`;
}
