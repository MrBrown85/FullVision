import { useState } from 'react';
import { Icon } from '../../../ui/Icon.tsx';
import type { Article } from '../model/articles.ts';
import css from './Article.module.css';
import type { Ways } from './Article.tsx';
import { Parts } from './Article.tsx';
import { SiteLink } from './Listing.tsx';
import { Over } from './Over.tsx';

/** An article, in place of the lists. */
export function OpenArticle(props: {
  readonly article: Article;
  readonly ways: Omit<Ways, 'onVideo'>;
  readonly onBack: () => void;
}) {
  const { article, ways } = props;
  const [isPlaying, setIsPlaying] = useState(false);
  return (
    <>
      <button type="button" data-back className={css['back']} onClick={props.onBack}>
        <Icon name="next" /> Back
      </button>
      <article className={css['article']}>
        <h3>{article.title}</h3>
        <Parts parts={article.parts} ways={{ ...ways, onVideo: () => setIsPlaying(true) }} />
      </article>
      <SiteLink href={ways.todayAt(`/help/${article.slug}`)}>Open in Help Site</SiteLink>
      {isPlaying && article.video && (
        <Over title={article.title} holds="video" onClose={() => setIsPlaying(false)}>
          {/* oxlint-disable-next-line jsx-a11y/media-has-caption -- its captions are in the picture */}
          <video className={css['playing']} src={`/help/video/${article.video}`} controls autoPlay playsInline />
        </Over>
      )}
    </>
  );
}
