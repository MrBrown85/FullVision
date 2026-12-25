import type { RefObject } from 'react';
import { useLayoutEffect, useRef } from 'react';
import { followBulletins, leaveBulletins, readBulletinsState } from '../../../data-api/bulletins.ts';
import type { AssessmentId, ClassId } from '../../../data-api/ids.ts';
import { takesSentWork } from '../../../data-api/recentWork.ts';
import { markOnPaper } from '../../../data-api/rollCall.ts';
import { keepClassChoice } from '../../../data-api/dashboardChoices.ts';
import { useDoor } from '../../../data-api/useDoor.ts';
import { useQuestion } from '../../../ui/useQuestion.tsx';
import type { BulletinsTile as Tile } from '../model/bulletins.ts';
import { readBulletinsTile } from '../model/bulletins.ts';
import { isSpanCovered } from '../model/competencies.ts';
import type { GradeAsk, ToGradeView } from '../model/inbox.ts';
import { returnNow, returnQuestion } from '../model/returning.ts';
import type { BulletinsShape, InboxShape } from '../model/rowFit.ts';
import { fitRow, fitStacks, NOTES_FROM } from '../model/rowFit.ts';
import { BulletinsTile } from './BulletinsTile.tsx';
import type { Choosers } from './CaughtUp.tsx';
import { Competencies } from './Competencies.tsx';
import type { Ways } from './Dashboard.tsx';
import { Inbox } from './Inbox.tsx';
import type { InboxActs } from './inboxActs.ts';
import css from './MiddleRow.module.css';
import type { OnAnswer } from './Questions.tsx';
import { Recent } from './Recent.tsx';
import { useCounted } from './useCounted.ts';
import type { InboxState, OnAddWork } from './useInbox.ts';
import { useInbox } from './useInbox.ts';
import type { Room } from './useRoom.ts';
import { useRoom } from './useRoom.ts';
import { useWhenFree } from './useWhenFree.ts';

export interface RowActs {
  readonly onGrade: (ask: GradeAsk, from: HTMLElement) => void;
  readonly onQuiz: (assessmentId: AssessmentId) => void;
  readonly onAddWork: OnAddWork;
  readonly onAnswer: OnAnswer;
  readonly choosers: Choosers;
}

interface Props extends RowActs {
  readonly classId: ClassId;
  readonly ways: Ways;
}

const shapeOf = ({ state }: Tile, across: number): BulletinsShape => {
  if (state === 'none') return 'none';
  if (state !== 'notes') return 'strip';
  return across < NOTES_FROM ? 'rows' : 'notes';
};

/** Heights where the tiles are one under another. */
const STACKED = { inbox: 450, line: 64, bulletins: 300 };

/** As often as today's asks. */
const BULLETINS_EVERY_MS = 30_000;

const NO_ROOM: Room = { windowHeight: 0, top: 0, across: 0, isStacked: false };

function inboxShape(view: ToGradeView, state: InboxState, bulletins: BulletinsShape): InboxShape {
  if (state.mode === 'rollcall' || state.open || state.isAdding) return 'fill';
  if (view.stacks.length + view.piles.length + view.groups.length) return 'stacks';
  return view.isQuiet && bulletins !== 'none' && !state.over ? 'quiet' : 'fill';
}

/** The heights, and what of the stacks fits. */
function useFit(room: Room, bulletins: BulletinsShape, view: ToGradeView, state: InboxState) {
  const inbox = inboxShape(view, state, bulletins);
  const stacks = {
    across: room.across,
    units: view.stacks.length + view.piles.length + view.groups.length,
    upcoming: view.upcoming.length,
    questions: view.questions.length,
    hasReturn: view.piles.length > 0,
  };
  const isLine = inbox === 'quiet';
  const wide = fitRow({ ...room, bulletins, inbox, stacks });
  const share = isLine ? STACKED.line : STACKED.inbox;
  const fit = room.isStacked
    ? { height: undefined, inboxHeight: share, bulletinsHeight: STACKED.bulletins, stacks: null }
    : wide;
  // With a stack spread open there is still a size for the others.
  const sized = fit.stacks ?? fitStacks({ ...stacks, share: fit.inboxHeight });
  return { ...fit, isLine, stacks: stacks.units ? sized : null };
}

