import type { StudentId } from '../../../data-api/ids.ts';
import type { Asked } from '../model/answers.ts';
import { answersSaid, countAnswers } from '../model/answers.ts';
import { REFLECT_LABELS } from '../model/reflectLabels.ts';
import { Bars, Grid, Order, SaidList } from './AnswerCharts.tsx';
import { coreName, Names, People } from './AnswerNames.tsx';
import parts from './Parts.module.css';
import type { AnswersGiven } from './SeeAnswers.tsx';
import css from './SeeAnswers.module.css';

/** Every question counted for the class, the Goal Check-In's after the reflection's own. */
export function AnswerSummary(props: AnswersGiven & { readonly onOpenStudent: ((id: StudentId) => void) | null }) {
  const { students, forms, answered, onOpenStudent } = props;
  const missing = students.filter(({ id }) => !answered.includes(id)).map(({ id }) => id);
  const removed = forms.flatMap(form => form.removed);
  return (
    <People value={{ students, open: onOpenStudent }}>
      {students.length > 0 && (
        <p>
          {missing.length ? (
            <>
              <strong>
                {REFLECT_LABELS.notAnswered} ({missing.length}):
              </strong>{' '}
              <Names ids={missing} />
            </>
          ) : (
            <strong>{REFLECT_LABELS.everyone}</strong>
          )}
        </p>
      )}
      {forms.map(({ reflection, questions }, at) => (
        <section key={reflection.id} className={parts['stack']}>
          {at > 0 && <h3 className={parts['title']}>{reflection.title || REFLECT_LABELS.checkIn}</h3>}
          {questions.length ? <Cards asked={questions} /> : <p>{REFLECT_LABELS.noQuestions}</p>}
        </section>
      ))}
      {removed.length > 0 && (
        <section className={parts['stack']}>
          <h3 className={parts['title']}>{REFLECT_LABELS.removedQuestions}</h3>
          <Cards asked={removed} />
        </section>
      )}
    </People>
  );
}

const Cards = ({ asked }: { readonly asked: readonly Asked[] }) => (
  <div className={css['cards']}>
    {asked.map(each => (
      <Question key={each.question.id} asked={each} />
    ))}
  </div>
);

const WIDE = new Set(['words', 'grid', 'cores', 'heading']);

function Question({ asked }: { readonly asked: Asked }) {
  const { question, number, answers } = asked;
  const counted = countAnswers(question, answers, coreName);
  return (
    <section className={css['question']} data-wide={WIDE.has(counted.kind) || undefined}>
      <QuestionHead asked={asked} />
      {number !== null && <span className={parts['hint']}>{answersSaid(answers.length)}</span>}
      {counted.kind === 'heading' ? null : !answers.length ? (
        <p className={parts['hint']}>{REFLECT_LABELS.noAnswersYet}</p>
      ) : counted.kind === 'words' ? (
        <SaidList said={counted.said} />
      ) : counted.kind === 'bars' ? (
        <>
          <Bars bars={counted.bars} />
          {counted.more.length > 0 && (
            <>
              <span className={parts['hint']}>{REFLECT_LABELS.otherAnswers}</span>
              <SaidList said={counted.more} />
            </>
          )}
        </>
      ) : counted.kind === 'order' ? (
        <Order items={counted.items} />
      ) : counted.kind === 'grid' ? (
        <Grid {...counted} />
      ) : (
        counted.cores.map(({ name, bars, why }) => (
          <div key={name}>
            {name && <strong>{name}</strong>}
            <Bars bars={bars} />
            {why.length > 0 && (
              <>
                <span className={parts['hint']}>{REFLECT_LABELS.why}</span>
                <SaidList said={why} />
              </>
            )}
          </div>
        ))
      )}
    </section>
  );
}

/** "3. What helped you?" */
export const QuestionHead = ({ asked: { question, number } }: { readonly asked: Asked }) => (
  <div>
    <h4 className={parts['label']}>
      {number !== null && `${number}. `}
      {question.words}
    </h4>
    {question.isPrivate && <span className={parts['hint']}>{REFLECT_LABELS.privateNote}</span>}
    {question.subtitle && <p className={parts['hint']}>{question.subtitle}</p>}
  </div>
);
