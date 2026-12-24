import { useRef } from 'react';
import { flushSync } from 'react-dom';
import type { AssessmentId, CompetencyId } from '../../../data-api/ids.ts';
import { useDoor } from '../../../data-api/useDoor.ts';
import { LABELS } from '../model/labels.ts';
import { readOverview } from '../model/overview.ts';
import { GradeNow } from './GradeNow.tsx';
import css from './Overview.module.css';
import type { OverviewView } from './useOverviewView.ts';
import { useFlash, useFullScreen } from './useOverviewView.ts';
import { useWays, WaysContext } from './ways.ts';
import { YourWork } from './YourWork.tsx';

/** Scrolls to it only when it is off the screen. */
function reveal(element: Element | null | undefined, block: ScrollLogicalPosition): void {
  const top = element?.getBoundingClientRect().top ?? 0;
  if (top < 60 || top > window.innerHeight - 120) element?.scrollIntoView({ block });
}

/** How the student is doing, in words written to them: the teacher may turn the screen their way. */
export function Overview({ view }: { readonly view: OverviewView }) {
  const ways = useWays();
  const { classId, studentId, shortName, isWhole } = ways;
  const overview = useDoor(() => readOverview(classId, studentId, isWhole ? 'whole' : ''));
  const work = useRef<HTMLElement>(null);
  const { flashing, flash } = useFlash();
  const { part, isFull, leave, toggle } = useFullScreen();
  const pieceIn = (id: AssessmentId) => work.current?.querySelector(`[data-piece="${CSS.escape(id)}"]`);
  const showMissing = () => {
    flushSync(() => view.narrow({ filter: 'missing', competency: null }));
    reveal(work.current, 'start');
  };
  const showPiece = (id: AssessmentId) => {
    if (!pieceIn(id)) flushSync(() => view.narrow({ filter: 'all', competency: null }));
    reveal(pieceIn(id), 'center');
    flash(id);
  };
  const showCompetency = (id: CompetencyId) => {
    const isOn = view.competency === id;
    flushSync(() => view.narrow({ competency: isOn ? null : id }));
    if (!isOn) reveal(work.current, 'start');
  };
  /** The Grader opens over the page, which Full Screen covers. */
  const seen = { ...ways, grade: (...asked: Parameters<typeof ways.grade>) => (leave(), ways.grade(...asked)) };
  return (
    <WaysContext value={seen}>
      <div ref={part} className={css['overview']} data-full={isFull || undefined}>
        <header className={css['head']}>
          <h2>{shortName}’s Overview</h2>
          <button type="button" className={css['full']} aria-pressed={isFull} onClick={toggle}>
            {LABELS.fullScreen}
          </button>
        </header>
        <GradeNow
          overview={overview}
          picked={view.competency}
          onMissing={showMissing}
          onPiece={showPiece}
          onCompetency={showCompetency}
          onAll={() => (leave(), ways.showTab('comps'))}
        />
        <YourWork ref={work} view={view} competencies={overview.competencies} flashing={flashing} />
        <p className={css['foot']}>{LABELS.overviewFoot}</p>
      </div>
    </WaysContext>
  );
}
