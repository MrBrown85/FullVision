import { useState } from 'react';
import type { ClassDetails } from '../../../data-api/classDetails.ts';
import type { Reflection } from '../../../data-api/reflections.ts';
import {
  addQuestion,
  readCheckIn,
  readCores,
  removeQuestion,
  setCheckIn,
  setFamilyWords,
  setQuestionCores,
  setQuestionWords,
} from '../../../data-api/reflections.ts';
import type { ReflectQuestion } from '../../../data-api/reflectQuestions.ts';
import { Picker } from '../../../ui/Picker.tsx';
import { Switch } from '../../../ui/Switch.tsx';
import { kindSaid } from '../model/reflect.ts';
import { REFLECT_LABELS } from '../model/reflectLabels.ts';
import parts from './Parts.module.css';
import css from './Reflect.module.css';
import type { Say } from './TabProps.ts';
import { WordsBox } from './WordsBox.tsx';

interface Props {
  readonly of: ClassDetails;
  readonly say: Say;
  readonly reflection: Reflection;
  readonly onSay: (words: string) => void;
}

/** A ready-made reflection's questions, changed in place for this class. Each saves as its box is left. */
export function ReadyQuestions({ of, say, reflection, onSay }: Props) {
  const { id, kind, questions } = reflection;
  const [isAdding, setIsAdding] = useState(false);
  const saved = (save: Promise<boolean>) =>
    void save.then(isSaved => onSay(isSaved ? '' : REFLECT_LABELS.cantSave), reportError);
  const remove = (question: ReflectQuestion, at: number) =>
    say(`Question ${at + 1} removed`, removeQuestion(of.id, id, question.id));
  const add = (words: string) => {
    setIsAdding(false);
    if (words.trim()) saved(addQuestion(of.id, id, words.trim()));
  };
  return (
    <>
      <ol className={css['questions']}>
        {questions.map((question, at) => (
          <li key={question.id} className={css['asked']}>
            <Head number={at + 1} kind={kindSaid(question)} onRemove={() => remove(question, at)} />
            <WordsBox
              label={`Question ${at + 1}`}
              words={question.words}
              onSave={words => words.trim() && saved(setQuestionWords(of.id, id, question.id, words))}
            />
            <Under question={question} onCores={cores => saved(setQuestionCores(of.id, id, question.id, cores))} />
          </li>
        ))}
        {isAdding && (
          <li className={css['asked']}>
            <Head number={questions.length + 1} kind="Written answer" onRemove={() => setIsAdding(false)} />
            <WordsBox label={`Question ${questions.length + 1}`} words="" isFirst onSave={add} />
          </li>
        )}
        {kind === 'core_reflection' && <CheckIn of={of} reflection={reflection} />}
      </ol>
      <div>
        <button type="button" className={parts['outline']} onClick={() => setIsAdding(true)}>
          {REFLECT_LABELS.addQuestion}
        </button>
      </div>
      {kind === 'core_reflection' && (
        <FamilyWords reflection={reflection} onSave={words => saved(setFamilyWords(of.id, id, words))} />
      )}
      <p className={parts['hint']}>{REFLECT_LABELS.thisClassOnly}</p>
    </>
  );
}

const Head = (props: { readonly number: number; readonly kind: string; readonly onRemove: () => void }) => (
  <div className={parts['between']}>
    <span className={parts['hint']}>
      {props.number} · {props.kind}
    </span>
    <button
      type="button"
      className={parts['link']}
      aria-label={`Remove question ${props.number}`}
      onClick={props.onRemove}
    >
      {REFLECT_LABELS.remove}
    </button>
  </div>
);

function Under(props: { readonly question: ReflectQuestion; readonly onCores: (cores: readonly string[]) => void }) {
  const { question, onCores } = props;
  const { kind, labels, choices, cores, isPrivate } = question;
  const all = readCores();
  if (kind === 'scale4')
    return (
      <div className={parts['row']}>
        <span className={parts['hint']}>{REFLECT_LABELS.cores}</span>
        {all
          .filter(({ id }) => cores.includes(id))
          .map(({ id, name }) => (
            <button
              key={id}
              type="button"
              className={parts['chip']}
              aria-label={`Remove ${name}`}
              onClick={() => onCores(cores.filter(core => core !== id))}
            >
              {name} ×
            </button>
          ))}
        {cores.length < all.length && (
          <Picker
            label={REFLECT_LABELS.cores}
            isSmall
            placeholder={REFLECT_LABELS.addCore}
            choices={all.filter(({ id }) => !cores.includes(id))}
            chosen=""
            onChoose={core => onCores([...cores, core])}
          />
        )}
      </div>
    );
  const list = kind === 'short_set' ? labels : choices;
  const words = list.join(' · ') || (isPrivate ? REFLECT_LABELS.onlyYou : '');
  return words && <p className={parts['hint']}>{words}</p>;
}

function CheckIn({ of, reflection }: Pick<Props, 'of' | 'reflection'>) {
  const { id, checkIn, questions } = reflection;
  const asked = checkIn?.questions ?? readCheckIn()?.questions ?? [];
  return (
    <li className={css['asked']}>
      <div className={parts['between']}>
        <span className={parts['hint']}>
          {questions.length + 1} · {REFLECT_LABELS.checkIn} · {REFLECT_LABELS.askedWith}
        </span>
        <Switch
          label={REFLECT_LABELS.checkIn}
          isOn={checkIn !== null && checkIn.state !== 'off'}
          onChange={isOn => void setCheckIn(of.id, id, isOn).catch(reportError)}
        />
      </div>
      <p className={parts['hint']}>{asked.map(({ words }) => words).join(' · ')}</p>
    </li>
  );
}

const FamilyWords = (props: { readonly reflection: Reflection; readonly onSave: (words: string) => void }) => (
  <div>
    <span className={parts['label']}>{REFLECT_LABELS.familyWords}</span>
    <WordsBox label={REFLECT_LABELS.familyWords} words={props.reflection.familyWords} onSave={props.onSave} />
  </div>
);
