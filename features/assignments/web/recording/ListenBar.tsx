import type { AssessmentId, StudentId } from '../../../../data-api/ids.ts';
import { clock } from '../../../../data-api/recordings.ts';
import { useDoor } from '../../../../data-api/useDoor.ts';
import { LABELS } from '../../model/labels.ts';
import { readRecordingShown } from '../../model/recording.ts';
import { usePage } from '../pageContext.ts';
import css from './ListenBar.module.css';
import { PlayIcon } from './PlayIcon.tsx';
import { useDeck, useDeckNow, useDeckTime } from './useDeck.ts';

/** Listen to All, while it is on: whose recording it is, and the way to the next. */
export function ListenBar() {
  const deck = useDeck();
  const now = useDeckNow(deck, each => each);
  if (!now.all || !now.reel) return null;
  return <Bar {...now.reel} count={`${now.all.at + 1} of ${now.all.owners.length}`} isPlaying={now.isPlaying} />;
}

function Bar(props: {
  readonly assessmentId: AssessmentId;
  readonly owner: StudentId;
  readonly count: string;
  readonly isPlaying: boolean;
}) {
  const { assessmentId, owner, count, isPlaying } = props;
  const { classId } = usePage();
  const deck = useDeck();
  const reel = { assessmentId, owner };
  const shown = useDoor(() => readRecordingShown(classId, owner, assessmentId));
  const time = useDeckTime(deck, () => clock(deck.timeOf(reel)));
  return (
    <section className={css['bar']} aria-label={LABELS.listenToAll}>
      <button
        type="button"
        className={css['play']}
        aria-label={isPlaying ? LABELS.pause : LABELS.play}
        onClick={() => deck.toggle(reel)}
      >
        <PlayIcon isPlaying={isPlaying} />
      </button>
      <span className={css['who']}>
        <b>{shown?.whose}</b>
        <span>{count}</span>
      </span>
      <span className={css['time']}>
        {time} / {shown?.total}
      </span>
      <button type="button" className={css['next']} onClick={deck.step}>
        {LABELS.nextOne}
      </button>
      <button type="button" className={css['next']} aria-label={LABELS.close} onClick={deck.closeAll}>
        ×
      </button>
    </section>
  );
}
