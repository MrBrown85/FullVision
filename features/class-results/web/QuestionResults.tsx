import { Fragment, useEffect } from 'react';
import { loadQuizAnswers } from '../../../data-api/quizLoads.ts';
import type { QuestionResult } from '../../../data-api/quizResults.ts';
import { readQuestionResults } from '../../../data-api/quizResults.ts';
import { useDoor } from '../../../data-api/useDoor.ts';
import { Icon } from '../../../ui/Icon.tsx';
import { LABELS } from '../model/labels.ts';
import {
  BY_QUESTION,
  mostWrongWords,
  NO_ANSWER,
  QUESTION_MARKS,
  questionsCount,
  questionSpoken,
  shareWords,
  toAssessWords,
} from '../model/questions.ts';
import css from './QuestionResults.module.css';
import { useResults } from './resultsContext.ts';
import { Section } from './Section.tsx';

/** How the class did on each question of a quiz. Nothing on work with no quiz, or until its answers are here. */
export function QuestionResults() {
  const { classId, assessmentId, questionPage } = useResults();
  const results = useDoor(() => readQuestionResults(classId, assessmentId));
  useEffect(() => {
    loadQuizAnswers(classId, assessmentId).catch(reportError);
  }, [classId, assessmentId]);
  if (!results.length) return null;
  return (
    <Section title={BY_QUESTION} count={questionsCount(results.length)} aside={<Legend results={results} />}>
      <ol className={css['list']} aria-label={BY_QUESTION}>
        {results.map((result, at) => {
          const { id, passage } = result;
          return (
            <Fragment key={id}>
              {passage && results[at - 1]?.passage !== passage && (
                <li className={css['passage']} aria-hidden="true">
                  {passage}
                </li>
              )}
              <Row result={result} page={questionPage(id)} />
            </Fragment>
          );
        })}
      </ol>
    </Section>
  );
}

const Swatch = (props: { readonly level?: number }) => (
  <span className={css['swatch']} data-level={props.level ?? 0} data-blank={props.level === undefined || undefined} />
);

/** Every mark and colour used, named. */
function Legend({ results }: { readonly results: readonly QuestionResult[] }) {
  const levels = results.find(each => each.levels.length)?.levels ?? [];
  return (
    <span className={css['legend']} aria-hidden="true">
      {QUESTION_MARKS.map(({ id, sign, name }) => (
        <span key={id}>
          <Mark id={id} sign={sign} /> {name}
        </span>
      ))}
      {levels.map(({ level, name }) => (
        <span key={level}>
          <Swatch level={level} /> {name}
        </span>
      ))}
      {levels.length > 0 && (
        <span>
          <Swatch /> {NO_ANSWER}
        </span>
      )}
    </span>
  );
}

const Mark = ({ id, sign }: { readonly id: string; readonly sign: string }) => (
  <span className={css['mark']} data-mark={id}>
    {sign}
  </span>
);

/** It opens the quiz on the question. */
function Row({ result, page }: { readonly result: QuestionResult; readonly page: string }) {
  const { number, prompt, competency, isFullPoints, isDropped, levels } = result;
  const isByLevel = levels.length > 0;
  return (
    <li>
      <a className={css['row']} href={page} aria-label={questionSpoken(result)} data-by-level={isByLevel || undefined}>
        <span className={css['question']}>
          <b>{number}</b>
          <span className={css['prompt']} title={prompt}>
            {prompt}
          </span>
          {competency && <span className={css['about']}>{competency}</span>}
          {isFullPoints && <span className={css['about']}>{LABELS.fullPoints}</span>}
        </span>
        {isDropped ? (
          <span className={css['dropped']}>{LABELS.dropped}</span>
        ) : (
          <>
            <Bar result={result} />
            {isByLevel ? <LevelCounts result={result} /> : <Counts result={result} />}
          </>
        )}
        <Icon name="next" />
      </a>
    </li>
  );
}

/** Right, partly and not, then those waiting; by level, each level, no answer, then those waiting. */
function Bar({ result }: { readonly result: QuestionResult }) {
  const { levels, wrong, waiting } = result;
  const part = (key: string, count: number, look: object) =>
    count > 0 && <span key={key} {...look} style={{ flexGrow: count }} />;
  return (
    <span className={css['bar']}>
      {levels.length
        ? [
            ...levels.map(({ level, count }) => part(`${level}`, count, { 'data-level': level })),
            part('blank', wrong, { 'data-blank': true }),
          ]
        : QUESTION_MARKS.map(({ id }) => part(id, result[id], { 'data-mark': id }))}
      {part('waiting', waiting, { 'data-mark': 'waiting' })}
    </span>
  );
}

function Counts({ result }: { readonly result: QuestionResult }) {
  return (
    <>
      <span className={css['counts']}>
        {QUESTION_MARKS.map(({ id, sign, name }) => (
          <span key={id} title={name}>
            <Mark id={id} sign={sign} /> <b>{result[id]}</b>
          </span>
        ))}
        {result.waiting > 0 && <b className={css['waiting']}>{toAssessWords(result)}</b>}
      </span>
      <b className={css['share']}>{shareWords(result)}</b>
      <span className={css['wrong']} title={mostWrongWords(result)}>
        {mostWrongWords(result)}
      </span>
    </>
  );
}

function LevelCounts({ result }: { readonly result: QuestionResult }) {
  const { levels, wrong, waiting } = result;
  return (
    <span className={css['levels']}>
      {levels.map(({ level, name, count }) => (
        <span key={level}>
          <Swatch level={level} /> {name} <b>{count}</b>
        </span>
      ))}
      {wrong > 0 && (
        <span>
          <Swatch /> {NO_ANSWER} <b>{wrong}</b>
        </span>
      )}
      {waiting > 0 && <b>{toAssessWords(result)}</b>}
    </span>
  );
}
