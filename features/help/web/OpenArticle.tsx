import { useState } from 'react';
import { Icon } from '../../../ui/Icon.tsx';
import type { Article } from '../model/articles.ts';
import css from './Article.module.css';
import type { Picture, Ways } from './Article.tsx';
import { Parts } from './Article.tsx';
import { SiteLink } from './Listing.tsx';
import { Over } from './Over.tsx';

/** An article, in place of the lists. */
export function OpenArticle(props: {
  readonly article: Article;
  readonly ways: Omit<Ways, 'onVideo' | 'onPicture'>;
  readonly onBack: () => void;
}) {
  const { article, ways } = props;
  const [isPlaying, setIsPlaying] = useState(false);
  const [picture, setPicture] = useState<Picture | null>(null);
  return (
    <>
      <button type="button" data-back className={css['back']} onClick={props.onBack}>
        <Icon name="next" /> Back
      </button>
      <article className={css['article']}>
        <h3>{article.title}</h3>
        <Parts parts={article.parts} ways={{ ...ways, onVideo: () => setIsPlaying(true), onPicture: setPicture }} />
      </article>
      <SiteLink href={ways.todayAt(`/help/${article.slug}`)}>Open in Help Site</SiteLink>
      {isPlaying && article.videoAt && (
        <Over title={article.title} holds="video" onClose={() => setIsPlaying(false)}>
          {/* oxlint-disable-next-line jsx-a11y/media-has-caption -- its captions are in the picture */}
          <video className={css['playing']} src={article.videoAt} controls autoPlay playsInline />
        </Over>
      )}
      {picture && (
        <Over title={article.title} holds="picture" onClose={() => setPicture(null)}>
          <img className={css['large']} {...picture} alt={picture.alt} />
        </Over>
      )}
    </>
  );
}
