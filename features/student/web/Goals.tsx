import type { Ref } from 'react';
import { useRef } from 'react';
import { useCalm } from '../../../data-api/useCalm.ts';
import type { GoalsShown } from '../model/goals.ts';
import { readGoalsShown } from '../model/goals.ts';
import { LABELS } from '../model/labels.ts';
import { Whose } from './Bubble.tsx';
import css from './Goals.module.css';
import { GoalPart, ReflectionPart } from './GoalWords.tsx';
import { LevelPill } from './LevelPill.tsx';
import { useWays } from './ways.ts';
import { useLists, WritingContext } from './writingContext.ts';

/** The student's own goals, then each competency's, with the ones that have none folded away. */
export function Goals() {
  const { classId, studentId, isWhole } = useWays();
  const goals = useCalm(() => readGoalsShown(classId, studentId));
  const rest = useRef<HTMLDetailsElement>(null);
  const add = () => {
    if (!rest.current) return;
    rest.current.open = true;
    rest.current.querySelector<HTMLElement>('li button')?.focus();
  };
  const { own, hasCompetencies } = goals;
  const { set, rest: without, writing } = useLists(goals);
  return (
    <section className={css['goals']}>
      <header className={css['head']}>
        <h3>{LABELS.goals}</h3>
        {/* With a goal on every competency there is none to add. */}
        {without.length > 0 && (
          <button type="button" className={css['add']} onClick={add}>
            {LABELS.addGoal}
          </button>
        )}
      </header>
      <WritingContext value={writing}>
        <div className={css['list']}>
          {own.map(goal => (
            <OwnGoal key={goal.about} goal={goal} />
          ))}
          {set.map(card => (
            <article key={card.id} className={css['card']}>
              <header className={css['top']}>
                <b>{card.name}</b>
                <LevelPill {...card.level} />
              </header>
              <div className={css['pair']}>
                <GoalPart card={card} at="set" />
                <ReflectionPart card={card} at="set" />
              </div>
            </article>
          ))}
          {!own.length && !set.length && isWhole && <p className={css['none']}>{LABELS.noGoals}</p>}
          {without.length > 0 && <Rest ref={rest} cards={without} count={goals.restCount} />}
          {!hasCompetencies && isWhole && <p className={css['none']}>{LABELS.noCompetencies}</p>}
        </div>
      </WritingContext>
    </section>
  );
}

const BARS = [1, 2, 3, 4];

function OwnGoal({ goal }: { readonly goal: GoalsShown['own'][number] }) {
  const { shortName } = useWays();
  const { about, text, status, filled, set } = goal;
  return (
    <article className={css['card']}>
      <header className={css['top']}>
        <Whose>{`From ${shortName}`}</Whose>
        <b>{about}</b>
      </header>
      <p className={css['words']}>{text}</p>
      <footer className={css['status']}>
        {status && (
          <>
            <span className={css['bars']} role="img" aria-label={status}>
              {BARS.map(bar => (
                <i key={bar} data-on={bar <= filled || undefined} />
              ))}
            </span>
            {status}
          </>
        )}
        <small>{set}</small>
      </footer>
    </article>
  );
}

const Rest = ({
  ref,
  cards,
  count,
}: {
  readonly ref: Ref<HTMLDetailsElement>;
  readonly cards: GoalsShown['rest'];
  readonly count: string;
}) => (
  <details ref={ref} className={css['rest']}>
    <summary>
      <b>{LABELS.addGoalOrReflection}</b> <span>{count}</span>
    </summary>
    <ul>
      {cards.map(card => (
        <li key={card.id}>
          <b>{card.name}</b>
          <LevelPill {...card.level} />
          <GoalPart card={card} at="rest" />
          <ReflectionPart card={card} at="rest" />
        </li>
      ))}
    </ul>
  </details>
);
