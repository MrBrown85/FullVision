import type { MadeMatching, MadePair } from '../../../../data-api/quizMade.ts';
import { newChoice, newPair } from '../../../../data-api/quizMade.ts';
import { matchesOf } from '../../../../data-api/quizMadeSave.ts';
import { SwitchRow } from '../../../../ui/SwitchRow.tsx';
import { perPairText } from '../../model/kindWords.ts';
import { FEWEST, MOST } from '../../model/kinds.ts';
import { LABELS } from '../../model/labels.ts';
import css from './parts.module.css';
import type { EditorOf } from './parts.tsx';
import { Add, Choose, Named, Problem, problemAt, Remove } from './parts.tsx';

/** Matching: each prompt with its match, and wrong ones to choose from. */
export function MatchEdit({ question, problems, onChange }: EditorOf) {
  const { matching } = question;
  const { pairs, canRepeat, isEach } = matching;
  const change = (to: Partial<MadeMatching>) => onChange({ ...question, matching: { ...matching, ...to } });
  const share = perPairText(question);
  const problem = problemAt(problems, 'pairs');
  return (
    <>
      <div className={css['stack']}>
        <div className={css['pair']} aria-hidden="true">
          <span className={css['label']}>{LABELS.prompt}</span>
          <span className={css['label']}>{LABELS.match}</span>
        </div>
        <ul className={css['list']}>
          {pairs.map((pair, at) => (
            <Pair
              key={pair.id}
              pair={pair}
              number={at + 1}
              isWrong={Boolean(problem) && at === 0}
              isLast={pairs.length <= FEWEST}
              onChange={to => change({ pairs: pairs.map(each => (each.id === pair.id ? { ...each, ...to } : each)) })}
              onRemove={() => change({ pairs: pairs.filter(({ id }) => id !== pair.id) })}
            />
          ))}
        </ul>
        {pairs.length < MOST.pairs && (
          <Add onPress={() => change({ pairs: [...pairs, newPair()] })}>{LABELS.addPair}</Add>
        )}
        <Problem>{problem}</Problem>
      </div>
      <Extras matching={matching} problem={problemAt(problems, 'extras')} onChange={change} />
      <SwitchRow label={LABELS.matchesRepeat} isOn={canRepeat} onChange={isOn => change({ canRepeat: isOn })} />
      <Choose
        label={LABELS.scoring}
        choices={[
          { id: 'each', name: LABELS.eachPair },
          { id: 'all', name: LABELS.allOrNothing },
        ]}
        chosen={isEach ? 'each' : 'all'}
        onChoose={id => change({ isEach: id === 'each' })}
      />
      {share && <span className={css['chip']}>{share}</span>}
    </>
  );
}

function Pair(props: {
  readonly pair: MadePair;
  readonly number: number;
  readonly isWrong: boolean;
  readonly isLast: boolean;
  readonly onChange: (to: Partial<MadePair>) => void;
  readonly onRemove: () => void;
}) {
  const { pair, number, isWrong } = props;
  return (
    <li className={css['pair']}>
      <input
        className={css['input']}
        aria-label={`Prompt ${number}`}
        aria-invalid={isWrong}
        maxLength={MOST.choice}
        // oxlint-disable-next-line jsx-a11y/no-autofocus -- a pair just added is there to be typed in
        autoFocus={number > FEWEST && !pair.prompt}
        value={pair.prompt}
        onChange={({ target }) => props.onChange({ prompt: target.value })}
      />
      <input
        className={css['input']}
        aria-label={`Match for prompt ${number}`}
        maxLength={MOST.choice}
        value={pair.match}
        onChange={({ target }) => props.onChange({ match: target.value })}
      />
      <Remove label={`Remove pair ${number}`} isOff={props.isLast} onPress={props.onRemove} />
    </li>
  );
}

function Extras(props: {
  readonly matching: MadeMatching;
  readonly problem: string | undefined;
  readonly onChange: (to: Partial<MadeMatching>) => void;
}) {
  const { matching, problem, onChange } = props;
  const { extras } = matching;
  return (
    <Named name={LABELS.extraMatches}>
      <ul className={css['list']}>
        {extras.map(({ id, text }, at) => (
          <li key={id} className={css['item']}>
            <input
              className={css['input']}
              aria-label={`Extra match ${at + 1}`}
              aria-invalid={Boolean(problem) && at === 0}
              maxLength={MOST.choice}
              // oxlint-disable-next-line jsx-a11y/no-autofocus -- one just added is there to be typed in
              autoFocus={!text}
              value={text}
              onChange={({ target }) =>
                onChange({ extras: extras.map(each => (each.id === id ? { id, text: target.value } : each)) })
              }
            />
            <Remove
              label={`Remove extra match ${at + 1}`}
              onPress={() => onChange({ extras: extras.filter(each => each.id !== id) })}
            />
          </li>
        ))}
      </ul>
      {matchesOf(matching).matches.length < MOST.choices && (
        <Add onPress={() => onChange({ extras: [...extras, newChoice()] })}>{LABELS.addExtra}</Add>
      )}
      <Problem>{problem}</Problem>
    </Named>
  );
}
