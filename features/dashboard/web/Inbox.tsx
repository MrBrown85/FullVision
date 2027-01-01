import type { RefObject } from 'react';
import { useRef } from 'react';
import type { AssessmentId, ClassId } from '../../../data-api/ids.ts';
import { keepClassChoice } from '../../../data-api/dashboardChoices.ts';
import { useDoor } from '../../../data-api/useDoor.ts';
import { Icon } from '../../../ui/Icon.tsx';
import { Segments } from '../../../ui/Segments.tsx';
import type { ToGradeView } from '../model/inbox.ts';
import { readChips } from '../model/inbox.ts';
import { LABELS } from '../model/labels.ts';
import { linesIn, pilesLeftOut, stacksLeftOut } from '../model/middleRow.ts';
import type { StacksFit } from '../model/rowFit.ts';
import css from './Inbox.module.css';
import type { Choosers } from './CaughtUp.tsx';
import { CaughtUp } from './CaughtUp.tsx';
import type { InboxActs } from './inboxActs.ts';
import type { OnAnswer } from './Questions.tsx';
import { QuestionLines } from './Questions.tsx';
import { RollCall } from './RollCall.tsx';
import { Stacks } from './Stacks.tsx';
import { Targets } from './Targets.tsx';
import { useChipsFit } from './useChipsFit.ts';
import type { InboxState } from './useInbox.ts';

export interface InboxProps {
  readonly classId: ClassId;
  readonly view: ToGradeView;
  readonly state: InboxState;
  /** With stacks to size. */
  readonly fit: StacksFit | null;
  readonly height: number;
  readonly across: number;
  /** Nothing waits, and Bulletins has the room. */
  readonly isLine: boolean;
  readonly acts: InboxActs;
  readonly onAnswer: OnAnswer;
  /** Bulletins is under the Inbox. Without it the Inbox at rest is the places to add work. */
  readonly hasBulletins: boolean;
  readonly choosers: Choosers;
}

/** Nothing waits and Bulletins isn't there to have the room: the places to add work are the tile itself. */
const isAtRest = ({ view, hasBulletins }: InboxProps): boolean => view.isQuiet && !hasBulletins;

/** The work waiting for the teacher: To Grade in stacks, or Roll Call for one assessment. */
export function Inbox(props: InboxProps) {
  const { state, isLine } = props;
  const title = useRef<HTMLButtonElement>(null);
  const close = () => {
    state.setAdding(false);
    // Once Add Work is there again.
    requestAnimationFrame(() => title.current?.focus());
  };
  return (
    <section
      ref={state.tile}
      className={css['tile']}
      data-line={isLine || undefined}
      data-inbox=""
      tabIndex={-1}
      aria-labelledby="dashboard-inbox"
    >
      <Head {...props} addWork={title} />
      {!isLine && <Body {...props} onClose={close} />}
      {state.mode === 'rollcall' && state.over && <Cover {...state.cover} />}
      {state.mode === 'stacks' && state.over && !state.isAdding && !isAtRest(props) && (
        <div className={css['over']}>
          <Places {...props} isForFiles />
        </div>
      )}
    </section>
  );
}

type HeadProps = InboxProps & { readonly addWork: RefObject<HTMLButtonElement | null> };

function Head(props: HeadProps) {
  const { classId, view, state, fit, isLine, acts } = props;
  const isToGrade = state.mode === 'stacks';
  const hidden = stacksLeftOut(view, fit, state.open !== null);
  const unseen = pilesLeftOut(view, fit, state.open !== null);
  return (
    <div className={css['head']}>
      <h2 id="dashboard-inbox">{LABELS.inbox}</h2>
      <Segments
        kind="toggles"
        label={LABELS.inboxShows}
        segments={[
          { id: 'stacks', name: LABELS.toGrade },
          { id: 'rollcall', name: LABELS.rollCall },
        ]}
        chosen={state.mode}
        onChoose={mode => keepClassChoice('inbox-view', classId, mode)}
      />
      {isToGrade && hidden > 0 && (
        <a
          className={css['more']}
          href={acts.ways.toGrade}
          aria-label={`${hidden} more to grade: open To Grade on Assignments`}
        >
          + {hidden} More
        </a>
      )}
      {isToGrade && unseen > 0 && (
        <a
          className={css['more']}
          href={acts.ways.toReturn}
          aria-label={`${unseen} more to return: open To Return on Assignments`}
        >
          + {unseen} More
        </a>
      )}
      {isToGrade && view.isQuiet && (
        <span className={css['caughtUp']}>
          <Icon name="check" />
          {LABELS.allCaughtUp}
        </span>
      )}
      {isLine && <Chips classId={classId} onPick={acts.showRollCall} />}
      <Buttons {...props} />
    </div>
  );
}

