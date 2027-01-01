import type { RefObject } from 'react';
import { useLayoutEffect, useRef } from 'react';
import type { AssessmentId, ClassId } from '../../../data-api/ids.ts';
import { Icon } from '../../../ui/Icon.tsx';
import { StudentPicture } from '../../../ui/StudentPicture.tsx';
import type { GroupsShown, PileShown, StackShown, ToGradeView, UpcomingShown } from '../model/inbox.ts';
import { cardsShown } from '../model/inbox.ts';
import { LABELS } from '../model/labels.ts';
import type { StacksFit } from '../model/rowFit.ts';
import type { InboxActs } from './inboxActs.ts';
import { OpenStack } from './OpenStack.tsx';
import { Sheet } from './Sheet.tsx';
import css from './Stacks.module.css';
import { useMoved } from './useMoved.ts';

declare module 'react' {
  interface CSSProperties {
    '--k'?: number;
    '--page'?: string;
    '--card'?: string;
    '--gap'?: string;
  }
}

interface Props {
  readonly classId: ClassId;
  readonly view: ToGradeView;
  readonly fit: StacksFit;
  readonly height: number;
  readonly open: AssessmentId | null;
  readonly acts: InboxActs;
}

const layers = (count: number) =>
  Array.from({ length: count }, (_, i) => <span key={i} className={css['layer']} style={{ '--k': count - i }} />);

/** Every card that fits whole, in order: groups asking, the stacks, the piles to return, then what is due next. */
export function Stacks(props: Props) {
  const { classId, view, fit, open, acts } = props;
  const row = useRef<HTMLDivElement>(null);
  useMoved(row, open ?? '');
  useBackOnStack(row, open);
  const units = [...view.groups.map(asks), ...view.stacks.map(stack), ...view.piles.map(pile)];
  function asks(groups: GroupsShown) {
    return <GroupsCard key={`g${groups.assessmentId}`} says={groups} acts={acts} />;
  }
  function stack(says: StackShown) {
    return says.assessmentId === open ? (
      <OpenStack key={says.assessmentId} classId={classId} says={says} height={props.height} acts={acts} />
    ) : (
      <StackCard key={says.assessmentId} classId={classId} says={says} acts={acts} />
    );
  }
  function pile(says: PileShown) {
    return <PileCard key={`p${says.assessmentId}`} says={says} isSolid={view.stacks.length > 0} acts={acts} />;
  }
  const size = { '--page': `${fit.pageHeight}px`, '--card': `${fit.cardWidth}px`, '--gap': `${fit.gap}px` };
  if (open)
    return (
      <div ref={row} className={css['opened']} style={size}>
        {view.stacks.map(stack)}
        {view.piles.length > 0 && <div className={css['piles']}>{view.piles.map(pile)}</div>}
      </div>
    );
  return (
    <div ref={row} className={css['cards']} style={size}>
      {units.slice(0, cardsShown(view, fit))}
      {fit.upcoming > 0 && (
        <div className={css['coming']} role="group" aria-label={LABELS.comingUp}>
          <span className={css['comingName']}>{LABELS.comingUp}</span>
          {view.upcoming.slice(0, fit.upcoming).map(says => (
            <UpcomingCard key={says.assessmentId} says={says} href={acts.ways.assignment(says.assessmentId)} />
          ))}
        </div>
      )}
    </div>
  );
}

/** Closed again, the keyboard is back on the stack. */
function useBackOnStack(row: RefObject<HTMLDivElement | null>, open: AssessmentId | null) {
  const last = useRef(open);
  useLayoutEffect(() => {
    const was = last.current;
    last.current = open;
    if (!open && was && (document.activeElement === document.body || !document.activeElement))
      row.current
        ?.querySelector<HTMLElement>(`[data-moves="${CSS.escape(was)}"] button`)
        ?.focus({ preventScroll: true });
  }, [row, open]);
}

