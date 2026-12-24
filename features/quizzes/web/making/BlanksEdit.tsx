import { useRef } from 'react';
import { flushSync } from 'react-dom';
import type { MadeBlanks } from '../../../../data-api/quizMade.ts';
import { blankWords } from '../../../../data-api/quizSentence.ts';
import { SwitchRow } from '../../../../ui/SwitchRow.tsx';
import { perBlankText } from '../../model/kindWords.ts';
import { MOST, withBlank, withSentence } from '../../model/kinds.ts';
import { LABELS } from '../../model/labels.ts';
import css from './parts.module.css';
import type { EditorOf } from './parts.tsx';
import { Add, Named, Problem, problemAt, Spelling } from './parts.tsx';

/** Fill in the Blanks: one sentence with each answer in brackets, and what else each blank takes. */
export function BlanksEdit(props: EditorOf) {
  const { question, problems, onChange } = props;
  const { blanks } = question;
  const box = useRef<HTMLTextAreaElement>(null);
  const change = (to: MadeBlanks) => onChange({ ...question, blanks: to });
  const make = () => {
    const field = box.current;
    if (!field) return;
    const made = withBlank(blanks.sentence, field.selectionStart, field.selectionEnd);
    if (made) flushSync(() => change(withSentence(blanks, made.sentence)));
    field.focus();
    if (made) field.setSelectionRange(made.cursor, made.cursor);
  };
  const problem = problemAt(problems, 'sentence');
  return (
    <>
      <Named name={LABELS.sentence}>
        <textarea
          ref={box}
          rows={2}
          className={css['input']}
          aria-label={LABELS.sentence}
          aria-invalid={Boolean(problem)}
          maxLength={MOST.sentence}
          value={blanks.sentence}
          onChange={({ target }) => change(withSentence(blanks, target.value))}
        />
        <Add onPress={make}>{LABELS.makeBlank}</Add>
        <Problem>{problem}</Problem>
      </Named>
      <Blanks {...props} />
      <Spelling spelling={blanks.spelling} onChange={spelling => change({ ...blanks, spelling })} />
      <SwitchRow label={LABELS.wordBank} isOn={blanks.hasBank} onChange={hasBank => change({ ...blanks, hasBank })} />
    </>
  );
}

/** Each blank's word, with the other answers it takes. */
function Blanks({ question, problems, onChange }: EditorOf) {
  const { blanks } = question;
  const words = blankWords(blanks.sentence);
  const change = (to: MadeBlanks) => onChange({ ...question, blanks: to });
  if (!words.length) return null;
  return (
    <Named name={LABELS.blanks}>
      <ol className={css['list']}>
        {blanks.blanks.map(({ id, also }, at) => (
          <li key={id} className={css['item']}>
            <span className={css['letter']}>{at + 1}</span>
            <b>{words[at] || 'Empty'}</b>
            <input
              className={css['input']}
              aria-label={`${LABELS.alsoAccept} for blank ${at + 1}`}
              maxLength={MOST.also}
              value={also}
              onChange={({ target }) =>
                change({
                  ...blanks,
                  blanks: blanks.blanks.map(each => (each.id === id ? { id, also: target.value } : each)),
                })
              }
            />
          </li>
        ))}
      </ol>
      <span className={css['chip']}>{perBlankText(question)}</span>
      <Problem>{problemAt(problems, 'also')}</Problem>
    </Named>
  );
}
