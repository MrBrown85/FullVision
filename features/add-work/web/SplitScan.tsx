import { useLayoutEffect } from 'react';
import type { WorkPlace } from '../../../data-api/sameAssessment.ts';
import type { ScanPage } from '../../../data-api/workPages.ts';
import { Icon } from '../../../ui/Icon.tsx';
import { LABELS } from '../model/labels.ts';
import { pileWords, readingWords } from '../model/scanMoves.ts';
import { Pieces } from './Pieces.tsx';
import css from './SplitScan.module.css';
import { SplitSide } from './SplitSide.tsx';
import type { TakePieces } from './useSplit.ts';
import { useSplit } from './useSplit.ts';
import { useScanRead } from './useScanRead.ts';

interface Props {
  readonly file: File;
  readonly places: readonly WorkPlace[];
  /** "Cell Lab · Science 8 · 28 Students" */
  readonly about: string;
  readonly takePieces: TakePieces;
  /** What closing it would lose, '' for nothing. */
  readonly onLoses: (words: string) => void;
  /** Asks first when there is something to lose. */
  readonly onLeave: () => void;
  /** Every piece has gone to its student. */
  readonly onClose: () => void;
}

/** Split the Scan: one PDF of the whole pile, cut into a piece for each student, over Add Work. */
export function SplitScan(props: Props) {
  const { reading, read } = useScanRead(props.file);
  if (read && !read.refusal) return <Cutting {...props} read={read.pages} />;
  const isLost = read !== null;
  return (
    <div className={css['page']}>
      <Bar {...props} pages={reading.pages} />
      <div className={css['wait']}>
        {isLost ? (
          <>
            <p className={css['refused']} role="alert">
              {read.refusal}
            </p>
            {/* oxlint-disable-next-line jsx-a11y/no-autofocus -- the one thing to do here */}
            <button type="button" className={css['main']} autoFocus onClick={props.onClose}>
              {LABELS.back}
            </button>
          </>
        ) : (
          <>
            <p className={css['line']} role="status">
              {reading.step === 'blank'
                ? LABELS.lookingForBlanks
                : reading.page
                  ? `Reading Page ${reading.page} of ${reading.pages}…`
                  : LABELS.opening}
            </p>
            <progress
              className={css['track']}
              aria-label={LABELS.split}
              max={reading.pages || 1}
              value={reading.step === 'blank' ? reading.pages : reading.page}
            />
            <p className={css['hint']}>{LABELS.readHere}</p>
          </>
        )}
      </div>
      <Loses words={read ? '' : readingWords(reading.page)} onLoses={props.onLoses} />
    </div>
  );
}

/** Tells the page what closing the scan would lose. */
function Loses({ words, onLoses }: { readonly words: string; readonly onLoses: Props['onLoses'] }) {
  useLayoutEffect(() => onLoses(words), [words, onLoses]);
  return null;
}

function Bar(
  props: Pick<Props, 'about' | 'onLeave'> & {
    readonly pages: number;
    readonly said?: string;
    readonly match?: { readonly isOff: boolean; readonly onPress: () => void };
  },
) {
  const { pages, match } = props;
  return (
    <header className={css['bar']}>
      <button
        type="button"
        className={css['back']}
        aria-label={LABELS.back}
        title={LABELS.back}
        onClick={props.onLeave}
      >
        <Icon name="opensList" />
      </button>
      <div className={css['titles']}>
        <h1 className={css['title']}>{LABELS.split}</h1>
        <p className={css['about']}>{[pages && pileWords(pages), props.about].filter(Boolean).join(' · ')}</p>
      </div>
      <p className={css['said']} role="status">
        {props.said}
      </p>
      <button type="button" className={css['cancel']} onClick={props.onLeave}>
        {LABELS.cancel}
      </button>
      {match && (
        <button type="button" className={css['main']} disabled={match.isOff} data-match onClick={match.onPress}>
          {LABELS.match}
        </button>
      )}
    </header>
  );
}

const KEYS = [
  ['Tab', 'Next piece'],
  ['A–Z', 'Type a few letters'],
  ['Return', 'Name it, go to the next'],
  ['[ ]', 'One page fewer or more'],
  ['Space', 'See the page full size'],
  ['↓', 'This piece’s pages'],
] as const;

function Cutting(props: Props & { readonly read: readonly ScanPage[] }) {
  const split = useSplit(props.read, props.places, props);
  const { page, scan, turning } = split;
  const { length } = page.pieces;
  return (
    <div className={css['page']}>
      <Bar
        {...props}
        pages={scan.sheets.length}
        said={split.said}
        match={{ isOff: !page.mayMatch || turning.isBusy, onPress: split.match }}
      />
      <div className={css['body']}>
        <SplitSide split={split} />
        <Pieces split={split} />
      </div>
      <footer className={css['foot']}>
        <b>{LABELS.noMouse}</b>
        {KEYS.map(([key, does]) => (
          <span key={key}>
            <kbd>{key}</kbd> {does}
          </span>
        ))}
      </footer>
      <Loses words={length === 1 ? '1 piece is waiting.' : `${length} pieces are waiting.`} onLoses={props.onLoses} />
    </div>
  );
}
