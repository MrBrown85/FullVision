import { useId } from 'react';
import { readClass } from '../../../data-api/classes.ts';
import { Box, Foot } from '../../../ui/Box.tsx';
import { Picker } from '../../../ui/Picker.tsx';
import type { CopyPlan, WorkToMove } from '../model/copySetup.ts';
import { chooseMove, copySays, isAnswered } from '../model/copySetup.ts';
import { LABELS } from '../model/labels.ts';
import { Picture } from './CopyChoices.tsx';
import css from './CopySetup.module.css';
import parts from './Parts.module.css';
import { useRead } from './useRead.ts';

/** Every change the copy would make to each class. Work with no category waits for an answer. */
export function CopyReview(props: {
  readonly plans: readonly CopyPlan[];
  readonly onChange: (plans: readonly CopyPlan[]) => void;
  readonly onCopy: () => void;
  readonly onClose: () => void;
}) {
  const { plans } = props;
  const count = plans.filter(({ changes }) => changes.length).length;
  const [first] = plans;
  return (
    <Box title={LABELS.checkCopy} wide={720} onClose={props.onClose}>
      <p className={parts['hint']}>
        From {first && readClass(first.from)?.name}. {LABELS.followSetup}
      </p>
      {plans.map(plan => (
        <Plan
          key={plan.classId}
          plan={plan}
          onChange={to => props.onChange(plans.map(each => (each === plan ? to : each)))}
        />
      ))}
      <Foot>
        <button type="button" className={parts['outline']} onClick={props.onClose}>
          {LABELS.dontCopy}
        </button>
        <button type="button" className={parts['main']} disabled={!isAnswered(plans)} onClick={props.onCopy}>
          {count === 1 ? LABELS.copyOne : `Copy to ${count} Classes`}
        </button>
      </Foot>
    </Box>
  );
}

function Plan({ plan, onChange }: { readonly plan: CopyPlan; readonly onChange: (plan: CopyPlan) => void }) {
  const said = useRead(() => (plan.changes.length ? copySays(plan) : []));
  return (
    <section className={css['plan']}>
      <div className={parts['between']}>
        <strong>{plan.name}</strong>
        {plan.scales && (
          <span className={parts['row']} aria-hidden="true">
            <Picture scale={plan.scales.now} /> → <Picture scale={plan.scales.after} />
          </span>
        )}
      </div>
      {!plan.changes.length && <p className={parts['hint']}>{LABELS.alreadySame}</p>}
      {plan.changes.map(({ part, name, lines }) => (
        <div key={part}>
          <span className={parts['label']}>{name}</span>
          <ul>
            {lines.map(line => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </div>
      ))}
      {plan.work.map(work => (
        <Where key={work.from ?? 'none'} work={work} plan={plan} onChange={onChange} />
      ))}
      {said.length > 0 && (
        <div className={parts['notice']}>
          {said.map(line => (
            <p key={line}>{line}</p>
          ))}
        </div>
      )}
      {plan.changes.length > 0 && plan.same && <p className={parts['hint']}>{plan.same}</p>}
      {plan.note && <p className={parts['hint']}>{plan.note}</p>}
    </section>
  );
}

function Where(props: {
  readonly work: WorkToMove;
  readonly plan: CopyPlan;
  readonly onChange: (plan: CopyPlan) => void;
}) {
  const { work, plan, onChange } = props;
  const id = useId();
  const none = { id: 'none' as const, name: LABELS.leaveUncategorized };
  return (
    <div className={parts['row']}>
      <label htmlFor={id}>{work.says}</label>
      <Picker
        id={id}
        label={work.says}
        isSmall
        placeholder={LABELS.chooseCategory}
        choices={work.from === null ? [...plan.categories, none] : plan.categories}
        chosen={work.to}
        onChoose={to => onChange(chooseMove(plan, work.from, to))}
      />
    </div>
  );
}
