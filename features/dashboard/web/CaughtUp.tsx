import type { ReactNode } from 'react';
import { useState } from 'react';
import type { AssessmentId, ClassId } from '../../../data-api/ids.ts';
import { useDoor } from '../../../data-api/useDoor.ts';
import type { WorkChoices } from '../model/inbox.ts';
import { readNextTaking, readWorkChoices } from '../model/inbox.ts';
import { LABELS } from '../model/labels.ts';
import css from './CaughtUp.module.css';
import type { InboxActs } from './inboxActs.ts';
import type { InboxState } from './useInbox.ts';

/** The three buttons that choose files, a folder or a scan. The app draws them: they are Add Work's. */
export type Choosers = (props: {
  readonly className: string | undefined;
  /** Files are chosen: `hold` keeps them for Add Work. */
  readonly onChosen: (hold: () => void) => void;
}) => ReactNode;

/** Nothing to grade under the questions: work can be added for the assessment picked here. */
export function CaughtUp(props: {
  readonly classId: ClassId;
  readonly state: InboxState;
  readonly acts: InboxActs;
  readonly choosers: Choosers;
}) {
  const { classId, state, acts, choosers: Buttons } = props;
  const { places, first } = useDoor(() => readWorkChoices(classId));
  const [picked, setPicked] = useState<AssessmentId | null>(null);
  const chosen = places.find(each => each.assessmentId === picked)?.assessmentId ?? first;
  return (
    <div className={css['home']}>
      <span className={css['caughtUp']}>{LABELS.allCaughtUp}</span>
      {state.said && <p role="status">{state.said}</p>}
      {chosen ? (
        <>
          <For places={places} chosen={chosen} onPick={setPicked} />
          <div className={css['drop']}>
            <b>{LABELS.dropFiles}</b>
            <span>{LABELS.filesHint}</span>
            <div className={css['choose']}>
              <Buttons className={css['button']} onChosen={hold => state.add(chosen, hold)} />
            </div>
          </div>
          <Next classId={classId} acts={acts} />
        </>
      ) : (
        <p>{LABELS.noneTaking}</p>
      )}
    </div>
  );
}

/** One is only named: there is nothing to pick. */
function For(props: {
  readonly places: WorkChoices['places'];
  readonly chosen: AssessmentId;
  readonly onPick: (assessmentId: AssessmentId) => void;
}) {
  const { places, chosen, onPick } = props;
  if (places.length === 1)
    return (
      <p>
        {LABELS.addWorkFor} <b>{places[0]?.title}</b>
      </p>
    );
  return (
    <fieldset className={css['for']}>
      <legend>{LABELS.addWorkFor}</legend>
      {places.map(({ assessmentId, title }) => (
        <label key={assessmentId} title={title}>
          <input
            type="radio"
            name="dashboard-add-work-for"
            checked={assessmentId === chosen}
            onChange={() => onPick(assessmentId)}
          />
          <span>{title}</span>
        </label>
      ))}
    </fieldset>
  );
}

function Next({ classId, acts }: { readonly classId: ClassId; readonly acts: InboxActs }) {
  const next = useDoor(() => readNextTaking(classId));
  return (
    next && (
      <p>
        {LABELS.nextTaking} {next.words} <a href={acts.ways.workWall(next.assessmentId)}>{LABELS.workWall}</a>
      </p>
    )
  );
}
