import { useEffect, useEffectEvent, useState } from 'react';
import type { Layout } from '../../../data-api/addWorkKept.ts';
import { keepLayout, readLayout } from '../../../data-api/addWorkKept.ts';
import type { GradeInOrder } from '../model/done.ts';
import css from './AddWork.module.css';
import { DoneView } from './DoneView.tsx';
import { Header } from './Header.tsx';
import { SplitScan } from './SplitScan.tsx';
import { Stage } from './Stage.tsx';
import type { AddWorkState } from './useAddWork.ts';

interface Props {
  readonly work: AddWorkState;
  /** Back to the page it was opened from. That asks first when something would be lost. */
  readonly onLeave: () => void;
  /** Opens the Grader on the students just added. */
  readonly onGrade: (asked: GradeInOrder, opener: HTMLElement) => void;
}

/** Add Work for the Class: a pile put on the students of one assessment, each file on the one it is named for, then added
 * with one button. */
export function AddWork({ work, onLeave, onGrade }: Props) {
  const { adding, scan } = work;
  const { page, run } = adding;
  const [layout, setLayout] = useState(readLayout);
  useEscape(scan ? work.leaveScan : onLeave);
  return (
    <div className={css['frame']}>
      {scan && (
        <SplitScan
          file={scan}
          places={adding.places}
          about={page.about}
          takePieces={adding.takePieces}
          onLoses={work.setScanLoses}
          onLeave={work.leaveScan}
          onClose={work.closeScan}
        />
      )}
      <div className={css['page']} hidden={scan !== null}>
        <Header
          page={page}
          isRunning={run.isRunning}
          layout={layout}
          onLayout={(next: Layout) => {
            keepLayout(next);
            setLayout(next);
          }}
          onLeave={onLeave}
          onAdd={run.addAll}
          onGrade={onGrade}
        />
        {page.done ? (
          <DoneView done={page.done} onPaper={run.paperNow} onLeaveNotIn={run.leaveNotIn} />
        ) : (
          <Stage work={work} layout={layout} />
        )}
      </div>
      {work.question}
      {run.question}
    </div>
  );
}

/** Escape leaves what is on top. A menu, a list or a box over the page takes its own. */
function useEscape(onEscape: () => void): void {
  const press = useEffectEvent((event: KeyboardEvent) => {
    const isOver = document.querySelector('[role="dialog"], [role="alertdialog"], [role="menu"]');
    if (event.key !== 'Escape' || event.defaultPrevented || isOver) return;
    event.preventDefault();
    onEscape();
  });
  useEffect(() => {
    const listen = (event: KeyboardEvent) => press(event);
    window.addEventListener('keydown', listen);
    return () => window.removeEventListener('keydown', listen);
  }, []);
}
