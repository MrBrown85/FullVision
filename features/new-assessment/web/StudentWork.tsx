import type { ComponentProps, ReactNode } from 'react';
import { useEffect, useId, useState } from 'react';
import { hasQuiz } from '../../../data-api/grading.ts';
import { lookForHandIns } from '../../../data-api/studentWork.ts';
import { useDoor } from '../../../data-api/useDoor.ts';
import type { HandInAsked, WorkKind, WorkOffer } from '../../../data-api/workAsked.ts';
import { readWorkOffer, termEnd } from '../../../data-api/workAsked.ts';
import { Card } from '../../../ui/Card.tsx';
import { Icon } from '../../../ui/Icon.tsx';
import { Segments } from '../../../ui/Segments.tsx';
import { LABELS } from '../model/labels.ts';
import {
  kindTicks,
  minutesWords,
  withClose,
  withKind,
  withMinutesStep,
  withMinutesTyped,
} from '../model/studentWork.ts';
import css from './StudentWork.module.css';
import { Tick } from './Tick.tsx';
import { TypedStepper } from './TypedStepper.tsx';
import type { Form } from './useNewAssessment.tsx';
import { WorkPeek } from './WorkPeek.tsx';

const ICONS = { photos: 'photo', files: 'file', writing: 'edit', recording: 'microphone', link: 'link' } as const;
const NO_YES = [
  { id: 'no', name: LABELS.no },
  { id: 'yes', name: LABELS.yes },
] as const;

type SetWork = (change: (work: HandInAsked) => HandInAsked) => void;

/** What students are asked to send, in a class with Send Work on. A quiz asks for its answers another way. */
export function StudentWork({ form, isQuizOff }: { readonly form: Form; readonly isQuizOff: boolean }) {
  const { classId, draft, editing } = form;
  const offer = useDoor(() => readWorkOffer(classId));
  const isQuiz = useDoor(() => editing !== null && hasQuiz(classId, editing.id));
  const [lit, setLit] = useState<WorkKind | null>(null);
  useEffect(() => lookForHandIns(classId), [classId]); // what each piece asks for comes with the work
  const { work } = draft;
  const set: SetWork = change => form.change(now => ({ work: change(now.work) }));
  if (!offer.isOffered || (isQuiz && !isQuizOff)) return null;
  return (
    <Card title={LABELS.studentWork}>
      <div className={css['body']} data-student-work>
        <div className={css['list']}>
          <div className={css['group']}>
            <Ask icon="send" question={LABELS.asksWork}>
              <YesNo label={LABELS.asksWork} isYes={work.takes} onChoose={takes => set(now => ({ ...now, takes }))} />
            </Ask>
            {work.takes && <Kinds work={work} offer={offer} set={set} onRest={setLit} />}
            {work.takes && work.kinds.includes('recording') && <Length form={form} set={set} />}
          </div>
          {work.takes && draft.due && <Late form={form} set={set} />}
          {work.takes && (
            <div className={css['group']}>
              <Ask icon="eye" question={LABELS.showsFeedback}>
                <YesNo
                  label={LABELS.showsFeedback}
                  isYes={work.showsFeedback}
                  onChoose={showsFeedback => set(now => ({ ...now, showsFeedback }))}
                />
              </Ask>
            </div>
          )}
        </div>
        <WorkPeek form={form} lit={lit} />
      </div>
    </Card>
  );
}

function Kinds(props: {
  readonly work: HandInAsked;
  readonly offer: WorkOffer;
  readonly set: SetWork;
  readonly onRest: (kind: WorkKind | null) => void;
}) {
  const { offer, set, onRest } = props;
  return (
    <Ask question={LABELS.whatKinds}>
      <div className={css['kinds']} role="group" aria-label={LABELS.whatKinds}>
        {kindTicks(props.work, offer).map(({ id, name, isOn, canChange }) => (
          <Tick
            key={id}
            icon={ICONS[id]}
            name={name}
            isOn={isOn}
            isHeld={!canChange}
            onRest={isOver => onRest(isOver ? id : null)}
            onPress={() => set(now => withKind(now, id, offer))}
          />
        ))}
      </div>
    </Ask>
  );
}

/** A question, and its answer beside it. One with no icon follows from the one above. */
function Ask(props: {
  readonly icon?: ComponentProps<typeof Icon>['name'];
  readonly question: string;
  /** What the question names, when it is one box. */
  readonly names?: string;
  readonly children: ReactNode;
}) {
  const { icon, names } = props;
  return (
    <div className={css['ask']} data-follows={!icon || undefined}>
      <span className={css['question']}>
        {icon && <Icon name={icon} />}
        {names ? <label htmlFor={names}>{props.question}</label> : <span>{props.question}</span>}
      </span>
      <div className={css['answer']}>{props.children}</div>
    </div>
  );
}

const YesNo = (props: {
  readonly label: string;
  readonly isYes: boolean;
  readonly onChoose: (isYes: boolean) => void;
}) => (
  <Segments
    label={props.label}
    kind="toggles"
    segments={NO_YES}
    chosen={props.isYes ? 'yes' : 'no'}
    onChoose={id => props.onChoose(id === 'yes')}
  />
);

function Length({ form, set }: { readonly form: Form; readonly set: SetWork }) {
  const { work, together } = form.draft;
  const id = useId();
  return (
    <Ask question={LABELS.longest} names={id}>
      <TypedStepper
        id={id}
        less={LABELS.lessTime}
        more={LABELS.moreTime}
        isLeast={work.minutes === null}
        words={minutesWords(work)}
        onTyped={text => set(now => withMinutesTyped(now, text))}
        onStep={by => set(now => withMinutesStep(now, by))}
      />
      {together.way !== 'individual' && work.minutes !== null && (
        <Segments
          label={LABELS.longest}
          kind="toggles"
          segments={[
            { id: 'all', name: LABELS.inAll },
            { id: 'each', name: LABELS.eachStudent },
          ]}
          chosen={work.isEach ? 'each' : 'all'}
          onChoose={to => set(now => ({ ...now, isEach: to === 'each' }))}
        />
      )}
    </Ask>
  );
}

function Late({ form, set }: { readonly form: Form; readonly set: SetWork }) {
  const { work, due } = form.draft;
  const id = useId();
  const term = useDoor(() => (work.late === 'term' ? termEnd(form.classId, due) : ''));
  const problem = form.problemAt('close');
  return (
    <div className={css['group']}>
      <Ask icon="late" question={LABELS.takesLate}>
        <YesNo
          label={LABELS.takesLate}
          isYes={work.takesLate}
          onChoose={takesLate => set(now => ({ ...now, takesLate }))}
        />
      </Ask>
      {work.takesLate && (
        <Ask question={LABELS.closeDate} names={id}>
          <input
            id={id}
            type="date"
            className={css['day']}
            min={due}
            max="9999-12-31"
            aria-invalid={!!problem}
            aria-describedby={`${id}-said`}
            value={work.late === 'until' ? work.until : term}
            onChange={event => set(now => withClose(now, event.target.value))}
          />
          <span id={`${id}-said`} role="status" className={css[problem ? 'problem' : 'tag']}>
            {problem ?? (term ? LABELS.endOfTerm : work.late === 'term' && due && LABELS.noTerm)}
          </span>
        </Ask>
      )}
    </div>
  );
}
