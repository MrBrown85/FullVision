import { STEPS, stepName } from '../model/goals.ts';
import { useCalm } from '../../../data-api/useCalm.ts';
import { readGoalsShown } from '../model/goals.ts';
import { LABELS } from '../model/labels.ts';
import type { ShownReflection } from '../model/profile.ts';
import { Bubble } from './Bubble.tsx';
import css from './Reflections.module.css';
import { useWays } from './ways.ts';

type Part = ShownReflection['parts'][number];

/** The student's reflections from questionnaires, as they wrote them, with what they left blank. */
export function Reflections(props: {
  readonly reflections: readonly ShownReflection[];
  /** Their answers have come. */
  readonly isKnown: boolean;
}) {
  const { reflections } = props;
  const isSeveral = reflections.length > 1;
  return (
    <section className={css['reflections']}>
      <header className={css['head']}>
        <h3>{LABELS.reflections}</h3>
        <span>{isSeveral ? LABELS.newestFirst : reflections[0]?.about}</span>
      </header>
      {!reflections.length && props.isKnown && <None />}
      {reflections.map(({ id, title, about, parts }) => (
        <article key={id}>
          {isSeveral && (
            <h4>
              {title} <small>{about}</small>
            </h4>
          )}
          {parts.map((part, at) => (
            <Group key={at} part={part} />
          ))}
        </article>
      ))}
    </section>
  );
}

/** Says where the competency reflections are, when those are all there is. */
function None() {
  const { classId, studentId, shortName } = useWays();
  const { reflected } = useCalm(() => readGoalsShown(classId, studentId));
  if (!reflected) return <p>No reflections from {shortName} yet.</p>;
  const where = reflected === 1 ? '1 competency reflection is' : `${reflected} competency reflections are`;
  return (
    <p>
      No questionnaire reflections from {shortName} yet. {where} under Goals.
    </p>
  );
}

const Said = ({ question, answer }: { readonly question: string; readonly answer: string }) => (
  <figure>
    <figcaption>{question}</figcaption>
    {answer ? <Bubble>{answer}</Bubble> : <p>{LABELS.noAnswer}</p>}
  </figure>
);

const Group = ({ part }: { readonly part: Part }) => (
  <div className={css['group']}>
    {part.heading && <h5>{part.heading}</h5>}
    {part.under && <p>{part.under}</p>}
    {part.answers.map((said, at) => (
      <Said key={at} {...said} />
    ))}
    {part.steps.map((step, at) => (
      <div key={at} className={css['step']}>
        {step.name && <b>{step.name}</b>}
        <p>{step.question}</p>
        {step.step ? <Steps step={step.step} /> : <p>{LABELS.noStep}</p>}
        <Said question={LABELS.why} answer={step.why} />
      </div>
    ))}
  </div>
);

function Steps({ step }: { readonly step: number }) {
  const { shortName } = useWays();
  return (
    <div className={css['steps']} role="img" aria-label={`${shortName} chose ${stepName(step)}`}>
      {STEPS.map((name, at) => (
        <span key={name} data-on={at + 1 === step || undefined}>
          {name}
        </span>
      ))}
    </div>
  );
}
