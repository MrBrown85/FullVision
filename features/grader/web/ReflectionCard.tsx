import { useState } from 'react';
import type { Cell } from '../../../data-api/marks.ts';
import { useUnsaved } from '../../../data-api/useDoor.ts';
import { LABELS } from '../model/labels.ts';
import type { GraderReflection } from '../model/reflection.ts';
import { answerSent, reflectionKept } from '../model/reflection.ts';
import css from './ReflectionCard.module.css';

/** Answers half written, by reflection, for as long as the Grader is open: a teacher can look at another and come back. */
export function useAnswers() {
  const [answers, setAnswers] = useState<Readonly<Record<string, string>>>({});
  useUnsaved(
    LABELS.sendAnswer,
    Object.values(answers).some(words => words.trim()),
  );
  return {
    of: (id: string): string => answers[id] ?? '',
    write: (id: string, words: string) => setAnswers(now => ({ ...now, [id]: words })),
  };
}

export type Answers = ReturnType<typeof useAnswers>;

interface Props {
  readonly cell: Cell;
  readonly reflection: GraderReflection;
  readonly answers: Answers;
}

/** What the student said about the feedback, with the teacher's answer, which only that student sees. */
export function ReflectionCard({ cell, reflection, answers }: Props) {
  const { title, when, isUnsure, sense, lines, answer, keeps, isKept } = reflection;
  const [said, setSaid] = useState('');
  return (
    <section className={css['card']} aria-label={title}>
      <div className={css['head']}>
        <h3 className={css['title']}>{title}</h3>
        <p className={css['by']}>{when}</p>
      </div>
      <p className={css['sense']} data-unsure={isUnsure || undefined}>
        {sense}
      </p>
      {lines.map(({ by, words }) => (
        <div key={by + words}>
          {by && <p className={css['by']}>{by}</p>}
          <p className={css['words']}>{words}</p>
        </div>
      ))}
      {answer && <Answer {...{ cell, reflection, answers, answer }} />}
      {keeps && (
        <button type="button" className={css['other']} disabled={isKept} onClick={() => setSaid(reflectionKept(cell))}>
          {keeps}
        </button>
      )}
      <p role="status">{said}</p>
    </section>
  );
}

function Answer(props: Props & { readonly answer: NonNullable<GraderReflection['answer']> }) {
  const { cell, reflection, answers, answer } = props;
  const [said, setSaid] = useState('');
  const [isBusy, setBusy] = useState(false);
  const send = async () => {
    setBusy(true);
    const words = await answerSent(cell.classId, reflection.id, answers.of(reflection.id));
    setBusy(false);
    setSaid(words);
    if (!words) answers.write(reflection.id, '');
  };
  return (
    <>
      <label className={css['label']}>
        {answer.label}
        <textarea
          className={css['box']}
          data-keys="comment"
          rows={3}
          maxLength={2000}
          disabled={isBusy}
          value={answers.of(reflection.id)}
          onChange={({ target }) => answers.write(reflection.id, target.value)}
        />
      </label>
      <div className={css['send']}>
        <button type="button" className={css['main']} disabled={isBusy} onClick={() => void send().catch(reportError)}>
          {isBusy ? LABELS.sending : LABELS.sendAnswer}
        </button>
        <span className={css['by']}>{answer.who}</span>
      </div>
      <p role="status">{said}</p>
    </>
  );
}
