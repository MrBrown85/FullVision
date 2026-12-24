import { useCalm } from '../../../data-api/useCalm.ts';
import { Segments } from '../../../ui/Segments.tsx';
import type { FeedbackShown, SaidCard } from '../model/feedbackSaid.ts';
import { readFeedbackShown, SAID_FILTERS } from '../model/feedbackSaid.ts';
import { LABELS } from '../model/labels.ts';
import { Bubble } from './Bubble.tsx';
import css from './FeedbackSaid.module.css';
import { LevelPill } from './LevelPill.tsx';
import type { ProfileView } from './useProfileView.ts';
import { useWays } from './ways.ts';

/** What the student said about the feedback they got back. Nothing while the class has it off. It is drawn in one of two
 * places: first while a question waits, else last. */
export function FeedbackSaid(props: {
  readonly place: 'first' | 'last';
  readonly view: ProfileView;
  readonly hasSent: boolean;
}) {
  const { classId, studentId, shortName } = useWays();
  const { filter, onFilter } = props.view;
  const sent = props.hasSent ? 'here' : '';
  const said = useCalm(() => readFeedbackShown(classId, studentId, shortName, filter, sent));
  if (!said || said.isWaiting !== (props.place === 'first')) return null;
  return (
    <section className={css['said']}>
      <Aside said={said} />
      <header className={css['head']}>
        <h3>{LABELS.reflectionsOnFeedback}</h3>
        {said.hasAny && (
          <Segments label={LABELS.show} kind="toggles" segments={SAID_FILTERS} chosen={filter} onChoose={onFilter} />
        )}
      </header>
      {said.empty && <p className={css['none']}>{said.empty}</p>}
      {said.cards.map(card => (
        <Card key={card.id} card={card} />
      ))}
    </section>
  );
}

const Aside = ({ said }: { readonly said: FeedbackShown }) => (
  <div className={css['aside']}>
    {said.workingOn && (
      <div className={css['box']}>
        <h4>{LABELS.workingOn}</h4>
        <Bubble>{said.workingOn.plan}</Bubble>
        <p>{said.workingOn.from}</p>
      </div>
    )}
    <div className={css['box']}>
      <h4>{LABELS.reflectingSoFar}</h4>
      <ul>
        {said.soFar.map(line => (
          <li key={line}>{line}</li>
        ))}
        {said.waiting && (
          <li>
            <b>{said.waiting}</b>
          </li>
        )}
      </ul>
    </div>
  </div>
);

function Card({ card }: { readonly card: SaidCard }) {
  const { grade } = useWays();
  return (
    <article className={css['card']}>
      <header className={css['top']}>
        <h4>{card.title}</h4>
        {card.grade && <LevelPill {...card.grade} />}
        <span className={css['sense']} data-sense={card.makesSense || undefined}>
          {card.makesSense ? LABELS.makesSense : LABELS.notSure}
        </span>
        <small>{card.day}</small>
      </header>
      {card.lines.map((line, at) => {
        if (line.kind === 'line') return <p key={at}>{line.words}</p>;
        if (line.kind === 'waits')
          return (
            <p key={at} className={css['waits']}>
              {LABELS.notAnswered}
              <button type="button" className={css['answer']} onClick={event => grade(card.id, event.currentTarget)}>
                {LABELS.answerInGrader}
              </button>
            </p>
          );
        return (
          <figure key={at}>
            <figcaption>{line.label}</figcaption>
            {line.kind === 'student' ? <Bubble>{line.words}</Bubble> : <p className={css['yours']}>{line.words}</p>}
          </figure>
        );
      })}
    </article>
  );
}
