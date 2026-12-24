import type { KeyboardEvent, MouseEvent } from 'react';
import { useEffect, useRef, useState } from 'react';
import type { AssessmentId, StudentId } from '../../../../data-api/ids.ts';
import { clock, keepListeningWays, readListeningWays, SPEEDS } from '../../../../data-api/recordings.ts';
import { useDoor } from '../../../../data-api/useDoor.ts';
import { LABELS } from '../../model/labels.ts';
import type { RecordingShown } from '../../model/recording.ts';
import { readRecordingShown } from '../../model/recording.ts';
import { ICONS } from '../icons.tsx';
import { usePage } from '../pageContext.ts';
import type { Reel } from './deck.ts';
import css from './Player.module.css';
import { PlayIcon } from './PlayIcon.tsx';
import { useDeck, useDeckNow, useDeckTime } from './useDeck.ts';

const STEP = 5000;
const percent = (share: number): string => `${Math.min(1, Math.max(0, share)) * 100}%`;

/** What a student or a group recorded, to play in their row. */
export function Player(props: {
  readonly assessmentId: AssessmentId;
  readonly studentId: StudentId;
  /** Whose work the Grader goes through. */
  readonly order: readonly StudentId[];
}) {
  const { assessmentId, studentId, order } = props;
  const { classId, openGrader } = usePage();
  const deck = useDeck();
  const shown = useDoor(() => readRecordingShown(classId, studentId, assessmentId));
  const owner = shown?.owner;
  const failed = useDeckNow(deck, ({ reel, failed: why }) =>
    reel?.owner === owner && reel?.assessmentId === assessmentId ? why : '',
  );
  if (!shown) return null;
  const reel = { assessmentId, owner: shown.owner };
  const toGrader = ({ currentTarget }: MouseEvent<HTMLElement>) =>
    openGrader(assessmentId, order, studentId, currentTarget);
  return (
    <div className={css['whole']}>
      <div className={css['player']} role="group" aria-label={LABELS.recording}>
        <PlayButton reel={reel} />
        <div className={css['middle']}>
          <Wave reel={reel} shown={shown} />
          <Parts reel={reel} shown={shown} />
        </div>
        <Speed />
        <button type="button" className={css['button']} onClick={toGrader}>
          {ICONS.open}
          {LABELS.openInGrader}
        </button>
        <Keys />
      </div>
      {failed && (
        <p role="alert" className={css['failed']}>
          {failed}
        </p>
      )}
      {shown.also && (
        <button type="button" className={css['button']} onClick={toGrader}>
          {ICONS.clip}
          {shown.also}
        </button>
      )}
    </div>
  );
}

function PlayButton({ reel }: { readonly reel: Reel }) {
  const deck = useDeck();
  const isPlaying = useDeckNow(
    deck,
    now => now.isPlaying && now.reel?.owner === reel.owner && now.reel.assessmentId === reel.assessmentId,
  );
  return (
    <button
      type="button"
      className={css['play']}
      aria-label={isPlaying ? LABELS.pause : LABELS.play}
      onClick={() => deck.toggle(reel)}
    >
      <PlayIcon isPlaying={isPlaying} />
    </button>
  );
}

interface Shown {
  readonly reel: Reel;
  readonly shown: RecordingShown;
}

/** How far it has played, moved at every frame with nothing drawn again. */
function usePlayhead({ assessmentId, owner }: Reel, length: number) {
  const deck = useDeck();
  const wave = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const move = () =>
      wave.current?.style.setProperty('--played', percent(deck.timeOf({ assessmentId, owner }) / (length || 1)));
    move();
    return deck.times(move);
  }, [deck, assessmentId, owner, length]);
  return wave;
}

