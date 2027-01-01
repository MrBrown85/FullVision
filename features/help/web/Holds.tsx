import { SearchBox } from '../../../ui/SearchBox.tsx';
import type { Article } from '../model/articles.ts';
import type { Ways } from './Article.tsx';
import css from './Help.module.css';
import type { Page } from './Listing.tsx';
import { Listing } from './Listing.tsx';
import { OpenArticle } from './OpenArticle.tsx';

interface Props {
  /** Popped out: the words keep to a line that reads well, and the pictures take the room. */
  readonly isLarge: boolean;
  readonly article: Article | undefined;
  readonly articles: readonly Article[];
  readonly hasFailed: boolean;
  readonly search: string;
  readonly onSearch: (text: string) => void;
  readonly ways: Omit<Ways, 'onVideo' | 'onPicture'>;
  readonly page: Page;
  readonly onShow: (at: string) => void;
  readonly onShortcuts: () => void;
  readonly onReport: () => void;
}

/** What Help holds, beside the page and popped out: the search and the lists, or one article. */
export function Holds(props: Props) {
  const { article, articles, hasFailed, ways } = props;
  return (
    <>
      {!article && !hasFailed && (
        <div className={css['search']}>
          <SearchBox
            label="Search Help"
            placeholder="Search Help"
            clearLabel="Clear Search"
            keepsOnEscape
            text={props.search}
            onType={props.onSearch}
          />
        </div>
      )}
      <div className={props.isLarge ? `${css['body']} ${css['roomy']}` : css['body']}>
        {hasFailed && <p>Help Articles Didn’t Load</p>}
        {article && <OpenArticle article={article} ways={ways} onBack={() => props.onShow('')} />}
        {!article && articles.length > 0 && (
          <Listing
            articles={articles}
            search={props.search.trim()}
            page={props.page}
            todayAt={ways.todayAt}
            onArticle={ways.onArticle}
            onShortcuts={props.onShortcuts}
            onReport={props.onReport}
          />
        )}
      </div>
    </>
  );
}
