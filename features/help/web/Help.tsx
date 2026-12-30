import type { RefObject } from 'react';
import { useEffect, useId, useRef, useState } from 'react';
import { CloseButton } from '../../../ui/CloseButton.tsx';
import { SearchBox } from '../../../ui/SearchBox.tsx';
import { SidePanel } from '../../../ui/SidePanel.tsx';
import type { Article } from '../model/articles.ts';
import { articleAt } from '../model/articles.ts';
import css from './Help.module.css';
import type { Page } from './Listing.tsx';
import { Listing } from './Listing.tsx';
import { OpenArticle } from './OpenArticle.tsx';
import { Shortcuts, useQuestionMark } from './Shortcuts.tsx';

/** The panel's search box, or an article's Back: where the keyboard goes as either opens. */
const FIRST = 'input, [data-back]';

interface Props {
  /** What is open: an article by its name in the address, '' for the list, null for nothing. */
  readonly at: string | null;
  readonly onShow: (at: string | null) => void;
  readonly page: Page;
  /** What opened it. The keyboard goes back there. */
  readonly opener: HTMLElement | null;
  readonly todayAt: (path: string, asks?: Readonly<Record<string, string>>) => string;
  /** Opens Report a Problem. */
  readonly onReport: () => void;
}

/** Help beside the page, and its Keyboard Shortcuts, which ? opens on any page. */
export function Help(props: Props) {
  const { at } = props;
  const [isOnKeys, setIsOnKeys] = useState(false);
  // It slides away as it was.
  const [shown, setShown] = useState(at);
  if (at !== null && at !== shown) setShown(at);
  const panel = useRef<HTMLDivElement>(null);
  const was = useRef(at);
  // Not as the page opens with it already open: the keyboard is the page's.
  useEffect(() => {
    if (at !== null && at !== was.current)
      panel.current?.querySelector<HTMLElement>(FIRST)?.focus({ preventScroll: true });
    was.current = at;
  }, [at]);
  useQuestionMark(() => setIsOnKeys(true));
  return (
    <>
      {shown !== null && (
        <Panel {...props} shown={shown} inside={panel} onGone={() => setShown(null)} onKeys={() => setIsOnKeys(true)} />
      )}
      {isOnKeys && <Shortcuts onClose={() => setIsOnKeys(false)} />}
    </>
  );
}

/** The articles, once they have come. They are a file of their own, asked for as Help is first opened. */
function useArticles() {
  const [articles, setArticles] = useState<readonly Article[]>([]);
  const [hasFailed, setHasFailed] = useState(false);
  useEffect(() => {
    import('virtual:help-articles').then(
      built => setArticles(built.default),
      () => setHasFailed(true),
    );
  }, []);
  return { articles, hasFailed };
}

interface PanelProps extends Props {
  readonly shown: string;
  readonly inside: RefObject<HTMLDivElement | null>;
  readonly onGone: () => void;
  readonly onKeys: () => void;
}

function Panel({ at, shown, inside, onShow, page, opener, todayAt, onReport, onGone, onKeys }: PanelProps) {
  const id = useId();
  const { articles, hasFailed } = useArticles();
  const [search, setSearch] = useState('');
  const open = articleAt(articles, shown);
  const close = () => {
    onShow(null);
    opener?.focus({ preventScroll: true });
  };
  // Its article is of today's app. The rebuilt app's own list opens instead.
  const onArticle = (slug: string) => (slug === 'keyboard-shortcuts' ? onKeys() : onShow(slug));
  const ways = { slugs: new Set(articles.map(({ slug }) => slug)), onArticle, todayAt };
  return (
    <SidePanel isOpen={at !== null} labelledBy={id} opener={opener} onClose={close} onGone={onGone}>
      <div ref={inside} className={css['help']}>
        <header className={css['head']}>
          <div className={css['top']}>
            <h2 id={id} tabIndex={-1} className={css['title']}>
              Help
            </h2>
            <CloseButton label="Close Help" onClose={close} />
          </div>
          {!open && !hasFailed && <Search text={search} onType={setSearch} />}
        </header>
        {/* Each article starts from its top. */}
        <div key={shown} className={css['body']}>
          {hasFailed && <p>Help Articles Didn’t Load</p>}
          {open && <OpenArticle article={open} ways={ways} onBack={() => onShow('')} />}
          {!open && articles.length > 0 && (
            <Listing
              articles={articles}
              search={search.trim()}
              page={page}
              todayAt={todayAt}
              onArticle={onArticle}
              onShortcuts={onKeys}
              onReport={onReport}
            />
          )}
        </div>
      </div>
    </SidePanel>
  );
}

const Search = (props: { readonly text: string; readonly onType: (text: string) => void }) => (
  <SearchBox label="Search Help" placeholder="Search Help" clearLabel="Clear Search" keepsOnEscape {...props} />
);
