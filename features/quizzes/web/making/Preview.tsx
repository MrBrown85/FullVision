import { useState } from 'react';
import type { MadePassage, MadeQuestion } from '../../../../data-api/quizMade.ts';
import { mixedItems } from '../../../../data-api/quizMaking.ts';
import { sentenceParts, wordBank } from '../../../../data-api/quizSentence.ts';
import { readLevelWording } from '../../../../data-api/quizWording.ts';
import { Icon } from '../../../../ui/Icon.tsx';
import { LEVELS } from '../../model/answers.ts';
import { LABELS } from '../../model/labels.ts';
import { passageName } from '../../model/making.ts';
import links from '../Links.module.css';
import { Picture } from '../Picture.tsx';
import css from './Preview.module.css';
import type { Made } from './useMaking.ts';

/** The quiz as a student sees it, with no right answers. Nothing in it can be answered. */
export function Preview({ maker, making }: Made) {
  const { questions, passages } = making.quiz;
  if (!questions.length) return <p>{LABELS.noQuestions}</p>;
  return (
    <ol className={css['preview']} aria-label={LABELS.preview}>
      {questions.map((question, at) => {
        const passage = passages.find(({ id }) => id === question.passageId);
        const isFirst = passage && questions[at - 1]?.passageId !== passage.id;
        const { picture } = question;
        return (
          <li key={question.key}>
            {isFirst && <Passage passage={passage} />}
            <b>Question {at + 1}</b>
            <p className={css['prompt']}>{question.prompt}</p>
            {picture && (
              <Picture
                classId={maker.on.classId}
                assessmentId={maker.assessmentId}
                id={picture.id}
                description={picture.description ?? ''}
              />
            )}
            {question.kind === 'choice' && question.isMultiple && <p>{LABELS.pickAll}</p>}
            <Answer question={question} maker={maker} making={making} />
          </li>
        );
      })}
    </ol>
  );
}

function Passage({ passage }: { readonly passage: MadePassage }) {
  const [isShown, setIsShown] = useState(true);
  return (
    <div className={css['passage']}>
      <b>{passageName(passage.title)}</b>
      <button type="button" className={links['link']} aria-expanded={isShown} onClick={() => setIsShown(!isShown)}>
        <Icon name="eye" />
        {isShown ? LABELS.hidePassage : LABELS.showPassage}
      </button>
      {isShown && <p className={css['prompt']}>{passage.text}</p>}
    </div>
  );
}

const Options = ({ options }: { readonly options: readonly string[] }) => (
  <ul className={css['options']}>
    {options.map((option, at) => (
      <li key={`${at} ${option}`}>{option}</li>
    ))}
  </ul>
);

/** Where the student answers. */
function Answer({ question, maker }: Made & { readonly question: MadeQuestion }) {
  const { kind, choices, number, matching, text, key } = question;
  switch (kind) {
    case 'choice':
      return <Options options={choices.map(choice => choice.text)} />;
    case 'true_false':
      return <Options options={['True', 'False']} />;
    case 'order':
      return <Options options={mixedItems(key, choices).map(item => item.text)} />;
    case 'match':
      return <Options options={matching.pairs.map(({ prompt }) => prompt)} />;
    case 'blanks':
      return <Sentence question={question} />;
    case 'number':
      return (
        <p className={css['line']}>
          <span className={css['box']} />
          {!number.needsUnit && number.unit}
        </p>
      );
    case 'short':
    case 'text':
      return (
        <>
          <span className={css['box']} data-tall={(kind === 'text' && text.isLong) || undefined} />
          {kind === 'text' && text.isByLevel && (
            <details>
              <summary>{LABELS.levels}</summary>
              <Levels question={question} maker={maker} />
            </details>
          )}
        </>
      );
  }
}

function Sentence({ question }: { readonly question: MadeQuestion }) {
  const { sentence, hasBank } = question.blanks;
  return (
    <>
      {hasBank && <Options options={wordBank(sentence)} />}
      <p>
        {sentenceParts(sentence).map(({ words, blank }, at) =>
          blank === null ? <span key={`${at} ${words}`}>{words}</span> : <span key={blank} className={css['gap']} />,
        )}
      </p>
    </>
  );
}

function Levels({ question, maker }: { readonly question: MadeQuestion; readonly maker: Made['maker'] }) {
  const { text, competencyId } = question;
  const descriptors = text.descriptors ?? readLevelWording(maker.on.classId, competencyId).descriptors;
  return (
    <ul className={css['options']}>
      {LEVELS.map(({ level, name }, at) => (
        <li key={level}>
          <span className={links['tag']} data-level={level}>
            {name}
          </span>{' '}
          {descriptors[at]}
        </li>
      ))}
    </ul>
  );
}
