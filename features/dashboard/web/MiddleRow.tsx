import { useEffect, useRef } from 'react';
import { followBulletins, leaveBulletins } from '../../../data-api/bulletins.ts';
import type { AssessmentId, ClassId } from '../../../data-api/ids.ts';
import { takesSentWork } from '../../../data-api/recentWork.ts';
import { markOnPaper } from '../../../data-api/rollCall.ts';
import { keepClassChoice } from '../../../data-api/dashboardChoices.ts';
import { useDoor } from '../../../data-api/useDoor.ts';
import { useQuestion } from '../../../ui/useQuestion.tsx';
import { readBulletinsTile } from '../model/bulletins.ts';
import { isSpanCovered } from '../model/competencies.ts';
import type { GradeAsk } from '../model/inbox.ts';
import type { Room } from '../model/middleRow.ts';
import { bulletinsShape, fitTiles } from '../model/middleRow.ts';
import { returnNow, returnQuestion } from '../model/returning.ts';
import { BulletinsTile } from './BulletinsTile.tsx';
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
import { useRoom } from './useRoom.ts';

export interface RowActs {
  readonly onGrade: (ask: GradeAsk, from: HTMLElement) => void;
  readonly onQuiz: (assessmentId: AssessmentId) => void;
  readonly onAddWork: OnAddWork;
  readonly onAnswer: OnAnswer;
}

interface Props extends RowActs {
  readonly classId: ClassId;
  readonly ways: Ways;
}

const NO_ROOM: Room = { windowHeight: 0, top: 0, across: 0, isStacked: false };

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

/** What the Inbox is on, for its size. */
const onOf = ({ mode, open, isAdding, over }: InboxState) => {
  return { mode, isOpen: open !== null, isAdding, isOver: over !== null };
};

/** The class's bulletins, asked for while the row is on screen. */
function useBulletins(classId: ClassId) {
  useEffect(() => {
    const ticket = followBulletins(classId);
    return () => leaveBulletins(ticket);
  }, [classId]);
  return useCounted(() => readBulletinsTile(classId, new Date()), classId);
}

/** The row under the cards: the Inbox or Recent Assessments, Bulletins under it, and Competencies beside them. It fills
 * the window. */
export function MiddleRow(props: Props) {
  const { classId, ways } = props;
  const row = useRef<HTMLDivElement>(null);
  const room = useRoom(row) ?? NO_ROOM;
  const bulletins = useBulletins(classId);
  const hasInbox = useDoor(() => takesSentWork(classId));
  const isWide = useCounted(() => isSpanCovered(classId), classId);
  const { view, state } = useInbox({ ...props, hasInbox });
  const { acts, box } = useActs(props, state);
  const shape = bulletinsShape(bulletins, room.across);
  const fit = fitTiles(room, shape, view, { hasInbox, ...onOf(state) });
  const height = fit.inboxHeight;
  const tile = { classId, ways, height };
  return (
    <div
      ref={row}
      className={css['row']}
      data-narrow={!isWide || undefined}
      style={{ height: fit.height ?? undefined }}
    >
      <div className={css['left']}>
        <div className={css['slot']} style={{ height }}>
          {hasInbox ? (
            <Inbox
              {...tile}
              {...{ view, state, acts, across: room.across, fit: fit.stacks, isLine: fit.isLine }}
              onAnswer={props.onAnswer}
            />
          ) : (
            <Recent {...tile} />
          )}
        </div>
        {shape !== 'none' && (
          <div className={css['slot']} style={{ height: fit.bulletinsHeight }}>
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
