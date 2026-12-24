import { useState } from 'react';
import { lookForWorkIn } from '../../../data-api/addWork.ts';
import type { Layout } from '../../../data-api/addWorkKept.ts';
import { trySavingAgain } from '../../../data-api/saving.ts';
import { Nothing } from '../../../ui/Nothing.tsx';
import { LABELS } from '../model/labels.ts';
import type { AddWorkPage } from '../model/page.ts';
import { fileNamed } from '../model/page.ts';
import { useDrops } from './drops.ts';
import type { Viewed } from './PageView.tsx';
import { PageView } from './PageView.tsx';
import css from './Stage.module.css';
import { Students } from './Students.tsx';
import { Tray } from './Tray.tsx';
import { TwoClasses } from './TwoClasses.tsx';
import type { AddWorkState } from './useAddWork.ts';

/** The files and the students, until everything is added. */
export function Stage({ work, layout }: { readonly work: AddWorkState; readonly layout: Layout }) {
  const { adding } = work;
  const { page, run, pages } = adding;
  const [viewed, setViewed] = useState<Viewed | null>(null);
  const over = useDrops({
    mayTake: !page.nobody && !run.isRunning && !work.scan,
    onFiles: adding.give,
    onFile: adding.move,
    onLooking: adding.setIsLooking,
  });
  const tryAgain = () => {
    trySavingAgain();
    for (const { classId } of adding.places) lookForWorkIn(classId).catch(reportError);
  };
  const see = (fileId: string) => {
    const own = (pages.get(fileId) ?? []).map(({ blob }, at) => ({ blob, label: `Page ${at + 1}` }));
    setViewed({ title: fileNamed(page, fileId), pages: own, at: 0 });
  };
  const { nobody } = page;
  if (nobody)
    return <Nothing title={nobody.title} hint={nobody.hint} onTryAgain={nobody.canTryAgain ? tryAgain : null} />;
  const isGrid = layout === 'grid';
  return (
    <>
      <div className={css['body']} data-grid={isGrid || undefined} inert={run.isRunning}>
        <Tray
          page={page}
          adding={adding}
          isGrid={isGrid}
          isOver={over?.studentId === null}
          chooser={work.chooser}
          onScan={work.openScan}
          onSee={see}
        />
        <div className={css['students']}>
          {page.isWorkMissing && <WorkMissing onTryAgain={tryAgain} />}
          {page.twoClasses && <TwoClasses shown={page.twoClasses} two={adding.two} isRunning={run.isRunning} />}
          <Students page={page} adding={adding} isGrid={isGrid} over={over} onSee={see} />
        </div>
      </div>
      <Foot page={page} isRunning={run.isRunning} onTryAgain={run.addAgainAll} />
      {viewed && <PageView viewed={viewed} onClose={() => setViewed(null)} />}
    </>
  );
}

const WorkMissing = ({ onTryAgain }: { readonly onTryAgain: () => void }) => (
  <p className={css['missing']} role="alert">
    {LABELS.workNotRead}
    <button type="button" className={css['button']} onClick={onTryAgain}>
      {LABELS.tryAgain}
    </button>
  </p>
);

const Foot = (props: { readonly page: AddWorkPage; readonly isRunning: boolean; readonly onTryAgain: () => void }) => {
  const { after, counts, tryAgain } = props.page;
  return (
    <footer className={css['foot']}>
      {after && !props.isRunning && (
        <span className={css['after']} role="status">
          {after}
          {tryAgain && (
            <button type="button" className={css['button']} disabled={tryAgain.isOff} onClick={props.onTryAgain}>
              {LABELS.tryAgain}
            </button>
          )}
        </span>
      )}
      <span className={css['counts']} role="status">
        {counts}
      </span>
      <span>{LABELS.notYet}</span>
    </footer>
  );
};