function useActs({ classId, ways, onGrade }: Props, state: InboxState) {
  const { box, ask } = useQuestion();
  const giveBack = async (assessmentId: AssessmentId | null): Promise<void> => {
    const question = returnQuestion(classId, assessmentId);
    if (question && (await ask(question))) returnNow(classId, assessmentId);
  };
  const acts: InboxActs = {
    ways,
    open: state.setOpen,
    grade: onGrade,
    giveBack: id => void giveBack(id).catch(reportError),
    showRollCall: id => {
      keepClassChoice('inbox-rollpiece', classId, id);
      keepClassChoice('inbox-view', classId, 'rollcall');
    },
    markOnPaper: (assessmentId, studentId) => void markOnPaper(classId, assessmentId, studentId).catch(reportError),
  };
  return { acts, box };
}

/** Something in the row is open, the grader is over it, or a file is held over the Inbox: the row must not change shape. */
const isInUse = (row: HTMLElement | null, { open, isAdding, over }: InboxState): boolean =>
  Boolean(open || isAdding || over) ||
  document.querySelector('[role="dialog"], [role="menu"]') !== null ||
  row?.querySelector('[aria-expanded="true"]') !== null;

/** They come into the row once it is not in use, and change on screen once the keyboard is not on them. */
function useBulletins(classId: ClassId, slot: RefObject<HTMLElement | null>, isRowInUse: () => boolean): Tile {
  // Before the page is painted: what is on this device is then in the first thing the teacher sees.
  useLayoutEffect(() => {
    followBulletins(classId, BULLETINS_EVERY_MS);
    return leaveBulletins;
  }, [classId]);
  const answer = useDoor(() => readBulletinsState(classId));
  const now = useCounted(() => readBulletinsTile(classId, new Date()), classId, answer);
  return useWhenFree(now, shown =>
    shown.state === 'none' ? isRowInUse() : slot.current?.contains(document.activeElement) === true,
  );
}

/** The row under the cards: the Inbox or Recent Assessments, Bulletins under it, and Competencies beside them. It fills
 * the window. */
export function MiddleRow(props: Props) {
  const { classId, ways } = props;
  const row = useRef<HTMLDivElement>(null);
  const room = useRoom(row) ?? NO_ROOM;
  const hasInbox = useDoor(() => takesSentWork(classId));
  const isWide = useCounted(() => isSpanCovered(classId), classId);
  const { view, state } = useInbox({ ...props, hasInbox });
  const slot = useRef<HTMLDivElement>(null);
  const bulletins = useBulletins(classId, slot, () => isInUse(row.current, state));
  const { acts, box } = useActs(props, state);
  const shape = shapeOf(bulletins, room.across);
  const fit = useFit(room, shape, view, state);
  const height = fit.inboxHeight;
  const tile = { classId, ways, height };
  return (
    <div ref={row} className={css['row']} data-narrow={!isWide || undefined} style={{ height: fit.height }}>
      <div className={css['left']} data-glides={state.isGliding || undefined}>
        <div className={css['slot']} style={{ height }}>
          {hasInbox ? (
            <Inbox
              {...tile}
              {...{ view, state, acts, across: room.across, fit: fit.stacks, isLine: fit.isLine }}
              onAnswer={props.onAnswer}
              hasBulletins={shape !== 'none'}
              choosers={props.choosers}
            />
          ) : (
            <Recent {...tile} />
          )}
        </div>
        {shape !== 'none' && (
          <div ref={slot} className={css['slot']} style={{ height: fit.bulletinsHeight }}>
            <BulletinsTile
              {...{ classId, ways, shape }}
              tile={bulletins}
              room={{ across: room.across, height: fit.bulletinsHeight, isStacked: room.isStacked }}
            />
          </div>
        )}
      </div>
      <div className={css['side']}>
        <Competencies classId={classId} ways={ways} />
      </div>
      {box}
    </div>
  );
}
