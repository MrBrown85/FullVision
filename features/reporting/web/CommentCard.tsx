import { useEffect, useState } from 'react';
import type { ClassState } from '../../../data-api/classes.ts';
import type { Report, StudentComment } from '../../../data-api/reportComments.ts';
import { trySavingAgain } from '../../../data-api/saving.ts';
import { Card } from '../../../ui/Card.tsx';
import { Icon } from '../../../ui/Icon.tsx';
import { Nothing } from '../../../ui/Nothing.tsx';
import { Segments } from '../../../ui/Segments.tsx';
import { cardOf } from '../model/comments.ts';
import { LABELS } from '../model/labels.ts';
import css from './CommentCard.module.css';
import { useKeys } from './useKeys.ts';

/** The Teacher Comment, to read: this report's, and the ones before it. */
export function CommentCard(props: {
  readonly comment: StudentComment;
  readonly reports: readonly Report[];
  readonly state: ClassState;
  readonly todayPage: string;
}) {
  const [tab, setTab] = useState('');
  const card = cardOf(props.comment, props.reports, tab);
  return (
    <Card title={LABELS.teacherComment}>
      {(card.approved || card.tabs.length > 0) && (
        <div className={css['top']}>
          {card.tabs.length > 0 && (
            <Segments label={LABELS.report} kind="tabs" segments={card.tabs} chosen={card.chosen} onChoose={setTab} />
          )}
          {card.approved && (
            <span className={css['approved']} title={LABELS.approvedTip}>
              {card.approved}
            </span>
          )}
        </div>
      )}
      {card.earlier && <p>{card.earlier}</p>}
      {card.without === 'none' && <Nothing title={LABELS.noComment} hint={LABELS.noCommentHint} onTryAgain={null} />}
      {card.without === 'not known' && props.state === 'coming' && (
        <Nothing title={LABELS.loading} hint="" onTryAgain={null} />
      )}
      {card.without === 'not known' && props.state === 'failed' && (
        <Nothing title={LABELS.notLoaded} hint={LABELS.notLoadedHint} onTryAgain={trySavingAgain} />
      )}
      {card.mayHaveOldPronouns && (
        <p>
          {LABELS.oldPronouns}{' '}
          <a className={css['link']} href={props.todayPage}>
            {LABELS.updateIt}
          </a>
        </p>
      )}
      {card.paragraphs.length > 0 && (
        <div className={css['words']}>
          {card.paragraphs.map((words, i) => (
            <p key={i}>{words}</p>
          ))}
        </div>
      )}
      {card.copies && <Foot text={card.copies} count={card.count} />}
    </Card>
  );
}

function Foot({ text, count }: { readonly text: string; readonly count: string }) {
  const [isCopied, setIsCopied] = useState(false);
  const copy = () => {
    navigator.clipboard.writeText(text).then(() => setIsCopied(true), reportError);
  };
  useEffect(() => {
    if (!isCopied) return undefined;
    const timer = setTimeout(() => setIsCopied(false), 1600);
    return () => clearTimeout(timer);
  }, [isCopied]);
  useKeys(event => {
    if (!(event.metaKey || event.ctrlKey) || !event.shiftKey || event.key.toLowerCase() !== 'c') return;
    event.preventDefault();
    copy();
  });
  return (
    <div className={css['foot']}>
      <span>{count}</span>
      <button type="button" className={css['copy']} title={LABELS.copyTip} onClick={copy}>
        <Icon name="copy" />
        <span aria-live="polite">{isCopied ? LABELS.copied : LABELS.copy}</span>
      </button>
    </div>
  );
}