function StackCard(props: { readonly classId: ClassId; readonly says: StackShown; readonly acts: InboxActs }) {
  const { classId, says, acts } = props;
  const { assessmentId, title } = says;
  const face = (
    <>
      {layers(says.behind)}
      <span className={css['sheet']}>
        <Sheet classId={classId} assessmentId={assessmentId} says={says.sheet} name={says.name} isQuiz={says.isQuiz} />
        {says.isLate && <span className={css['late']}>{LABELS.late}</span>}
      </span>
      <span className={css['count']} aria-hidden="true">
        {says.count}
      </span>
    </>
  );
  return (
    <div className={css['card']} data-moves={assessmentId}>
      {says.isQuiz ? (
        <a className={css['stack']} href={acts.ways.quiz(assessmentId)} aria-label={says.spoken}>
          {face}
        </a>
      ) : (
        <button
          type="button"
          className={css['stack']}
          aria-expanded="false"
          aria-label={says.spoken}
          onClick={() => acts.open(assessmentId)}
        >
          {face}
        </button>
      )}
      <div className={css['foot']}>
        {says.isNew && <span className={css['dot']} role="img" aria-label={LABELS.newWork} />}
        <span className={css['about']} data-one={says.under !== '' || undefined}>
          <a
            className={css['title']}
            href={says.isQuiz ? acts.ways.quiz(assessmentId) : acts.ways.workWall(assessmentId)}
          >
            {title}
          </a>
          {says.under && <span className={css['under']}>{says.under}</span>}
        </span>
      </div>
    </div>
  );
}

/** Graded, and face down: a press looks them over, and Return gives them to the students. */
function PileCard(props: { readonly says: PileShown; readonly isSolid: boolean; readonly acts: InboxActs }) {
  const { says, isSolid, acts } = props;
  return (
    <div className={css['card']} data-moves={`p${says.assessmentId}`}>
      <button
        type="button"
        className={css['pile']}
        aria-label={says.spoken}
        onClick={event => acts.review(says.assessmentId, event.currentTarget)}
      >
        {layers(2)}
        <span className={css['face']}>
          <Icon name="check" />
        </span>
        <span className={css['count']}>{says.toReturn}</span>
      </button>
      <a className={`${css['title']} ${css['foot']}`} href={acts.ways.returnWall(says.assessmentId)}>
        {says.title}
      </a>
      <button
        type="button"
        className={css['return']}
        data-solid={isSolid || undefined}
        onClick={event => acts.giveBack(says.assessmentId, event.currentTarget)}
      >
        {says.returnWords}
      </button>
    </div>
  );
}

const GroupsCard = ({ says, acts }: { readonly says: GroupsShown; readonly acts: InboxActs }) => (
  <div className={css['card']} data-moves={`g${says.assessmentId}`}>
    <a className={css['stack']} href={acts.ways.groups(says.assessmentId)} aria-label={says.spoken}>
      {layers(Math.min(2, says.count))}
      <span className={`${css['sheet']} ${css['asking']}`}>
        <span className={css['faces']}>
          {says.members.map((member, i) => (
            <StudentPicture key={i} {...member} />
          ))}
        </span>
        <b>{LABELS.askingTogether}</b>
        <span>{says.title}</span>
      </span>
      <span className={css['count']} aria-hidden="true">
        {says.count}
      </span>
    </a>
    <div className={css['foot']}>
      <a className={css['see']} href={acts.ways.groups(says.assessmentId)}>
        <Icon name="people" />
        {says.words}
      </a>
    </div>
  </div>
);

const UpcomingCard = ({ says, href }: { readonly says: UpcomingShown; readonly href: string }) => (
  <a className={css['upcoming']} href={href} aria-label={says.spoken}>
    <span className={css['pale']}>
      <b>{says.isIn}</b>
      <span className={css['bar']}>
        <span style={{ width: `${says.fill}%` }} />
      </span>
    </span>
    <span className={css['due']}>
      <b>{says.title}</b>
      <span>{says.due}</span>
    </span>
  </a>
);
