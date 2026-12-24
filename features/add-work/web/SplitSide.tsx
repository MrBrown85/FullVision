import { MOST_PAGES } from '../../../data-api/addWork.ts';
import { Switch } from 'react-aria-components';
import { Segments } from '../../../ui/Segments.tsx';
import { LABELS } from '../model/labels.ts';
import { blanksLeftOut, perStudentSet } from '../model/scan.ts';
import css from './SplitSide.module.css';
import switchCss from './TwoClasses.module.css';
import type { Split } from './useSplit.ts';

/** How the pile is cut and named. */
export const SplitSide = ({ split }: { readonly split: Split }) => (
  <aside className={css['side']} aria-label={LABELS.howToSplit}>
    {split.setup && (
      <section className={css['part']}>
        <h2 className={css['title']}>{LABELS.lastTime}</h2>
        <p className={css['hint']}>{split.setup}</p>
        <button type="button" className={css['button']} onClick={split.startFresh}>
          {LABELS.startFresh}
        </button>
      </section>
    )}
    <PerStudent split={split} />
    <BlanksAndTurning split={split} />
    <Order split={split} />
    <Tally split={split} />
    <p className={css['private']}>{LABELS.noReading}</p>
  </aside>
);

function PerStudent({ split: { page, scan, change } }: { readonly split: Split }) {
  const { perStudent } = scan;
  const step = (by: 1 | -1) => (
    <button
      type="button"
      aria-label={by > 0 ? LABELS.onePageMoreEach : LABELS.onePageFewerEach}
      disabled={perStudent === (by > 0 ? MOST_PAGES : 1)}
      onClick={() => change(perStudentSet(scan, perStudent + by))}
    >
      {by > 0 ? '+' : '−'}
    </button>
  );
  return (
    <section className={css['part']}>
      <h2 id="split-per" className={css['title']}>
        {LABELS.perStudent}
      </h2>
      <div className={css['stepper']} role="group" aria-labelledby="split-per">
        {step(-1)}
        <output>{perStudent}</output>
        {step(1)}
      </div>
      <p className={css['line']} role="status">
        {page.line}
      </p>
      <p className={css['hint']}>{LABELS.perHint}</p>
    </section>
  );
}

const BlanksAndTurning = ({ split: { page, scan, change, turning } }: { readonly split: Split }) => (
  <>
    <section className={css['part']}>
      <Switch
        className={switchCss['switch'] ?? ''}
        isSelected={scan.leavesBlanksOut}
        onChange={isOn => change(blanksLeftOut(scan, isOn))}
      >
        <span className={switchCss['track']} />
        {LABELS.leaveBlanksOut}
      </Switch>
      <p className={css['hint']}>{page.blanks}</p>
    </section>
    <section className={css['part']}>
      <button
        type="button"
        className={css['button']}
        aria-pressed={turning.isAllTurned}
        disabled={turning.isBusy}
        onClick={turning.turnEvery}
      >
        {LABELS.turnEvery}
      </button>
      <p className={css['hint']} role="status">
        {turning.words}
      </p>
    </section>
  </>
);

const ORDERS = [
  { id: 'list', name: LABELS.listOrder },
  { id: 'typed', name: LABELS.noOrder },
] as const;

function Order({ split: { page, scan, change, mayBeInOrder } }: { readonly split: Split }) {
  return (
    <section className={css['part']}>
      <h2 className={css['title']}>{LABELS.pileIsIn}</h2>
      <div className={css['order']}>
        <Segments
          label={LABELS.pileIsIn}
          kind="toggles"
          segments={ORDERS.filter(({ id }) => mayBeInOrder || id === 'typed')}
          chosen={scan.isInListOrder ? 'list' : 'typed'}
          onChoose={id => change({ ...scan, isInListOrder: id === 'list' })}
        />
      </div>
      {!mayBeInOrder && <p className={css['hint']}>{LABELS.twoClassesTyped}</p>}
      <p className={css['hint']} data-wrong={page.isOrderWrong || undefined}>
        {page.order}
      </p>
      {page.checkEnds && <p className={css['hint']}>{LABELS.checkEnds}</p>}
    </section>
  );
}

function Tally({ split: { page } }: { readonly split: Split }) {
  return (
    <section className={css['tally']}>
      <span>
        <b>{page.named}</b> named
      </span>
      <span>
        <b>{page.toName}</b> to name
      </span>
      {page.onTwo > 0 && (
        <span data-wrong>
          <b>{page.onTwo}</b> {page.onTwo === 1 ? 'student' : 'students'} twice
        </span>
      )}
      {page.leftOut > 0 && (
        <span>
          <b>{page.leftOut}</b> blank, left out
        </span>
      )}
      <p className={css['hint']}>{page.onTwo ? LABELS.changeTwice : LABELS.piecesGo}</p>
      {page.stickers && (
        <p className={css['hint']} role="status">
          {page.stickers}
        </p>
      )}
    </section>
  );
}
