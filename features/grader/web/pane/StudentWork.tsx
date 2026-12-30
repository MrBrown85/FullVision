import type { KeyboardEvent, PointerEvent, ReactNode } from 'react';
import { useLayoutEffect } from 'react';
import type { StudentId } from '../../../../data-api/ids.ts';
import type { Cell } from '../../../../data-api/marks.ts';
import { lookForHandIns } from '../../../../data-api/studentWork.ts';
import { Icon } from '../../../../ui/Icon.tsx';
import { Segments } from '../../../../ui/Segments.tsx';
import type { GraderTold } from '../../model/act.ts';
import { LABELS } from '../../model/labels.ts';
import type { GraderWorkSide } from '../../model/studentWork.ts';
import { Drawn } from '../Drawn.tsx';
import { fadeIn } from '../motion.ts';
import type { Pictures } from '../pictures.ts';
import { Said } from '../Said.tsx';
import type { AlsoLeave } from '../useTyped.ts';
import { AddWork } from './AddWork.tsx';
import { Files } from './Files.tsx';
import { MarkTray } from './MarkTray.tsx';
import { Pages } from './Pages.tsx';
import css from './StudentWork.module.css';
import type { Look } from './useLook.ts';
import type { Marking } from './useMarking.ts';
import { useMarking } from './useMarking.ts';
import { useMarkTray } from './useMarkTray.ts';
import type { Picker } from './usePicker.ts';
import { usePicker } from './usePicker.ts';
import { usePan } from './usePan.ts';
import type { Tools } from './useTools.ts';
import type { PaneRoom, WorkPane } from './useWorkPane.ts';
import { useWorkPane } from './useWorkPane.ts';
import { WorkBar } from './WorkBar.tsx';

export interface StudentWorkProps extends PaneRoom {
  readonly cell: Cell;
  readonly work: GraderWorkSide;
  readonly pictures: Pictures;
  /** The recording or the link handed in with it. */
  readonly sound: ReactNode;
  readonly look: Look;
  readonly tools: Tools;
  readonly tell: (told: GraderTold | null) => void;
  readonly alsoLeave: AlsoLeave;
  /** The first try's work, or the new one's. */
  readonly showFirst: (isFirst: boolean) => void;
  /** Another member of the group's own work. */
  readonly pickWhose: (studentId: StudentId) => void;
}

/** What the student handed in, every page at once, under a tool bar for how it is shown. Made afresh for each student, so
    it opens at its top. */
export function StudentWork(props: StudentWorkProps) {
  const { cell, work, pictures, sound, look, width, covered, tell, pickWhose } = props;
  const at = useWorkPane(work, look, { width, covered });
  const { pane } = at.refs;
  const marking = useMarking(cell, props.tools, props.alsoLeave);
  // Its cards have no room in Side by Side.
  const picker = usePicker(() => at.fit === 'all' && look.openWide());
  const { isDown, tool } = props.tools;
  const pan = usePan(pane, isDown ? tool : '');
  const tray = useMarkTray({ pane, marking, isOffered: work.markUp !== null, room: at.barRoom });
  useLayoutEffect(() => {
    if (pane.current) fadeIn(pane.current);
  }, [pane]);
  return (
    <div className={css['side']} style={at.styles}>
      {at.count > 0 && <Bars {...props} at={at} tray={tray} marking={marking} picker={picker} />}
      {/* oxlint-disable-next-line jsx-a11y/no-noninteractive-element-interactions -- the pointer moves the work, as its
          scroll bars do */}
      <section
        ref={pane}
        className={css['pane']}
        aria-label={LABELS.studentWork}
        data-tool={isDown ? tool : ''}
        data-hand={pan.isHand || undefined}
        // oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- it scrolls, and the keyboard has to reach it
        tabIndex={0}
        {...bothOf(pan, marking.pointer)}
        onKeyDown={sideways}
      >
        <Whose {...{ cell, work, pickWhose }} />
        {/* With no page there is no bar for them. */}
        {at.count === 0 && work.versions.length > 0 && (
          <div className={css['whose']}>
            <Versions {...props} />
          </div>
        )}
        {at.room && at.count > 0 && (
          <Pages {...{ cell, work, pictures, look, at, marking, picker, tell }} room={at.room} />
        )}
        <Under cell={cell} work={work} tell={tell} />
        {sound && (
          <div className={css['sound']} data-own-press>
            {sound}
          </div>
        )}
      </section>
    </div>
  );
}

/** The pointer moves the work, or marks it with the tool in hand: never both. */
const bothOf = (pan: ReturnType<typeof usePan>, pointer: Marking['pointer']) => ({
  onPointerDownCapture: (event: PointerEvent<HTMLElement>) => {
    if (!pan.onDown(event)) pointer.onDown(event);
  },
  onPointerMove: (event: PointerEvent<HTMLElement>) => {
    pan.onMove(event);
    pointer.onMove(event);
  },
  onPointerUp: (event: PointerEvent<HTMLElement>) => {
    pan.onUp();
    pointer.onUp(event);
  },
  onPointerCancel: () => {
    pan.stop();
    pointer.onCancel();
  },
});

interface BarsProps extends StudentWorkProps {
  readonly at: WorkPane;
  readonly tray: ReturnType<typeof useMarkTray>;
  readonly marking: Marking;
  readonly picker: Picker;
}

/** The work's tool bar, and Mark Up's under it. */
function Bars(props: BarsProps) {
  const { work, look, at, tray, marking, tools, picker } = props;
  const { markUp } = work;
  return (
    <>
      <WorkBar
        ref={at.refs.bar}
        look={look}
        pages={at.count}
        onRotate={at.fit === 'all' || !work.pages.length ? null : () => at.rotate()}
        onStep={at.step}
        onZoom={at.choose}
        before={<Versions {...props} />}
      >
        <Markers {...{ work, tray, tools, picker }} />
      </WorkBar>
      {markUp && tools.isDown && <MarkTray ref={tray.tray} marking={marking} shown={markUp} />}
    </>
  );
}

/** Comment, for writing, and Mark Up, for pages. */
const Markers = ({ work, tray, tools, picker }: Pick<BarsProps, 'work' | 'tray' | 'tools' | 'picker'>) => (
  <>
    {work.takesPins && (
      <button
        type="button"
        className={css['markUp']}
        aria-pressed={picker.isPicking}
        aria-label={LABELS.comment}
        title={LABELS.comment}
        // What is selected in the writing stays so.
        onMouseDown={event => event.preventDefault()}
        onClick={picker.press}
      >
        <Drawn name="note" />
        <span>{LABELS.comment}</span>
      </button>
    )}
    {work.markUp && (
      <button
        ref={tray.button}
        type="button"
        className={css['markUp']}
        aria-expanded={tools.isDown}
        aria-label={LABELS.markUp}
        title={LABELS.markUp}
        onClick={tools.toggle}
      >
        <Drawn name="pen" />
        <span>{LABELS.markUp}</span>
        <Icon name="chevron" />
      </button>
    )}
  </>
);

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
