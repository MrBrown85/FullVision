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
import type { GradeAsk } from '../model/inbox.ts';
import { reviewAt } from '../model/inbox.ts';
import type { Room } from '../model/middleRow.ts';
import { bulletinsShape, fitTiles } from '../model/middleRow.ts';
import { returnNow, returnQuestion } from '../model/returning.ts';
import { BulletinsTile } from './BulletinsTile.tsx';
import type { Choosers } from './CaughtUp.tsx';
import { Competencies } from './Competencies.tsx';
import type { Ways } from './Dashboard.tsx';
import { Inbox } from './Inbox.tsx';
import type { InboxActs } from './inboxActs.ts';
import css from './MiddleRow.module.css';
import type { OnAnswer } from './Questions.tsx';
import { Recent } from './Recent.tsx';
import type { CompetenciesOpen } from './useCompetenciesOpen.ts';
import { useCounted } from './useCounted.ts';
import type { InboxState, OnAddWork } from './useInbox.ts';
import { useInbox } from './useInbox.ts';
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
  readonly competencies: CompetenciesOpen;
}

/** As often as today's asks. */
const BULLETINS_EVERY_MS = 30_000;

const NO_ROOM: Room = { windowHeight: 0, top: 0, across: 0, isStacked: false };

function useActs({ classId, ways, onGrade, onQuiz }: Props, state: InboxState) {
  const { box, ask } = useQuestion();
  const review: InboxActs['review'] = (assessmentId, from) => {
    const first = reviewAt(classId, assessmentId);
    if (first) onGrade(first, from);
    else onQuiz(assessmentId);
  };
  const giveBack = async (assessmentId: AssessmentId | null, from: HTMLElement): Promise<void> => {
    const question = returnQuestion(classId, assessmentId);
    if (!question) return;
    const lines = question.lines.map(line => ({ ...line, onOpen: () => review(line.assessmentId, from) }));
    if (await ask({ ...question, lines })) returnNow(classId, assessmentId);
  };
  const acts: InboxActs = {
    ways,
    open: state.setOpen,
    grade: onGrade,
    review,
    giveBack: (id, from) => void giveBack(id, from).catch(reportError),
    showRollCall: id => {
      keepClassChoice('inbox-rollpiece', classId, id);
      keepClassChoice('inbox-view', classId, 'rollcall');
    },
    markOnPaper: (assessmentId, studentId) => void markOnPaper(classId, assessmentId, studentId).catch(reportError),
  };
  return { acts, box };
}

/** What the Inbox is on, for its size. */
const onOf = ({ mode, open, isAdding, over }: InboxState) => {
  return { mode, isOpen: open !== null, isAdding, isOver: over !== null };
};

/** Something in the row is open, the grader is over it, or a file is held over the Inbox: the row must not change shape. */
const isInUse = (row: HTMLElement | null, { open, isAdding, over }: InboxState): boolean =>
  Boolean(open || isAdding || over) ||
  document.querySelector('[role="dialog"], [role="menu"]') !== null ||
  row?.querySelector('[aria-expanded="true"]') !== null;

/** They come into the row once it is not in use, and change on screen once the keyboard is not on them. */
function useBulletins(classId: ClassId, slot: RefObject<HTMLElement | null>, isRowInUse: () => boolean): Tile {
  // Before the page is painted: what is on this device is then in the first thing the teacher sees.
  useLayoutEffect(() => {
    const ticket = followBulletins(classId, BULLETINS_EVERY_MS);
    return () => leaveBulletins(ticket);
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
  const { classId, ways, competencies } = props;
  const row = useRef<HTMLDivElement>(null);
  const room = useRoom(row) ?? NO_ROOM;
  const hasInbox = useDoor(() => takesSentWork(classId));
  const isWide = useCounted(() => isSpanCovered(classId), classId);
  const { view, state } = useInbox({ ...props, hasInbox });
  const slot = useRef<HTMLDivElement>(null);
  const bulletins = useBulletins(classId, slot, () => isInUse(row.current, state));
  const { acts, box } = useActs(props, state);
  const shape = bulletinsShape(bulletins, room.across);
  const fit = fitTiles(room, shape, view, { hasInbox, ...onOf(state) });
  const size = { height: fit.height ?? undefined };
  const height = fit.inboxHeight;
  const tile = { classId, ways, height };
  return (
    <div ref={row} className={css['row']} data-narrow={!isWide || undefined} style={size}>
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
      <div className={css['side']} data-open={competencies.isOpen}>
        <Competencies classId={classId} ways={ways} hider={competencies.hider} onHide={competencies.hide} />
      </div>
      {box}
    </div>
  );
}
