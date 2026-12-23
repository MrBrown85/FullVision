import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import type { StudentId } from '../../../data-api/ids.ts';
import type { Quiz, QuizStudent } from '../../../data-api/quizzes.ts';
import { Icon } from '../../../ui/Icon.tsx';
import { Segments } from '../../../ui/Segments.tsx';
import { isSetAside, tagsOf, totalOf, triesWords, tryName, whyNoAnswers } from '../model/card.ts';
import { LABELS } from '../model/labels.ts';
import { Answers } from './Answers.tsx';
import { Grade } from './Grade.tsx';
import css from './StudentPanel.module.css';

interface Panel {
  readonly quiz: Quiz;
  readonly student: QuizStudent;
  /** The question to go to first. */
  readonly question: string | null;
  /** The ones either side who sent it. */
  readonly previous: QuizStudent | undefined;
  readonly next: QuizStudent | undefined;
  readonly onOpen: (id: StudentId) => void;
}

/** One student's grade and answers, under their name. */
export function StudentPanel(props: Panel) {
  const { student, question } = props;
  const { scoring } = props.quiz;
  const [picked, setPicked] = useState<{ readonly of: StudentId; readonly number: number } | null>(null);
  const panel = useRef<HTMLElement>(null);
  const number = picked?.of === student.id ? picked.number : student.firstTry;
  const shown = isSetAside(student) ? undefined : student.tries.find(each => each.number === number);
  const goTo = (id: string) => {
    flushSync(() => setPicked(null)); // the answer to assess is on the try that opens first
    panel.current?.querySelector<HTMLElement>(`[data-question="${CSS.escape(id)}"]`)?.focus();
  };
  const begin = useEffectEvent(() => {
    panel.current?.scrollTo(0, 0);
    if (question) goTo(question);
  });
  useEffect(() => begin(), [student.id, question]);
  return (
    <section ref={panel} className={css['panel']} aria-label={student.name}>
      <Head {...props} />
      {shown ? (
        <>
          <Grade student={student} scoring={scoring} onAssess={goTo} />
          {student.tries.length > 1 && (
            <div className={css['tries']}>
              {triesWords(student)}
              <Segments
                label={LABELS.tryShown}
                kind="toggles"
                segments={student.tries.map(each => ({ id: String(each.number), name: tryName(each, scoring) }))}
                chosen={String(number)}
                onChoose={id => setPicked({ of: student.id, number: Number(id) })}
              />
            </div>
          )}
          <Answers answers={shown.answers} isMarked={scoring !== 'complete'} />
        </>
      ) : (
        <p className={css['none']}>{whyNoAnswers(student)}</p>
      )}
    </section>
  );
}

/** It stays at the top while the answers scroll. */
function Head({ quiz, student, previous, next, onOpen }: Panel) {
  return (
    <header className={css['head']}>
      <h2 className={css['name']}>{student.name}</h2>
      <span className={css['total']}>{totalOf(student, quiz.scoring)}</span>
      {tagsOf(student, quiz.counts).map(tag => (
        <span key={tag} className={css['tag']}>
          {tag}
        </span>
      ))}
      <button
        type="button"
        className={css['previous']}
        aria-label={LABELS.previousStudent}
        disabled={!previous}
        onClick={() => previous && onOpen(previous.id)}
      >
        <Icon name="next" />
      </button>
      <button type="button" className={css['next']} disabled={!next} onClick={() => next && onOpen(next.id)}>
        {LABELS.nextStudent}
        <Icon name="next" />
      </button>
    </header>
  );
}