/** Add Work, what to do with what waits, and the way to Assignments. */
function Buttons(props: HeadProps) {
  const { view, state, acts, addWork } = props;
  const isToGrade = state.mode === 'stacks';
  return (
    <span className={css['acts']}>
      <button ref={addWork} type="button" className={css['button']} onClick={() => state.setAdding(true)}>
        {LABELS.addWork}
      </button>
      {isToGrade && view.button === 'start' && (
        <button type="button" className={css['button']} onClick={event => state.start(event.currentTarget)}>
          {LABELS.startGrading}
        </button>
      )}
      {isToGrade && view.button === 'returnAll' && (
        <button type="button" className={css['returnAll']} onClick={event => acts.giveBack(null, event.currentTarget)}>
          {view.returnAll}
        </button>
      )}
      <a href={acts.ways.assignments}>{LABELS.toAssignments}</a>
    </span>
  );
}

/** Who to ask after, when nothing waits. Each opens Roll Call. */
function Chips({ classId, onPick }: { readonly classId: ClassId; readonly onPick: (id: AssessmentId) => void }) {
  const chips = useDoor(() => readChips(classId));
  const box = useRef<HTMLSpanElement>(null);
  useChipsFit(box, chips.map(({ title, notIn }) => title + notIn).join('|'));
  return (
    <span ref={box} className={css['chips']}>
      {chips.map(({ assessmentId, title, notIn, spoken }) => (
        <button key={assessmentId} type="button" title={title} aria-label={spoken} onClick={() => onPick(assessmentId)}>
          <span>{title}</span> <b>{notIn}</b>
        </button>
      ))}
    </span>
  );
}

function Body(props: InboxProps & { readonly onClose: () => void }) {
  const { classId, view, state, fit, height, across, acts } = props;
  const lines = linesIn(view, fit, height);
  // What the questions leave of the tile.
  const asked = view.questions.length ? 12 + lines * 48 : 0;
  const hasCards = view.stacks.length + view.piles.length + view.groups.length > 0;
  return (
    <div className={css['body']}>
      <QuestionLines classId={classId} questions={view.questions} lines={lines} onAnswer={props.onAnswer} />
      {state.isAdding ? (
        <Places {...props} isForFiles={false} />
      ) : state.mode === 'rollcall' ? (
        <RollCall classId={classId} across={across} acts={acts} />
      ) : hasCards && fit ? (
        <Stacks classId={classId} view={view} fit={fit} height={height - asked} open={state.open} acts={acts} />
      ) : view.questions.length > 0 && !view.unsure ? (
        <CaughtUp classId={classId} state={state} acts={acts} choosers={props.choosers} />
      ) : view.unsure ? (
        <p className={css['next']} role="status">
          {view.unsure}
        </p>
      ) : (
        isAtRest(props) && <Places {...props} onClose={null} isForFiles={false} />
      )}
    </div>
  );
}

function Places(props: InboxProps & { readonly isForFiles: boolean; readonly onClose?: (() => void) | null }) {
  const { classId, state, acts, isForFiles, onClose = null } = props;
  return (
    <Targets
      classId={classId}
      over={state.over ? state.over.target : null}
      isForFiles={isForFiles}
      said={state.said}
      others={acts.ways.assignments}
      onPick={state.add}
      onClose={onClose}
    />
  );
}

/** Files are held over Roll Call: where they would go. */
const Cover = ({ title, hint }: { readonly title: string; readonly hint: string }) => (
  <div className={css['cover']} aria-hidden="true">
    <b>{title}</b>
    {hint && <span>{hint}</span>}
  </div>
);
