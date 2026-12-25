import type { KeyboardEvent } from 'react';
import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { reopenFor } from '../../../data-api/quizGrading.ts';
import type { QuizStudent } from '../../../data-api/quizzes.ts';
import { typeComplete } from '../../../data-api/typed.ts';
import { Icon } from '../../../ui/Icon.tsx';
import { Segments } from '../../../ui/Segments.tsx';
import { reopenAsk } from '../model/asks.ts';
import { afterMark, besides, canReopen, tagsOf, totalOf, triesWords, tryName, whyNoAnswers } from '../model/card.ts';
import { LABELS } from '../model/labels.ts';
import { markAfter } from '../model/presses.ts';
import { Answers } from './Answers.tsx';
import { Grade } from './Grade.tsx';
import links from './Links.module.css';
import { OverallComment } from './OverallComment.tsx';
import { StatusRow } from './StatusRow.tsx';
import css from './StudentPanel.module.css';
import type { Grading } from './useGrading.ts';

interface Panel {
  readonly grading: Grading;
  readonly students: readonly QuizStudent[];
  readonly student: QuizStudent;
}

/** C and I mark a Complete/Incomplete quiz and go on to the next student not marked, except while typing. */
function useMarkKeys({ grading, students, student }: Panel) {
  return (event: KeyboardEvent<HTMLElement>) => {
    const isTyping = event.target instanceof HTMLElement && event.target.closest('input, textarea');
    const isComplete = { c: true, i: false }[event.key.toLowerCase()];
    if (isTyping || event.metaKey || event.ctrlKey || event.altKey || isComplete === undefined) return;
    if (!student.complete || !student.tries.length || student.isSetAside) return;
    event.preventDefault();
    const { classId, assessmentId } = grading;
    const mark = markAfter(student.complete.saved, isComplete);
    const next = afterMark(students, student);
    grading
      .act(() => typeComplete({ classId, assessmentId, studentId: student.id }, mark))
      .then(() => grading.go({ view: 'student', student: next.id }))
      .catch(reportError);
  };
}

/** One student's grade and answers, under their name. */
export function StudentPanel(props: Panel & { readonly question: string | undefined }) {
  const { grading, student, question } = props;
  const { scoring } = grading.quiz;
  const [picked, setPicked] = useState<number | null>(null);
  const panel = useRef<HTMLElement>(null);
  const number = picked ?? student.firstTry;
  const shown = student.isSetAside ? undefined : student.tries.find(each => each.number === number);
  const goTo = (id: string) => {
    flushSync(() => setPicked(null)); // the answer to assess is on the try that opens first
    const answer = panel.current?.querySelector<HTMLElement>(`[data-question="${CSS.escape(id)}"]`);
    answer?.scrollIntoView({ block: 'center' });
    (answer?.querySelector<HTMLElement>('[data-assess]') ?? answer)?.focus({ preventScroll: true });
  };
  const begin = useEffectEvent(() => question && goTo(question));
  useEffect(() => {
    begin();
  }, [question]);
  const onKeyDown = useMarkKeys(props);
  return (
    // oxlint-disable-next-line jsx-a11y/no-noninteractive-element-interactions -- C and I work wherever the keyboard is in it
    <section ref={panel} className={css['panel']} aria-label={student.name} onKeyDown={onKeyDown}>
      <Head {...props} />
      {/* One who never sent it can be given a grade too. */}
      {!student.isSetAside && <Grade grading={grading} student={student} onAssess={goTo} />}
      <StatusRow grading={grading} student={student} />
      <OverallComment grading={grading} student={student} />
      {student.tries.length > 1 && shown && (
        <div className={css['tries']}>
          {triesWords(student)}
          <Segments
            label={LABELS.tryShown}
            kind="toggles"
            segments={student.tries.map(each => ({ id: String(each.number), name: tryName(each, scoring) }))}
            chosen={String(number)}
            onChoose={id => setPicked(Number(id))}
          />
        </div>
      )}
      {shown && <Answers key={shown.number} grading={grading} student={student} answers={shown.answers} />}
      {whyNoAnswers(student) && <p className={css['none']}>{whyNoAnswers(student)}</p>}
    </section>
  );
}

/** It stays at the top while the answers scroll. */
function Head({ grading, students, student }: Panel) {
  const { quiz, plan, classId, assessmentId, act, ask, go } = grading;
  const { previous, next } = besides(students, student);
  const reopen = async () => {
    if (await ask(reopenAsk(student))) await act(() => reopenFor(classId, assessmentId, student.id));
  };
  const open = (to: QuizStudent | null) => () => to && go({ view: 'student', student: to.id });
  return (
    <header className={links['head']}>
      <h2 className={links['name']}>{student.name}</h2>
      <span className={css['total']}>{totalOf(student, quiz.scoring)}</span>
      {tagsOf(student, quiz.counts, plan).map(tag => (
        <span key={tag} className={links['tag']}>
          {tag}
        </span>
      ))}
      <div className={links['tools']}>
        {canReopen(student) && (
          <button type="button" className={links['button']} onClick={() => void reopen().catch(reportError)}>
            <Icon name="undo" />
            Reopen for {student.first}
          </button>
        )}
        <button
          type="button"
          className={links['button']}
          aria-label={LABELS.previousStudent}
          disabled={!previous}
          onClick={open(previous)}
        >
          <span className={links['previous']}>
            <Icon name="next" />
          </span>
        </button>
        <button type="button" className={links['button']} disabled={!next} onClick={open(next)}>
          {LABELS.nextStudent}
          <Icon name="next" />
        </button>
      </div>
    </header>
  );
}
