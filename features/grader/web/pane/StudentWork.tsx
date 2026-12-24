import type { KeyboardEvent } from 'react';
import { useLayoutEffect } from 'react';
import type { StudentId } from '../../../../data-api/ids.ts';
import type { Cell } from '../../../../data-api/marks.ts';
import { lookForHandIns } from '../../../../data-api/studentWork.ts';
import { Segments } from '../../../../ui/Segments.tsx';
import type { GraderTold } from '../../model/act.ts';
import { LABELS } from '../../model/labels.ts';
import type { GraderWorkSide } from '../../model/studentWork.ts';
import { fadeIn } from '../motion.ts';
import type { Pictures } from '../pictures.ts';
import { Said } from '../Said.tsx';
import { AddWork } from './AddWork.tsx';
import { Files } from './Files.tsx';
import { Pages } from './Pages.tsx';
import css from './StudentWork.module.css';
import type { Look } from './useLook.ts';
import { usePan } from './usePan.ts';
import type { PaneRoom } from './useWorkPane.ts';
import { useWorkPane } from './useWorkPane.ts';
import { WorkBar } from './WorkBar.tsx';

export interface StudentWorkProps extends PaneRoom {
  readonly cell: Cell;
  readonly work: GraderWorkSide;
  readonly pictures: Pictures;
  readonly look: Look;
  readonly tell: (told: GraderTold | null) => void;
  /** The first try's work, or the new one's. */
  readonly showFirst: (isFirst: boolean) => void;
  /** Another member of the group's own work. */
  readonly pickWhose: (studentId: StudentId) => void;
}

/** What the student handed in, every page at once, under a tool bar for how it is shown. Made afresh for each student, so
    it opens at its top. */
export function StudentWork(props: StudentWorkProps) {
  const { cell, work, pictures, look, width, covered, tell, pickWhose } = props;
  const at = useWorkPane(work, look, { width, covered });
  const { pane, bar } = at.refs;
  const pan = usePan(pane, '');
  useLayoutEffect(() => {
    if (pane.current) fadeIn(pane.current);
  }, [pane]);
  return (
    <div className={css['side']} style={at.styles}>
      {at.count > 0 && (
        <WorkBar
          ref={bar}
          look={look}
          pages={at.count}
          onRotate={at.fit === 'all' || !work.pages.length ? null : () => at.rotate()}
          onStep={at.step}
          onZoom={at.choose}
          before={<Versions {...props} />}
        />
      )}
      {/* oxlint-disable-next-line jsx-a11y/no-noninteractive-element-interactions -- the pointer moves the work, as its
          scroll bars do */}
      <section
        ref={pane}
        className={css['pane']}
        aria-label={LABELS.studentWork}
        data-tool=""
        data-hand={pan.isHand || undefined}
        // oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- it scrolls, and the keyboard has to reach it
        tabIndex={0}
        onPointerDownCapture={pan.onDown}
        onPointerMove={pan.onMove}
        onPointerUp={pan.onUp}
        onPointerCancel={pan.stop}
        onKeyDown={sideways}
      >
        <Whose {...{ cell, work, pickWhose }} />
        {at.room && at.count > 0 && <Pages {...{ cell, work, pictures, look, at }} room={at.room} />}
        <Under cell={cell} work={work} tell={tell} />
      </section>
    </div>
  );
}

/** New and First, while a second try is in. */
const Versions = ({ work: { versions, isFirst }, showFirst }: StudentWorkProps) =>
  versions.length > 0 && (
    <Segments
      label={LABELS.version}
      kind="toggles"
      segments={versions.map(({ isFirst: first, name }) => ({ id: first ? 'first' : 'new', name }))}
      chosen={isFirst ? 'first' : 'new'}
      onChoose={id => showFirst(id === 'first')}
    />
  );

/** The members of a group where each hands in their own, to see each one's. */
const Whose = ({ cell, work, pickWhose }: Pick<StudentWorkProps, 'cell' | 'work' | 'pickWhose'>) =>
  work.whose.length > 0 && (
    <div className={css['whose']}>
      <Segments
        label={LABELS.studentWork}
        kind="toggles"
        segments={work.whose.map(({ studentId, name }) => ({ id: studentId, name }))}
        chosen={cell.studentId}
        onChoose={pickWhose}
      />
    </div>
  );

/** Shift with ← and → moves it sideways: by themselves they change the student. */
function sideways({ key, shiftKey, currentTarget }: KeyboardEvent<HTMLElement>): void {
  if (shiftKey && (key === 'ArrowLeft' || key === 'ArrowRight')) {
    currentTarget.scrollBy({ left: key === 'ArrowRight' ? 40 : -40 });
  }
}

/** What is said of the work, what else came in, and the student's note with it. */
function Under({ cell, work, tell }: Pick<StudentWorkProps, 'cell' | 'work' | 'tell'>) {
  const { said, offersAgain, note, add } = work;
  return (
    <div className={css['under']}>
      {said && <Said words={said} onAgain={offersAgain ? () => lookForHandIns(cell.classId) : undefined} />}
      {add && <AddWork cell={cell} add={add} tell={tell} />}
      <Files cell={cell} work={work} />
      {note && (
        <div className={css['note']}>
          <h3 className={css['noteTitle']}>{note.title}</h3>
          <p className={css['noteText']}>{note.text}</p>
        </div>
      )}
    </div>
  );
}

/** Where it was opened with room for work, and the class's list then had none to show. */
export const NoWork = ({ words }: { readonly words: string }) => (
  <div className={css['side']}>
    <div className={css['pane']}>{words && <Said words={words} />}</div>
  </div>
);
