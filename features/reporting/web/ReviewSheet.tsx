import { useEffect, useRef } from 'react';
import { readCourseName } from '../../../data-api/commentFacts.ts';
import type { StudentId } from '../../../data-api/ids.ts';
import type { Review, Reviewed, Suggested } from '../../../data-api/ownSentences.ts';
import { answerReview, countOwn, endReview, readReview } from '../../../data-api/ownSentences.ts';
import { useDoor } from '../../../data-api/useDoor.ts';
import { Box, Foot } from '../../../ui/Box.tsx';
import { LABELS } from '../model/labels.ts';
import { SHOWN } from '../model/review.ts';
import css from './ReviewSheet.module.css';

/** Suggested for Your Bank. Nothing is kept unless Keep is pressed. Closed any way but Done, it comes back later. */
export function ReviewSheet(props: {
  readonly of: Reviewed;
  readonly order: readonly StudentId[];
  readonly onClose: () => void;
}) {
  const { of, order } = props;
  useDoor(countOwn); // an answer changes what waits
  const { waiting, leftOut } = readReview(of, order);
  const shown = waiting.slice(0, SHOWN);
  const list = useRef<HTMLDivElement>(null);
  const cards = shown.map(({ key }) => key).join('|');
  useEffect(() => {
    const keep = list.current?.querySelector<HTMLElement>('[data-keep]');
    (keep ?? document.getElementById('review-done'))?.focus();
  }, [cards]);
  const end = (status: 'later' | 'done') => {
    endReview(of, status);
    props.onClose();
  };
  const course = readCourseName(of.classId);
  return (
    <Box title={LABELS.suggested} wide={720} onClose={() => end('later')}>
      <p className={css['dim']}>{`${course} · all ${order.length} comments approved`}</p>
      <p className={css['dim']}>{LABELS.suggestedWhat}</p>
      <div ref={list} className={css['list']}>
        {shown.map(each => (
          <Suggestion key={each.key} of={each} onAnswer={answer => answerReview(of, order, each.key, answer)} />
        ))}
      </div>
      <LeftOut sentences={leftOut} />
      <Foot>
        <span className={css['tally']} role="status">
          {tallyOf(shown.length, waiting.length)}
        </span>
        <button type="button" className={css['quiet']} title={LABELS.laterTip} onClick={() => end('later')}>
          {LABELS.later}
        </button>
        <button
          id="review-done"
          type="button"
          className={css['main']}
          title={LABELS.doneTip}
          onClick={() => end('done')}
        >
          {LABELS.done}
        </button>
      </Foot>
    </Box>
  );
}

function Suggestion(props: { readonly of: Suggested; readonly onAnswer: (answer: 'kept' | 'skipped') => void }) {
  const { from, text, blanks, offered } = props.of;
  return (
    <article className={css['card']}>
      <p className={css['dim']}>{`From ${from}’s comment`}</p>
      <p>{text}</p>
      {blanks.length > 0 && (
        <p className={css['dim']}>
          {LABELS.forOthers} {blanks.map(blank => `${blank.from} → ${blank.to}`).join(' · ')}
        </p>
      )}
      <div className={css['answer']}>
        <span className={css['dim']}>{offered}</span>
        <button type="button" className={css['quiet']} onClick={() => props.onAnswer('skipped')}>
          {LABELS.skip}
        </button>
        <button type="button" data-keep className={css['main']} onClick={() => props.onAnswer('kept')}>
          {LABELS.keep}
        </button>
      </div>
    </article>
  );
}

function tallyOf(shown: number, waiting: number): string {
  const own = countOwn();
  const bank = `your bank has ${own} ${own === 1 ? 'sentence' : 'sentences'}`;
  return waiting ? `${shown} of ${waiting} shown · ${bank}` : bank;
}

function LeftOut({ sentences }: { readonly sentences: Review['leftOut'] }) {
  if (!sentences.length) return null;
  return (
    <section className={css['dim']}>
      <h3>{`Left out (${sentences.length})`}</h3>
      {sentences.map(({ text, reason }, i) => (
        <p key={i}>{`“${text}” · ${reason}`}</p>
      ))}
    </section>
  );
}