/** The sound, drawn. A press goes there, and so do the arrows, five seconds at a time. */
function Wave({ reel, shown }: Shown) {
  const { length, bars, parts } = shown;
  const deck = useDeck();
  const seconds = useDeckTime(deck, () => Math.round(deck.timeOf(reel) / 1000));
  const wave = usePlayhead(reel, length);
  const onKeyDown = (event: KeyboardEvent) => {
    const at = deck.timeOf(reel);
    const to = { ArrowLeft: at - STEP, ArrowRight: at + STEP, Home: 0, End: length }[event.key];
    if (event.key !== ' ' && to === undefined) return;
    event.preventDefault();
    event.stopPropagation(); // the page's own arrows go to the next student
    if (to === undefined) deck.toggle(reel);
    else deck.seek(reel, to, length);
  };
  return (
    <div
      ref={wave}
      className={css['wave']}
      role="slider"
      tabIndex={0}
      aria-label={LABELS.recordingAt}
      aria-valuemin={0}
      aria-valuemax={Math.round(length / 1000)}
      aria-valuenow={seconds}
      onKeyDown={onKeyDown}
      onClick={({ currentTarget, clientX }) => {
        const { left, width } = currentTarget.getBoundingClientRect();
        if (width) deck.seek(reel, ((clientX - left) / width) * length, length);
      }}
    >
      {[false, true].map(isPlayed => (
        <div key={String(isPlayed)} className={css['bars']} data-played={isPlayed || undefined}>
          {bars.map(({ height, colour }, i) => (
            <span key={i} style={{ height: `${height}%`, ...(colour && { '--bar': colour }) }} />
          ))}
        </div>
      ))}
      {parts.slice(1).map(({ id, from }) => (
        <span key={id} className={css['edge']} style={{ left: percent(from / length) }} />
      ))}
    </div>
  );
}

/** The time, and each part to go to. */
function Parts({ reel, shown }: Shown) {
  const { parts, length, total } = shown;
  const deck = useDeck();
  const time = useDeckTime(deck, () => clock(deck.timeOf(reel)));
  const at = useDeckTime(deck, () => parts.filter(({ from }) => from <= deck.timeOf(reel)).length - 1);
  return (
    <div className={css['parts']}>
      <span className={css['time']}>
        {time} / {total}
      </span>
      {parts.map(({ id, words, colour, from }, i) => (
        <button
          key={id}
          type="button"
          data-here={i === at || undefined}
          style={{ color: colour }}
          onClick={() => {
            deck.seek(reel, from, length);
            const { isPlaying, reel: on } = deck.now();
            if (!isPlaying || on?.owner !== reel.owner || on.assessmentId !== reel.assessmentId) deck.toggle(reel);
          }}
        >
          {words}
        </button>
      ))}
    </div>
  );
}

/** One speed for every recording, the Grader's too. */
function Speed() {
  const deck = useDeck();
  const ways = useDoor(readListeningWays);
  const next = SPEEDS[(SPEEDS.findIndex(each => each === ways.speed) + 1) % SPEEDS.length] ?? 1;
  return (
    <button
      type="button"
      className={css['speed']}
      aria-label={`${LABELS.speed}, ${ways.speed}×`}
      onClick={() => {
        keepListeningWays({ ...ways, speed: next });
        deck.listenAgain();
      }}
    >
      {ways.speed}×
    </button>
  );
}

const KEYS = [
  ['Space', LABELS.playOrPause],
  ['← →', LABELS.backOrOn],
  ['Home End', LABELS.startOrEnd],
] as const;

function Keys() {
  const [isOpen, setOpen] = useState(false);
  return (
    <span className={css['keys']}>
      <button
        type="button"
        className={css['button']}
        aria-label={LABELS.keys}
        aria-expanded={isOpen}
        onClick={() => setOpen(!isOpen)}
      >
        ?
      </button>
      {isOpen && (
        <dl className={css['list']} aria-label={LABELS.keys}>
          {KEYS.map(([key, does]) => (
            <div key={key}>
              <dt>
                <kbd>{key}</kbd>
              </dt>
              <dd>{does}</dd>
            </div>
          ))}
        </dl>
      )}
    </span>
  );
}
